import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowLeft,
  Clock3,
  Gavel,
  Tag,
  User,
  Radio,
  History,
  Loader2,
  TrendingUp,
} from "lucide-react";

import {
  fetchAuctionById,
  clearSelectedAuction,
} from "../features/auctions/auctionSlice.js";

import api from "../services/api.js";
import { connectSocket, disconnectSocket } from "../services/socket.js";

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price || 0);

const formatDate = (date) =>
  new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function AuctionDetails() {
  const { id } = useParams();
  const dispatch = useDispatch();

  const { selectedAuction, detailsLoading, error } = useSelector(
    (state) => state.auctions,
  );

  const { user, isAuthenticated } = useSelector((state) => state.auth);

  const [currentPrice, setCurrentPrice] = useState(null);
  const [totalBids, setTotalBids] = useState(0);
  const [bidHistory, setBidHistory] = useState([]);
  const [bidAmount, setBidAmount] = useState("");
  const [bidLoading, setBidLoading] = useState(false);
  const [pendingBidRequest, setPendingBidRequest] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [bidError, setBidError] = useState("");
  const [bidSuccess, setBidSuccess] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketError, setSocketError] = useState("");

  useEffect(() => {
    dispatch(fetchAuctionById(id));

    return () => {
      dispatch(clearSelectedAuction());
    };
  }, [dispatch, id]);

  // Load bid history
  useEffect(() => {
    let active = true;

    const loadBidHistory = async () => {
      setHistoryLoading(true);

      try {
        const response = await api.get(`/auctions/${id}/bids`, {
          params: { page: 1, limit: 10 },
        });

        if (active) {
          setBidHistory(response.data.data.bids);
        }
      } catch (error) {
        if (active) {
          setBidError(
            error.response?.data?.message || "Unable to load bid history.",
          );
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    };

    loadBidHistory();

    return () => {
      active = false;
    };
  }, [id]);

  // Connect to the auction room and receive live bids
  useEffect(() => {
    if (!selectedAuction) return;

    let active = true;

    const socket = connectSocket();

    const joinAuction = () => {
      socket.emit("auction:join", { auctionId: id }, (response) => {
        if (!active) return;

        if (response?.success) {
          setCurrentPrice(response.data.currentPrice);
          setTotalBids(response.data.totalBids);
          setSocketConnected(true);
          setSocketError("");
        } else {
          setSocketError(response?.message || "Unable to join auction room.");
        }
      });
    };

    const handleConnect = () => {
      setSocketConnected(true);
      setSocketError("");
      joinAuction();
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
      setBidLoading(false);
    };

    const handleConnectError = (error) => {
      setSocketConnected(false);
      setSocketError(error.message || "Socket connection failed.");
    };

    const handleNewBid = (data) => {
      if (!active || data.auctionId !== id) return;

      setCurrentPrice(data.currentPrice);
      setTotalBids(data.totalBids);

      setBidHistory((previous) => [
        data.bid,
        ...previous.filter((bid) => bid._id !== data.bid._id),
      ]);

      setBidSuccess(
        `${data.bid.bidder.name} placed a bid of ${formatPrice(data.bid.amount)}.`,
      );
      setBidError("");
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("auction:bid:new", handleNewBid);

    if (socket.connected) {
      joinAuction();
    }

    return () => {
      active = false;

      socket.emit("auction:leave", { auctionId: id });
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("auction:bid:new", handleNewBid);

      disconnectSocket();
    };
  }, [id, selectedAuction]);

  // Sync initial auction data
  useEffect(() => {
    if (selectedAuction) {
      setCurrentPrice(selectedAuction.currentPrice);
      setTotalBids(selectedAuction.totalBids || 0);
    }
  }, [selectedAuction]);

  const auction = selectedAuction;

  const sellerId =
    auction?.seller?._id?.toString() || auction?.seller?.toString();

  const userId = user?.id?.toString() || user?._id?.toString();

  const isSeller = Boolean(userId && sellerId && userId === sellerId);

  const minimumBid =
    (currentPrice ?? auction?.currentPrice ?? 0) + (auction?.bidIncrement ?? 0);

  const canBid =
    isAuthenticated &&
    !isSeller &&
    auction?.status === "live" &&
    new Date() >= new Date(auction?.startTime) &&
    new Date() < new Date(auction?.endTime);

  // Idempotent bid submission with safe retry
  const handlePlaceBid = (event) => {
    event.preventDefault();

    if (bidLoading) return;

    if (!socketConnected) {
      setBidError("Live connection unavailable. Please reconnect.");
      return;
    }

    const amount = Number(bidAmount);

    if (!Number.isFinite(amount) || amount < minimumBid) {
      setBidError(`Minimum acceptable bid is ${formatPrice(minimumBid)}.`);
      return;
    }

    let request = pendingBidRequest;

    // Generate a UUID only for a new bid.
    // A retry reuses the original request ID.
    if (!request) {
      request = {
        amount,
        requestId: crypto.randomUUID(),
      };

      setPendingBidRequest(request);
    } else if (request.amount !== amount) {
      setBidError("Please retry the same bid amount first.");
      return;
    }

    setBidLoading(true);
    setBidError("");
    setBidSuccess("");

    const socket = connectSocket();

    socket.timeout(10000).emit(
      "auction:bid",
      {
        auctionId: id,
        amount: request.amount,
        requestId: request.requestId,
      },
      (timeoutError, response) => {
        setBidLoading(false);

        // The server may have accepted the bid even though
        // the acknowledgement was lost. Keep the same UUID.
        if (timeoutError) {
          setBidError(
            "No acknowledgement received. Retry the same bid to safely check its status.",
          );
          return;
        }

        // A server response confirms that this request failed.
        if (!response?.success) {
          setPendingBidRequest(null);
          setBidError(response?.message || "Unable to place bid.");
          return;
        }

        setPendingBidRequest(null);

        const bidEvent = response.data;

        if (bidEvent) {
          setCurrentPrice(bidEvent.currentPrice);
          setTotalBids(bidEvent.totalBids);

          const bid = bidEvent.bid;

          // The service returns bidder ID as an ObjectId string.
          // Add the current user's name for the history display.
          const normalizedBid = {
            ...bid,
            bidder:
              typeof bid.bidder === "object"
                ? bid.bidder
                : {
                    _id: bid.bidder,
                    name: user?.name || "You",
                  },
          };

          setBidHistory((previous) => [
            normalizedBid,
            ...previous.filter((item) => item._id !== bid._id),
          ]);
        }

        setBidAmount("");
        setBidError("");

        setBidSuccess(
          bidEvent?.isDuplicate
            ? "Your previous bid was already accepted. No duplicate bid was created."
            : "Your bid was placed successfully.",
        );
      },
    );
  };

  if (detailsLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-slate-400">
        Loading auction details...
      </main>
    );
  }

  if (error || !auction) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#080d18] px-5 text-white">
        <Gavel size={48} className="text-slate-600" />
        <h1 className="mt-5 text-2xl font-bold">Auction not found</h1>
        <p className="mt-2 text-slate-400">
          {error || "This auction may no longer be available."}
        </p>
        <Link
          to="/auctions"
          className="mt-6 rounded-xl bg-indigo-500 px-6 py-3 font-semibold hover:bg-indigo-600"
        >
          Browse Auctions
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-10 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <Link
          to="/auctions"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to Auctions
        </Link>

        <div className="grid gap-10 lg:grid-cols-2">
          <section>
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
              {auction.images?.length > 0 ? (
                <img
                  src={auction.images[0]}
                  alt={auction.title}
                  className="h-[420px] w-full object-cover"
                />
              ) : (
                <div className="flex h-[420px] items-center justify-center">
                  <Gavel size={72} className="text-slate-600" />
                </div>
              )}
            </div>

            {auction.images?.length > 1 && (
              <div className="mt-4 grid grid-cols-4 gap-3">
                {auction.images.slice(1).map((image, index) => (
                  <img
                    key={`${image}-${index}`}
                    src={image}
                    alt={`${auction.title} ${index + 2}`}
                    className="h-24 w-full rounded-xl border border-white/10 object-cover"
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-indigo-500/15 px-4 py-2 text-sm capitalize text-indigo-300">
                {auction.category}
              </span>

              <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm capitalize text-slate-300">
                {auction.status}
              </span>

              <span className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs text-slate-300">
                <Radio
                  size={14}
                  className={
                    socketConnected ? "text-emerald-400" : "text-rose-400"
                  }
                />
                {socketConnected ? "Live Connected" : "Connecting..."}
              </span>
            </div>

            <h1 className="mt-6 text-3xl font-bold leading-tight sm:text-4xl">
              {auction.title}
            </h1>

            <div className="mt-8 rounded-2xl border border-white/10 bg-[#111827] p-6">
              <p className="text-sm text-slate-400">Current Price</p>

              <p className="mt-2 text-4xl font-bold text-emerald-400">
                {formatPrice(currentPrice ?? auction.currentPrice)}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-5 border-t border-white/10 pt-5">
                <div>
                  <p className="text-xs text-slate-500">Starting Price</p>
                  <p className="mt-1 font-semibold">
                    {formatPrice(auction.startingPrice)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Bid Increment</p>
                  <p className="mt-1 font-semibold">
                    {formatPrice(auction.bidIncrement)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Total Bids</p>
                  <p className="mt-1 font-semibold">{totalBids}</p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Condition</p>
                  <p className="mt-1 capitalize font-semibold">
                    {auction.condition}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/10 bg-[#111827] p-6">
              <h2 className="text-lg font-semibold">Auction Information</h2>

              <div className="mt-5 space-y-4">
                <div className="flex items-center gap-3 text-sm">
                  <Clock3 size={18} className="text-indigo-400" />
                  <div>
                    <p className="text-slate-500">Starts</p>
                    <p>{formatDate(auction.startTime)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Clock3 size={18} className="text-indigo-400" />
                  <div>
                    <p className="text-slate-500">Ends</p>
                    <p>{formatDate(auction.endTime)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <User size={18} className="text-indigo-400" />
                  <div>
                    <p className="text-slate-500">Seller</p>
                    <p>{auction.seller?.name || "Unknown seller"}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Tag size={18} className="text-indigo-400" />
                  <div>
                    <p className="text-slate-500">Category</p>
                    <p className="capitalize">{auction.category}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Live bidding */}
            <div className="mt-6 rounded-2xl border border-indigo-500/20 bg-[#111827] p-6">
              <div className="flex items-center gap-2">
                <Gavel size={20} className="text-indigo-400" />
                <h2 className="text-lg font-semibold">Place Your Bid</h2>
              </div>

              <p className="mt-3 text-sm text-slate-400">
                Minimum next bid:{" "}
                <span className="font-semibold text-emerald-400">
                  {formatPrice(minimumBid)}
                </span>
              </p>

              {isSeller ? (
                <p className="mt-5 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-300">
                  You are the seller. You cannot bid on your own auction.
                </p>
              ) : !isAuthenticated ? (
                <p className="mt-5 text-sm text-slate-400">
                  Please{" "}
                  <Link to="/login" className="text-indigo-400 hover:underline">
                    login
                  </Link>{" "}
                  to place a bid.
                </p>
              ) : !canBid ? (
                <p className="mt-5 text-sm text-slate-400">
                  This auction is not currently accepting bids.
                </p>
              ) : (
                <form onSubmit={handlePlaceBid} className="mt-5 space-y-4">
                  <input
                    type="number"
                    min={minimumBid}
                    step="1"
                    value={bidAmount}
                    disabled={Boolean(pendingBidRequest)}
                    onChange={(event) => setBidAmount(event.target.value)}
                    placeholder={`Enter at least ${minimumBid}`}
                    className="w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-white outline-none transition focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                    required
                  />

                  <button
                    type="submit"
                    disabled={bidLoading || !socketConnected}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-semibold transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {bidLoading ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Gavel size={18} />
                    )}
                    {bidLoading
                      ? "Placing Bid..."
                      : pendingBidRequest
                        ? "Retry Same Bid"
                        : "Place Bid"}
                  </button>

                  {pendingBidRequest && (
                    <p className="text-xs text-amber-300">
                      Pending bid: {formatPrice(pendingBidRequest.amount)}.
                      Retry using the same request ID to avoid duplicate bids.
                    </p>
                  )}
                </form>
              )}

              {bidError && (
                <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">
                  {bidError}
                </p>
              )}

              {bidSuccess && (
                <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">
                  {bidSuccess}
                </p>
              )}

              {socketError && (
                <p className="mt-3 text-xs text-rose-300">{socketError}</p>
              )}
            </div>
          </section>
        </div>

        {/* Bid history */}
        <section className="mt-10 rounded-2xl border border-white/10 bg-[#111827] p-7">
          <div className="flex items-center gap-3">
            <History size={22} className="text-indigo-400" />
            <h2 className="text-xl font-semibold">Bid History</h2>
          </div>

          {historyLoading ? (
            <div className="mt-8 flex items-center justify-center gap-2 text-slate-400">
              <Loader2 size={18} className="animate-spin" />
              Loading bid history...
            </div>
          ) : bidHistory.length === 0 ? (
            <p className="mt-6 text-sm text-slate-400">
              No bids have been placed on this auction yet.
            </p>
          ) : (
            <div className="mt-6 space-y-3">
              {bidHistory.map((bid) => (
                <div
                  key={bid._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/5 bg-[#080d18] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-full bg-indigo-500/10 p-3">
                      <User size={18} className="text-indigo-400" />
                    </div>

                    <div>
                      <p className="font-semibold">
                        {bid.bidder?.name || "Unknown bidder"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(bid.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 font-bold text-emerald-400">
                    <TrendingUp size={17} />
                    {formatPrice(bid.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="mt-10 rounded-2xl border border-white/10 bg-[#111827] p-7">
          <h2 className="text-xl font-semibold">Description</h2>
          <p className="mt-4 whitespace-pre-line leading-8 text-slate-400">
            {auction.description}
          </p>
        </section>
      </div>
    </main>
  );
}

export default AuctionDetails;
