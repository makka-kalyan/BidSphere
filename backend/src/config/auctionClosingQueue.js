import { getRabbitMQChannel } from "./rabbitmq.js";

export const AUCTION_CLOSING_EXCHANGE = "bidsphere.auction-closing.exchange";

export const AUCTION_CLOSING_ROUTING_KEY = "auction.close";

export const AUCTION_CLOSING_QUEUE = "bidsphere.auction-closing";

export const AUCTION_CLOSING_RETRY_QUEUE = "bidsphere.auction-closing.retry";

export const AUCTION_CLOSING_DEAD_EXCHANGE =
  "bidsphere.auction-closing.dead.exchange";

export const AUCTION_CLOSING_DEAD_ROUTING_KEY = "auction.close.dead";

export const AUCTION_CLOSING_DEAD_QUEUE = "bidsphere.auction-closing.dead";

export const AUCTION_CLOSING_RETRY_DELAY = 30000;

export const setupAuctionClosingQueue = async () => {
  const channel = getRabbitMQChannel();

  await channel.assertExchange(AUCTION_CLOSING_EXCHANGE, "direct", {
    durable: true,
  });

  await channel.assertExchange(AUCTION_CLOSING_DEAD_EXCHANGE, "direct", {
    durable: true,
  });

  await channel.assertQueue(AUCTION_CLOSING_QUEUE, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": AUCTION_CLOSING_DEAD_EXCHANGE,
      "x-dead-letter-routing-key": AUCTION_CLOSING_DEAD_ROUTING_KEY,
    },
  });

  await channel.assertQueue(AUCTION_CLOSING_RETRY_QUEUE, {
    durable: true,
    arguments: {
      "x-message-ttl": AUCTION_CLOSING_RETRY_DELAY,
      "x-dead-letter-exchange": AUCTION_CLOSING_EXCHANGE,
      "x-dead-letter-routing-key": AUCTION_CLOSING_ROUTING_KEY,
    },
  });

  await channel.assertQueue(AUCTION_CLOSING_DEAD_QUEUE, {
    durable: true,
  });

  await channel.bindQueue(
    AUCTION_CLOSING_QUEUE,
    AUCTION_CLOSING_EXCHANGE,
    AUCTION_CLOSING_ROUTING_KEY,
  );

  await channel.bindQueue(
    AUCTION_CLOSING_RETRY_QUEUE,
    AUCTION_CLOSING_EXCHANGE,
    "auction.close.retry",
  );

  await channel.bindQueue(
    AUCTION_CLOSING_DEAD_QUEUE,
    AUCTION_CLOSING_DEAD_EXCHANGE,
    AUCTION_CLOSING_DEAD_ROUTING_KEY,
  );

  console.log("RabbitMQ auction closing queues are ready.");
};
