import mongoose from "mongoose";

const sellerInventorySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 100,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 3000,
    },

    category: {
      type: String,
      required: true,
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
          url: {
            type: String,
            required: true,
          },
          publicId: {
            type: String,
            required: true,
          },
        },
      ],
      required: true,
      validate: {
        validator: (images) =>
          images.length >= 1 &&
          images.length <= 10 &&
          images.every(
            (image) =>
              /^https:\/\/.+/i.test(image.url) &&
              typeof image.publicId === "string" &&
              image.publicId.trim().length > 0,
          ),
        message: "Provide between 1 and 10 valid Cloudinary images.",
      },
    },

    startingPrice: {
      type: Number,
      required: true,
      min: 1,
    },

    reservePrice: {
      type: Number,
      min: 1,
    },

    bidIncrement: {
      type: Number,
      required: true,
      default: 10,
      min: 1,
    },

    condition: {
      type: String,
      required: true,
      enum: ["new", "like-new", "good", "fair", "used"],
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
    },

    auctionDurationHours: {
      type: Number,
      required: true,
      min: 1,
      max: 168,
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    ownershipConfirmed: {
      type: Boolean,
      required: true,
      validate: {
        validator: (value) => value === true,
        message: "Seller must confirm ownership of the item.",
      },
    },

    autoAuctionEnabled: {
      type: Boolean,
      required: true,
      default: false,
    },

    autoAuctionConsentAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: [
        "pending_approval",
        "approved",
        "scheduled",
        "auctioned",
        "rejected",
        "withdrawn",
      ],
      default: "pending_approval",
      index: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    auction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auction",
      default: null,
    },

    auctionCreatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

sellerInventorySchema.index({ seller: 1, createdAt: -1 });

sellerInventorySchema.index({
  status: 1,
  autoAuctionEnabled: 1,
  createdAt: 1,
});

// Only actual Auction ObjectIds must be unique.
// Multiple inventory records can have auction: null.
sellerInventorySchema.index(
  { auction: 1 },
  {
    unique: true,
    partialFilterExpression: {
      auction: { $type: "objectId" },
    },
  },
);

const SellerInventory = mongoose.model(
  "SellerInventory",
  sellerInventorySchema,
);

export default SellerInventory;
