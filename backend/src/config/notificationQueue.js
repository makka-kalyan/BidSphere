import { getRabbitMQChannel } from "./rabbitmq.js";

export const NOTIFICATION_EXCHANGE = "bidsphere.notifications.exchange";
export const NOTIFICATION_ROUTING_KEY = "notification.created";

export const NOTIFICATION_QUEUE = "bidsphere.notifications";
export const NOTIFICATION_RETRY_QUEUE = "bidsphere.notifications.retry";
export const NOTIFICATION_DEAD_QUEUE = "bidsphere.notifications.dead";

export const NOTIFICATION_DEAD_EXCHANGE =
  "bidsphere.notifications.dead.exchange";

export const NOTIFICATION_DEAD_ROUTING_KEY = "notification.dead";

export const NOTIFICATION_RETRY_DELAY = 30000;

export const setupNotificationQueue = async () => {
  const channel = getRabbitMQChannel();

  await channel.assertExchange(NOTIFICATION_EXCHANGE, "direct", {
    durable: true,
  });

  await channel.assertExchange(NOTIFICATION_DEAD_EXCHANGE, "direct", {
    durable: true,
  });

  await channel.assertQueue(NOTIFICATION_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": NOTIFICATION_DEAD_EXCHANGE,
      "x-dead-letter-routing-key": NOTIFICATION_DEAD_ROUTING_KEY,
    },
  });

  await channel.assertQueue(NOTIFICATION_RETRY_QUEUE, {
    durable: true,
    arguments: {
      "x-message-ttl": NOTIFICATION_RETRY_DELAY,
      "x-dead-letter-exchange": NOTIFICATION_EXCHANGE,
      "x-dead-letter-routing-key": NOTIFICATION_ROUTING_KEY,
    },
  });

  await channel.assertQueue(NOTIFICATION_DEAD_QUEUE, {
    durable: true,
  });

  await channel.bindQueue(
    NOTIFICATION_QUEUE,
    NOTIFICATION_EXCHANGE,
    NOTIFICATION_ROUTING_KEY,
  );

  await channel.bindQueue(
    NOTIFICATION_RETRY_QUEUE,
    NOTIFICATION_EXCHANGE,
    "notification.retry",
  );

  await channel.bindQueue(
    NOTIFICATION_DEAD_QUEUE,
    NOTIFICATION_DEAD_EXCHANGE,
    NOTIFICATION_DEAD_ROUTING_KEY,
  );

  console.log("RabbitMQ notification queues are ready.");
};
