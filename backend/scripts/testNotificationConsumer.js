import "dotenv/config";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

import Notification from "../src/models/Notification.js";

import {
  connectRabbitMQ,
  closeRabbitMQ,
  getRabbitMQChannel,
} from "../src/config/rabbitmq.js";

import { createNotificationConsumer } from "../src/modules/notifications/notificationConsumer.js";

const TEST_DATABASE_NAME = "bidsphere_test";

const testId = randomUUID();
const exchange = `bidsphere.test.notification.${testId}`;
const queue = `bidsphere.test.notification.queue.${testId}`;
const routingKey = `notification.test.${testId}`;

const eventId = `notification-consumer-test-${testId}`;
const userId = new mongoose.Types.ObjectId().toString();

let channel;
let consumer;
let exchangeCreated = false;
let queueCreated = false;

const sleep = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const waitFor = async (check, timeoutMs = 10000) => {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const result = await check();

    if (result) {
      return result;
    }

    await sleep(100);
  }

  throw new Error("Timed out waiting for notification consumer.");
};

const cleanup = async () => {
  if (consumer) {
    await consumer.stop().catch((error) => {
      console.error("Consumer shutdown error:", error.message);
    });

    consumer = null;
  }

  if (channel) {
    if (queueCreated) {
      await channel.deleteQueue(queue).catch(() => {});
    }

    if (exchangeCreated) {
      await channel.deleteExchange(exchange).catch(() => {});
    }
  }

  if (
    mongoose.connection.readyState !== 0 &&
    mongoose.connection.name === TEST_DATABASE_NAME
  ) {
    await Notification.deleteMany({
      eventId: {
        $in: [eventId],
      },
    }).catch(() => {});
  }

  await closeRabbitMQ().catch(() => {});
  await mongoose.disconnect().catch(() => {});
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

  try {
    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    if (mongoose.connection.name !== TEST_DATABASE_NAME) {
      throw new Error(
        `Connected to unexpected database: ${mongoose.connection.name}`,
      );
    }

    console.log(`Connected to isolated database: ${mongoose.connection.name}`);

    await Notification.init();

    await connectRabbitMQ();

    channel = getRabbitMQChannel();

    console.log("Connected to RabbitMQ.");

    // Create isolated test exchange and queue.
    await channel.assertExchange(exchange, "direct", {
      durable: false,
      autoDelete: true,
    });

    exchangeCreated = true;

    await channel.assertQueue(queue, {
      durable: false,
      exclusive: true,
      autoDelete: false,
    });

    queueCreated = true;

    await channel.bindQueue(queue, exchange, routingKey);

    // Never initialize or consume the production notification queue.
    consumer = createNotificationConsumer({
      setupQueue: async () => {},
      queueName: queue,
      logger: {
        log() {},
        error: (...args) => console.error(...args),
      },
    });

    await consumer.start();

    console.log("Test notification consumer started.");

    const payload = {
      eventId,
      userId,
      type: "SYSTEM",
      title: "Integration test notification",
      message: "RabbitMQ consumer persistence test.",
      metadata: {
        test: true,
      },
    };

    // Test 1: Consumer receives and persists a valid notification.
    await channel.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      {
        contentType: "application/json",
        persistent: false,
        mandatory: true,
        messageId: randomUUID(),
      },
    );

    const savedNotification = await waitFor(() =>
      Notification.findOne({ eventId }).lean(),
    );

    assert.ok(savedNotification);
    assert.equal(savedNotification.userId.toString(), userId);
    assert.equal(savedNotification.type, "SYSTEM");
    assert.equal(savedNotification.title, payload.title);
    assert.equal(savedNotification.message, payload.message);

    console.log("PASS: Consumer persisted a valid notification in MongoDB.");

    // Test 2: Duplicate eventId must not create another notification.
    await channel.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      {
        contentType: "application/json",
        persistent: false,
        mandatory: true,
        messageId: randomUUID(),
      },
    );

    // Stop waits for in-flight messages to finish processing.
    await consumer.stop();
    consumer = null;

    const queueState = await channel.checkQueue(queue);

    assert.equal(
      queueState.messageCount,
      0,
      "Duplicate message should have been consumed.",
    );

    const duplicateCount = await Notification.countDocuments({
      eventId,
    });

    assert.equal(
      duplicateCount,
      1,
      "Duplicate eventId must not create another notification.",
    );

    console.log(
      "PASS: Duplicate eventId was consumed without creating another notification.",
    );

    console.log("All notification consumer integration tests passed.");
  } finally {
    await cleanup();
  }
};

runTests().catch((error) => {
  console.error("Notification consumer integration test failed:", error);
  process.exitCode = 1;
});
