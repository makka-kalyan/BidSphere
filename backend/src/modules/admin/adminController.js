import mongoose from "mongoose";

import User from "../../models/User.js";
import SellerInventory from "../../models/SellerInventory.js";
import AuctionClosingEvent from "../../models/AuctionClosingEvent.js";

import { approveInventoryAndCreateAuction } from "../inventory/inventoryAuctionService.js";

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const promoteToSeller = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.role === "admin") {
      return res.status(400).json({
        success: false,
        message: "Admin accounts cannot be promoted to seller.",
      });
    }

    if (user.role === "seller") {
      return res.status(409).json({
        success: false,
        message: "This user is already a seller.",
      });
    }

    user.role = "seller";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "User successfully approved as a seller.",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const getPendingInventory = async (req, res, next) => {
  try {
    const inventory = await SellerInventory.find({
      status: "pending_approval",
    })
      .populate("seller", "name email")
      .sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      count: inventory.length,
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

const approveInventory = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid inventory ID.",
      });
    }

    const result = await approveInventoryAndCreateAuction({
      inventoryId: id,
      adminId: req.user._id,
    });

    if (result.alreadyCreated) {
      return res.status(200).json({
        success: true,
        message: "Auction has already been created for this inventory.",
        inventory: result.inventory,
        auction: result.auction,
      });
    }

    const inventory = await SellerInventory.findById(
      result.inventory._id,
    ).populate("seller", "name email");

    return res.status(201).json({
      success: true,
      message: "Inventory approved and genuine auction created successfully.",
      inventory,
      auction: result.auction,
    });
  } catch (error) {
    next(error);
  }
};

const rejectInventory = async (req, res, next) => {
  const { id } = req.params;

  const reason =
    typeof req.body.reason === "string" ? req.body.reason.trim() : "";

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid inventory ID.",
    });
  }

  if (!reason || reason.length < 5 || reason.length > 500) {
    return res.status(400).json({
      success: false,
      message: "Rejection reason must be between 5 and 500 characters.",
    });
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const inventory = await SellerInventory.findById(id).session(session);

      if (!inventory) {
        throw createServiceError("Inventory not found.", 404);
      }

      if (inventory.status !== "pending_approval") {
        throw createServiceError(
          "This inventory has already been reviewed.",
          409,
        );
      }

      const now = new Date();

      const inventoryUpdate = await SellerInventory.updateOne(
        {
          _id: inventory._id,
          status: "pending_approval",
        },
        {
          $set: {
            status: "rejected",
            reviewedBy: req.user._id,
            reviewedAt: now,
            rejectionReason: reason,
          },
        },
        {
          session,
          runValidators: true,
        },
      );

      if (inventoryUpdate.modifiedCount !== 1) {
        throw createServiceError(
          "Inventory rejection conflict. Please retry.",
          409,
        );
      }

      await AuctionClosingEvent.create(
        [
          {
            eventId: `inventory-rejected:${inventory._id}`,
            auctionId: null,
            userId: inventory.seller,
            type: "INVENTORY_REJECTED",
            title: "Inventory Rejected",
            message: `Your inventory "${inventory.title}" was rejected. Reason: ${reason}`,
            metadata: {
              inventoryId: String(inventory._id),
              reason,
            },
          },
        ],
        {
          session,
          ordered: true,
        },
      );
    });

    const inventory = await SellerInventory.findById(id).populate(
      "seller",
      "name email",
    );

    return res.status(200).json({
      success: true,
      message: "Inventory rejected successfully.",
      inventory,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A rejection notification event already exists.",
      });
    }

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  } finally {
    await session.endSession();
  }
};

export {
  promoteToSeller,
  getPendingInventory,
  approveInventory,
  rejectInventory,
};
