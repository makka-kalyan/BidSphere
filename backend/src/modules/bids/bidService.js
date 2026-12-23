import mongoose from "mongoose";

import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";

const placeBid = async ({ auctionId, bidderId, amount }) => {
  if (!mongoose.isValidObjectId(auctionId)) {
    throw new Error("Invalid auction ID.");
  }

  if (!mongoose.isValidObjectId(bidderId)) {
    throw new Error("Invalid bidder ID.");
  }

  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    throw new Error("Enter a valid bid amount.");
  }

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      const auction = await Auction.findById(auctionId).session(session).lean();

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

      // Atomic conditional update prevents lower concurrent bids
      // from overwriting a higher accepted bid.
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
          },
        ],
        { session },
      );

      result = {
        bid: {
          _id: createdBid._id,
          auction: auctionId.toString(),
          bidder: bidderId.toString(),
          amount: createdBid.amount,
          createdAt: createdBid.createdAt,
        },
        auction: {
          _id: updatedAuction._id.toString(),
          currentPrice: updatedAuction.currentPrice,
          totalBids: updatedAuction.totalBids,
          winner: updatedAuction.winner.toString(),
          endTime: updatedAuction.endTime,
        },
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

export default placeBid;
