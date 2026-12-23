import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Gavel,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";

import auctionService from "../services/auctionService.js";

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
  bidIncrement: "100",
  condition: "new",
  startTime: "",
  endTime: "",
};

const toLocalDateTime = (date) => {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "";

  const localDate = new Date(
    parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60000,
  );

  return localDate.toISOString().slice(0, 16);
};

function EditAuction() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [form, setForm] = useState(initialForm);
  const [images, setImages] = useState([""]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    let active = true;

    const loadAuction = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await auctionService.getAuctionById(id);
        const auction = response.data.auction;

        if (!active) return;

        if (auction.status !== "scheduled" || (auction.totalBids || 0) > 0) {
          setError("Only scheduled auctions with zero bids can be edited.");
          return;
        }

        setForm({
          title: auction.title || "",
          description: auction.description || "",
          category: auction.category || "electronics",
          startingPrice: String(auction.startingPrice ?? ""),
          bidIncrement: String(auction.bidIncrement ?? 100),
          condition: auction.condition || "used",
          startTime: toLocalDateTime(auction.startTime),
          endTime: toLocalDateTime(auction.endTime),
        });

        setImages(
          Array.isArray(auction.images) && auction.images.length > 0
            ? auction.images
            : [""],
        );
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message || "Unable to load this auction.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadAuction();

    return () => {
      active = false;
    };
  }, [id]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleImageChange = (index, value) => {
    setImages((previous) =>
      previous.map((image, imageIndex) =>
        imageIndex === index ? value : image,
      ),
    );
  };

  const addImageField = () => {
    if (images.length >= 10) {
      setValidationError("You can add a maximum of 10 images.");
      return;
    }

    setValidationError("");
    setImages((previous) => [...previous, ""]);
  };

  const removeImageField = (index) => {
    setImages((previous) => previous.filter((_, i) => i !== index));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setValidationError("");
    setError("");

    const startingPrice = Number(form.startingPrice);
    const bidIncrement = Number(form.bidIncrement);

    const startDate = new Date(form.startTime);
    const endDate = new Date(form.endTime);

    if (!Number.isFinite(startingPrice) || startingPrice < 1) {
      setValidationError("Starting price must be at least INR 1.");
      return;
    }

    if (!Number.isFinite(bidIncrement) || bidIncrement < 1) {
      setValidationError("Bid increment must be at least INR 1.");
      return;
    }

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      setValidationError("End date must be later than start date.");
      return;
    }

    if (startDate < new Date()) {
      setValidationError("Auction start time cannot be in the past.");
      return;
    }

    const validImages = images.map((image) => image.trim()).filter(Boolean);

    const invalidImage = validImages.some((image) => {
      try {
        const url = new URL(image);
        return !["http:", "https:"].includes(url.protocol);
      } catch {
        return true;
      }
    });

    if (invalidImage) {
      setValidationError("Please enter valid HTTP or HTTPS image URLs.");
      return;
    }

    const auctionData = {
      ...form,
      startingPrice,
      bidIncrement,
      images: validImages,
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
    };

    try {
      setSaving(true);

      await auctionService.updateAuction(id, auctionData);

      navigate("/my-auctions", {
        replace: true,
        state: { message: "Auction updated successfully." },
      });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update this auction.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "mt-2 w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-white outline-none transition placeholder:text-slate-600 focus:border-indigo-400";

  const labelClass = "text-sm font-medium text-slate-300";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-white">
        <div className="text-center">
          <Loader2 size={35} className="mx-auto animate-spin text-indigo-400" />
          <p className="mt-4 text-slate-400">Loading auction details...</p>
        </div>
      </main>
    );
  }

  if (error && !form.title) {
    return (
      <main className="min-h-screen bg-[#080d18] px-5 py-16 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-red-500/20 bg-red-500/10 p-8 text-center">
          <p className="text-red-300">{error}</p>
          <Link
            to="/my-auctions"
            className="mt-6 inline-flex rounded-xl bg-indigo-500 px-5 py-3 font-semibold"
          >
            Back to My Auctions
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-10 text-white sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link
          to="/my-auctions"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to My Auctions
        </Link>

        <div className="mb-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            <Gavel size={16} />
            Seller Workspace
          </div>

          <h1 className="text-4xl font-bold tracking-tight">Edit Auction</h1>

          <p className="mt-3 text-slate-400">
            Update your scheduled auction details.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-8 rounded-2xl border border-white/10 bg-[#111827] p-6 sm:p-9"
        >
          <section>
            <h2 className="text-xl font-semibold">Product Information</h2>

            <div className="mt-6 space-y-5">
              <div>
                <label className={labelClass} htmlFor="title">
                  Product Title *
                </label>
                <input
                  id="title"
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  minLength={5}
                  maxLength={100}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="description">
                  Description *
                </label>
                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  minLength={20}
                  maxLength={3000}
                  rows={5}
                  required
                  className={inputClass}
                />
                <p className="mt-1 text-right text-xs text-slate-500">
                  {form.description.length}/3000 characters
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="category">
                    Category *
                  </label>
                  <select
                    id="category"
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    className={inputClass}
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category.charAt(0).toUpperCase() + category.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass} htmlFor="condition">
                    Product Condition *
                  </label>
                  <select
                    id="condition"
                    name="condition"
                    value={form.condition}
                    onChange={handleChange}
                    className={inputClass}
                  >
                    {conditions.map((condition) => (
                      <option key={condition} value={condition}>
                        {condition.charAt(0).toUpperCase() + condition.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          <div className="border-t border-white/10" />

          <section>
            <h2 className="text-xl font-semibold">Pricing Details</h2>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="startingPrice">
                  Starting Price (INR) *
                </label>
                <input
                  id="startingPrice"
                  name="startingPrice"
                  type="number"
                  min="1"
                  step="0.01"
                  value={form.startingPrice}
                  onChange={handleChange}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="bidIncrement">
                  Minimum Bid Increment (INR) *
                </label>
                <input
                  id="bidIncrement"
                  name="bidIncrement"
                  type="number"
                  min="1"
                  step="0.01"
                  value={form.bidIncrement}
                  onChange={handleChange}
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Your existing reserve price will remain unchanged.
            </p>
          </section>

          <div className="border-t border-white/10" />

          <section>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Product Images</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add public image URLs (maximum 10).
                </p>
              </div>
              <ImagePlus size={25} className="text-indigo-400" />
            </div>

            <div className="mt-5 space-y-3">
              {images.map((image, index) => (
                <div key={index} className="flex items-center gap-3">
                  <input
                    type="url"
                    value={image}
                    onChange={(event) =>
                      handleImageChange(index, event.target.value)
                    }
                    placeholder="https://example.com/product-image.jpg"
                    className={inputClass + " mt-0"}
                  />

                  {images.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeImageField(index)}
                      className="rounded-xl border border-red-400/20 p-3 text-red-400 transition hover:bg-red-400/10"
                      aria-label={`Remove image ${index + 1}`}
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addImageField}
              className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-300 hover:text-indigo-200"
            >
              <Plus size={17} />
              Add another image
            </button>
          </section>

          <div className="border-t border-white/10" />

          <section>
            <h2 className="text-xl font-semibold">Auction Schedule</h2>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="startTime">
                  Start Date and Time *
                </label>
                <input
                  id="startTime"
                  name="startTime"
                  type="datetime-local"
                  value={form.startTime}
                  onChange={handleChange}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="endTime">
                  End Date and Time *
                </label>
                <input
                  id="endTime"
                  name="endTime"
                  type="datetime-local"
                  value={form.endTime}
                  onChange={handleChange}
                  required
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {(validationError || error) && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
            >
              {validationError || error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-6 sm:flex-row sm:justify-end">
            <Link
              to="/my-auctions"
              className="rounded-xl border border-white/10 px-6 py-3 text-center font-medium text-slate-300 transition hover:bg-white/5"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-7 py-3 font-semibold transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Gavel size={18} />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default EditAuction;
