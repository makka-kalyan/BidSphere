import express from "express";

import {
  createAuction,
  getAllAuctions,
  getMyAuctions,
  getAuctionById,
  updateAuction,
  deleteAuction,
} from "./auctionController.js";

import { getBidHistory } from "../bids/bidController.js";
import { validateCreateAuction } from "./auctionValidator.js";
import authMiddleware from "../../middleware/authMiddleware.js";

const router = express.Router();

// Public routes
router.get("/", getAllAuctions);

// Protected routes
router.get("/my", authMiddleware, getMyAuctions);
router.post("/", authMiddleware, validateCreateAuction, createAuction);
router.put("/:id", authMiddleware, updateAuction);
router.delete("/:id", authMiddleware, deleteAuction);

// Auction bid history
router.get("/:id/bids", getBidHistory);

// Keep this after specific auction routes
router.get("/:id", getAuctionById);

export default router;
