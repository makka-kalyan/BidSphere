import { EventEmitter } from "node:events";

import test from "node:test";
import assert from "node:assert/strict";

import { createNotificationConsumer } from "../../src/modules/notifications/notificationConsumer.js";

const validPayload = {
  eventId: "consumer-test-001",
  userId: "507f1f77bcf86cd799439011",
  type: "BID_PLACED",
  title: "New bid",
  message: "A new bid was placed.",
  metadata: {
    auctionId: "auction-123",
  },
};

const createMessage = (payload = validPayload, headers = {}) => ({
  content: Buffer.from(
    typeof payload === "string" ? payload : JSON.stringify(payload),
  ),
  properties: {
    contentType: "application/json",
    messageId: "original-message",
    headers,
  },
});

const createFakeChannel = () => {
  const channel = new EventEmitter();

  channel.acknowledged = [];
  channel.rejected = [];
  channel.published = [];
  channel.consumerCallback = null;

  channel.ack = (message) => {
    channel.acknowledged.push(message);
  };

  channel.nack = (message, allUpTo, requeue) => {
    channel.rejected.push({ message, allUpTo, requeue });
  };

  channel.publish = async (exchange, routingKey, content, options) => {
    channel.published.push({
      exchange,
      routingKey,
      content,
      options,
    });
  };

  channel.consume = async (queue, callback, options) => {
    channel.consumerCallback = callback;
    channel.consumeOptions = options;

    return {
      consumerTag: "test-consumer",
    };
  };

  channel.cancel = async (consumerTag) => {
    channel.cancelledConsumerTag = consumerTag;
  };

  return channel;
};

const createDependencies = (channel, overrides = {}) => ({
  getChannel: () => channel,
  setupQueue: async () => {},
  notificationModel: {
    updateOne: async () => ({ acknowledged: true }),
  },
  createId: (() => {
    let count = 0;
    return () => `test-publish-${++count}`;
  })(),
  logger: {
    log: () => {},
    error: () => {},
  },
  ...overrides,
});

const startAndProcess = async (consumer, channel, message) => {
  await consumer.start();

  channel.consumerCallback(message);

  await new Promise((resolve) => setImmediate(resolve));
};

test("saves a valid notification and acknowledges the message", async () => {
  const channel = createFakeChannel();

  let savedFilter;
  let savedDocument;

  const consumer = createNotificationConsumer(
    createDependencies(channel, {
      notificationModel: {
        updateOne: async (filter, update) => {
          savedFilter = filter;
          savedDocument = update.$setOnInsert;
          return { upsertedCount: 1 };
        },
      },
    }),
  );

  const message = createMessage();

  await startAndProcess(consumer, channel, message);

  assert.deepEqual(savedFilter, {
    eventId: validPayload.eventId,
  });

  assert.equal(savedDocument.userId, validPayload.userId);
  assert.equal(savedDocument.type, validPayload.type);

  assert.equal(channel.acknowledged.length, 1);
  assert.equal(channel.rejected.length, 0);

  await consumer.stop();
});

test("handles duplicate eventId without creating another notification", async () => {
  const channel = createFakeChannel();

  const consumer = createNotificationConsumer(
    createDependencies(channel, {
      notificationModel: {
        updateOne: async () => {
          const error = new Error("Duplicate event.");
          error.code = 11000;
          throw error;
        },
      },
    }),
  );

  const message = createMessage();

  await startAndProcess(consumer, channel, message);

  assert.equal(channel.acknowledged.length, 1);
  assert.equal(channel.published.length, 0);
  assert.equal(channel.rejected.length, 0);

  await consumer.stop();
});

