import { useEffect, useState } from "react";
import {
  Package,
  Upload,
  RefreshCw,
  CheckCircle,
  Clock,
  XCircle,
  Gavel,
  Loader2,
  ImagePlus,
} from "lucide-react";
import inventoryService from "../services/inventoryService.js";

const categories = [
  "electronics",
  "vehicles",
  "fashion",
  "collectibles",
  "art",
  "home",
  "sports",
  "other",
];

const conditions = ["new", "like-new", "good", "fair", "used"];

const initialForm = {
  title: "",
  description: "",
  category: "electronics",
  startingPrice: "",
  reservePrice: "",
  bidIncrement: "",
  condition: "new",
  auctionDurationHours: "24",
  ownershipConfirmed: false,
  autoAuctionEnabled: false,
};

const statusStyles = {
  pending_approval: "border-amber-400/20 bg-amber-400/10 text-amber-300",
  approved: "border-blue-400/20 bg-blue-400/10 text-blue-300",
  scheduled: "border-indigo-400/20 bg-indigo-400/10 text-indigo-300",
  auctioned: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  rejected: "border-red-400/20 bg-red-400/10 text-red-300",
  withdrawn: "border-slate-400/20 bg-slate-400/10 text-slate-300",
};

function SellerInventory() {
  const [form, setForm] = useState(initialForm);
  const [images, setImages] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [imagePreviews, setImagePreviews] = useState([]);

  const loadInventory = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await inventoryService.getMyInventory();
      setInventory(response.inventory || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    inventoryService
      .getMyInventory()
      .then((response) => {
        if (active) {
          setInventory(response.inventory || []);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.message || "Unable to load your inventory.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleImageChange = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);

    setError("");

    if (selectedFiles.length > 10) {
      setError("You can upload a maximum of 10 images.");
      setImages([]);
      setImagePreviews([]);
      event.target.value = "";
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    const invalidFile = selectedFiles.find(
      (file) =>
        !allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024,
    );

    if (invalidFile) {
      setError("Only JPG, PNG and WebP images up to 5 MB are allowed.");
      setImages([]);
      setImagePreviews([]);
      event.target.value = "";
      return;
    }

    try {
      const previews = await Promise.all(
        selectedFiles.map(
          (file) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();

              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error("Image preview failed."));

              reader.readAsDataURL(file);
            }),
        ),
      );

      setImages(selectedFiles);
      setImagePreviews(previews);
    } catch {
      setError("Unable to generate image previews. Please try again.");
      setImages([]);
      setImagePreviews([]);
      event.target.value = "";
    }
  };

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (images.length < 1 || images.length > 10) {
      setError("Please select between 1 and 10 product images.");
      return;
    }

    if (!form.ownershipConfirmed) {
      setError("Please confirm that you own this product.");
      return;
    }

    const startingPrice = Number(form.startingPrice);
    const reservePrice = Number(form.reservePrice);
    const bidIncrement = Number(form.bidIncrement);

    if (
      !Number.isInteger(startingPrice) ||
      !Number.isInteger(reservePrice) ||
      !Number.isInteger(bidIncrement) ||
      startingPrice < 1 ||
      reservePrice < startingPrice ||
      bidIncrement < 1
    ) {
      setError(
        "Enter valid whole-number INR amounts. Reserve price must be at least the starting price.",
      );
      return;
    }

    const formData = new FormData();

    formData.append("title", form.title.trim());
    formData.append("description", form.description.trim());
    formData.append("category", form.category);
    formData.append("startingPrice", form.startingPrice);
    formData.append("reservePrice", form.reservePrice);
    formData.append("bidIncrement", form.bidIncrement);
    formData.append("condition", form.condition);
    formData.append("auctionDurationHours", form.auctionDurationHours);
    formData.append("ownershipConfirmed", String(form.ownershipConfirmed));
    formData.append("autoAuctionEnabled", String(form.autoAuctionEnabled));

    images.forEach((image) => {
      formData.append("images", image);
    });

    setSubmitting(true);

    try {
      const response = await inventoryService.submitInventory(formData);

      setSuccess(response.message || "Inventory submitted for admin approval.");

      setForm(initialForm);
      setImages([]);
      setImagePreviews([]);

      await loadInventory();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to submit your inventory.",
      );
    } finally {
      setSubmitting(false);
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
      <div className="mx-auto max-w-6xl">
        <div className="mb-10">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500/15 p-3 text-indigo-400">
              <Package size={25} />
            </div>

            <div>
              <h1 className="text-3xl font-bold">Seller Inventory</h1>
              <p className="mt-1 text-sm text-slate-400">
                Submit your products for admin review and auction creation.
              </p>
            </div>
          </div>
        </div>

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

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <h2 className="mb-6 text-xl font-semibold">Submit New Product</h2>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Product Title
                </label>
                <input
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  minLength={5}
                  maxLength={100}
                  required
                  placeholder="Enter product name"
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Category
                </label>
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 capitalize outline-none focus:border-indigo-400"
                >
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-slate-300">
                Product Description
              </label>
              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                minLength={20}
                maxLength={3000}
                rows={5}
                required
                placeholder="Describe your product, features and condition..."
                className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-4">
              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Starting Price (₹)
                </label>
                <input
                  type="number"
                  name="startingPrice"
                  value={form.startingPrice}
                  onChange={handleChange}
                  min="1"
                  step="1"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Reserve Price (₹)
                </label>
                <input
                  type="number"
                  name="reservePrice"
                  value={form.reservePrice}
                  onChange={handleChange}
                  min="1"
                  step="1"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Bid Increment (₹)
                </label>
                <input
                  type="number"
                  name="bidIncrement"
                  value={form.bidIncrement}
                  onChange={handleChange}
                  min="1"
                  step="1"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-slate-300">
                  Duration (Hours)
                </label>
                <input
                  type="number"
                  name="auctionDurationHours"
                  value={form.auctionDurationHours}
                  onChange={handleChange}
                  min="1"
                  max="168"
                  step="1"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-slate-300">
                Product Condition
              </label>
              <select
                name="condition"
                value={form.condition}
                onChange={handleChange}
                className="w-full rounded-xl border border-white/10 bg-[#101827] px-4 py-3 capitalize outline-none focus:border-indigo-400"
              >
                {conditions.map((condition) => (
                  <option key={condition} value={condition}>
                    {condition}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-3 block text-sm text-slate-300">
                Product Images (1–10, maximum 5 MB each)
              </label>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#101827] p-8 transition hover:border-indigo-400">
                <ImagePlus size={30} className="mb-3 text-indigo-400" />
                <span className="font-medium">Choose Product Images</span>
                <span className="mt-1 text-xs text-slate-500">
                  JPG, PNG or WebP
                </span>

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>

              {images.length > 0 && (
                <div className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
                  <Upload size={16} />
                  {images.length} image(s) selected
                </div>
              )}

              {images.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                  {images.map((image, index) => (
                    <div
                      key={`${image.name}-${index}`}
                      className="overflow-hidden rounded-xl border border-white/10"
                    >
                      {imagePreviews[index] && (
                        <img
                          src={imagePreviews[index]}
                          alt={`Product preview ${index + 1}`}
                          className="h-28 w-full object-cover"
                        />
                      )}
                      <p className="truncate p-2 text-xs text-slate-400">
                        {image.name}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 rounded-xl border border-white/10 bg-[#101827] p-5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="ownershipConfirmed"
                  checked={form.ownershipConfirmed}
                  onChange={handleChange}
                  className="mt-1 accent-indigo-500"
                />
                <span className="text-sm leading-6 text-slate-300">
                  I confirm that I own this product and have the legal right to
                  submit it for auction.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="autoAuctionEnabled"
                  checked={form.autoAuctionEnabled}
                  onChange={handleChange}
                  className="mt-1 accent-indigo-500"
                />
                <span className="text-sm leading-6 text-slate-300">
                  I consent to automatic auction creation after admin approval.
                  The auction will use the details and duration submitted above.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-6 py-3.5 font-semibold transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? (
                <Loader2 size={19} className="animate-spin" />
              ) : (
                <Upload size={19} />
              )}
              {submitting ? "Submitting..." : "Submit Inventory"}
            </button>
          </form>
        </section>

        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">My Submitted Inventory</h2>
              <p className="mt-1 text-sm text-slate-400">
                Track your product approval and auction status.
              </p>
            </div>

            <button
              onClick={loadInventory}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="flex items-center gap-3 py-10 text-slate-400">
              <Loader2 size={20} className="animate-spin" />
              Loading inventory...
            </div>
          ) : inventory.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Package size={35} className="mx-auto text-slate-500" />
              <p className="mt-3 font-medium">No inventory submitted yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Your submitted products will appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {inventory.map((item) => (
                <article
                  key={item._id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
                >
                  {item.images?.[0]?.url && (
                    <img
                      src={item.images[0].url}
                      alt={item.title}
                      className="h-48 w-full object-cover"
                    />
                  )}

                  <div className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h3 className="text-lg font-semibold">{item.title}</h3>

                      <span
                        className={`rounded-full border px-3 py-1 text-xs capitalize ${
                          statusStyles[item.status] || statusStyles.withdrawn
                        }`}
                      >
                        {item.status?.replaceAll("_", " ")}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                      {item.description}
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-slate-500">Starting Price</p>
                        <p className="mt-1 font-semibold">
                          ₹{Number(item.startingPrice).toLocaleString("en-IN")}
                        </p>
                      </div>

                      <div>
                        <p className="text-slate-500">Condition</p>
                        <p className="mt-1 capitalize">{item.condition}</p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                      <Clock size={14} />
                      Submitted: {formatDate(item.createdAt)}
                    </div>

                    {item.auction && (
                      <a
                        href={`/auctions/${item.auction._id || item.auction}`}
                        className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-300 hover:text-indigo-200"
                      >
                        <Gavel size={16} />
                        View Created Auction
                      </a>
                    )}

                    {item.status === "rejected" && item.rejectionReason && (
                      <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">
                        <div className="mb-1 flex items-center gap-2 font-medium">
                          <XCircle size={15} />
                          Rejection Reason
                        </div>
                        {item.rejectionReason}
                      </div>
                    )}

                    {item.status === "auctioned" && (
                      <p className="mt-3 flex items-center gap-2 text-sm text-emerald-300">
                        <CheckCircle size={16} />
                        Auction created successfully
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default SellerInventory;
