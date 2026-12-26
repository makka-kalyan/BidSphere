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

export const publishNotification = async (notification) => {
  if (!notification || typeof notification !== "object") {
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

  await setupNotificationQueue();

  const channel = getRabbitMQChannel();

  // Reuse the supplied ID for outbox retries.
  const eventId = notification.eventId || randomUUID();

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
    try {
      await channel.publish(
        NOTIFICATION_EXCHANGE,
        NOTIFICATION_ROUTING_KEY,
        message,
        {
          persistent: true,
          contentType: "application/json",
          messageId: eventId,
          timestamp: Date.now(),
          headers: {
            retryCount: 0,
          },
        },
      );

      return {
        success: true,
        eventId,
        message: "Notification published successfully.",
      };
    } catch (error) {
      console.error(
        `Notification publish attempt ${attempt} failed:`,
        error.message,
      );

      if (attempt === MAX_PUBLISH_ATTEMPTS) {
        throw error;
      }

      await delay(1000);
    }
  }

  throw new Error("Unable to publish notification.");
};
