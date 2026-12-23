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
  },
  {
    timestamps: true,
  },
);

// Retrieve an auction's bid history efficiently.
bidSchema.index({ auction: 1, createdAt: -1 });

// Retrieve a user's bidding activity.
bidSchema.index({ bidder: 1, createdAt: -1 });

const Bid = mongoose.model("Bid", bidSchema);

export default Bid;
