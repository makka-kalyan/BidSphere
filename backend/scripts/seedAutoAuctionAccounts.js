import "dotenv/config";

import crypto from "node:crypto";
import mongoose from "mongoose";

import connectDB from "../src/config/database.js";
import User from "../src/models/User.js";

const BOT_COUNT = 5;

const ensureAccount = async ({ name, email, role }) => {
  let user = await User.findOne({ email });

  if (!user) {
    user = await User.create({
      name,
      email,
      role,
      password: crypto.randomBytes(32).toString("hex"),
    });

    console.log(`Created dedicated ${role} account: ${email}`);
  } else {
    if (user.role !== role) {
      throw new Error(
        `Account ${email} has an unexpected role. Expected ${role}.`,
      );
    }

    if (!user.isActive) {
      throw new Error(`Account ${email} is inactive.`);
    }

    console.log(`Reusing existing dedicated account: ${email}`);
  }

  if (!user.isActive) {
    throw new Error(`Account ${email} is inactive.`);
  }

  return user._id.toString();
};

const seedAutoAuctionAccounts = async () => {
  try {
    await connectDB();

    const sellerId = await ensureAccount({
      name: "BidSphere Auto Seller",
      email: "auto-auction-seller@bidsphere.invalid",
      role: "seller",
    });

    const botIds = [];

    for (let index = 1; index <= BOT_COUNT; index += 1) {
      const suffix = String(index).padStart(2, "0");

      const botId = await ensureAccount({
        name: `BidSphere Demo Bidder ${suffix}`,
        email: `auto-auction-bot-${suffix}@bidsphere.invalid`,
        role: "buyer",
      });

      botIds.push(botId);
    }

    console.log("\n========== AUTO AUCTION CONFIGURATION ==========\n");
    console.log(`AUTO_AUCTION_SELLER_ID=${sellerId}`);
    console.log(`AUTO_AUCTION_BOT_IDS=${botIds.join(",")}`);
    console.log("\nSave these IDs in backend/.env.");
    console.log("No account passwords are displayed.");
  } catch (error) {
    console.error("Auto-auction account seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }

    console.log("MongoDB connection closed.");
  }
};

seedAutoAuctionAccounts();
