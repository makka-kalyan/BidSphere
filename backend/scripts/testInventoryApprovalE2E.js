import "dotenv/config";

import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import redisClient, { connectRedis } from "../src/config/redis.js";
import { connectRabbitMQ, closeRabbitMQ } from "../src/config/rabbitmq.js";

import {
  startNotificationConsumer,
  stopNotificationConsumer,
} from "../src/modules/notifications/notificationConsumer.js";

import {
  startAuctionClosingOutbox,
  stopAuctionClosingOutbox,
} from "../src/modules/auctions/auctionClosingOutbox.js";

import User from "../src/models/User.js";
import SellerInventory from "../src/models/SellerInventory.js";
import Auction from "../src/models/Auction.js";
import AuctionClosingEvent from "../src/models/AuctionClosingEvent.js";
import Notification from "../src/models/Notification.js";

const marker = randomUUID();

const createdUserIds = [];
const createdInventoryIds = [];
const expectedEventIds = [];

let server = null;
let rabbitConnected = false;
let consumerStarted = false;
let outboxStarted = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createTestUser = async (role) => {
  const user = await User.create({
    name: `Inventory Approval E2E ${role}`,
    email: `inventory-approval-e2e-${role}-${marker}@example.com`,
    password: "InventoryTestPassword123!",
    role,
    isActive: true,
  });

  createdUserIds.push(user._id);

  return user;
};

