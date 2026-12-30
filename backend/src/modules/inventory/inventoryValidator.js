import { validateImageFile } from "../../utils/imageValidator.js";

const ALLOWED_CATEGORIES = [
  "electronics",
  "vehicles",
  "fashion",
  "collectibles",
  "art",
  "home",
  "sports",
  "other",
];

const ALLOWED_CONDITIONS = ["new", "like-new", "good", "fair", "used"];

const validateInventorySubmission = (req, res, next) => {
  const {
    title,
    description,
    category,
    startingPrice,
    reservePrice,
    bidIncrement,
    condition,
    auctionDurationHours,
    ownershipConfirmed,
    autoAuctionEnabled,
  } = req.body;

  const errors = [];

  if (
    typeof title !== "string" ||
    title.trim().length < 5 ||
    title.trim().length > 100
  ) {
    errors.push("Title must contain between 5 and 100 characters.");
  }

  if (
    typeof description !== "string" ||
    description.trim().length < 20 ||
    description.trim().length > 3000
  ) {
    errors.push("Description must contain between 20 and 3000 characters.");
  }

  if (!ALLOWED_CATEGORIES.includes(category)) {
    errors.push("Please provide a valid inventory category.");
  }

  if (
    typeof startingPrice !== "string" ||
    !Number.isFinite(Number(startingPrice)) ||
    Number(startingPrice) < 1
  ) {
    errors.push("Starting price must be greater than zero.");
  }

  if (
    reservePrice !== undefined &&
    reservePrice !== "" &&
    (!Number.isFinite(Number(reservePrice)) ||
      Number(reservePrice) < Number(startingPrice))
  ) {
    errors.push("Reserve price must be at least the starting price.");
  }

  if (
    bidIncrement !== undefined &&
    bidIncrement !== "" &&
    (!Number.isFinite(Number(bidIncrement)) || Number(bidIncrement) < 1)
  ) {
    errors.push("Bid increment must be greater than zero.");
  }

  if (!ALLOWED_CONDITIONS.includes(condition)) {
    errors.push("Please provide a valid product condition.");
  }

  if (
    typeof auctionDurationHours !== "string" ||
    !Number.isInteger(Number(auctionDurationHours)) ||
    Number(auctionDurationHours) < 1 ||
    Number(auctionDurationHours) > 168
  ) {
    errors.push("Auction duration must be between 1 and 168 hours.");
  }

  if (ownershipConfirmed !== "true") {
    errors.push("You must confirm ownership of this item.");
  }

  if (!["true", "false"].includes(autoAuctionEnabled)) {
    errors.push("Please provide a valid automatic auction consent value.");
  }

  if (!Array.isArray(req.files) || req.files.length < 1) {
    errors.push("At least one product image is required.");
  } else {
    if (req.files.length > 10) {
      errors.push("Maximum 10 product images are allowed.");
    }

    for (const file of req.files) {
      const result = validateImageFile(file);

      if (!result.valid) {
        errors.push(result.message);
      }
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Inventory validation failed.",
      errors,
    });
  }

  next();
};

export { validateInventorySubmission };
