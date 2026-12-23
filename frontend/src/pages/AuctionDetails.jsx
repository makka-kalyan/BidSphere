import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ArrowLeft, Clock3, Gavel, Tag, User } from "lucide-react";

import {
  fetchAuctionById,
  clearSelectedAuction,
} from "../features/auctions/auctionSlice.js";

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

  useEffect(() => {
    dispatch(fetchAuctionById(id));

    return () => {
      dispatch(clearSelectedAuction());
    };
  }, [dispatch, id]);

  if (detailsLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-slate-400">
        Loading auction details...
      </main>
    );
  }

  if (error || !selectedAuction) {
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

  const auction = selectedAuction;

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
            </div>

            <h1 className="mt-6 text-3xl font-bold leading-tight sm:text-4xl">
              {auction.title}
            </h1>

            <div className="mt-8 rounded-2xl border border-white/10 bg-[#111827] p-6">
              <p className="text-sm text-slate-400">Current Price</p>

              <p className="mt-2 text-4xl font-bold text-emerald-400">
                {formatPrice(auction.currentPrice)}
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
                  <p className="mt-1 font-semibold">{auction.totalBids || 0}</p>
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
          </section>
        </div>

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
