import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

import { getRabbitMQChannel } from "../../config/rabbitmq.js";

import {
  AUCTION_CLOSING_EXCHANGE,
  AUCTION_CLOSING_ROUTING_KEY,
  setupAuctionClosingQueue,
} from "../../config/auctionClosingQueue.js";

const MAX_PUBLISH_ATTEMPTS = 3;

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const publishAuctionClosingJob = async (auctionId) => {
  if (!mongoose.isValidObjectId(auctionId)) {
    throw new Error("A valid auction ID is required.");
  }

  await setupAuctionClosingQueue();

  const channel = getRabbitMQChannel();

  const jobId = randomUUID();

  const payload = {
    jobId,
    auctionId: auctionId.toString(),
    createdAt: new Date().toISOString(),
  };

  const message = Buffer.from(JSON.stringify(payload));

  for (let attempt = 1; attempt <= MAX_PUBLISH_ATTEMPTS; attempt++) {
    try {
      await channel.publish(
        AUCTION_CLOSING_EXCHANGE,
        AUCTION_CLOSING_ROUTING_KEY,
        message,
        {
          persistent: true,
          contentType: "application/json",
          messageId: jobId,
          timestamp: Date.now(),
          headers: {
            retryCount: 0,
          },
        },
      );

      return {
        success: true,
        jobId,
        auctionId: auctionId.toString(),
      };
    } catch (error) {
      console.error(
        `Auction closing job publish attempt ${attempt} failed:`,
        error.message,
      );

      if (attempt === MAX_PUBLISH_ATTEMPTS) {
        throw error;
      }

      await delay(1000);
    }
  }

  throw new Error("Unable to publish auction closing job.");
};
