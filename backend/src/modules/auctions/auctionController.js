import mongoose from "mongoose";
import Auction from "../../models/Auction.js";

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

const ALLOWED_STATUSES = ["scheduled", "live", "ended", "cancelled"];
const ALLOWED_CONDITIONS = ["new", "like-new", "good", "fair", "used"];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const EDITABLE_FIELDS = [
  "title",
  "description",
  "category",
  "images",
  "startingPrice",
  "reservePrice",
  "bidIncrement",
  "condition",
  "startTime",
  "endTime",
];

// Create Auction
const createAuction = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      images = [],
      startingPrice,
      reservePrice,
      bidIncrement = 10,
      condition = "used",
      startTime,
      endTime,
    } = req.body;

    const start = new Date(startTime);
    const end = new Date(endTime);

    const auction = await Auction.create({
      title: title.trim(),
      description: description.trim(),
      category,
      images,
      startingPrice,
      currentPrice: startingPrice,
      reservePrice,
      bidIncrement,
      condition,
      currency: "INR",
      seller: req.user._id,
      startTime: start,
      endTime: end,
      status: start > new Date() ? "scheduled" : "live",
    });

    return res.status(201).json({
      success: true,
      message: "Auction created successfully.",
      data: { auction },
    });
  } catch (error) {
    next(error);
  }
};

