import { useEffect, useState } from "react";
import {
  Package,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  Loader2,
  Gavel,
  User,
  Image as ImageIcon,
} from "lucide-react";

import inventoryService from "../services/inventoryService.js";

function AdminInventory() {
  const [inventory, setInventory] = useState([]);
  const [rejectionReasons, setRejectionReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadPendingInventory = async () => {
    setLoading(true);
    setError("");

    try {
      const result = await inventoryService.getPendingInventory();
      setInventory(result);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load pending inventory.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isActive = true;

    inventoryService
      .getPendingInventory()
      .then((result) => {
        if (isActive) {
          setInventory(result);
        }
      })
      .catch((err) => {
        if (isActive) {
          setError(
            err.response?.data?.message || "Unable to load pending inventory.",
          );
        }
      })
      .finally(() => {
        if (isActive) {
          setLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, []);

  const handleApprove = async (inventoryId) => {
    const confirmed = window.confirm(
      "Approve this inventory and automatically create a genuine auction?",
    );

    if (!confirmed) return;

    setProcessingId(inventoryId);
    setError("");
    setSuccess("");

    try {
      const response = await inventoryService.approveInventory(inventoryId);

      setSuccess(response.message || "Inventory approved and auction created.");

      setInventory((previous) =>
        previous.filter((item) => item._id !== inventoryId),
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to approve this inventory.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (inventoryId) => {
    const reason = (rejectionReasons[inventoryId] || "").trim();

    if (reason.length < 5 || reason.length > 500) {
      setError("Rejection reason must contain between 5 and 500 characters.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to reject this inventory?",
    );

    if (!confirmed) return;

    setProcessingId(inventoryId);
    setError("");
    setSuccess("");

    try {
      const response = await inventoryService.rejectInventory(
        inventoryId,
        reason,
      );

      setSuccess(response.message || "Inventory rejected successfully.");

      setInventory((previous) =>
        previous.filter((item) => item._id !== inventoryId),
      );

      setRejectionReasons((previous) => {
        const updated = { ...previous };
        delete updated[inventoryId];
        return updated;
      });
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to reject this inventory.",
      );
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (date) => {
    if (!date) return "Not available";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <main className="min-h-screen bg-[#080d18] px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500/15 p-3 text-indigo-400">
              <Package size={26} />
            </div>

            <div>
              <h1 className="text-3xl font-bold">Inventory Moderation</h1>
              <p className="mt-1 text-sm text-slate-400">
                Review seller submissions and approve genuine auctions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadPendingInventory}
            disabled={loading || processingId !== null}
            className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4 text-sm text-emerald-300"
          >
            {success}
          </div>
        )}

        <div className="mb-6 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <Clock className="text-amber-400" size={22} />

          <div>
            <p className="font-semibold">
              {inventory.length} Pending Submission(s)
            </p>
            <p className="text-sm text-slate-400">
              Only approved submissions with seller consent can create automatic
              auctions.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-slate-400">
            <Loader2 size={22} className="animate-spin" />
            Loading pending inventory...
          </div>
        ) : inventory.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
            <CheckCircle size={42} className="mx-auto text-emerald-400" />

            <h2 className="mt-4 text-xl font-semibold">No Pending Inventory</h2>

            <p className="mt-2 text-sm text-slate-400">
              All submitted inventory has been reviewed.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {inventory.map((item) => {
              const isProcessing = processingId === item._id;
              const seller =
                item.seller && typeof item.seller === "object"
                  ? item.seller
                  : null;

              return (
                <article
                  key={item._id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
                >
                  {item.images?.length > 0 ? (
                    <div className="grid grid-cols-2 gap-1 bg-[#101827]">
                      {item.images.slice(0, 4).map((image, index) => (
                        <img
                          key={image.publicId || `${item._id}-${index}`}
                          src={image.url}
                          alt={`${item.title} image ${index + 1}`}
                          className="h-44 w-full object-cover"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex h-44 items-center justify-center bg-[#101827] text-slate-500">
                      <ImageIcon size={40} />
                    </div>
                  )}

                  <div className="p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-semibold">{item.title}</h2>

                        <p className="mt-1 text-xs capitalize text-slate-500">
                          {item.category} Â· {item.condition}
                        </p>
                      </div>

                      <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs text-amber-300">
                        Pending Review
                      </span>
                    </div>

                    <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-400">
                      {item.description}
                    </p>

                    <div className="mt-5 rounded-xl border border-white/10 bg-[#101827] p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                        <User size={17} className="text-indigo-400" />
                        Seller Information
                      </div>

                      <p className="text-sm text-white">
                        {seller?.name || "Seller information unavailable"}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {seller?.email || "Email unavailable"}
                      </p>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                      {[
                        ["Starting Price", item.startingPrice],
                        ["Reserve Price", item.reservePrice],
                        ["Bid Increment", item.bidIncrement],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <p className="text-xs text-slate-500">{label}</p>
                          <p className="mt-1 font-semibold">
                            â‚¹{Number(value).toLocaleString("en-IN")}
                          </p>
                        </div>
                      ))}

                      <div>
                        <p className="text-xs text-slate-500">
                          Auction Duration
                        </p>
                        <p className="mt-1 font-semibold">
                          {item.auctionDurationHours} hours
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">Ownership</p>
                        <p className="mt-1 font-semibold text-emerald-300">
                          {item.ownershipConfirmed
                            ? "Confirmed"
                            : "Not confirmed"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Auto Auction Consent
                        </p>
                        <p
                          className={`mt-1 font-semibold ${
                            item.autoAuctionEnabled
                              ? "text-emerald-300"
                              : "text-red-300"
                          }`}
                        >
                          {item.autoAuctionEnabled ? "Granted" : "Not granted"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 text-xs text-slate-500">
                      Submitted: {formatDate(item.createdAt)}
                    </div>

                    <div className="mt-6 border-t border-white/10 pt-5">
                      <label className="mb-2 block text-sm font-medium text-slate-300">
                        Rejection Reason
                      </label>

                      <textarea
                        value={rejectionReasons[item._id] || ""}
                        onChange={(event) =>
                          setRejectionReasons((previous) => ({
                            ...previous,
                            [item._id]: event.target.value,
                          }))
                        }
                        maxLength={500}
                        rows={3}
                        disabled={isProcessing || processingId !== null}
                        placeholder="Enter a reason if rejecting this product..."
                        className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 text-sm outline-none focus:border-red-400 disabled:opacity-50"
                      />

                      <p className="mt-1 text-right text-xs text-slate-500">
                        {(rejectionReasons[item._id] || "").length}/500
                      </p>

                      <div className="mt-4 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => handleApprove(item._id)}
                          disabled={
                            processingId !== null ||
                            !item.autoAuctionEnabled ||
                            !item.ownershipConfirmed
                          }
                          title={
                            !item.autoAuctionEnabled
                              ? "Seller has not granted automatic auction consent."
                              : !item.ownershipConfirmed
                                ? "Ownership confirmation is missing."
                                : "Approve and create auction"
                          }
                          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isProcessing ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <Gavel size={17} />
                          )}
                          Approve & Create Auction
                        </button>

                        <button
                          type="button"
                          onClick={() => handleReject(item._id)}
                          disabled={processingId !== null}
                          className="flex items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <XCircle size={17} />
                          Reject
                        </button>
                      </div>

                      {!item.autoAuctionEnabled && (
                        <p className="mt-3 text-xs text-amber-300">
                          Seller has not consented to automatic auction
                          creation. Approval is disabled.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

export default AdminInventory;
