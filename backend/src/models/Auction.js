import mongoose from "mongoose";

const auctionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Auction title is required"],
      trim: true,
      minlength: 5,
      maxlength: 100,
    },

    description: {
      type: String,
      required: [true, "Auction description is required"],
      trim: true,
      minlength: 20,
      maxlength: 3000,
    },

    category: {
      type: String,
      required: [true, "Auction category is required"],
      enum: [
        "electronics",
        "vehicles",
        "fashion",
        "collectibles",
        "art",
        "home",
        "sports",
        "other",
      ],
    },

    images: {
      type: [
        {
          type: String,
          trim: true,
        },
      ],
      default: [],
      validate: {
        validator: (images) =>
          images.length <= 10 &&
          images.every((image) => /^https?:\/\/.+/i.test(image)),
        message: "Provide up to 10 valid image URLs.",
      },
    },

    startingPrice: {
      type: Number,
      required: [true, "Starting price is required"],
      min: [1, "Starting price must be greater than zero"],
    },

    currentPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    reservePrice: {
      type: Number,
      min: [1, "Reserve price must be greater than zero"],
    },

    bidIncrement: {
      type: Number,
      required: true,
      default: 10,
      min: [1, "Bid increment must be greater than zero"],
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
    },

    condition: {
      type: String,
      enum: ["new", "like-new", "good", "fair", "used"],
      default: "used",
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Auction seller is required"],
    },

    winner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    startTime: {
      type: Date,
      required: [true, "Auction start time is required"],
    },

    endTime: {
      type: Date,
      required: [true, "Auction end time is required"],
    },

    status: {
      type: String,
      enum: ["scheduled", "live", "ended", "cancelled"],
      default: "scheduled",
    },

    totalBids: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  },
);

// Initialize current price from starting price
auctionSchema.pre("validate", function () {
  if (this.isNew && this.currentPrice == null) {
    this.currentPrice = this.startingPrice;
  }

  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate("endTime", "Auction end time must be after start time.");
  }

  if (
    this.reservePrice != null &&
    this.startingPrice != null &&
    this.reservePrice < this.startingPrice
  ) {
    this.invalidate(
      "reservePrice",
      "Reserve price cannot be lower than starting price.",
    );
  }
});

// Query indexes for auction discovery and seller dashboard
auctionSchema.index({ status: 1, startTime: 1, endTime: 1 });
auctionSchema.index({ seller: 1, createdAt: -1 });
auctionSchema.index({ category: 1, status: 1 });
auctionSchema.index({ createdAt: -1 });

// Efficiently find live auctions whose end time has expired.
auctionSchema.index({ status: 1, endTime: 1 });

const Auction = mongoose.model("Auction", auctionSchema);

export default Auction;
