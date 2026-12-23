import { createClient } from "redis";

const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";

const redisClient = createClient({
  url: redisUrl,
  socket: {
    reconnectStrategy(retries) {
      if (retries > 10) {
        console.error("Redis reconnection attempts exhausted.");
        return new Error("Redis reconnection limit reached.");
      }

      return Math.min(retries * 500, 5000);
    },
  },
});

let connectionPromise = null;

redisClient.on("connect", () => {
  console.log("Connecting to Redis...");
});

redisClient.on("ready", () => {
  console.log("Redis connected and ready.");
});

redisClient.on("error", (error) => {
  console.error("Redis error:", error.message);
});

redisClient.on("reconnecting", () => {
  console.log("Reconnecting to Redis...");
});

export const connectRedis = async () => {
  if (redisClient.isReady) {
    return redisClient;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = redisClient.connect();

  try {
    await connectionPromise;
    return redisClient;
  } finally {
    connectionPromise = null;
  }
};

export default redisClient;
