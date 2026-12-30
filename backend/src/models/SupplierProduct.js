import mongoose from "mongoose";

const BIDSPHERE_CATEGORIES = [
  "electronics",
  "vehicles",
  "fashion",
  "collectibles",
  "art",
  "home",
  "sports",
  "other",
];

const supplierProductSchema = new mongoose.Schema(
  {
    supplier: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      immutable: true,
    },

    externalProductId: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },

    brand: {
      type: String,
      trim: true,
      default: null,
    },

    sourceCategory: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    category: {
      type: String,
      enum: BIDSPHERE_CATEGORIES,
      default: null,
      index: true,
    },

    sourcePrice: {
      type: Number,
      required: true,
      min: 0.01,
    },

    sourceCurrency: {
      type: String,
      required: true,
      uppercase: true,
      enum: ["USD"],
    },

    sourceStock: {
      type: Number,
      required: true,
      min: 0,
    },

    images: {
      type: [
        {
          url: {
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
          images.every((image) => /^https:\/\/.+/i.test(image.url)),
        message: "Provide between 1 and 10 valid HTTPS product images.",
      },
    },

    sourceUrl: {
      type: String,
      required: true,
      trim: true,
    },

    simulated: {
      type: Boolean,
      required: true,
      default: true,
      immutable: true,
    },

    enabled: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },

    availability: {
      type: String,
      enum: ["available", "out_of_stock", "disabled"],
      default: "available",
      index: true,
    },

    lastSyncedAt: {
      type: Date,
      default: Date.now,
    },

    importedAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: true,
  },
);

supplierProductSchema.index(
  {
    supplier: 1,
    externalProductId: 1,
  },
  {
    unique: true,
    name: "unique_supplier_external_product",
  },
);

supplierProductSchema.index({
  category: 1,
  enabled: 1,
  availability: 1,
  sourceStock: 1,
});

const SupplierProduct = mongoose.model(
  "SupplierProduct",
  supplierProductSchema,
);

export default SupplierProduct;
