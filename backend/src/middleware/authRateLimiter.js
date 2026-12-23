import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";

import redisClient, { connectRedis } from "../config/redis.js";

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,

  store: new RedisStore({
    sendCommand: async (...args) => {
      await connectRedis();
      return redisClient.sendCommand(args);
    },
    prefix: "rl:auth:",
  }),

  standardHeaders: "draft-8",
  legacyHeaders: false,
  passOnStoreError: false,

  message: {
    success: false,
    message:
      "Too many authentication attempts. Please try again after 15 minutes.",
  },
});

export default authRateLimiter;