// Get All Auctions
const getAllAuctions = async (req, res, next) => {
  try {
    const {
      page = "1",
      limit = "12",
      category,
      status,
      search,
      sort = "newest",
    } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 50.",
      });
    }

    if (category && !ALLOWED_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction category.",
      });
    }

    if (status && !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction status.",
      });
    }

    const filter = {};

    if (category) filter.category = category;
    if (status) filter.status = status;

    if (search) {
      if (typeof search !== "string" || search.trim().length > 100) {
        return res.status(400).json({
          success: false,
          message: "Search must be 100 characters or fewer.",
        });
      }

      filter.title = {
        $regex: escapeRegex(search.trim()),
        $options: "i",
      };
    }

    const sortOptions = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      endingSoon: { endTime: 1 },
      priceLow: { currentPrice: 1 },
      priceHigh: { currentPrice: -1 },
    };

    if (!sortOptions[sort]) {
      return res.status(400).json({
        success: false,
        message: "Invalid sorting option.",
      });
    }

    const skip = (currentPage - 1) * pageSize;

    const [auctions, totalAuctions] = await Promise.all([
      Auction.find(filter)
        .select("-reservePrice -__v")
        .populate("seller", "name")
        .sort(sortOptions[sort])
        .skip(skip)
        .limit(pageSize)
        .lean(),
      Auction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Auctions retrieved successfully.",
      data: {
        auctions,
        pagination: {
          currentPage,
          pageSize,
          totalAuctions,
          totalPages: Math.ceil(totalAuctions / pageSize),
          hasNextPage: skip + auctions.length < totalAuctions,
          hasPreviousPage: currentPage > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get My Auctions
const getMyAuctions = async (req, res, next) => {
  try {
    const { page = "1", limit = "12", status } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    if (status && !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction status.",
      });
    }

    const filter = {
      seller: req.user._id,
    };

    if (status) {
      filter.status = status;
    }

    const skip = (currentPage - 1) * pageSize;

    const [auctions, totalAuctions] = await Promise.all([
      Auction.find(filter)
        .select("-reservePrice -__v")
        .populate("seller", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),

      Auction.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Your auctions retrieved successfully.",
      data: {
        auctions,
        pagination: {
          currentPage,
          pageSize,
          totalAuctions,
          totalPages: Math.ceil(totalAuctions / pageSize),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get Single Auction
const getAuctionById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction ID.",
      });
    }

    const auction = await Auction.findById(id)
      .select("-reservePrice -__v")
      .populate("seller", "name")
      .populate("winner", "name")
      .lean();

    if (!auction) {
      return res.status(404).json({
        success: false,
        message: "Auction not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Auction retrieved successfully.",
      data: { auction },
    });
  } catch (error) {
    next(error);
  }
};

// Update Auction
const updateAuction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction ID.",
      });
    }

    const updates = req.body;

    if (
      !updates ||
      typeof updates !== "object" ||
      Array.isArray(updates) ||
      Object.keys(updates).length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update.",
      });
    }

    const invalidFields = Object.keys(updates).filter(
      (field) => !EDITABLE_FIELDS.includes(field),
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "One or more fields cannot be updated.",
        errors: invalidFields,
      });
    }

    const auction = await Auction.findOne({
      _id: id,
      seller: req.user._id,
    });

    if (!auction) {
      const existingAuction = await Auction.exists({ _id: id });

      return res.status(existingAuction ? 403 : 404).json({
        success: false,
        message: existingAuction
          ? "You are not allowed to update this auction."
          : "Auction not found.",
      });
    }

    if (auction.status !== "scheduled" || auction.totalBids > 0) {
      return res.status(409).json({
        success: false,
        message: "Only scheduled auctions with no bids can be updated.",
      });
    }

    const merged = {
      title: updates.title ?? auction.title,
      description: updates.description ?? auction.description,
      category: updates.category ?? auction.category,
      images: updates.images ?? auction.images,
      startingPrice: updates.startingPrice ?? auction.startingPrice,
      reservePrice: Object.prototype.hasOwnProperty.call(
        updates,
        "reservePrice",
      )
        ? updates.reservePrice
        : auction.reservePrice,
      bidIncrement: updates.bidIncrement ?? auction.bidIncrement,
      condition: updates.condition ?? auction.condition,
      startTime: updates.startTime ?? auction.startTime,
      endTime: updates.endTime ?? auction.endTime,
    };

    if (
      typeof merged.title !== "string" ||
      merged.title.trim().length < 5 ||
      merged.title.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Title must contain between 5 and 100 characters.",
      });
    }

    if (
      typeof merged.description !== "string" ||
      merged.description.trim().length < 20 ||
      merged.description.trim().length > 3000
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must contain between 20 and 3000 characters.",
      });
    }

    if (!ALLOWED_CATEGORIES.includes(merged.category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction category.",
      });
    }

    if (
      !Array.isArray(merged.images) ||
      merged.images.length > 10 ||
      !merged.images.every(
        (image) => typeof image === "string" && /^https?:\/\/.+/i.test(image),
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide up to 10 valid image URLs.",
      });
    }

    if (
      typeof merged.startingPrice !== "number" ||
      !Number.isFinite(merged.startingPrice) ||
      merged.startingPrice < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Starting price must be a valid number greater than zero.",
      });
    }

    if (
      merged.reservePrice !== undefined &&
      merged.reservePrice !== null &&
      (typeof merged.reservePrice !== "number" ||
        !Number.isFinite(merged.reservePrice) ||
        merged.reservePrice < merged.startingPrice)
    ) {
      return res.status(400).json({
        success: false,
        message: "Reserve price must be at least the starting price.",
      });
    }

    if (
      typeof merged.bidIncrement !== "number" ||
      !Number.isFinite(merged.bidIncrement) ||
      merged.bidIncrement < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Bid increment must be a valid number greater than zero.",
      });
    }

    if (!ALLOWED_CONDITIONS.includes(merged.condition)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product condition.",
      });
    }

    const start = new Date(merged.startTime);
    const end = new Date(merged.endTime);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start <= new Date() ||
      end <= start
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide valid future auction dates. End time must follow start time.",
      });
    }

    // Atomic update: recheck auction eligibility at write time.
    const updatedAuction = await Auction.findOneAndUpdate(
      {
        _id: id,
        seller: req.user._id,
        status: "scheduled",
        totalBids: 0,
      },
      {
        $set: {
          title: merged.title.trim(),
          description: merged.description.trim(),
          category: merged.category,
          images: merged.images,
          startingPrice: merged.startingPrice,
          currentPrice: merged.startingPrice,
          reservePrice: merged.reservePrice,
          bidIncrement: merged.bidIncrement,
          condition: merged.condition,
          startTime: start,
          endTime: end,
          status: "scheduled",
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      },
    );

    if (!updatedAuction) {
      return res.status(409).json({
        success: false,
        message:
          "Auction can no longer be updated. It may have started or received a bid.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Auction updated successfully.",
      data: { auction: updatedAuction },
    });
  } catch (error) {
    next(error);
  }
};

// Delete Auction
const deleteAuction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction ID.",
      });
    }

    const auction = await Auction.findOne({
      _id: id,
      seller: req.user._id,
    });

    if (!auction) {
      const existingAuction = await Auction.exists({ _id: id });

      return res.status(existingAuction ? 403 : 404).json({
        success: false,
        message: existingAuction
          ? "You are not allowed to delete this auction."
          : "Auction not found.",
      });
    }

    const deletedAuction = await Auction.findOneAndDelete({
      _id: id,
      seller: req.user._id,
      status: "scheduled",
      totalBids: 0,
    });

    if (!deletedAuction) {
      return res.status(409).json({
        success: false,
        message:
          "Auction can no longer be deleted. It may have started or received a bid.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Auction deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

export {
  createAuction,
  getAllAuctions,
  getMyAuctions,
  getAuctionById,
  updateAuction,
  deleteAuction,
};
