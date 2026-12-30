import { randomUUID } from "node:crypto";

import Notification from "../../models/Notification.js";

import { getRabbitMQChannel } from "../../config/rabbitmq.js";

import {
  NOTIFICATION_QUEUE,
  NOTIFICATION_EXCHANGE,
  NOTIFICATION_DEAD_EXCHANGE,
  NOTIFICATION_DEAD_ROUTING_KEY,
  NOTIFICATION_RETRY_DELAY,
  setupNotificationQueue,
} from "../../config/notificationQueue.js";

const MAX_RETRY_ATTEMPTS = 5;
const PREFETCH_COUNT = 10;

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const isValidNotification = (payload) =>
  payload &&
  typeof payload === "object" &&
  !Array.isArray(payload) &&
  typeof payload.eventId === "string" &&
  payload.eventId.trim().length > 0 &&
  typeof payload.userId === "string" &&
  /^[a-f\d]{24}$/i.test(payload.userId) &&
  typeof payload.type === "string" &&
  typeof payload.title === "string" &&
  payload.title.trim().length > 0 &&
  payload.title.length <= 120 &&
  typeof payload.message === "string" &&
  payload.message.trim().length > 0 &&
  payload.message.length <= 1000;

const getRetryCount = (message) => {
  const value = message.properties.headers?.retryCount ?? 0;

  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid notification retry count.");
  }

  return value;
};

const createUnroutableError = (returnedMessage, eventId) => {
  const error = new Error(`RabbitMQ could not route notification ${eventId}.`);

  error.code = "RABBITMQ_UNROUTABLE_MESSAGE";
  error.replyCode = returnedMessage.fields?.replyCode;
  error.replyText = returnedMessage.fields?.replyText;

  return error;
};

const publishAndConfirmRouting = async ({
  channel,
  exchange,
  routingKey,
  content,
  options,
  eventId,
  createId,
}) => {
  const publishAttemptId = createId();

  let returnedMessage = null;

  const handleReturnedMessage = (returned) => {
    if (returned.properties?.messageId === publishAttemptId) {
      returnedMessage = returned;
    }
  };

  channel.on("return", handleReturnedMessage);

  try {
    await channel.publish(exchange, routingKey, content, {
      ...options,
      mandatory: true,
      messageId: publishAttemptId,
    });

    if (returnedMessage) {
      throw createUnroutableError(returnedMessage, eventId);
    }
  } finally {
    channel.removeListener("return", handleReturnedMessage);
  }
};

