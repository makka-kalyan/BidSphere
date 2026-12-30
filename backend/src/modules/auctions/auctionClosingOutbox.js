import { randomUUID } from "node:crypto";

import redisClient from "../../config/redis.js";
import AuctionClosingEvent from "../../models/AuctionClosingEvent.js";
import { publishNotification } from "../notifications/notificationProducer.js";

const DISPATCH_INTERVAL = 5000;
const BATCH_SIZE = 10;

const LOCK_KEY = "bidsphere:auction-closing:outbox-lock";
const LOCK_TTL_SECONDS = 120;
const LOCK_RENEW_INTERVAL_MS = 30000;

const MAX_RETRY_DELAY_MS = 15 * 60 * 1000;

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

let dispatcherTimer = null;
let isDispatching = false;
let isStopping = false;

const dispatchPendingEvents = async (eventIds) => {
  if (isDispatching || isStopping || !redisClient.isReady) {
    return;
  }

  isDispatching = true;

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
          console.error("Auction closing outbox lock was lost.");
        }
      } catch (error) {
        lockLost = true;

        console.error(
          "Failed to renew auction closing outbox lock:",
          error.message,
        );
      }
    }, LOCK_RENEW_INTERVAL_MS);

    lockRenewalTimer.unref();

    const query = {
      publishedAt: null,
      nextAttemptAt: { $lte: new Date() },
    };

    if (eventIds !== undefined) {
      query.eventId = { $in: eventIds };
    }

    const pendingEvents = await AuctionClosingEvent.find(query)
      .sort({ createdAt: 1 })
      .limit(BATCH_SIZE)
      .lean();

    for (const event of pendingEvents) {
      if (lockLost || isStopping) {
        console.log("Stopping outbox batch because its lock is unavailable.");
        break;
      }

      try {
        await publishNotification({
          eventId: event.eventId,
          userId: event.userId,
          type: event.type,
          title: event.title,
          message: event.message,
          metadata: event.metadata,
        });

        await AuctionClosingEvent.updateOne(
          {
            _id: event._id,
            publishedAt: null,
          },
          {
            $set: {
              publishedAt: new Date(),
              nextAttemptAt: null,
              lastError: null,
            },
            $inc: {
              attempts: 1,
            },
          },
        );

        console.log(
          `Auction closing notification dispatched: ${event.eventId}`,
        );
      } catch (error) {
        const nextAttemptNumber = event.attempts + 1;

        const retryDelayMs = Math.min(
          1000 * 2 ** Math.min(nextAttemptNumber, 10),
          MAX_RETRY_DELAY_MS,
        );

        const nextAttemptAt = new Date(Date.now() + retryDelayMs);

        await AuctionClosingEvent.updateOne(
          {
            _id: event._id,
            publishedAt: null,
          },
          {
            $set: {
              lastError: String(error.message).slice(0, 1000),
              nextAttemptAt,
            },
            $inc: {
              attempts: 1,
            },
          },
        ).catch((updateError) => {
          console.error(
            "Failed to record outbox delivery error:",
            updateError.message,
          );
        });

        console.error(
          `Auction closing notification dispatch failed (${event.eventId}).`,
          `Retry scheduled in ${Math.round(retryDelayMs / 1000)} seconds.`,
          error.message,
        );
      }
    }
  } catch (error) {
    console.error("Auction closing outbox dispatcher failed:", error.message);
  } finally {
    if (lockRenewalTimer) {
      clearInterval(lockRenewalTimer);
    }

    if (lockAcquired && redisClient.isReady) {
      try {
        await redisClient.eval(LOCK_RELEASE_SCRIPT, {
          keys: [LOCK_KEY],
          arguments: [lockToken],
        });
      } catch (error) {
        console.error(
          "Failed to release auction closing outbox lock:",
          error.message,
        );
      }
    }

    isDispatching = false;
  }
};

export const startAuctionClosingOutbox = (options = {}) => {
  if (dispatcherTimer) {
    return;
  }

  if (!redisClient.isReady) {
    throw new Error(
      "Redis must be connected before starting the auction closing outbox.",
    );
  }

  const { eventIds } = options;

  if (
    eventIds !== undefined &&
    (!Array.isArray(eventIds) ||
      eventIds.length === 0 ||
      eventIds.some(
        (eventId) => typeof eventId !== "string" || !eventId.trim(),
      ))
  ) {
    throw new Error(
      "Outbox eventIds must be a non-empty array of valid strings.",
    );
  }

  isStopping = false;

  console.log(
    eventIds
      ? `Auction closing outbox dispatcher started for ${eventIds.length} event(s).`
      : "Auction closing outbox dispatcher started.",
  );

  void dispatchPendingEvents(eventIds);

  dispatcherTimer = setInterval(() => {
    void dispatchPendingEvents(eventIds);
  }, DISPATCH_INTERVAL);
};

export const stopAuctionClosingOutbox = async () => {
  isStopping = true;

  if (dispatcherTimer) {
    clearInterval(dispatcherTimer);
    dispatcherTimer = null;
  }

  while (isDispatching) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  console.log("Auction closing outbox dispatcher stopped.");
};
