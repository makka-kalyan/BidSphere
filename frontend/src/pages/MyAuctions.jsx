import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Gavel,
  Plus,
  RefreshCw,
  Eye,
  Pencil,
  Ban,
  Loader2,
  AlertTriangle,
  X,
} from "lucide-react";

import { fetchMyAuctions } from "../features/auctions/auctionSlice.js";
import AuctionCard from "../components/auctions/AuctionCard.jsx";
import auctionService from "../services/auctionService.js";

const filters = [
  { label: "All", value: "all" },
  { label: "Live", value: "live" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Ended", value: "ended" },
  { label: "Cancelled", value: "cancelled" },
];

function MyAuctions() {
  const dispatch = useDispatch();

  const { user } = useSelector((state) => state.auth);
  const canSubmitInventory = ["seller", "admin"].includes(user?.role);

  const {
    myAuctions,
    myAuctionsLoading,
    myAuctionsError,
    myAuctionsPagination,
  } = useSelector((state) => state.auctions);

  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteSuccess, setDeleteSuccess] = useState("");

  useEffect(() => {
    const params = { page, limit: 12 };

    if (status !== "all") {
      params.status = status;
    }

    dispatch(fetchMyAuctions(params));
  }, [dispatch, status, page]);

  const handleFilterChange = (value) => {
    setStatus(value);
    setPage(1);
    setDeleteSuccess("");
  };

  const handleRefresh = () => {
    const params = { page, limit: 12 };

    if (status !== "all") {
      params.status = status;
    }

    dispatch(fetchMyAuctions(params));
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(price || 0);

  const formatDate = (date) =>
    date
      ? new Date(date).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "Not available";

  const openDeleteModal = (auction) => {
    setDeleteError("");
    setDeleteSuccess("");
    setDeleteTarget(auction);
  };

  const closeDeleteModal = () => {
    if (deletingId) return;

    setDeleteTarget(null);
    setDeleteError("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingId) return;

    const auctionId = deleteTarget._id;

    try {
      setDeletingId(auctionId);
      setDeleteError("");

      await auctionService.deleteAuction(auctionId);

      setDeleteTarget(null);
      setDeleteSuccess("Auction cancelled successfully. Record preserved.");

      const params = { page, limit: 12 };

      if (status !== "all") {
        params.status = status;
      }

      dispatch(fetchMyAuctions(params));
    } catch (err) {
      setDeleteError(
        err.response?.data?.message || "Unable to cancel this auction.",
      );
    } finally {
      setDeletingId("");
    }
  };

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-12 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
              <Gavel size={16} />
              Seller Dashboard
            </div>

            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
              My Auctions
            </h1>

            <p className="mt-3 text-slate-400">
              Manage your listings, track auction performance and monitor
              current prices.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={myAuctionsLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-3 font-medium text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={myAuctionsLoading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            {canSubmitInventory && (
              <Link
                to="/seller/inventory"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-semibold transition hover:bg-indigo-600"
              >
                <Plus size={18} />
                Submit Inventory
              </Link>
            )}
          </div>
        </div>

        {deleteSuccess && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300"
          >
            {deleteSuccess}
          </div>
        )}

        <div className="mb-8 flex flex-wrap gap-2">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => handleFilterChange(filter.value)}
              className={`rounded-full px-5 py-2.5 text-sm font-medium transition ${
                status === filter.value
                  ? "bg-indigo-500 text-white"
                  : "border border-white/10 bg-white/[0.03] text-slate-400 hover:border-indigo-400/40 hover:text-white"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {myAuctionsLoading ? (
          <div className="py-24 text-center text-slate-400">
            Loading your auctions...
          </div>
        ) : myAuctionsError ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-300">
            {myAuctionsError}
            <button
              type="button"
              onClick={handleRefresh}
              className="ml-3 underline"
            >
              Try again
            </button>
          </div>
        ) : myAuctions.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-20 text-center">
            <Gavel size={44} className="mx-auto text-slate-600" />

            <h2 className="mt-5 text-xl font-semibold">No auctions found</h2>

            <p className="mt-2 text-sm text-slate-400">
              You haven't created any auctions in this category yet.
            </p>

            {canSubmitInventory && (
              <Link
                to="/seller/inventory"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-6 py-3 font-semibold transition hover:bg-indigo-600"
              >
                <Plus size={18} />
                Submit Product Inventory
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                {status === "all"
                  ? "All Your Auctions"
                  : `${status.charAt(0).toUpperCase()}${status.slice(1)} Auctions`}
              </h2>

              <span className="text-sm text-slate-500">
                {myAuctionsPagination?.totalAuctions ?? myAuctions.length}{" "}
                results
              </span>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {myAuctions.map((auction) => {
                const canManage =
                  auction.status === "scheduled" &&
                  (auction.totalBids || 0) === 0;

                return (
                  <div
                    key={auction._id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]"
                  >
                    <AuctionCard auction={auction} />

                    <div className="space-y-3 border-t border-white/10 p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">Type</span>
                        {auction.simulated || auction.autoGenerated ? (
                          <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-0.5 font-semibold text-amber-300">
                            DEMO AUCTION
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-0.5 font-semibold text-emerald-300">
                            Genuine Auction
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">Total bids</span>
                        <span className="font-semibold text-white">
                          {auction.totalBids || 0}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">Current price</span>
                        <span className="font-semibold text-emerald-400">
                          {formatPrice(auction.currentPrice)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">Ends on</span>
                        <span className="text-slate-300">
                          {formatDate(auction.endTime)}
                        </span>
                      </div>

                      <Link
                        to={`/auctions/${auction._id}`}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
                      >
                        <Eye size={16} />
                        View Details
                      </Link>

                      {canManage ? (
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            to={`/auctions/${auction._id}/edit`}
                            className="flex items-center justify-center gap-2 rounded-lg bg-indigo-500/10 py-2.5 text-sm font-medium text-indigo-300 transition hover:bg-indigo-500/20"
                          >
                            <Pencil size={15} />
                            Edit
                          </Link>

                          <button
                            type="button"
                            onClick={() => openDeleteModal(auction)}
                            className="flex items-center justify-center gap-2 rounded-lg bg-red-500/10 py-2.5 text-sm font-medium text-red-300 transition hover:bg-red-500/20"
                          >
                            <Ban size={15} />
                            Cancel Auction
                          </button>
                        </div>
                      ) : auction.status === "cancelled" ? (
                        <p className="rounded-lg bg-red-500/10 px-3 py-2.5 text-center text-xs text-red-300">
                          Auction Cancelled
                        </p>
                      ) : (
                        <p className="rounded-lg bg-white/[0.03] px-3 py-2.5 text-center text-xs text-slate-500">
                          Editing and cancellation unavailable for this auction.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {myAuctionsPagination?.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className="rounded-lg border border-white/10 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>

                <span className="text-sm text-slate-400">
                  Page {page} of {myAuctionsPagination.totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= myAuctionsPagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className="rounded-lg border border-white/10 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 py-8 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDeleteModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                <AlertTriangle size={25} />
              </div>

              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={Boolean(deletingId)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
                aria-label="Close confirmation"
              >
                <X size={20} />
              </button>
            </div>

            <h2
              id="delete-dialog-title"
              className="mt-5 text-xl font-semibold text-white"
            >
              Cancel this auction?
            </h2>

            <p className="mt-3 text-sm leading-6 text-slate-400">
              Are you sure you want to cancel{" "}
              <span className="font-semibold text-white">
                {deleteTarget.title}
              </span>
              ? The auction will be removed from active listings, but its record
              and history will be preserved.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={Boolean(deletingId)}
                className="rounded-xl border border-white/10 px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
              >
                Keep Auction
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(deletingId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingId ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    Cancelling...
                  </>
                ) : (
                  <>
                    <Ban size={17} />
                    Confirm Cancellation
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default MyAuctions;
