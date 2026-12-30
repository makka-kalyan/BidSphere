import { EventEmitter } from "node:events";

import test from "node:test";
import assert from "node:assert/strict";

import { createNotificationPublisher } from "../../src/modules/notifications/notificationProducer.js";

const createFakeChannel = (publishHandler) => {
  const channel = new EventEmitter();

  channel.publish = publishHandler;

  return channel;
};

const validNotification = {
  eventId: "test-notification-001",
  userId: "user-123",
  type: "BID_PLACED",
  title: "New bid",
  message: "A new bid was placed.",
  metadata: {
    auctionId: "auction-123",
  },
};

const createDependencies = (channel, overrides = {}) => ({
  getChannel: () => channel,
  setupQueue: async () => {},
  wait: async () => {},
  createId: (() => {
    let count = 0;
    return () => `attempt-${++count}`;
  })(),
  logger: {
    error: () => {},
  },
  ...overrides,
});

test("publishes a valid notification with stable eventId and unique messageId", async () => {
  const publishedMessages = [];

  const channel = createFakeChannel(
    async (exchange, routingKey, message, options) => {
      publishedMessages.push({
        exchange,
        routingKey,
        payload: JSON.parse(message.toString()),
        options,
      });
    },
  );

  const publisher = createNotificationPublisher(createDependencies(channel));

  const result = await publisher.publish(validNotification);

  assert.equal(result.success, true);
  assert.equal(result.eventId, validNotification.eventId);

  assert.equal(publishedMessages.length, 1);

  const published = publishedMessages[0];

  assert.equal(published.payload.eventId, validNotification.eventId);
  assert.equal(published.payload.userId, "user-123");

  assert.equal(published.options.mandatory, true);
  assert.equal(published.options.persistent, true);
  assert.equal(published.options.messageId, "attempt-1");

  assert.notEqual(published.options.messageId, published.payload.eventId);

  assert.equal(published.options.headers.eventId, validNotification.eventId);

  assert.equal(channel.listenerCount("return"), 0);
});

test("retries temporary publishing failures with a new messageId", async () => {
  const publishedMessages = [];
  let publishAttempts = 0;
  let waitCalls = 0;

  const channel = createFakeChannel(
    async (exchange, routingKey, message, options) => {
      publishAttempts++;

      publishedMessages.push(options);

      if (publishAttempts === 1) {
        throw new Error("Temporary RabbitMQ failure.");
      }
    },
  );

  const publisher = createNotificationPublisher(
    createDependencies(channel, {
      wait: async (milliseconds) => {
        assert.equal(milliseconds, 1000);
        waitCalls++;
      },
    }),
  );

  const result = await publisher.publish(validNotification);

  assert.equal(result.success, true);
  assert.equal(publishAttempts, 2);
  assert.equal(waitCalls, 1);

  assert.equal(publishedMessages[0].messageId, "attempt-1");
  assert.equal(publishedMessages[1].messageId, "attempt-2");

  assert.notEqual(
    publishedMessages[0].messageId,
    publishedMessages[1].messageId,
  );

  assert.equal(channel.listenerCount("return"), 0);
});

test("rejects unroutable messages without retrying", async () => {
  let publishAttempts = 0;

  const channel = createFakeChannel(
    async (exchange, routingKey, message, options) => {
      publishAttempts++;

      channel.emit("return", {
        content: message,
        properties: {
          messageId: options.messageId,
        },
        fields: {
          replyCode: 312,
          replyText: "NO_ROUTE",
          exchange,
          routingKey,
        },
      });
    },
  );

  const publisher = createNotificationPublisher(createDependencies(channel));

  await assert.rejects(publisher.publish(validNotification), (error) => {
    assert.equal(error.code, "RABBITMQ_UNROUTABLE_MESSAGE");
    assert.equal(error.replyCode, 312);
    assert.equal(error.replyText, "NO_ROUTE");

    return true;
  });

  assert.equal(publishAttempts, 1);
  assert.equal(channel.listenerCount("return"), 0);
});

test("rejects invalid notification payloads before queue setup", async () => {
  let setupCalls = 0;

  const channel = createFakeChannel(async () => {});

  const publisher = createNotificationPublisher(
    createDependencies(channel, {
      setupQueue: async () => {
        setupCalls++;
      },
    }),
  );

  await assert.rejects(
    publisher.publish({
      userId: "user-123",
      type: "BID_PLACED",
      title: "New bid",
    }),
    /Notification field 'message' is required/,
  );

  await assert.rejects(
    publisher.publish({
      ...validNotification,
      eventId: " ",
    }),
    /eventId must be a non-empty string/,
  );

  await assert.rejects(
    publisher.publish(null),
    /valid notification payload is required/,
  );

  assert.equal(setupCalls, 0);
});

test("stops after three failed publishing attempts", async () => {
  let publishAttempts = 0;
  let waitCalls = 0;

  const channel = createFakeChannel(async () => {
    publishAttempts++;
    throw new Error("RabbitMQ unavailable.");
  });

  const publisher = createNotificationPublisher(
    createDependencies(channel, {
      wait: async () => {
        waitCalls++;
      },
    }),
  );

  await assert.rejects(
    publisher.publish(validNotification),
    /RabbitMQ unavailable/,
  );

  assert.equal(publishAttempts, 3);
  assert.equal(waitCalls, 2);
  assert.equal(channel.listenerCount("return"), 0);
});
