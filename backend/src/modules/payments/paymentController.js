import { createPaymentOrder, getPaymentStatus } from "./paymentService.js";

import {
  verifyPaymentSignature,
  verifyPaymentWithRazorpay,
} from "./paymentVerification.js";

const createOrder = async (req, res, next) => {
  try {
    const { auctionId } = req.params;

    const result = await createPaymentOrder({
      auctionId,
      buyerId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: result.reused
        ? "Existing payment order retrieved successfully."
        : "Payment order created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getAuctionPaymentStatus = async (req, res, next) => {
  try {
    const { auctionId } = req.params;

    const result = await getPaymentStatus({
      auctionId,
      buyerId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: "Payment status retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const verifyPayment = async (req, res, next) => {
  try {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body;

    verifyPaymentSignature({
      orderId,
      paymentId,
      signature,
    });

    const result = await verifyPaymentWithRazorpay({
      orderId,
      paymentId,
      buyerId: req.user._id,
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyVerified
        ? "Payment was already verified."
        : "Payment verified successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export { createOrder, getAuctionPaymentStatus, verifyPayment };
