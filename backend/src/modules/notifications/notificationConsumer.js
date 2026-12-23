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

const isValidNotification = (payload) => {
  return (
    payload &&
    typeof payload === "object" &&
    typeof payload.eventId === "string" &&
    typeof payload.userId === "string" &&
    typeof payload.type === "string" &&
    typeof payload.title === "string" &&
    typeof payload.message === "string"
  );
};

const saveNotification = async (payload) => {
  try {
    await Notification.updateOne(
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

const publishFailedMessage = async (wrapper, message, retryCount) => {
  const isFinalAttempt = retryCount >= MAX_RETRY_ATTEMPTS;

  if (isFinalAttempt) {
    await wrapper.publish(
      NOTIFICATION_DEAD_EXCHANGE,
      NOTIFICATION_DEAD_ROUTING_KEY,
      message.content,
      {
        persistent: true,
        contentType: message.properties.contentType,
        messageId: message.properties.messageId,
        headers: {
          ...message.properties.headers,
          retryCount,
          failureReason: "Maximum notification retry attempts exceeded",
        },
      },
    );

    return "dead";
  }

  await wrapper.publish(
    NOTIFICATION_EXCHANGE,
    "notification.retry",
    message.content,
    {
      persistent: true,
      contentType: message.properties.contentType,
      messageId: message.properties.messageId,
      expiration: String(NOTIFICATION_RETRY_DELAY),
      headers: {
        ...message.properties.headers,
        retryCount: retryCount + 1,
      },
    },
  );

  return "retry";
};

export const startNotificationConsumer = async () => {
  await setupNotificationQueue();

  const wrapper = getRabbitMQChannel();

  await wrapper.addSetup(async (rabbitChannel) => {
    await rabbitChannel.prefetch(10);

    await rabbitChannel.consume(
      NOTIFICATION_QUEUE,
      async (message) => {
        if (!message) {
          return;
        }

        const retryCount = Number(message.properties.headers?.retryCount || 0);

        try {
          const payload = JSON.parse(message.content.toString("utf8"));

          if (!isValidNotification(payload)) {
            throw new Error("Invalid notification message payload.");
          }

          await saveNotification(payload);

          rabbitChannel.ack(message);

          console.log(`Notification processed: ${payload.eventId}`);
        } catch (error) {
          console.error("Notification processing failed:", error.message);

          try {
            const result = await publishFailedMessage(
              wrapper,
              message,
              retryCount,
            );

            rabbitChannel.ack(message);

            console.log(
              `Notification moved to ${result} queue. Retry count: ${retryCount}`,
            );
          } catch (publishError) {
            console.error(
              "Failed to forward notification:",
              publishError.message,
            );

            rabbitChannel.nack(message, false, true);
          }
        }
      },
      {
        noAck: false,
      },
    );
  });

  console.log("Notification consumer started.");
};
