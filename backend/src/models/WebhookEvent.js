import mongoose from "mongoose";

const webhookEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },

    eventType: {
      type: String,
      required: true,
      immutable: true,
      trim: true,
    },

    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },

    razorpayPaymentId: {
      type: String,
      default: null,
      immutable: true,
    },

    razorpayOrderId: {
      type: String,
      default: null,
      immutable: true,
    },

    amount: {
      type: Number,
      default: null,
      immutable: true,
      min: 1,
    },

    currency: {
      type: String,
      default: null,
      immutable: true,
      trim: true,
      uppercase: true,
    },

    status: {
      type: String,
      enum: ["received", "processing", "processed", "failed"],
      default: "received",
      required: true,
    },

    processingToken: {
      type: String,
      default: null,
    },

    processingStartedAt: {
      type: Date,
      default: null,
    },

    failureReason: {
      type: String,
      default: null,
      maxlength: 500,
    },

    processedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

webhookEventSchema.index({ status: 1, createdAt: 1 });

const WebhookEvent = mongoose.model("WebhookEvent", webhookEventSchema);

export default WebhookEvent;