const createTestInventory = async (sellerId) => {
  const inventory = await SellerInventory.create({
    title: `Approval E2E Product ${marker}`,
    description:
      "Product created for isolated approval notification E2E testing.",
    category: "electronics",
    images: [
      {
        url: "https://example.com/inventory-approval-e2e.png",
        publicId: `inventory-approval-e2e-${marker}`,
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
  return jwt.sign({ userId: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: "5m",
    issuer: "bidsphere-api",
    audience: "bidsphere-client",
  });
};

const waitForNotification = async (expectedEventId, timeoutMs = 30000) => {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const notification = await Notification.findOne({
      eventId: expectedEventId,
    }).lean();

    const outboxEvent = await AuctionClosingEvent.findOne({
      eventId: expectedEventId,
    }).lean();

    if (notification && outboxEvent?.publishedAt) {
      return { notification, outboxEvent };
    }

    await sleep(500);
  }

  throw new Error(`Notification delivery timed out: ${expectedEventId}`);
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
        `Unsafe database: ${databaseName}. Expected bidsphere_test.`,
      );
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured.");
    }

    if (
      !process.env.RABBITMQ_DEFAULT_USER ||
      !process.env.RABBITMQ_DEFAULT_PASS
    ) {
      throw new Error("RabbitMQ credentials are missing.");
    }

    process.env.RABBITMQ_VHOST = "bidsphere_test";

    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    if (mongoose.connection.name !== "bidsphere_test") {
      throw new Error("Test database verification failed.");
    }

    console.log("MongoDB test database:", mongoose.connection.name);

    await connectRedis();

    console.log("Redis connected.");

    await connectRabbitMQ();
    rabbitConnected = true;

    console.log("RabbitMQ test vhost connected.");

    await startNotificationConsumer();
    consumerStarted = true;

    console.log("Test notification consumer started.");

    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const admin = await createTestUser("admin");
    const seller = await createTestUser("seller");

    const inventory = await createTestInventory(seller._id);

    const approvedEventId = `inventory-approved:${inventory._id}`;
    const auctionCreatedEventId = `inventory-auction-created:${inventory._id}`;

    expectedEventIds.push(approvedEventId, auctionCreatedEventId);

    // Restrict this test dispatcher to only its own approval events.
    startAuctionClosingOutbox({
      eventIds: expectedEventIds,
    });

    outboxStarted = true;

    console.log("Test outbox started for current approval events.");

    const token = createToken(admin._id);

    console.log("\n========== E2E: INVENTORY APPROVAL ==========");

    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/admin/inventory/${inventory._id}/approve`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: `token=${token}`,
        },
      },
    );

    const responseBody = await response.json();

    if (response.status !== 201 || responseBody?.success !== true) {
      throw new Error(
        `Approval API failed: HTTP ${response.status} ${JSON.stringify(responseBody)}`,
      );
    }

    console.log("Admin approval API: SUCCESS");

    const savedInventory = await SellerInventory.findById(inventory._id).lean();

    if (!savedInventory?.auction) {
      throw new Error("Approved inventory has no linked auction.");
    }

    const auction = await Auction.findById(savedInventory.auction).lean();

    if (!auction) {
      throw new Error("Auction was not created.");
    }

    const approvalDelivery = await waitForNotification(approvedEventId);

    const auctionCreatedDelivery = await waitForNotification(
      auctionCreatedEventId,
    );

    const approvalNotification = approvalDelivery.notification;
    const auctionNotification = auctionCreatedDelivery.notification;

    const inventoryPassed =
      savedInventory.status === "auctioned" &&
      savedInventory.seller.toString() === seller._id.toString() &&
      savedInventory.auction.toString() === auction._id.toString();

    const auctionPassed =
      auction.seller.toString() === seller._id.toString() &&
      auction.simulated === false &&
      auction.autoGenerated === false &&
      auction.status === "scheduled" &&
      auction.title === inventory.title;

    const approvalNotificationPassed =
      approvalNotification.eventId === approvedEventId &&
      approvalNotification.userId.toString() === seller._id.toString() &&
      approvalNotification.type === "INVENTORY_APPROVED" &&
      approvalNotification.metadata?.inventoryId === inventory._id.toString() &&
      approvalNotification.metadata?.auctionId === auction._id.toString() &&
      Boolean(approvalDelivery.outboxEvent.publishedAt) &&
      approvalDelivery.outboxEvent.attempts >= 1;

    const auctionNotificationPassed =
      auctionNotification.eventId === auctionCreatedEventId &&
      auctionNotification.userId.toString() === seller._id.toString() &&
      auctionNotification.type === "INVENTORY_AUCTION_CREATED" &&
      auctionNotification.metadata?.inventoryId === inventory._id.toString() &&
      auctionNotification.metadata?.auctionId === auction._id.toString() &&
      Boolean(auctionCreatedDelivery.outboxEvent.publishedAt) &&
      auctionCreatedDelivery.outboxEvent.attempts >= 1;

    const passed =
      inventoryPassed &&
      auctionPassed &&
      approvalNotificationPassed &&
      auctionNotificationPassed;

    console.log("\n========== E2E DELIVERY RESULT ==========");

    console.log({
      database: mongoose.connection.name,
      rabbitmqVhost: process.env.RABBITMQ_VHOST,
      apiStatus: response.status,

      inventoryStatus: savedInventory.status,
      auctionCreated: Boolean(auction),
      auctionStatus: auction.status,
      simulated: auction.simulated,
      autoGenerated: auction.autoGenerated,

      inventoryAndAuctionPassed: inventoryPassed && auctionPassed,

      approvalNotification: {
        persisted: Boolean(approvalNotification),
        type: approvalNotification.type,
        sellerMatches:
          approvalNotification.userId.toString() === seller._id.toString(),
        outboxPublished: Boolean(approvalDelivery.outboxEvent.publishedAt),
        outboxAttempts: approvalDelivery.outboxEvent.attempts,
      },

      auctionCreatedNotification: {
        persisted: Boolean(auctionNotification),
        type: auctionNotification.type,
        sellerMatches:
          auctionNotification.userId.toString() === seller._id.toString(),
        outboxPublished: Boolean(
          auctionCreatedDelivery.outboxEvent.publishedAt,
        ),
        outboxAttempts: auctionCreatedDelivery.outboxEvent.attempts,
      },

      passed,
    });

    if (!passed) {
      throw new Error("Inventory approval E2E verification failed.");
    }

    console.log("\nInventory approval notification E2E PASSED.");
  } catch (error) {
    console.error("\nInventory approval E2E FAILED:", error);
    process.exitCode = 1;
  } finally {
    if (server?.listening) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (outboxStarted) {
      await stopAuctionClosingOutbox();
    }

    if (consumerStarted) {
      await stopNotificationConsumer();
    }

    if (mongoose.connection.readyState === 1) {
      if (expectedEventIds.length > 0) {
        await Notification.deleteMany({
          eventId: { $in: expectedEventIds },
        });

        await AuctionClosingEvent.deleteMany({
          eventId: { $in: expectedEventIds },
        });
      }

      if (createdInventoryIds.length > 0) {
        const inventories = await SellerInventory.find({
          _id: { $in: createdInventoryIds },
        })
          .select("auction")
          .lean();

        const auctionIds = inventories
          .map((item) => item.auction)
          .filter(Boolean);

        if (auctionIds.length > 0) {
          await Auction.deleteMany({
            _id: { $in: auctionIds },
          });
        }

        await SellerInventory.deleteMany({
          _id: { $in: createdInventoryIds },
        });
      }

      if (createdUserIds.length > 0) {
        await User.deleteMany({
          _id: { $in: createdUserIds },
        });
      }

      console.log("\nE2E test fixtures cleaned up.");

      await mongoose.disconnect();
      console.log("MongoDB disconnected.");
    }

    if (rabbitConnected) {
      await closeRabbitMQ();
    }

    if (redisClient.isOpen) {
      await redisClient.quit();
      console.log("Redis disconnected.");
    }
  }
};

runTest();
