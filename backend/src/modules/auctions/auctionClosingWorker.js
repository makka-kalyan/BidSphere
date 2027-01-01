import { getRabbitMQChannel } from "../../config/rabbitmq.js";

import {
  AUCTION_CLOSING_QUEUE,
  AUCTION_CLOSING_EXCHANGE,
  AUCTION_CLOSING_DEAD_EXCHANGE,
  AUCTION_CLOSING_DEAD_ROUTING_KEY,
  AUCTION_CLOSING_RETRY_DELAY,
  setupAuctionClosingQueue,
} from "../../config/auctionClosingQueue.js";

import closeAuction from "./auctionClosingService.js";

const MAX_RETRY_ATTEMPTS = 5;

let consumerTag = null;
let isStopping = false;
let startPromise = null;
let stopPromise = null;
let onAuctionClosedCallback = null;

const inFlightJobs = new Set();

const isValidJob = (payload) => {
  return (
    payload &&
    typeof payload === "object" &&
    typeof payload.jobId === "string" &&
    typeof payload.auctionId === "string"
  );
};

const publishFailedJob = async (wrapper, message, retryCount) => {
  const isFinalAttempt = retryCount >= MAX_RETRY_ATTEMPTS;

  if (isFinalAttempt) {
    await wrapper.publish(
      AUCTION_CLOSING_DEAD_EXCHANGE,
      AUCTION_CLOSING_DEAD_ROUTING_KEY,
      message.content,
      {
        persistent: true,
        contentType: message.properties.contentType,
        messageId: message.properties.messageId,
        headers: {
          ...message.properties.headers,
          retryCount,
          failureReason: "Maximum auction closing retry attempts exceeded",
        },
      },
    );

    return "dead";
  }

  await wrapper.publish(
    AUCTION_CLOSING_EXCHANGE,
    "auction.close.retry",
    message.content,
    {
      persistent: true,
      contentType: message.properties.contentType,
      messageId: message.properties.messageId,
      expiration: String(AUCTION_CLOSING_RETRY_DELAY),
      headers: {
        ...message.properties.headers,
        retryCount: retryCount + 1,
      },
    },
  );

  return "retry";
};

const processAuctionClosingJob = async (wrapper, message) => {
  const retryCount = Number(message.properties.headers?.retryCount || 0);

  try {
    const payload = JSON.parse(message.content.toString("utf8"));

    if (!isValidJob(payload)) {
      throw new Error("Invalid auction closing job payload.");
    }

    const result = await closeAuction(payload.auctionId);

    if (result.status === "not_due") {
      console.log(`Auction is not due for closing yet: ${payload.auctionId}`);
    } else if (result.status === "closed") {
      console.log(`Auction closed successfully: ${payload.auctionId}`);

      if (typeof onAuctionClosedCallback === "function") {
        try {
          onAuctionClosedCallback(result);
        } catch (emitError) {
          console.error(
            `Failed to broadcast auction closure for ${payload.auctionId}:`,
            emitError.message,
          );
        }
      }
    } else {
      console.log(
        `Auction closing job completed with status '${result.status}': ${payload.auctionId}`,
      );
    }

    wrapper.ack(message);
  } catch (error) {
    console.error("Auction closing job failed:", error.message);

    try {
      const result = await publishFailedJob(wrapper, message, retryCount);

      wrapper.ack(message);

      console.log(
        `Auction closing job moved to ${result} queue. Retry count: ${retryCount}`,
      );
    } catch (publishError) {
      console.error(
        "Failed to forward auction closing job:",
        publishError.message,
      );

      wrapper.nack(message, false, true);
    }
  }
};

const handleMessage = (wrapper, message) => {
  if (!message) {
    return;
  }

  if (isStopping) {
    wrapper.nack(message, false, true);
    return;
  }

  const jobPromise = processAuctionClosingJob(wrapper, message);

  inFlightJobs.add(jobPromise);

  jobPromise.finally(() => {
    inFlightJobs.delete(jobPromise);
  });
};

export const startAuctionClosingWorker = async ({
  onAuctionClosed = null,
} = {}) => {
  if (consumerTag) {
    return;
  }

  if (stopPromise) {
    await stopPromise;
  }

  if (startPromise) {
    return startPromise;
  }

  onAuctionClosedCallback = onAuctionClosed;

  startPromise = (async () => {
    await setupAuctionClosingQueue();

    const wrapper = getRabbitMQChannel();

    isStopping = false;

    const consumer = await wrapper.consume(
      AUCTION_CLOSING_QUEUE,
      (message) => {
        handleMessage(wrapper, message);
      },
      {
        noAck: false,
        prefetch: 5,
      },
    );

    consumerTag = consumer.consumerTag;

    console.log("Auction closing worker started.");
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

export const stopAuctionClosingWorker = async () => {
  if (stopPromise) {
    return stopPromise;
  }

  if (!consumerTag) {
    return;
  }

  stopPromise = (async () => {
    isStopping = true;

    const wrapper = getRabbitMQChannel();
    const activeConsumerTag = consumerTag;

    consumerTag = null;

    await wrapper.cancel(activeConsumerTag);

    await Promise.all([...inFlightJobs]);

    onAuctionClosedCallback = null;

    console.log("Auction closing worker stopped.");
  })();

  try {
    await stopPromise;
  } finally {
    stopPromise = null;
  }
};