export const createNotificationConsumer = ({
  getChannel = getRabbitMQChannel,
  setupQueue = setupNotificationQueue,
  notificationModel = Notification,
  createId = randomUUID,
  wait = delay,
  logger = console,
  maxRetryAttempts = MAX_RETRY_ATTEMPTS,
  prefetchCount = PREFETCH_COUNT,
  queueName = NOTIFICATION_QUEUE,
} = {}) => {
  let consumerTag = null;
  let isStopping = false;
  let startPromise = null;
  let stopPromise = null;

  const inFlightMessages = new Set();

  const saveNotification = async (payload) => {
    try {
      await notificationModel.updateOne(
        { eventId: payload.eventId },
        {
          $setOnInsert: {
            eventId: payload.eventId,
            userId: payload.userId,
            type: payload.type,
            title: payload.title,
            message: payload.message,
            metadata: payload.metadata || {},
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (error.code === 11000) {
        return;
      }

      throw error;
    }
  };

  const publishFailedMessage = async (
    channel,
    message,
    retryCount,
    eventId,
  ) => {
    const headers = message.properties.headers || {};

    if (retryCount >= maxRetryAttempts) {
      await publishAndConfirmRouting({
        channel,
        exchange: NOTIFICATION_DEAD_EXCHANGE,
        routingKey: NOTIFICATION_DEAD_ROUTING_KEY,
        content: message.content,
        options: {
          persistent: true,
          contentType: message.properties.contentType,
          headers: {
            ...headers,
            retryCount,
            failureReason: "Maximum notification retry attempts exceeded",
          },
        },
        eventId,
        createId,
      });

      return "dead";
    }

    await publishAndConfirmRouting({
      channel,
      exchange: NOTIFICATION_EXCHANGE,
      routingKey: "notification.retry",
      content: message.content,
      options: {
        persistent: true,
        contentType: message.properties.contentType,
        expiration: String(NOTIFICATION_RETRY_DELAY),
        headers: {
          ...headers,
          retryCount: retryCount + 1,
        },
      },
      eventId,
      createId,
    });

    return "retry";
  };

  const processNotification = async (channel, message) => {
    let retryCount = 0;
    let eventId = "unknown";

    try {
      const payload = JSON.parse(message.content.toString("utf8"));

      if (!isValidNotification(payload)) {
        throw new Error("Invalid notification message payload.");
      }

      eventId = payload.eventId;
      retryCount = getRetryCount(message);

      await saveNotification(payload);

      channel.ack(message);

      logger.log(`Notification processed: ${eventId}`);
    } catch (error) {
      logger.error("Notification processing failed:", error.message);

      if (error instanceof SyntaxError) {
        try {
          await publishFailedMessage(
            channel,
            message,
            maxRetryAttempts,
            eventId,
          );

          channel.ack(message);

          logger.error("Malformed notification moved to dead-letter queue.");
        } catch (publishError) {
          logger.error(
            "Failed to dead-letter malformed notification:",
            publishError.message,
          );

          channel.nack(message, false, true);
        }

        return;
      }

      try {
        if (retryCount < 0 || retryCount >= maxRetryAttempts) {
          const result = await publishFailedMessage(
            channel,
            message,
            maxRetryAttempts,
            eventId,
          );

          channel.ack(message);

          logger.error(`Notification moved to ${result} queue.`);

          return;
        }

        const result = await publishFailedMessage(
          channel,
          message,
          retryCount,
          eventId,
        );

        channel.ack(message);

        logger.log(
          `Notification moved to ${result} queue. Retry count: ${retryCount + 1}`,
        );
      } catch (publishError) {
        logger.error("Failed to forward notification:", publishError.message);

        channel.nack(message, false, true);
      }
    }
  };

  const handleMessage = (channel, message) => {
    if (!message) {
      return;
    }

    if (isStopping) {
      channel.nack(message, false, true);
      return;
    }

    const messagePromise = processNotification(channel, message);

    inFlightMessages.add(messagePromise);

    messagePromise.then(
      () => inFlightMessages.delete(messagePromise),
      (error) => {
        logger.error("Unexpected notification processing error:", error);

        inFlightMessages.delete(messagePromise);
      },
    );
  };

  const start = async () => {
    if (consumerTag) {
      return;
    }

    if (stopPromise) {
      await stopPromise;
    }

    if (startPromise) {
      return startPromise;
    }

    startPromise = (async () => {
      await setupQueue();

      const channel = getChannel();

      isStopping = false;

      const consumer = await channel.consume(
        queueName,
        (message) => handleMessage(channel, message),
        {
          noAck: false,
          prefetch: prefetchCount,
        },
      );

      consumerTag = consumer.consumerTag;

      logger.log(`Notification consumer started on ${queueName}.`);
    })();

    try {
      await startPromise;
    } catch (error) {
      consumerTag = null;
      throw error;
    } finally {
      startPromise = null;
    }
  };

  const stop = async () => {
    if (stopPromise) {
      return stopPromise;
    }

    stopPromise = (async () => {
      if (startPromise) {
        try {
          await startPromise;
        } catch {
          return;
        }
      }

      if (!consumerTag) {
        return;
      }

      isStopping = true;

      const channel = getChannel();
      const activeConsumerTag = consumerTag;

      await channel.cancel(activeConsumerTag);

      consumerTag = null;

      await Promise.all([...inFlightMessages]);

      logger.log("Notification consumer stopped.");
    })();

    try {
      await stopPromise;
    } finally {
      stopPromise = null;
    }
  };

  return {
    start,
    stop,
  };
};

const notificationConsumer = createNotificationConsumer();

export const startNotificationConsumer = notificationConsumer.start;

export const stopNotificationConsumer = notificationConsumer.stop;
