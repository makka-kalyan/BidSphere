import mongoose from "mongoose";

const bidSchema = new mongoose.Schema(
  {
    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auction",
      required: [true, "Auction reference is required"],
      index: true,
    },

    bidder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Bidder reference is required"],
    },

    amount: {
      type: Number,
      required: [true, "Bid amount is required"],
      min: [1, "Bid amount must be greater than zero"],
    },

    requestId: {
      type: String,
      required: [true, "Bid request ID is required"],
      trim: true,
      match: [
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
        "Invalid bid request ID.",
      ],
    },

    // Distinguishes automated demo bids from genuine buyer bids.
    simulated: {
      type: Boolean,
      required: true,
      default: false,
      immutable: true,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Efficient, deterministic auction bid history.
bidSchema.index({ auction: 1, createdAt: -1, _id: -1 });

// Retrieve a user's bidding activity.
bidSchema.index({ bidder: 1, createdAt: -1 });

// Prevent the same bidder from processing the same request twice.
bidSchema.index(
  { auction: 1, bidder: 1, requestId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      requestId: { $type: "string" },
    },
  },
);

const Bid = mongoose.model("Bid", bidSchema);

export default Bid;
