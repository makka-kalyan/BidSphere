import "dotenv/config";

import http from "node:http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import app from "./app.js";
import connectDB from "./config/database.js";
import redisClient, { connectRedis } from "./config/redis.js";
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

const startServer = async () => {
  try {
    await connectDB();
    await connectRedis();

    server.listen(PORT, "0.0.0.0", () => {
      console.log("--------------------------------");
      console.log("BidSphere Backend Started");
      console.log(`Environment: ${process.env.NODE_ENV}`);
      console.log(`Port: ${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("Socket.IO: Enabled");
      console.log("Redis: Connected");
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

const shutdown = (signal) => {
  console.log(`${signal} received. Shutting down...`);

  io.close(async () => {
    try {
      if (redisClient.isOpen) {
        await redisClient.quit();
        console.log("Redis connection closed.");
      }

      await mongoose.connection.close();
      console.log("MongoDB connection closed.");

      process.exit(0);
    } catch (error) {
      console.error("Shutdown error:", error.message);
      process.exit(1);
    }
  });

  setTimeout(() => process.exit(1), 10000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startServer();
