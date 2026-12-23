import mongoose from "mongoose";

import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const buildBidResult = (bid, auction, isDuplicate = false) => ({
  bid: {
    _id: bid._id,
    auction: auction._id.toString(),
    bidder: bid.bidder.toString(),
    amount: bid.amount,
    createdAt: bid.createdAt,
  },
  auction: {
    _id: auction._id.toString(),
    currentPrice: auction.currentPrice,
    totalBids: auction.totalBids,
    winner: auction.winner?.toString() || null,
    endTime: auction.endTime,
  },
  isDuplicate,
});

const getExistingBidResult = async ({ auctionId, bidderId, requestId }) => {
  const existingBid = await Bid.findOne({
    auction: auctionId,
    bidder: bidderId,
    requestId,
  }).lean();

  if (!existingBid) {
    return null;
  }

  const auction = await Auction.findById(auctionId).lean();

  if (!auction) {
    throw new Error("Auction not found.");
  }

  return buildBidResult(existingBid, auction, true);
};

const placeBid = async ({ auctionId, bidderId, amount, requestId }) => {
  if (!mongoose.isValidObjectId(auctionId)) {
    throw new Error("Invalid auction ID.");
  }

  if (!mongoose.isValidObjectId(bidderId)) {
    throw new Error("Invalid bidder ID.");
  }

  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    throw new Error("Enter a valid bid amount.");
  }

  if (typeof requestId !== "string" || !UUID_REGEX.test(requestId)) {
    throw new Error("Invalid bid request ID.");
  }

  const session = await mongoose.startSession();

  let result;

  try {
    try {
      await session.withTransaction(async () => {
        // Return the original result if this request was already processed.
        const existingBid = await Bid.findOne({
          auction: auctionId,
          bidder: bidderId,
          requestId,
        })
          .session(session)
          .lean();

        if (existingBid) {
          const existingAuction = await Auction.findById(auctionId)
            .session(session)
            .lean();

          if (!existingAuction) {
            throw new Error("Auction not found.");
          }

          result = buildBidResult(existingBid, existingAuction, true);
          return;
        }

        const now = new Date();

        const auction = await Auction.findById(auctionId)
          .session(session)
          .lean();

        if (!auction) {
          throw new Error("Auction not found.");
        }

        if (auction.seller.toString() === bidderId.toString()) {
          throw new Error("You cannot bid on your own auction.");
        }

        if (auction.status !== "live") {
          throw new Error("This auction is not live.");
        }

        if (auction.startTime > now || auction.endTime <= now) {
          throw new Error("This auction is not accepting bids.");
        }

        const minimumBid = auction.currentPrice + auction.bidIncrement;

        if (amount < minimumBid) {
          throw new Error(`Minimum acceptable bid is INR ${minimumBid}.`);
        }

        // Atomically update the auction to prevent stale concurrent bids.
        const updatedAuction = await Auction.findOneAndUpdate(
          {
            _id: auctionId,
            seller: { $ne: bidderId },
            status: "live",
            startTime: { $lte: now },
            endTime: { $gt: now },
            currentPrice: {
              $lte: amount - auction.bidIncrement,
            },
          },
          {
            $set: {
              currentPrice: amount,
              winner: bidderId,
            },
            $inc: {
              totalBids: 1,
            },
          },
          {
            returnDocument: "after",
            runValidators: true,
            session,
          },
        );

        if (!updatedAuction) {
          throw new Error(
            "Your bid could not be accepted. The auction price may have changed. Please refresh and try again.",
          );
        }

        const [createdBid] = await Bid.create(
          [
            {
              auction: auctionId,
              bidder: bidderId,
              amount,
              requestId,
            },
          ],
          { session },
        );

        result = buildBidResult(createdBid, updatedAuction);
      });
    } catch (error) {
      // Two identical requests may race. The unique index allows only one
      // transaction to create the bid; the other returns the saved result.
      if (error.code === 11000) {
        const duplicateResult = await getExistingBidResult({
          auctionId,
          bidderId,
          requestId,
        });

        if (duplicateResult) {
          return duplicateResult;
        }
      }

      throw error;
    }

    return result;
  } finally {
    await session.endSession();
  }
};

export default placeBid;
