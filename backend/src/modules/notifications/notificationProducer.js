import { randomUUID } from "node:crypto";

import { getRabbitMQChannel } from "../../config/rabbitmq.js";

import {
  NOTIFICATION_EXCHANGE,
  NOTIFICATION_ROUTING_KEY,
  setupNotificationQueue,
} from "../../config/notificationQueue.js";

const MAX_PUBLISH_ATTEMPTS = 3;

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const validateNotification = (notification) => {
  if (
    !notification ||
    typeof notification !== "object" ||
    Array.isArray(notification)
  ) {
    throw new Error("A valid notification payload is required.");
  }

  const requiredFields = ["userId", "type", "title", "message"];

  for (const field of requiredFields) {
    if (
      notification[field] === undefined ||
      notification[field] === null ||
      notification[field] === ""
    ) {
      throw new Error(`Notification field '${field}' is required.`);
    }
  }

  if (
    notification.eventId !== undefined &&
    (typeof notification.eventId !== "string" ||
      notification.eventId.trim() === "")
  ) {
    throw new Error("Notification eventId must be a non-empty string.");
  }
};

export const createNotificationPublisher = ({
  getChannel = getRabbitMQChannel,
  setupQueue = setupNotificationQueue,
  wait = delay,
  createId = randomUUID,
  logger = console,
} = {}) => {
  const publish = async (notification) => {
    validateNotification(notification);

    await setupQueue();

    const channel = getChannel();

    const eventId = notification.eventId || createId();

    const payload = {
      eventId,
      userId: String(notification.userId),
      type: notification.type,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata || {},
      createdAt: new Date().toISOString(),
    };

    const message = Buffer.from(JSON.stringify(payload));

    for (let attempt = 1; attempt <= MAX_PUBLISH_ATTEMPTS; attempt++) {
      const publishAttemptId = createId();

      let returnedMessage = null;

      const handleReturnedMessage = (returned) => {
        if (returned.properties?.messageId === publishAttemptId) {
          returnedMessage = returned;
        }
      };

      channel.on("return", handleReturnedMessage);

      try {
        await channel.publish(
          NOTIFICATION_EXCHANGE,
          NOTIFICATION_ROUTING_KEY,
          message,
          {
            persistent: true,
            mandatory: true,
            contentType: "application/json",
            messageId: publishAttemptId,
            timestamp: Date.now(),
            headers: {
              retryCount: 0,
              eventId,
            },
          },
        );

        if (returnedMessage) {
          const error = new Error(
            `RabbitMQ could not route notification ${eventId}: ${
              returnedMessage.fields?.replyText || "No matching queue binding."
            }`,
          );

          error.code = "RABBITMQ_UNROUTABLE_MESSAGE";
          error.replyCode = returnedMessage.fields?.replyCode;
          error.replyText = returnedMessage.fields?.replyText;
          error.exchange = returnedMessage.fields?.exchange;
          error.routingKey = returnedMessage.fields?.routingKey;

          throw error;
        }

        return {
          success: true,
          eventId,
          message: "Notification published successfully.",
        };
      } catch (error) {
        logger.error(
          `Notification publish attempt ${attempt} failed:`,
          error.message,
        );

        if (
          error.code === "RABBITMQ_UNROUTABLE_MESSAGE" ||
          attempt === MAX_PUBLISH_ATTEMPTS
        ) {
          throw error;
        }

        await wait(1000);
      } finally {
        channel.removeListener("return", handleReturnedMessage);
      }
    }

    throw new Error("Unable to publish notification.");
  };

  return { publish };
};

const notificationPublisher = createNotificationPublisher();

export const publishNotification = notificationPublisher.publish;
