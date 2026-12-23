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
import authorizeRoles from "../../middleware/authorizeRoles.js";

const router = express.Router();

// Public routes
router.get("/", getAllAuctions);

// Protected routes
router.get("/my", authMiddleware, getMyAuctions);

router.post(
  "/",
  authMiddleware,
  authorizeRoles("seller", "admin"),
  validateCreateAuction,
  createAuction,
);

router.put(
  "/:id",
  authMiddleware,
  authorizeRoles("seller", "admin"),
  updateAuction,
);

router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles("seller", "admin"),
  deleteAuction,
);

// Auction bid history
router.get("/:id/bids", getBidHistory);

// Keep this after specific auction routes
router.get("/:id", getAuctionById);

export default router;
