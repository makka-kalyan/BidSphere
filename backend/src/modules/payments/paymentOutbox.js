import { randomUUID } from "node:crypto";

import redisClient from "../../config/redis.js";
import PaymentOutboxEvent from "../../models/PaymentOutboxEvent.js";
import { publishNotification } from "../notifications/notificationProducer.js";

const DISPATCH_INTERVAL = 5000;
const BATCH_SIZE = 10;

const LOCK_KEY = "bidsphere:payment:outbox-lock";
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

export const createPaymentOutboxDispatcher = ({
  redis = redisClient,
  outboxModel = PaymentOutboxEvent,
  publish = publishNotification,
  lockKey = LOCK_KEY,
  dispatchIntervalMs = DISPATCH_INTERVAL,
  batchSize = BATCH_SIZE,
  lockTtlSeconds = LOCK_TTL_SECONDS,
  lockRenewIntervalMs = LOCK_RENEW_INTERVAL_MS,
  maxRetryDelayMs = MAX_RETRY_DELAY_MS,
  logger = console,
} = {}) => {
  if (!redis || !outboxModel || typeof publish !== "function") {
    throw new Error("Payment outbox dependencies are invalid.");
  }

  let dispatcherTimer = null;
  let isDispatching = false;
  let isStopping = false;

  const dispatchPendingEvents = async () => {
    if (isDispatching || isStopping || !redis.isReady) {
      return;
    }

    isDispatching = true;

    const lockToken = randomUUID();

    let lockAcquired = false;
    let lockLost = false;
    let lockRenewalTimer = null;

    try {
      const lockResult = await redis.set(lockKey, lockToken, {
        NX: true,
        EX: lockTtlSeconds,
      });

      if (lockResult !== "OK") {
        return;
      }

      lockAcquired = true;

      lockRenewalTimer = setInterval(async () => {
        try {
          if (!redis.isReady) {
            lockLost = true;
            return;
          }

          const renewed = await redis.eval(LOCK_RENEW_SCRIPT, {
            keys: [lockKey],
            arguments: [lockToken, String(lockTtlSeconds)],
          });

          if (renewed !== 1) {
            lockLost = true;
            logger.error("Payment outbox lock was lost.");
          }
        } catch (error) {
          lockLost = true;

          logger.error("Failed to renew payment outbox lock:", error.message);
        }
      }, lockRenewIntervalMs);

      lockRenewalTimer.unref();

      const pendingEvents = await outboxModel
        .find({
          publishedAt: null,
          nextAttemptAt: { $lte: new Date() },
        })
        .sort({ createdAt: 1 })
        .limit(batchSize)
        .lean();

      for (const event of pendingEvents) {
        if (lockLost || isStopping) {
          logger.log(
            "Stopping payment outbox batch because its lock is unavailable.",
          );
          break;
        }

        try {
          await publish({
            eventId: event.eventId,
            userId: event.userId,
            type: event.type,
            title: event.title,
            message: event.message,
            metadata: event.metadata,
          });

          await outboxModel.updateOne(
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

          logger.log(`Payment notification dispatched: ${event.eventId}`);
        } catch (error) {
          const nextAttemptNumber = event.attempts + 1;

          const retryDelayMs = Math.min(
            1000 * 2 ** Math.min(nextAttemptNumber, 10),
            maxRetryDelayMs,
          );

          const nextAttemptAt = new Date(Date.now() + retryDelayMs);

          await outboxModel
            .updateOne(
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
            )
            .catch((updateError) => {
              logger.error(
                "Failed to record payment outbox delivery error:",
                updateError.message,
              );
            });

          logger.error(
            `Payment notification dispatch failed (${event.eventId}).`,
            `Retry scheduled in ${Math.round(retryDelayMs / 1000)} seconds.`,
            error.message,
          );
        }
      }
    } catch (error) {
      logger.error("Payment outbox dispatcher failed:", error.message);
    } finally {
      if (lockRenewalTimer) {
        clearInterval(lockRenewalTimer);
      }

      if (lockAcquired && redis.isReady) {
        try {
          await redis.eval(LOCK_RELEASE_SCRIPT, {
            keys: [lockKey],
            arguments: [lockToken],
          });
        } catch (error) {
          logger.error("Failed to release payment outbox lock:", error.message);
        }
      }

      isDispatching = false;
    }
  };

  const start = () => {
    if (dispatcherTimer) {
      return;
    }

    if (!redis.isReady) {
      throw new Error(
        "Redis must be connected before starting the payment outbox.",
      );
    }

    isStopping = false;

    logger.log("Payment outbox dispatcher started.");

    void dispatchPendingEvents();

    dispatcherTimer = setInterval(() => {
      void dispatchPendingEvents();
    }, dispatchIntervalMs);
  };

  const stop = async () => {
    isStopping = true;

    if (dispatcherTimer) {
      clearInterval(dispatcherTimer);
      dispatcherTimer = null;
    }

    while (isDispatching) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    logger.log("Payment outbox dispatcher stopped.");
  };

  return {
    start,
    stop,
    dispatchNow: dispatchPendingEvents,
  };
};

const paymentOutboxDispatcher = createPaymentOutboxDispatcher();

export const startPaymentOutbox = () => {
  paymentOutboxDispatcher.start();
};

export const stopPaymentOutbox = async () => {
  await paymentOutboxDispatcher.stop();
};
