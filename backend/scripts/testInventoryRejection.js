import "dotenv/config";

import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import redisClient, { connectRedis } from "../src/config/redis.js";

import User from "../src/models/User.js";
import SellerInventory from "../src/models/SellerInventory.js";
import AuctionClosingEvent from "../src/models/AuctionClosingEvent.js";

const marker = randomUUID();

const createdUserIds = [];
const createdInventoryIds = [];
const createdOutboxEventIds = [];

let server = null;

const createTestUser = async (role) => {
  const user = await User.create({
    name: `Inventory Rejection Test ${role}`,
    email: `inventory-rejection-${role}-${marker}-${createdUserIds.length}@example.com`,
    password: "InventoryTestPassword123!",
    role,
    isActive: true,
  });

  createdUserIds.push(user._id);

  return user;
};

const createTestInventory = async (sellerId) => {
  const inventory = await SellerInventory.create({
    title: `Rejection Test Product ${createdInventoryIds.length + 1}`,
    description:
      "Test inventory created for rejection controller integration testing.",
    category: "electronics",
    images: [
      {
        url: "https://example.com/rejection-test-product.png",
        publicId: `rejection-test-${marker}-${createdInventoryIds.length}`,
      },
    ],
    startingPrice: 1000,
    reservePrice: 1500,
    bidIncrement: 100,
    condition: "like-new",
    currency: "INR",
    auctionDurationHours: 2,
    seller: sellerId,
    ownershipConfirmed: true,
    autoAuctionEnabled: true,
    autoAuctionConsentAt: new Date(),
    status: "pending_approval",
  });

  createdInventoryIds.push(inventory._id);

  return inventory;
};

const createToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return jwt.sign({ userId: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: "5m",
    issuer: "bidsphere-api",
    audience: "bidsphere-client",
  });
};

