import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Gavel,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";

import { createAuction } from "../features/auctions/auctionSlice.js";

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
  bidIncrement: "100",
  condition: "new",
  startTime: "",
  endTime: "",
};

function CreateAuction() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { createLoading, createError } = useSelector((state) => state.auctions);

  const [form, setForm] = useState(initialForm);
  const [images, setImages] = useState([""]);
  const [validationError, setValidationError] = useState("");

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

    const startingPrice = Number(form.startingPrice);
    const reservePrice = form.reservePrice ? Number(form.reservePrice) : null;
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
      reservePrice !== null &&
      (!Number.isFinite(reservePrice) || reservePrice < startingPrice)
    ) {
      setValidationError(
        "Reserve price must be greater than or equal to starting price.",
      );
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
      reservePrice,
      bidIncrement,
      images: validImages,
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
    };

    try {
      const result = await dispatch(createAuction(auctionData)).unwrap();
      const auctionId = result.data.auction._id;

      navigate(`/auctions/${auctionId}`);
    } catch {
      // Redux stores the API error in createError.
    }
  };

  const inputClass =
    "mt-2 w-full rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-white outline-none transition placeholder:text-slate-600 focus:border-indigo-400";

  const labelClass = "text-sm font-medium text-slate-300";

  return (
    <main className="min-h-screen bg-[#080d18] px-5 py-10 text-white sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link
          to="/auctions"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to Auctions
        </Link>

        <div className="mb-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-300">
            <Gavel size={16} />
            Seller Workspace
          </div>

          <h1 className="text-4xl font-bold tracking-tight">
            Create an Auction
          </h1>

          <p className="mt-3 text-slate-400">
            List your product and let buyers compete with live bids.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-8 rounded-2xl border border-white/10 bg-[#111827] p-6 sm:p-9"
        >
          <section>
            <h2 className="text-xl font-semibold">Product Information</h2>
            <p className="mt-1 text-sm text-slate-500">
              Provide accurate details about your product.
            </p>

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
                  placeholder="e.g. Sony WH-1000XM5 Headphones"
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
                  placeholder="Describe your product, features and condition..."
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
            <p className="mt-1 text-sm text-slate-500">
              Configure the starting price and bidding rules.
            </p>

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
                  placeholder="5000"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="reservePrice">
                  Reserve Price (INR)
                </label>
                <input
                  id="reservePrice"
                  name="reservePrice"
                  type="number"
                  min="1"
                  step="0.01"
                  value={form.reservePrice}
                  onChange={handleChange}
                  placeholder="Optional"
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
            <p className="mt-1 text-sm text-slate-500">
              Choose when your auction begins and ends.
            </p>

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

          {(validationError || createError) && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
            >
              {validationError || createError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-6 sm:flex-row sm:justify-end">
            <Link
              to="/auctions"
              className="rounded-xl border border-white/10 px-6 py-3 text-center font-medium text-slate-300 transition hover:bg-white/5"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={createLoading}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-7 py-3 font-semibold text-white transition hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {createLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Gavel size={18} />
                  Publish Auction
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default CreateAuction;
