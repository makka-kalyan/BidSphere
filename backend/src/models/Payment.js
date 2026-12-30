import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auction",
      required: true,
    },

    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    // Amount is stored in paise.
    amount: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
      required: true,
      immutable: true,
    },

    razorpayOrderId: {
      type: String,
      default: null,
    },

    razorpayPaymentId: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: [
        "creating",
        "created",
        "authorized",
        "captured",
        "failed",
        "refunded",
      ],
      default: "creating",
      required: true,
    },

    orderCreationStartedAt: {
      type: Date,
      default: null,
    },

    // Requires explicit approval after external order reconciliation.
    retryApproved: {
      type: Boolean,
      default: false,
      required: true,
    },

    failureReason: {
      type: String,
      default: null,
      maxlength: 500,
    },

    signatureVerifiedAt: {
      type: Date,
      default: null,
    },

    capturedAt: {
      type: Date,
      default: null,
    },

    refundedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// One payment record per auction.
paymentSchema.index({ auction: 1 }, { unique: true });

// Razorpay order IDs must be unique when present.
paymentSchema.index(
  { razorpayOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayOrderId: { $type: "string" },
    },
  },
);

// Razorpay payment IDs must be unique when present.
paymentSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: "string" },
    },
  },
);

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
