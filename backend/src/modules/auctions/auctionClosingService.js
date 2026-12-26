import mongoose from "mongoose";

import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";
import AuctionClosingEvent from "../../models/AuctionClosingEvent.js";

const closeAuction = async (auctionId) => {
  if (!mongoose.isValidObjectId(auctionId)) {
    throw new Error("Invalid auction ID.");
  }

  const session = await mongoose.startSession();

  let closingResult = null;

  try {
    await session.withTransaction(async () => {
      closingResult = null;

      const now = new Date();

      const auction = await Auction.findById(auctionId).session(session).lean();

      if (!auction) {
        closingResult = {
          status: "not_found",
          auctionId: auctionId.toString(),
        };
        return;
      }

      if (auction.status !== "live") {
        closingResult = {
          status: "already_closed",
          auctionId: auctionId.toString(),
          auctionStatus: auction.status,
        };
        return;
      }

      if (auction.endTime > now) {
        closingResult = {
          status: "not_due",
          auctionId: auctionId.toString(),
        };
        return;
      }

      // Find the highest bid. Earlier bids win in case of equal amounts.
      const highestBid = await Bid.findOne({
        auction: auctionId,
      })
        .sort({
          amount: -1,
          createdAt: 1,
          _id: 1,
        })
        .session(session)
        .lean();

      let winnerId = null;

      if (highestBid) {
        const reservePriceMet =
          auction.reservePrice == null ||
          highestBid.amount >= auction.reservePrice;

        if (reservePriceMet) {
          winnerId = highestBid.bidder;
        }
      }

      // Atomically transition the auction to ended.
      const updatedAuction = await Auction.findOneAndUpdate(
        {
          _id: auctionId,
          status: "live",
          endTime: { $lte: now },
        },
        {
          $set: {
            status: "ended",
            winner: winnerId,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        },
      ).lean();

      if (!updatedAuction) {
        closingResult = {
          status: "already_closed",
          auctionId: auctionId.toString(),
        };
        return;
      }

      const auctionIdString = updatedAuction._id.toString();

      const notificationEvents = [
        {
          eventId: `auction:${auctionIdString}:ended:seller`,
          auctionId: updatedAuction._id,
          userId: updatedAuction.seller,
          type: "AUCTION_ENDED",
          title: "Auction ended",
          message: winnerId
            ? `Your auction "${updatedAuction.title}" has ended. A winner has been selected.`
            : `Your auction "${updatedAuction.title}" has ended without a winner.`,
          metadata: {
            auctionId: auctionIdString,
            auctionTitle: updatedAuction.title,
            winnerId: winnerId?.toString() || null,
            winningBid: winnerId ? highestBid.amount : null,
          },
        },
      ];

      if (winnerId) {
        notificationEvents.push({
          eventId: `auction:${auctionIdString}:won:${winnerId.toString()}`,
          auctionId: updatedAuction._id,
          userId: winnerId,
          type: "AUCTION_WON",
          title: "Congratulations! You won an auction",
          message: `You won the auction "${updatedAuction.title}".`,
          metadata: {
            auctionId: auctionIdString,
            auctionTitle: updatedAuction.title,
            winningBid: highestBid.amount,
          },
        });
      }

      // Save notification events in the same transaction as auction closure.
      await AuctionClosingEvent.create(notificationEvents, {
        session,
        ordered: true,
      });

      closingResult = {
        status: "closed",
        auctionId: auctionIdString,
        auctionTitle: updatedAuction.title,
        sellerId: updatedAuction.seller.toString(),
        winnerId: winnerId?.toString() || null,
        winningBid: winnerId ? highestBid.amount : null,
        reservePrice: updatedAuction.reservePrice ?? null,
        totalBids: updatedAuction.totalBids,
        notificationEventsCreated: notificationEvents.length,
      };
    });

    return closingResult;
  } finally {
    await session.endSession();
  }
};

export default closeAuction;
