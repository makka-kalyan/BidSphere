import "dotenv/config";

import mongoose from "mongoose";
import connectDB from "../src/config/database.js";
import SupplierProduct from "../src/models/SupplierProduct.js";

const reportCategories = async () => {
  try {
    await connectDB();

    const distribution = await SupplierProduct.aggregate([
      {
        $match: {
          supplier: "dummyjson",
        },
      },
      {
        $group: {
          _id: "$category",
          productCount: { $sum: 1 },
          availableProducts: {
            $sum: {
              $cond: [{ $eq: ["$availability", "available"] }, 1, 0],
            },
          },
        },
      },
      {
        $sort: {
          _id: 1,
        },
      },
    ]);

    console.log("\n========== SUPPLIER CATEGORY DISTRIBUTION ==========");

    distribution.forEach((item) => {
      console.log({
        category: item._id,
        totalProducts: item.productCount,
        availableProducts: item.availableProducts,
      });
    });

    const representedCategories = distribution
      .filter((item) => item._id !== null)
      .map((item) => item._id);

    const missingCategories = [
      "electronics",
      "vehicles",
      "fashion",
      "collectibles",
      "art",
      "home",
      "sports",
      "other",
    ].filter((category) => !representedCategories.includes(category));

    console.log("\nMissing BidSphere categories:", missingCategories);
  } catch (error) {
    console.error("Category report failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
    console.log("MongoDB connection closed.");
  }
};

reportCategories();
