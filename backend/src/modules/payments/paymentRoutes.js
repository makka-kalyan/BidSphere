import express from "express";

import authMiddleware from "../../middleware/authMiddleware.js";

import {
  createOrder,
  getAuctionPaymentStatus,
  verifyPayment,
} from "./paymentController.js";

import { handleRazorpayWebhook } from "./paymentWebhookController.js";

const router = express.Router();

// Razorpay server-to-server webhook.
// Authentication is performed using Razorpay's webhook signature.
router.post("/webhook", handleRazorpayWebhook);

// Retrieve payment status for the authenticated auction winner.
router.get("/auctions/:auctionId", authMiddleware, getAuctionPaymentStatus);

// Create a Razorpay order for the authenticated auction winner.
router.post("/auctions/:auctionId/order", authMiddleware, createOrder);

// Verify payment for the authenticated buyer.
router.post("/verify", authMiddleware, verifyPayment);

export default router;
