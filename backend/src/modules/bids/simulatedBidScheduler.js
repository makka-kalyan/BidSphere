import { randomInt, randomUUID } from "node:crypto";

import redisClient from "../../config/redis.js";
import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";

import placeSimulatedBid from "./simulatedBidService.js";
import { getAutoAuctionConfig } from "../suppliers/autoAuctionConfig.js";

const SCHEDULER_INTERVAL_MS = 5000;
const BATCH_SIZE = 100;

const MIN_BID_DELAY_SECONDS = 20;
const MAX_BID_DELAY_SECONDS = 90;

const LOCK_KEY = "bidsphere:simulated-bid:scheduler-lock";
const LOCK_TTL_SECONDS = 120;
const LOCK_RENEW_INTERVAL_MS = 30000;

const AUCTION_STATE_PREFIX = "bidsphere:simulated-bid:auction:";
const AUCTION_STATE_TTL_SECONDS = 7200;

const LOCK_RELEASE_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

const LOCK_RENEW_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("EXPIRE", KEYS[1], ARGV[2])
  end
  return 0
`;

let schedulerTimer = null;
let isScanning = false;
let isStopping = false;
let onBidPlacedCallback = null;

const getAuctionStateKey = (auctionId) => `${AUCTION_STATE_PREFIX}${auctionId}`;

const shuffle = (items) => {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);

    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
};

const selectParticipants = (botIds) => {
  const shuffledBots = shuffle(botIds);
  const participantCount = randomInt(2, Math.min(5, shuffledBots.length) + 1);

  return shuffledBots.slice(0, participantCount);
};

const selectNextBidder = (participantIds, previousBidderId = null) => {
  const availableBots = participantIds.filter(
    (id) => id.toLowerCase() !== previousBidderId?.toLowerCase(),
  );

  if (availableBots.length === 0) {
    throw new Error("No eligible bot available for the next simulated bid.");
  }

  return availableBots[randomInt(0, availableBots.length)];
};

const createNextSchedule = (participantIds, previousBidderId = null) => {
  const delaySeconds = randomInt(
    MIN_BID_DELAY_SECONDS,
    MAX_BID_DELAY_SECONDS + 1,
  );

  return {
    participantIds,
    bidderId: selectNextBidder(participantIds, previousBidderId),
    requestId: randomUUID(),
    nextBidAt: Date.now() + delaySeconds * 1000,
  };
};

const readAuctionState = async (auctionId) => {
  const key = getAuctionStateKey(auctionId);
  const storedState = await redisClient.get(key);

  if (!storedState) {
    return null;
  }

  try {
    return JSON.parse(storedState);
  } catch {
    await redisClient.del(key);
    return null;
  }
};

const saveAuctionState = async (auctionId, state, onlyIfMissing = false) => {
  const key = getAuctionStateKey(auctionId);

  const options = {
    EX: AUCTION_STATE_TTL_SECONDS,
  };

  if (onlyIfMissing) {
    options.NX = true;
  }

  return redisClient.set(key, JSON.stringify(state), options);
};

const releaseSchedulerLock = async (token) => {
  if (!redisClient.isReady) {
    return;
  }

  await redisClient.eval(LOCK_RELEASE_SCRIPT, {
    keys: [LOCK_KEY],
    arguments: [token],
  });
};

const initializeAuctionSchedule = async (auctionId, botIds) => {
  const participants = selectParticipants(botIds);

  const initialState = createNextSchedule(participants);

  await saveAuctionState(auctionId, initialState, true);
};

const processAuction = async (auction, botIds) => {
  const auctionId = auction._id.toString();
  const state = await readAuctionState(auctionId);

  if (!state) {
    await initializeAuctionSchedule(auctionId, botIds);
    return;
  }

  if (
    !Array.isArray(state.participantIds) ||
    !state.participantIds.includes(state.bidderId) ||
    typeof state.requestId !== "string" ||
    !Number.isFinite(state.nextBidAt)
  ) {
    console.error(
      `Invalid simulated bidding state for auction ${auctionId}. Reinitializing.`,
    );

    await redisClient.del(getAuctionStateKey(auctionId));
    await initializeAuctionSchedule(auctionId, botIds);
    return;
  }

  if (Date.now() < state.nextBidAt) {
    return;
  }

  const latestBid = await Bid.findOne({
    auction: auction._id,
    simulated: true,
  })
    .sort({ createdAt: -1, _id: -1 })
    .select("bidder")
    .lean();

  const previousBidderId = latestBid?.bidder?.toString() ?? null;

  if (
    previousBidderId &&
    previousBidderId.toLowerCase() === state.bidderId.toLowerCase()
  ) {
    const updatedState = createNextSchedule(
      state.participantIds,
      previousBidderId,
    );

    await saveAuctionState(auctionId, updatedState);
    return;
  }

  try {
    const result = await placeSimulatedBid({
      auctionId,
      bidderId: state.bidderId,
      requestId: state.requestId,
    });

    console.log(
      `Simulated bid processed: auction=${auctionId}, bidder=${state.bidderId}, amount=${result.amount}, idempotent=${result.idempotent === true}.`,
    );

    if (result.idempotent !== true && typeof onBidPlacedCallback === "function") {
      try {
        onBidPlacedCallback(result);
      } catch (emitError) {
        console.error(
          `Failed to broadcast simulated bid for auction ${auctionId}:`,
          emitError.message,
        );
      }
    }

    const nextState = createNextSchedule(state.participantIds, state.bidderId);

    await saveAuctionState(auctionId, nextState);
  } catch (error) {
    console.error(
      `Simulated bid failed for auction ${auctionId}:`,
      error.message,
    );

    // Keep the same request ID for safe retries.
    // If the previous transaction committed, the service returns
    // the existing bid instead of creating a duplicate.
  }
};

const scanLiveSimulatedAuctions = async () => {
  if (isScanning || isStopping || !redisClient.isReady) {
    return;
  }

  isScanning = true;

  const lockToken = randomUUID();

  let lockAcquired = false;
  let lockLost = false;
  let lockRenewalTimer = null;

  try {
    const lockResult = await redisClient.set(LOCK_KEY, lockToken, {
      NX: true,
      EX: LOCK_TTL_SECONDS,
    });

    if (lockResult !== "OK") {
      return;
    }

    lockAcquired = true;

    lockRenewalTimer = setInterval(async () => {
      try {
        if (!redisClient.isReady) {
          lockLost = true;
          return;
        }

        const renewed = await redisClient.eval(LOCK_RENEW_SCRIPT, {
          keys: [LOCK_KEY],
          arguments: [lockToken, String(LOCK_TTL_SECONDS)],
        });

        if (renewed !== 1) {
          lockLost = true;
          console.error("Simulated bidding scheduler lock was lost.");
        }
      } catch (error) {
        lockLost = true;

        console.error(
          "Failed to renew simulated bidding scheduler lock:",
          error.message,
        );
      }
    }, LOCK_RENEW_INTERVAL_MS);

    lockRenewalTimer.unref();

    const config = getAutoAuctionConfig();
    const now = new Date();

    const auctions = await Auction.find({
      simulated: true,
      autoGenerated: true,
      seller: config.sellerId,
      status: "live",
      startTime: { $lte: now },
      endTime: { $gt: now },
    })
      .select("_id endTime")
      .sort({ endTime: 1 })
      .limit(BATCH_SIZE)
      .lean();

    if (auctions.length === 0) {
      return;
    }

    console.log(
      `Simulated bidding scheduler found ${auctions.length} live auction(s).`,
    );

    for (const auction of auctions) {
      if (lockLost || isStopping || !redisClient.isReady) {
        break;
      }

      await processAuction(auction, config.botIds);
    }
  } catch (error) {
    console.error("Simulated bidding scheduler error:", error.message);
  } finally {
    if (lockRenewalTimer) {
      clearInterval(lockRenewalTimer);
    }

    if (lockAcquired && redisClient.isReady) {
      try {
        await releaseSchedulerLock(lockToken);
      } catch (error) {
        console.error(
          "Failed to release simulated bidding scheduler lock:",
          error.message,
        );
      }
    }

    isScanning = false;
  }
};

export const startSimulatedBidScheduler = ({ onBidPlaced = null } = {}) => {
  if (schedulerTimer) {
    console.log("Simulated bidding scheduler is already running.");
    return;
  }

  if (!redisClient.isReady) {
    throw new Error(
      "Redis must be connected before starting the simulated bidding scheduler.",
    );
  }

  onBidPlacedCallback = onBidPlaced;
  isStopping = false;

  console.log("Simulated bidding scheduler started.");

  void scanLiveSimulatedAuctions();

  schedulerTimer = setInterval(() => {
    void scanLiveSimulatedAuctions();
  }, SCHEDULER_INTERVAL_MS);
};

export const stopSimulatedBidScheduler = async () => {
  isStopping = true;

  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }

  while (isScanning) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  onBidPlacedCallback = null;

  console.log("Simulated bidding scheduler stopped.");
};