const requestRejection = async ({
  inventoryId,
  token,
  reason = "Product information could not be verified.",
} = {}) => {
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/admin/inventory/${inventoryId}/reject`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: `token=${token}`,
      },
      body: JSON.stringify({ reason }),
    },
  );

  let body;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    status: response.status,
    body,
  };
};

const logResult = (label, details, passed) => {
  console.log(`\n========== ${label} ==========`);
  console.log({
    ...details,
    passed,
  });

  if (!passed) {
    throw new Error(`${label} failed.`);
  }
};

const runTest = async () => {
  try {
    const testUri = process.env.MONGODB_TEST_URI;

    if (!testUri) {
      throw new Error("MONGODB_TEST_URI is not configured.");
    }

    const databaseMatch = testUri.match(
      /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)(?:\?.*)?$/i,
    );

    if (!databaseMatch) {
      throw new Error("Could not identify the test database name.");
    }

    const databaseName = decodeURIComponent(databaseMatch[1]);

    if (databaseName !== "bidsphere_test") {
      throw new Error(
        `Unsafe test database: ${databaseName}. Expected bidsphere_test.`,
      );
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured.");
    }

    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    if (mongoose.connection.name !== "bidsphere_test") {
      throw new Error("Connected database verification failed.");
    }

    console.log("Connected to isolated database:", mongoose.connection.name);

    await connectRedis();

    console.log("Redis connection ready for API rate limiting.");

    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const admin = await createTestUser("admin");
    const buyer = await createTestUser("buyer");

    const adminToken = createToken(admin._id);
    const buyerToken = createToken(buyer._id);

    console.log("\n========== TEST 1: SUCCESSFUL ADMIN REJECTION ==========");

    const inventory = await createTestInventory(buyer._id);

    const rejectionResponse = await requestRejection({
      inventoryId: inventory._id,
      token: adminToken,
      reason: "Product ownership could not be verified.",
    });

    const savedInventory = await SellerInventory.findById(inventory._id);

    const outboxEvent = await AuctionClosingEvent.findOne({
      eventId: `inventory-rejected:${inventory._id}`,
    }).lean();

    if (outboxEvent) {
      createdOutboxEventIds.push(outboxEvent._id);
    }

    const metadataPassed =
      savedInventory?.reviewedBy?.toString() === admin._id.toString() &&
      savedInventory.reviewedAt instanceof Date &&
      !Number.isNaN(savedInventory.reviewedAt.getTime());

    const outboxPassed =
      outboxEvent?.type === "INVENTORY_REJECTED" &&
      outboxEvent.userId.toString() === buyer._id.toString() &&
      outboxEvent.auctionId === null &&
      outboxEvent.publishedAt === null &&
      outboxEvent.metadata?.inventoryId === inventory._id.toString() &&
      outboxEvent.metadata?.reason ===
        "Product ownership could not be verified.";

    const successPassed =
      rejectionResponse.status === 200 &&
      rejectionResponse.body?.success === true &&
      savedInventory?.status === "rejected" &&
      savedInventory.rejectionReason ===
        "Product ownership could not be verified." &&
      metadataPassed &&
      outboxPassed;

    logResult(
      "TEST 1: REJECTION AND OUTBOX PERSISTENCE",
      {
        httpStatus: rejectionResponse.status,
        inventoryStatus: savedInventory?.status,
        reviewedByMatches:
          savedInventory?.reviewedBy?.toString() === admin._id.toString(),
        reviewedAt: savedInventory?.reviewedAt,
        rejectionReason: savedInventory?.rejectionReason,
        outboxEventExists: Boolean(outboxEvent),
        outboxType: outboxEvent?.type,
        outboxUserMatches:
          outboxEvent?.userId.toString() === buyer._id.toString(),
        outboxPending: outboxEvent?.publishedAt === null,
        outboxHasNoAuction: outboxEvent?.auctionId === null,
      },
      successPassed,
    );

    console.log("\n========== TEST 2: INVALID REJECTION REASON ==========");

    const invalidInventory = await createTestInventory(buyer._id);

    const invalidResponse = await requestRejection({
      inventoryId: invalidInventory._id,
      token: adminToken,
      reason: "bad",
    });

    const unchangedInventory = await SellerInventory.findById(
      invalidInventory._id,
    );

    const invalidEventCount = await AuctionClosingEvent.countDocuments({
      eventId: `inventory-rejected:${invalidInventory._id}`,
    });

    const invalidPassed =
      invalidResponse.status === 400 &&
      unchangedInventory.status === "pending_approval" &&
      !unchangedInventory.reviewedBy &&
      !unchangedInventory.reviewedAt &&
      invalidEventCount === 0;

    logResult(
      "TEST 2: INVALID REASON DOES NOT MODIFY DATA",
      {
        expectedStatus: 400,
        actualStatus: invalidResponse.status,
        inventoryStatus: unchangedInventory.status,
        outboxEventCount: invalidEventCount,
      },
      invalidPassed,
    );

    console.log("\n========== TEST 3: BUYER ACCESS DENIED ==========");

    const buyerInventory = await createTestInventory(buyer._id);

    const buyerResponse = await requestRejection({
      inventoryId: buyerInventory._id,
      token: buyerToken,
    });

    const buyerUnchanged = await SellerInventory.findById(buyerInventory._id);

    const buyerEventCount = await AuctionClosingEvent.countDocuments({
      eventId: `inventory-rejected:${buyerInventory._id}`,
    });

    const buyerPassed =
      buyerResponse.status === 403 &&
      buyerUnchanged.status === "pending_approval" &&
      buyerEventCount === 0;

    logResult(
      "TEST 3: BUYER ACCESS DENIED",
      {
        expectedStatus: 403,
        actualStatus: buyerResponse.status,
        inventoryStatus: buyerUnchanged.status,
        outboxEventCount: buyerEventCount,
      },
      buyerPassed,
    );

    console.log("\n========== TEST 4: DUPLICATE REJECTION ==========");

    const duplicateResponse = await requestRejection({
      inventoryId: inventory._id,
      token: adminToken,
    });

    const duplicateInventoryCount = await SellerInventory.countDocuments({
      _id: inventory._id,
      status: "rejected",
    });

    const duplicateEventCount = await AuctionClosingEvent.countDocuments({
      eventId: `inventory-rejected:${inventory._id}`,
    });

    const duplicatePassed =
      duplicateResponse.status === 409 &&
      duplicateInventoryCount === 1 &&
      duplicateEventCount === 1;

    logResult(
      "TEST 4: DUPLICATE REJECTION DOES NOT DUPLICATE EVENT",
      {
        expectedStatus: 409,
        actualStatus: duplicateResponse.status,
        rejectedInventoryCount: duplicateInventoryCount,
        outboxEventCount: duplicateEventCount,
        message: duplicateResponse.body?.message,
      },
      duplicatePassed,
    );

    console.log("\n========== TEST 5: MISSING INVENTORY ==========");

    const missingId = new mongoose.Types.ObjectId();

    const missingResponse = await requestRejection({
      inventoryId: missingId,
      token: adminToken,
    });

    const missingEventCount = await AuctionClosingEvent.countDocuments({
      eventId: `inventory-rejected:${missingId}`,
    });

    const missingPassed =
      missingResponse.status === 404 && missingEventCount === 0;

    logResult(
      "TEST 5: MISSING INVENTORY",
      {
        expectedStatus: 404,
        actualStatus: missingResponse.status,
        message: missingResponse.body?.message,
        outboxEventCount: missingEventCount,
      },
      missingPassed,
    );

    console.log("\n========== TEST 6: TRANSACTION ROLLBACK ==========");

    const rollbackInventory = await createTestInventory(buyer._id);

    const conflictingEvent = await AuctionClosingEvent.create({
      eventId: `inventory-rejected:${rollbackInventory._id}`,
      auctionId: null,
      userId: buyer._id,
      type: "INVENTORY_REJECTED",
      title: "Existing conflicting test event",
      message: "This event forces a duplicate-key transaction failure.",
      metadata: {
        inventoryId: rollbackInventory._id.toString(),
      },
    });

    createdOutboxEventIds.push(conflictingEvent._id);

    const rollbackResponse = await requestRejection({
      inventoryId: rollbackInventory._id,
      token: adminToken,
      reason: "Product ownership could not be verified.",
    });

    const rollbackSavedInventory = await SellerInventory.findById(
      rollbackInventory._id,
    );

    const rollbackEventCount = await AuctionClosingEvent.countDocuments({
      eventId: `inventory-rejected:${rollbackInventory._id}`,
    });

    const rollbackPassed =
      rollbackResponse.status === 409 &&
      rollbackSavedInventory?.status === "pending_approval" &&
      !rollbackSavedInventory.reviewedBy &&
      !rollbackSavedInventory.reviewedAt &&
      rollbackEventCount === 1;

    logResult(
      "TEST 6: OUTBOX FAILURE ROLLS BACK INVENTORY UPDATE",
      {
        expectedStatus: 409,
        actualStatus: rollbackResponse.status,
        message: rollbackResponse.body?.message,
        inventoryStatus: rollbackSavedInventory?.status,
        reviewedBy: rollbackSavedInventory?.reviewedBy,
        reviewedAt: rollbackSavedInventory?.reviewedAt,
        outboxEventCount: rollbackEventCount,
      },
      rollbackPassed,
    );

    console.log("\nAll inventory rejection integration tests passed.");
  } catch (error) {
    console.error("\nInventory rejection tests failed:", error);
    process.exitCode = 1;
  } finally {
    if (server?.listening) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (mongoose.connection.readyState === 1) {
      if (createdOutboxEventIds.length > 0) {
        await AuctionClosingEvent.deleteMany({
          _id: { $in: createdOutboxEventIds },
        });
      }

      if (createdInventoryIds.length > 0) {
        await SellerInventory.deleteMany({
          _id: { $in: createdInventoryIds },
        });
      }

      if (createdUserIds.length > 0) {
        await User.deleteMany({
          _id: { $in: createdUserIds },
        });
      }

      console.log("\nTest fixtures cleaned up.");

      await mongoose.disconnect();
      console.log("Test database connection closed.");
    }

    if (redisClient.isOpen) {
      await redisClient.quit();
      console.log("Redis connection closed.");
    }
  }
};

runTest();
