import "dotenv/config";
import mongoose from "mongoose";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import User from "../src/models/User.js";

const rl = readline.createInterface({ input, output });

const promoteTestSeller = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not configured.");
    }

    const email = (await rl.question("Enter your test account email: "))
      .trim()
      .toLowerCase();

    if (!email || !email.includes("@")) {
      throw new Error("Please enter a valid email address.");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const user = await User.findOne({ email });

    if (!user) {
      throw new Error("No account found with that email.");
    }

    console.log("\nAccount found:");
    console.log("Name:", user.name);
    console.log("Email:", user.email);
    console.log("Current role:", user.role);
    console.log("Active:", user.isActive);

    if (!user.isActive) {
      throw new Error("Inactive accounts cannot be promoted.");
    }

    if (user.role === "admin") {
      throw new Error("Admin accounts cannot be changed by this script.");
    }

    if (user.role === "seller") {
      console.log("\nThis account is already a seller.");
      return;
    }

    const confirmation = await rl.question(
      "\nType YES to promote this account to seller: ",
    );

    if (confirmation.trim() !== "YES") {
      console.log("Operation cancelled. No changes made.");
      return;
    }

    user.role = "seller";
    await user.save();

    console.log("\nSUCCESS: Test account promoted to seller.");
    console.log("Updated role:", user.role);
  } catch (error) {
    console.error("\nPromotion failed:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
};

promoteTestSeller();
