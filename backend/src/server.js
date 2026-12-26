import "dotenv/config";

import http from "node:http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import app from "./app.js";
import connectDB from "./config/database.js";
import redisClient, { connectRedis } from "./config/redis.js";

import { connectRabbitMQ, closeRabbitMQ } from "./config/rabbitmq.js";

import { startNotificationConsumer } from "./modules/notifications/notificationConsumer.js";

import { startAuctionClosingWorker } from "./modules/auctions/auctionClosingWorker.js";

import {
  startAuctionClosingScheduler,
  stopAuctionClosingScheduler,
} from "./modules/auctions/auctionClosingScheduler.js";

import {
  startAuctionClosingOutbox,
  stopAuctionClosingOutbox,
} from "./modules/auctions/auctionClosingOutbox.js";

import socketAuth from "./sockets/socketAuth.js";
import auctionSocket from "./sockets/auctionSocket.js";

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
  pingInterval: 25000,
  pingTimeout: 20000,
});

io.use(socketAuth);

auctionSocket(io);

const cleanupStartupFailure = async () => {
  console.log("Cleaning up partially initialized services...");

  await stopAuctionClosingScheduler().catch((error) => {
    console.error("Scheduler cleanup failed:", error.message);
  });

  await stopAuctionClosingOutbox().catch((error) => {
    console.error("Outbox cleanup failed:", error.message);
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

    await startNotificationConsumer();

    await startAuctionClosingWorker();
    startAuctionClosingOutbox();
    startAuctionClosingScheduler();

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
      await stopAuctionClosingScheduler();
      console.log("Auction closing scheduler stopped.");

      await stopAuctionClosingOutbox();
      console.log("Auction closing outbox stopped.");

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
