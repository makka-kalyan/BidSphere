import "dotenv/config";

import http from "node:http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import app from "./app.js";
import connectDB from "./config/database.js";
import redisClient, { connectRedis } from "./config/redis.js";

import { connectRabbitMQ, closeRabbitMQ } from "./config/rabbitmq.js";

import {
  startNotificationConsumer,
  stopNotificationConsumer,
} from "./modules/notifications/notificationConsumer.js";

import {
  startAuctionClosingWorker,
  stopAuctionClosingWorker,
} from "./modules/auctions/auctionClosingWorker.js";

import {
  startAuctionClosingScheduler,
  stopAuctionClosingScheduler,
} from "./modules/auctions/auctionClosingScheduler.js";

import {
  startAuctionClosingOutbox,
  stopAuctionClosingOutbox,
} from "./modules/auctions/auctionClosingOutbox.js";

import {
  startPaymentOutbox,
  stopPaymentOutbox,
} from "./modules/payments/paymentOutbox.js";

import {
  startSimulatedBidScheduler,
  stopSimulatedBidScheduler,
} from "./modules/bids/simulatedBidScheduler.js";

import {
  startAuctionGenerationScheduler,
  stopAuctionGenerationScheduler,
} from "./modules/suppliers/auctionGenerationScheduler.js";

import { validateAutoAuctionAccounts } from "./modules/suppliers/autoAuctionConfig.js";

import socketAuth from "./sockets/socketAuth.js";
import socketOriginCheck from "./sockets/socketOriginCheck.js";
import auctionSocket from "./sockets/auctionSocket.js";

const PORT = process.env.PORT || 5000;

const ENABLE_DEMO_AUTOMATION = process.env.ENABLE_DEMO_AUTOMATION === "true";

const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => {
    try {
      return new URL(origin).origin;
    } catch {
      throw new Error(`Invalid CLIENT_URL origin: ${origin}`);
    }
  });

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },

  // Validate the actual Engine.IO handshake Origin.
  allowRequest: socketOriginCheck,

  transports: ["websocket", "polling"],
  pingInterval: 25000,
  pingTimeout: 20000,
});

io.use(socketAuth);

auctionSocket(io);

const cleanupStartupFailure = async () => {
  console.log("Cleaning up partially initialized services...");

  await stopAuctionGenerationScheduler().catch((error) => {
    console.error(
      "Auction generation scheduler cleanup failed:",
      error.message,
    );
  });

  await stopSimulatedBidScheduler().catch((error) => {
    console.error("Simulated bidding scheduler cleanup failed:", error.message);
  });

  await stopAuctionClosingScheduler().catch((error) => {
    console.error("Auction scheduler cleanup failed:", error.message);
  });

  await stopAuctionClosingOutbox().catch((error) => {
    console.error("Auction outbox cleanup failed:", error.message);
  });

  await stopPaymentOutbox().catch((error) => {
    console.error("Payment outbox cleanup failed:", error.message);
  });

  await stopAuctionClosingWorker().catch((error) => {
    console.error("Auction closing worker cleanup failed:", error.message);
  });

  await stopNotificationConsumer().catch((error) => {
    console.error("Notification consumer cleanup failed:", error.message);
  });

  await closeRabbitMQ().catch((error) => {
    console.error("RabbitMQ cleanup failed:", error.message);
  });

  if (redisClient.isOpen) {
    await redisClient.quit().catch((error) => {
      console.error("Redis cleanup failed:", error.message);
    });
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close().catch((error) => {
      console.error("MongoDB cleanup failed:", error.message);
    });
  }

  console.log("Startup failure cleanup completed.");
};

const startServer = async () => {
  try {
    await connectDB();
    await connectRedis();
    await connectRabbitMQ();

    if (ENABLE_DEMO_AUTOMATION) {
      await validateAutoAuctionAccounts();
      console.log("Demo automation account validation passed.");
    } else {
      console.log("Demo automation is disabled.");
    }

    await startNotificationConsumer();
    await startAuctionClosingWorker({
      onAuctionClosed: (result) => {
        io.to(`auction:${result.auctionId}`).emit("auction:ended", {
          auctionId: result.auctionId,
          status: "ended",
          winner: result.winnerId,
          winningBid: result.winningBid,
          totalBids: result.totalBids,
          endTime: result.endTime,
          simulated: result.simulated === true,
        });
      },
    });

    startAuctionClosingOutbox();
    startPaymentOutbox();
    startAuctionClosingScheduler({
      onAuctionsActivated: (auctionIds) => {
        auctionIds.forEach((auctionId) => {
          io.to(`auction:${auctionId}`).emit("auction:status", {
            auctionId,
            status: "live",
          });
        });
      },
    });

    if (ENABLE_DEMO_AUTOMATION) {
      startSimulatedBidScheduler({
        onBidPlaced: (result) => {
          io.to(`auction:${result.auctionId}`).emit("auction:bid:new", {
            auctionId: result.auctionId,
            simulated: true,
            bid: {
              _id: result.bidId,
              amount: result.amount,
              simulated: true,
              bidder: {
                _id: result.bidderId,
                name: "Demo bidder",
              },
              createdAt: result.createdAt,
            },
            currentPrice: result.currentPrice,
            totalBids: result.totalBids,
            winner: result.bidderId,
            endTime: result.endTime,
          });
        },
      });
      startAuctionGenerationScheduler();
    }

    server.listen(PORT, "0.0.0.0", () => {
      console.log("--------------------------------");
      console.log("BidSphere Backend Started");
      console.log(`Environment: ${process.env.NODE_ENV}`);
      console.log(`Port: ${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("Socket.IO: Enabled");
      console.log("Redis: Connected");
      console.log("RabbitMQ: Connected");
      console.log("Notification Consumer: Running");
      console.log("Auction Closing Worker: Running");
      console.log("Auction Closing Scheduler: Running");
      console.log("Auction Closing Outbox: Running");
      console.log("Payment Outbox: Running");

      if (ENABLE_DEMO_AUTOMATION) {
        console.log("Simulated Bidding Scheduler: Running");
        console.log("Auto Auction Generation Scheduler: Running");
      } else {
        console.log("Simulated Bidding Scheduler: Disabled");
        console.log("Auto Auction Generation Scheduler: Disabled");
      }

      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);

    await cleanupStartupFailure();

    process.exit(1);
  }
};

let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Shutting down...`);

  const forceShutdown = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10000);

  forceShutdown.unref();

  io.close(async () => {
    try {
      await stopAuctionGenerationScheduler();
      console.log("Auction generation scheduler stopped.");

      await stopSimulatedBidScheduler();
      console.log("Simulated bidding scheduler stopped.");

      await stopAuctionClosingScheduler();
      console.log("Auction closing scheduler stopped.");

      await stopAuctionClosingOutbox();
      console.log("Auction closing outbox stopped.");

      await stopPaymentOutbox();
      console.log("Payment outbox stopped.");

      await stopAuctionClosingWorker();
      console.log("Auction closing worker stopped.");

      await stopNotificationConsumer();
      console.log("Notification consumer stopped.");

      await closeRabbitMQ();
      console.log("RabbitMQ connection closed.");

      if (redisClient.isOpen) {
        await redisClient.quit();
        console.log("Redis connection closed.");
      }

      await mongoose.connection.close();
      console.log("MongoDB connection closed.");

      clearTimeout(forceShutdown);
      process.exit(0);
    } catch (error) {
      console.error("Shutdown error:", error.message);
      process.exit(1);
    }
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startServer();
