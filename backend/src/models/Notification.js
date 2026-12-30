import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    eventId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    type: {
      type: String,
      required: true,
      enum: [
        "BID_PLACED",
        "OUTBID",
        "AUCTION_WON",
        "AUCTION_LOST",
        "AUCTION_ENDING",
        "AUCTION_ENDED",
        "AUCTION_APPROVED",
        "AUCTION_REJECTED",
        "INVENTORY_APPROVED",
        "INVENTORY_REJECTED",
        "INVENTORY_AUCTION_CREATED",
        "PAYMENT_SUCCESS",
        "PAYMENT_FAILED",
        "SYSTEM",
      ],
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

notificationSchema.index({
  userId: 1,
  createdAt: -1,
});

notificationSchema.index({
  userId: 1,
  readAt: 1,
  createdAt: -1,
});

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
