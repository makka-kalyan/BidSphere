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

const validateCreateAuction = (req, res, next) => {
  const {
    title,
    description,
    category,
    images,
    startingPrice,
    reservePrice,
    bidIncrement,
    condition,
    startTime,
    endTime,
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
    errors.push("Please provide a valid auction category.");
  }

  if (images !== undefined) {
    if (
      !Array.isArray(images) ||
      images.length > 10 ||
      !images.every(
        (image) => typeof image === "string" && /^https?:\/\/.+/i.test(image),
      )
    ) {
      errors.push("Provide up to 10 valid image URLs.");
    }
  }

  if (
    typeof startingPrice !== "number" ||
    !Number.isFinite(startingPrice) ||
    startingPrice < 1
  ) {
    errors.push("Starting price must be a valid number greater than zero.");
  }

  if (
    reservePrice !== undefined &&
    (typeof reservePrice !== "number" ||
      !Number.isFinite(reservePrice) ||
      reservePrice < startingPrice)
  ) {
    errors.push("Reserve price must be at least the starting price.");
  }

  if (
    bidIncrement !== undefined &&
    (typeof bidIncrement !== "number" ||
      !Number.isFinite(bidIncrement) ||
      bidIncrement < 1)
  ) {
    errors.push("Bid increment must be a valid number greater than zero.");
  }

  if (condition !== undefined && !ALLOWED_CONDITIONS.includes(condition)) {
    errors.push("Please provide a valid product condition.");
  }

  const parsedStartTime = new Date(startTime);
  const parsedEndTime = new Date(endTime);

  if (
    typeof startTime !== "string" ||
    !startTime.trim() ||
    Number.isNaN(parsedStartTime.getTime())
  ) {
    errors.push("Please provide a valid auction start time.");
  }

  if (
    typeof endTime !== "string" ||
    !endTime.trim() ||
    Number.isNaN(parsedEndTime.getTime())
  ) {
    errors.push("Please provide a valid auction end time.");
  }

  if (
    !Number.isNaN(parsedStartTime.getTime()) &&
    !Number.isNaN(parsedEndTime.getTime()) &&
    parsedEndTime <= parsedStartTime
  ) {
    errors.push("Auction end time must be after start time.");
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: "Auction validation failed.",
      errors,
    });
  }

  next();
};

export { validateCreateAuction };
