import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";

import redisClient, { connectRedis } from "./config/redis.js";

import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./modules/auth/authRoutes.js";
import auctionRoutes from "./modules/auctions/auctionRoutes.js";
import adminRoutes from "./modules/admin/adminRoutes.js";
import notificationRoutes from "./modules/notifications/notificationRoutes.js";
import paymentRoutes from "./modules/payments/paymentRoutes.js";
import dashboardRoutes from "./modules/dashboard/dashboardRoutes.js";
import inventoryRoutes from "./modules/inventory/inventoryRoutes.js";

import csrfProtection from "./middleware/csrfProtection.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";

const app = express();

// Trust only the Nginx frontend container as the reverse proxy.
app.set("trust proxy", 1);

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

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Let CSRF middleware return the proper 403 response.
      return callback(null, false);
    },
    credentials: true,
  }),
);

// Preserve original request bytes for Razorpay webhook signature verification.
app.use(
  "/api/payments/webhook",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
);

// Parse JSON for all other API requests.
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use(cookieParser());

// Protect state-changing requests against CSRF.
app.use(csrfProtection);

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

const createRedisStore = (prefix) =>
  new RedisStore({
    sendCommand: async (...args) => {
      await connectRedis();
      return redisClient.sendCommand(args);
    },
    prefix,
  });

// Dedicated rate limiter for Razorpay webhook deliveries.
const webhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,

  store: createRedisStore("rl:webhook:"),

  standardHeaders: "draft-8",
  legacyHeaders: false,
  passOnStoreError: false,

  message: {
    success: false,
    message: "Webhook request limit exceeded. Please retry later.",
  },
});

// General API rate limiter.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,

  store: createRedisStore("rl:api:"),

  standardHeaders: "draft-8",
  legacyHeaders: false,
  passOnStoreError: false,

  // Webhooks use their own dedicated limiter.
  skip: (req) => req.originalUrl.split("?")[0] === "/api/payments/webhook",

  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

// Apply the dedicated webhook limiter before the general API limiter.
app.use("/api/payments/webhook", webhookLimiter);
app.use("/api", apiLimiter);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to BidSphere API",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/auctions", auctionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/inventory", inventoryRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
