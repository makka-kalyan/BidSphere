import mongoose from "mongoose";

import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";

export const getBidHistory = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid auction ID.",
      });
    }

    const auction = await Auction.findById(id).select("_id");

    if (!auction) {
      return res.status(404).json({
        success: false,
        message: "Auction not found.",
      });
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10),
    );

    const skip = (page - 1) * limit;

    const [bids, totalBids] = await Promise.all([
      Bid.find({ auction: id })
        .populate("bidder", "name")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .select("amount bidder createdAt simulated")
        .lean(),

      Bid.countDocuments({ auction: id }),
    ]);

    const formattedBids = bids.map((bid) => ({
      ...bid,
      bidder: bid.simulated
        ? {
            _id: bid.bidder?._id || null,
            name: "Demo bidder",
          }
        : bid.bidder,
      simulated: bid.simulated === true,
    }));

    return res.status(200).json({
      success: true,
      message: "Bid history retrieved successfully.",
      data: {
        bids: formattedBids,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(totalBids / limit),
          totalBids,
          limit,
          hasNextPage: page * limit < totalBids,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};