test("forwards failed notifications to retry queue before acknowledging", async () => {
  const channel = createFakeChannel();

  const consumer = createNotificationConsumer(
    createDependencies(channel, {
      notificationModel: {
        updateOne: async () => {
          throw new Error("Temporary database failure.");
        },
      },
    }),
  );

  const message = createMessage();

  await startAndProcess(consumer, channel, message);

  assert.equal(channel.published.length, 1);

  const published = channel.published[0];

  assert.equal(published.exchange, "bidsphere.notifications.exchange");
  assert.equal(published.routingKey, "notification.retry");
  assert.equal(published.options.mandatory, true);
  assert.equal(published.options.expiration, "30000");
  assert.equal(published.options.headers.retryCount, 1);

  assert.equal(channel.acknowledged.length, 1);
  assert.equal(channel.rejected.length, 0);

  await consumer.stop();
});

test("moves notifications exceeding retry limit to dead-letter queue", async () => {
  const channel = createFakeChannel();

  const consumer = createNotificationConsumer(
    createDependencies(channel, {
      notificationModel: {
        updateOne: async () => {
          throw new Error("Database unavailable.");
        },
      },
    }),
  );

  const message = createMessage(validPayload, {
    retryCount: 5,
  });

  await startAndProcess(consumer, channel, message);

  assert.equal(channel.published.length, 1);

  const published = channel.published[0];

  assert.equal(published.exchange, "bidsphere.notifications.dead.exchange");
  assert.equal(published.routingKey, "notification.dead");
  assert.equal(published.options.mandatory, true);
  assert.equal(published.options.headers.retryCount, 5);

  assert.equal(channel.acknowledged.length, 1);
  assert.equal(channel.rejected.length, 0);

  await consumer.stop();
});

test("requeues original message when retry publishing fails", async () => {
  const channel = createFakeChannel();

  channel.publish = async () => {
    throw new Error("RabbitMQ publish failed.");
  };

  const consumer = createNotificationConsumer(
    createDependencies(channel, {
      notificationModel: {
        updateOne: async () => {
          throw new Error("Database unavailable.");
        },
      },
    }),
  );

  const message = createMessage();

  await startAndProcess(consumer, channel, message);

  assert.equal(channel.acknowledged.length, 0);
  assert.equal(channel.rejected.length, 1);
  assert.equal(channel.rejected[0].requeue, true);

  await consumer.stop();
});

test("rejects malformed JSON and forwards it to dead-letter queue", async () => {
  const channel = createFakeChannel();

  const consumer = createNotificationConsumer(createDependencies(channel));

  const message = createMessage("{invalid-json");

  await startAndProcess(consumer, channel, message);

  assert.equal(channel.published.length, 1);

  assert.equal(
    channel.published[0].exchange,
    "bidsphere.notifications.dead.exchange",
  );

  assert.equal(channel.acknowledged.length, 1);
  assert.equal(channel.rejected.length, 0);

  await consumer.stop();
});

test("starts with manual acknowledgements and prefetch limit", async () => {
  const channel = createFakeChannel();

  const consumer = createNotificationConsumer(createDependencies(channel));

  await consumer.start();

  assert.equal(channel.consumeOptions.noAck, false);
  assert.equal(channel.consumeOptions.prefetch, 10);

  await consumer.stop();

  assert.equal(channel.cancelledConsumerTag, "test-consumer");
});

test("stops consumer when shutdown is requested during startup", async () => {
  const channel = createFakeChannel();

  let resolveConsume;

  channel.consume = (queue, callback, options) => {
    channel.consumerCallback = callback;
    channel.consumeOptions = options;

    return new Promise((resolve) => {
      resolveConsume = resolve;
    });
  };

  const consumer = createNotificationConsumer(createDependencies(channel));

  const startupPromise = consumer.start();

  // Let setupQueue and channel.consume begin.
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(typeof resolveConsume, "function");

  // Request shutdown before RabbitMQ returns the consumer tag.
  const shutdownPromise = consumer.stop();

  // Now allow RabbitMQ consumer creation to finish.
  resolveConsume({
    consumerTag: "test-consumer",
  });

  await startupPromise;
  await shutdownPromise;

  assert.equal(channel.cancelledConsumerTag, "test-consumer");

  // Verify stop remains safe when called again.
  await consumer.stop();

  assert.equal(channel.cancelledConsumerTag, "test-consumer");
});
