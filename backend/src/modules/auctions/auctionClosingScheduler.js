import { randomUUID } from "node:crypto";

import redisClient from "../../config/redis.js";
import Auction from "../../models/Auction.js";

import { publishAuctionClosingJob } from "./auctionClosingProducer.js";

const SCHEDULER_INTERVAL = 5000;
const BATCH_SIZE = 100;

const LOCK_KEY = "bidsphere:auction-closing:scheduler-lock";
const LOCK_TTL_SECONDS = 120;
const LOCK_RENEW_INTERVAL_MS = 30000;

const JOB_LOCK_PREFIX = "bidsphere:auction-closing:dispatch:";
const JOB_LOCK_TTL_SECONDS = 300;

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
let isScanning = false;
let isStopping = false;
let onAuctionsActivatedCallback = null;

const releaseJobLock = async (key, token) => {
  if (!redisClient.isReady) {
    return;
  }

  await redisClient.eval(LOCK_RELEASE_SCRIPT, {
    keys: [key],
    arguments: [token],
  });
};

// Activate scheduled auctions whose start time has arrived.
export const activateScheduledAuctions = async (
  now,
  onActivated = onAuctionsActivatedCallback,
) => {
  const scheduledAuctions = await Auction.find({
    status: "scheduled",
    startTime: { $lte: now },
    endTime: { $gt: now },
  })
    .select("_id")
    .sort({ startTime: 1 })
    .limit(BATCH_SIZE)
    .lean();

  if (scheduledAuctions.length === 0) {
    return 0;
  }

  const updateResults = await Promise.allSettled(
    scheduledAuctions.map(async (auction) => {
      const updateResult = await Auction.updateOne(
        {
          _id: auction._id,
          status: "scheduled",
          startTime: { $lte: now },
          endTime: { $gt: now },
        },
        {
          $set: { status: "live" },
        },
      );

      return {
        auctionId: auction._id.toString(),
        modifiedCount: updateResult?.modifiedCount || 0,
      };
    }),
  );

  const activatedIds = [];

  for (const outcome of updateResults) {
    if (outcome.status === "fulfilled" && outcome.value.modifiedCount === 1) {
      activatedIds.push(outcome.value.auctionId);
    } else if (outcome.status === "rejected") {
      console.error(
        "Failed to activate scheduled auction:",
        outcome.reason?.message || outcome.reason,
      );
    }
  }

  if (activatedIds.length > 0 && typeof onActivated === "function") {
    try {
      onActivated(activatedIds);
    } catch (emitError) {
      console.error(
        "Failed to broadcast auction activation:",
        emitError.message,
      );
    }
  }

  return activatedIds.length;
};

const publishJobWithLock = async (auctionId) => {
  const jobLockKey = `${JOB_LOCK_PREFIX}${auctionId}`;
  const jobLockToken = randomUUID();

  const lockResult = await redisClient.set(jobLockKey, jobLockToken, {
    NX: true,
    EX: JOB_LOCK_TTL_SECONDS,
  });

  if (lockResult !== "OK") {
    return { status: "skipped" };
  }

  try {
    const result = await publishAuctionClosingJob(auctionId);

    return {
      status: "published",
      jobId: result.jobId,
    };
  } catch (error) {
    await releaseJobLock(jobLockKey, jobLockToken).catch((releaseError) => {
      console.error(
        "Failed to release auction dispatch lock:",
        releaseError.message,
      );
    });

    throw error;
  }
};

const scanExpiredAuctions = async () => {
  if (isScanning || isStopping || !redisClient.isReady) {
    return;
  }

  isScanning = true;

  const lockToken = randomUUID();

  let lockAcquired = false;
  let lockLost = false;
  let lockRenewalTimer = null;

  try {
    const lockResult = await redisClient.set(LOCK_KEY, lockToken, {
      NX: true,
      EX: LOCK_TTL_SECONDS,
    });

    if (lockResult !== "OK") {
      return;
    }

    lockAcquired = true;

    lockRenewalTimer = setInterval(async () => {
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
          console.error("Auction scheduler lock was lost.");
        }
      } catch (error) {
        lockLost = true;

        console.error("Failed to renew auction scheduler lock:", error.message);
      }
    }, LOCK_RENEW_INTERVAL_MS);

    lockRenewalTimer.unref();

    const now = new Date();

    // First activate auctions whose scheduled start time has arrived.
    const activatedCount = await activateScheduledAuctions(now);

    if (activatedCount > 0) {
      console.log(
        `Auction activation scheduler activated ${activatedCount} auction(s).`,
      );
    }

    if (lockLost || isStopping) {
      return;
    }

    // Then dispatch jobs for expired live auctions.
    const expiredAuctions = await Auction.find({
      status: "live",
      endTime: { $lte: now },
    })
      .select("_id")
      .sort({ endTime: 1 })
      .limit(BATCH_SIZE)
      .lean();

    if (expiredAuctions.length === 0) {
      return;
    }

    if (lockLost || isStopping) {
      return;
    }

    console.log(
      `Auction closing scheduler found ${expiredAuctions.length} expired auction(s).`,
    );

    const results = await Promise.allSettled(
      expiredAuctions.map((auction) =>
        publishJobWithLock(auction._id.toString()),
      ),
    );

    const publishedJobs = results.filter(
      (result) =>
        result.status === "fulfilled" && result.value.status === "published",
    ).length;

    const skippedJobs = results.filter(
      (result) =>
        result.status === "fulfilled" && result.value.status === "skipped",
    ).length;

    const failedJobs = results.filter(
      (result) => result.status === "rejected",
    ).length;

    console.log(
      `Auction closing jobs: published=${publishedJobs}, skipped=${skippedJobs}, failed=${failedJobs}.`,
    );
  } catch (error) {
    console.error("Auction closing scheduler error:", error.message);
  } finally {
    if (lockRenewalTimer) {
      clearInterval(lockRenewalTimer);
    }

    if (lockAcquired && redisClient.isReady) {
      try {
        await releaseJobLock(LOCK_KEY, lockToken);
      } catch (error) {
        console.error(
          "Failed to release auction scheduler lock:",
          error.message,
        );
      }
    }

    isScanning = false;
  }
};

export const startAuctionClosingScheduler = ({
  onAuctionsActivated = null,
} = {}) => {
  if (schedulerTimer) {
    console.log("Auction closing scheduler is already running.");
    return;
  }

  if (!redisClient.isReady) {
    throw new Error(
      "Redis must be connected before starting the auction closing scheduler.",
    );
  }

  onAuctionsActivatedCallback = onAuctionsActivated;
  isStopping = false;

  console.log("Auction closing scheduler started.");

  // Recover scheduled and expired auctions after a backend restart.
  void scanExpiredAuctions();

  schedulerTimer = setInterval(() => {
    void scanExpiredAuctions();
  }, SCHEDULER_INTERVAL);
};

export const stopAuctionClosingScheduler = async () => {
  isStopping = true;

  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }

  while (isScanning) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  onAuctionsActivatedCallback = null;

  console.log("Auction closing scheduler stopped.");
};
