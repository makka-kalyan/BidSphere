import mongoose from "mongoose";

const auctionClosingEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auction",
      default: null,
      immutable: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    type: {
      type: String,
      enum: [
        "AUCTION_WON",
        "AUCTION_ENDED",
        "INVENTORY_APPROVED",
        "INVENTORY_AUCTION_CREATED",
        "INVENTORY_REJECTED",
      ],
      required: true,
      immutable: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    publishedAt: {
      type: Date,
      default: null,
    },

    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    nextAttemptAt: {
      type: Date,
      default: Date.now,
    },

    lastError: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

auctionClosingEventSchema.index({
  publishedAt: 1,
  createdAt: 1,
  nextAttemptAt: 1,
});

const AuctionClosingEvent = mongoose.model(
  "AuctionClosingEvent",
  auctionClosingEventSchema,
);

export default AuctionClosingEvent;
