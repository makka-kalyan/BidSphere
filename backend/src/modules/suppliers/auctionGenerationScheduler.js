import { randomUUID } from "node:crypto";

import redisClient from "../../config/redis.js";

import {
  generateAuctionsForCurrentCycle,
  getGenerationCycleStart,
} from "./services/auctionGenerationService.js";

const SCHEDULER_INTERVAL_MS = 60 * 1000;

const LOCK_KEY = "bidsphere:auto-auction:generation-lock";
const LOCK_TTL_SECONDS = 120;
const LOCK_RENEW_INTERVAL_MS = 30000;

const COMPLETED_KEY_PREFIX = "bidsphere:auto-auction:completed:";
const COMPLETED_KEY_TTL_SECONDS = 48 * 60 * 60;

const LOCK_RELEASE_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

const LOCK_RENEW_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("EXPIRE", KEYS[1], ARGV[2])
  end
  return 0
`;

let schedulerTimer = null;
let isGenerating = false;
let isStopping = false;

const releaseGenerationLock = async (token) => {
  if (!redisClient.isReady) {
    return;
  }

  await redisClient.eval(LOCK_RELEASE_SCRIPT, {
    keys: [LOCK_KEY],
    arguments: [token],
  });
};

const runGenerationCycle = async () => {
  if (isGenerating || isStopping || !redisClient.isReady) {
    return;
  }

  isGenerating = true;

  const lockToken = randomUUID();

  let lockAcquired = false;
  let lockLost = false;
  let renewalTimer = null;

  let completedKey = null;

  try {
    const cycleStart = getGenerationCycleStart();

    completedKey = `${COMPLETED_KEY_PREFIX}${cycleStart.getTime()}`;

    const alreadyCompleted = await redisClient.exists(completedKey);

    if (alreadyCompleted) {
      return;
    }

    const lockResult = await redisClient.set(LOCK_KEY, lockToken, {
      NX: true,
      EX: LOCK_TTL_SECONDS,
    });

    if (lockResult !== "OK") {
      return;
    }

    lockAcquired = true;

    renewalTimer = setInterval(async () => {
      try {
        if (!redisClient.isReady) {
          lockLost = true;
          return;
        }

        const renewed = await redisClient.eval(LOCK_RENEW_SCRIPT, {
          keys: [LOCK_KEY],
          arguments: [lockToken, String(LOCK_TTL_SECONDS)],
        });

        if (renewed !== 1) {
          lockLost = true;
          console.error("Auto-auction generation lock was lost.");
        }
      } catch (error) {
        lockLost = true;
        console.error(
          "Failed to renew auto-auction generation lock:",
          error.message,
        );
      }
    }, LOCK_RENEW_INTERVAL_MS);

    renewalTimer.unref();

    if (isStopping || lockLost) {
      return;
    }

    const completedAfterLock = await redisClient.exists(completedKey);

    if (completedAfterLock) {
      return;
    }

    console.log(
      "Starting auto-auction generation cycle:",
      cycleStart.toISOString(),
    );

    await generateAuctionsForCurrentCycle();

    if (lockLost || isStopping || !redisClient.isReady) {
      throw new Error(
        "Generation lock was lost or scheduler is stopping. Cycle will retry.",
      );
    }

    const completionResult = await redisClient.set(completedKey, "completed", {
      NX: true,
      EX: COMPLETED_KEY_TTL_SECONDS,
    });

    if (completionResult !== "OK") {
      throw new Error("Could not mark generation cycle as completed.");
    }

    console.log(
      "Auto-auction generation cycle completed:",
      cycleStart.toISOString(),
    );
  } catch (error) {
    console.error("Auto-auction generation scheduler error:", error.message);
  } finally {
    if (renewalTimer) {
      clearInterval(renewalTimer);
    }

    if (lockAcquired && redisClient.isReady) {
      try {
        await releaseGenerationLock(lockToken);
      } catch (error) {
        console.error(
          "Failed to release auto-auction generation lock:",
          error.message,
        );
      }
    }

    isGenerating = false;
  }
};

export const startAuctionGenerationScheduler = () => {
  if (schedulerTimer) {
    console.log("Auto-auction generation scheduler is already running.");
    return;
  }

  if (!redisClient.isReady) {
    throw new Error(
      "Redis must be connected before starting auto-auction generation scheduler.",
    );
  }

  isStopping = false;

  console.log("Auto-auction generation scheduler started.");
  console.log("Generation interval: 30 minutes.");
  console.log("Scheduler scan interval: 60 seconds.");

  void runGenerationCycle();

  schedulerTimer = setInterval(() => {
    void runGenerationCycle();
  }, SCHEDULER_INTERVAL_MS);
};

export const stopAuctionGenerationScheduler = async () => {
  isStopping = true;

  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }

  while (isGenerating) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  console.log("Auto-auction generation scheduler stopped.");
};
