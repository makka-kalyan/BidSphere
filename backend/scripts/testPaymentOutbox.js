import "dotenv/config";

import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { createClient } from "redis";

import PaymentOutboxEvent from "../src/models/PaymentOutboxEvent.js";
import { createPaymentOutboxDispatcher } from "../src/modules/payments/paymentOutbox.js";

const TEST_DATABASE_NAME = "bidsphere_test";

const uniqueId = crypto.randomUUID();

const testPrefix = `bidsphere:test:payment-outbox:${uniqueId}`;

const lockKeys = {
  success: `${testPrefix}:success-lock`,
  failure: `${testPrefix}:failure-lock`,
  contention: `${testPrefix}:contention-lock`,
};

const eventIds = {
  success: `${testPrefix}:success-event`,
  failure: `${testPrefix}:failure-event`,
  contention: `${testPrefix}:contention-event`,
};

const redis = createClient({
  url: process.env.REDIS_TEST_URL || "redis://127.0.0.1:6379",
});

redis.on("error", (error) => {
  console.error("Test Redis client error:", error.message);
});

const silentLogger = {
  log() {},
  error() {},
};

const createFixture = async (eventId) => {
  return PaymentOutboxEvent.create({
    eventId,
    payment: new mongoose.Types.ObjectId(),
    auction: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    type: "PAYMENT_SUCCESS",
    title: "Payment successful",
    message: "Your auction payment was successful.",
    metadata: {
      test: true,
    },
    publishedAt: null,
    attempts: 0,
    nextAttemptAt: new Date(Date.now() - 1000),
    lastError: null,
  });
};

// Restrict every dispatcher to its own exact test event.
const createScopedOutboxModel = (eventId) => ({
  find: (query) =>
    PaymentOutboxEvent.find({
      ...query,
      eventId,
    }),

  updateOne: (filter, update) =>
    PaymentOutboxEvent.updateOne(
      {
        ...filter,
        eventId,
      },
      update,
    ),
});

const cleanup = async () => {
  await PaymentOutboxEvent.deleteMany({
    eventId: {
      $in: Object.values(eventIds),
    },
  });

  await redis.del(Object.values(lockKeys));
};

const runTests = async () => {
  const testUri = process.env.MONGODB_TEST_URI;

  if (!testUri) {
    throw new Error("MONGODB_TEST_URI is missing.");
  }

  const databaseName = testUri
    .split("?")[0]
    .replace(/\/+$/, "")
    .split("/")
    .pop();

  if (databaseName !== TEST_DATABASE_NAME) {
    throw new Error(`Refusing to run tests against database: ${databaseName}`);
  }

  await mongoose.connect(testUri, {
    serverSelectionTimeoutMS: 10000,
  });

  if (mongoose.connection.name !== TEST_DATABASE_NAME) {
    throw new Error(
      `Connected to unexpected database: ${mongoose.connection.name}`,
    );
  }

  console.log(`Connected to isolated database: ${mongoose.connection.name}`);

  await redis.connect();

  if (!redis.isReady) {
    throw new Error("Test Redis connection is not ready.");
  }

  console.log("Connected to Redis using isolated test lock keys.");

  try {
    await PaymentOutboxEvent.init();

    const publishedEvents = [];

    // Test 1: Successful dispatch.
    const successFixture = await createFixture(eventIds.success);

    const successDispatcher = createPaymentOutboxDispatcher({
      redis,
      outboxModel: createScopedOutboxModel(eventIds.success),
      lockKey: lockKeys.success,
      publish: async (payload) => {
        publishedEvents.push(payload);
      },
      logger: silentLogger,
    });

    await successDispatcher.dispatchNow();

    const successfulEvent = await PaymentOutboxEvent.findById(
      successFixture._id,
    );

    assert.ok(successfulEvent.publishedAt);
    assert.equal(successfulEvent.attempts, 1);
    assert.equal(successfulEvent.lastError, null);
    assert.equal(successfulEvent.nextAttemptAt, null);

    assert.equal(publishedEvents.length, 1);
    assert.equal(publishedEvents[0].eventId, eventIds.success);

    console.log(
      "PASS: Successful dispatch publishes event and marks it as published.",
    );

    // Test 2: Failed publishing schedules a retry.
    const failureFixture = await createFixture(eventIds.failure);

    const failureDispatcher = createPaymentOutboxDispatcher({
      redis,
      outboxModel: createScopedOutboxModel(eventIds.failure),
      lockKey: lockKeys.failure,
      publish: async () => {
        throw new Error("Intentional test publishing failure.");
      },
      logger: silentLogger,
    });

    const failureStartedAt = Date.now();

    await failureDispatcher.dispatchNow();

    const failedEvent = await PaymentOutboxEvent.findById(failureFixture._id);

    assert.equal(failedEvent.publishedAt, null);
    assert.equal(failedEvent.attempts, 1);

    assert.equal(failedEvent.lastError, "Intentional test publishing failure.");

    assert.ok(failedEvent.nextAttemptAt);

    assert.ok(failedEvent.nextAttemptAt.getTime() > failureStartedAt);

    console.log("PASS: Failed publishing records error and schedules retry.");

    // Test 3: Existing lock prevents concurrent processing.
    const contentionFixture = await createFixture(eventIds.contention);

    const lockToken = crypto.randomUUID();

    const acquired = await redis.set(lockKeys.contention, lockToken, {
      NX: true,
      EX: 120,
    });

    assert.equal(acquired, "OK");

    let contentionPublishCount = 0;

    const contentionDispatcher = createPaymentOutboxDispatcher({
      redis,
      outboxModel: createScopedOutboxModel(eventIds.contention),
      lockKey: lockKeys.contention,
      publish: async () => {
        contentionPublishCount += 1;
      },
      logger: silentLogger,
    });

    await contentionDispatcher.dispatchNow();

    const blockedEvent = await PaymentOutboxEvent.findById(
      contentionFixture._id,
    );

    assert.equal(contentionPublishCount, 0);
    assert.equal(blockedEvent.publishedAt, null);
    assert.equal(blockedEvent.attempts, 0);

    console.log(
      "PASS: Existing dispatcher lock prevents concurrent processing.",
    );

    console.log("\nAll payment outbox integration tests passed.");
  } finally {
    await cleanup();

    await redis.quit();
    await mongoose.disconnect();

    console.log("Test fixtures cleaned up.");
    console.log("Test Redis connection closed.");
    console.log("Test database connection closed.");
  }
};

runTests().catch(async (error) => {
  console.error("\nPayment outbox integration tests failed:", error);

  if (redis.isOpen) {
    await redis.quit().catch(() => {});
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect().catch(() => {});
  }

  process.exitCode = 1;
});
