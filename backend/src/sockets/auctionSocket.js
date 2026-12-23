import mongoose from "mongoose";
import Auction from "../models/Auction.js";
import placeBid from "../modules/bids/bidService.js";

const getAuctionRoom = (auctionId) => `auction:${auctionId}`;

const auctionSocket = (io) => {
  io.on("connection", (socket) => {
    const user = socket.data.user;

    console.log(`Socket connected: ${user.name} (${socket.id})`);

    // Join an auction room.
    socket.on("auction:join", async (payload, callback) => {
      try {
        const auctionId = payload?.auctionId;

        if (!mongoose.isValidObjectId(auctionId)) {
          return callback?.({
            success: false,
            message: "Invalid auction ID.",
          });
        }

        const auction = await Auction.findById(auctionId)
          .select("_id title status currentPrice totalBids endTime")
          .lean();

        if (!auction || auction.status === "cancelled") {
          return callback?.({
            success: false,
            message: "Auction not found or unavailable.",
          });
        }

        const room = getAuctionRoom(auctionId);

        await socket.join(room);

        callback?.({
          success: true,
          message: "Joined auction room successfully.",
          data: {
            auctionId: auction._id.toString(),
            title: auction.title,
            status: auction.status,
            currentPrice: auction.currentPrice,
            totalBids: auction.totalBids,
            endTime: auction.endTime,
          },
        });

        console.log(`${user.name} joined ${room}`);
      } catch (error) {
        console.error("Auction room join error:", error.message);

        callback?.({
          success: false,
          message: "Unable to join auction room.",
        });
      }
    });

    // Leave an auction room.
    socket.on("auction:leave", (payload, callback) => {
      const auctionId = payload?.auctionId;

      if (!mongoose.isValidObjectId(auctionId)) {
        return callback?.({
          success: false,
          message: "Invalid auction ID.",
        });
      }

      const room = getAuctionRoom(auctionId);

      socket.leave(room);

      callback?.({
        success: true,
        message: "Left auction room successfully.",
      });

      console.log(`${user.name} left ${room}`);
    });

    // Place a bid.
    socket.on("auction:bid", async (payload, callback) => {
      try {
        const auctionId = payload?.auctionId;
        const amount = payload?.amount;
        const requestId = payload?.requestId;

        if (!mongoose.isValidObjectId(auctionId)) {
          return callback?.({
            success: false,
            message: "Invalid auction ID.",
          });
        }

        const room = getAuctionRoom(auctionId);

        if (!socket.rooms.has(room)) {
          return callback?.({
            success: false,
            message: "Join the auction room before placing a bid.",
          });
        }

        const result = await placeBid({
          auctionId,
          bidderId: user._id,
          amount,
          requestId,
        });

        const bidEvent = {
          auctionId,
          bid: {
            _id: result.bid._id,
            amount: result.bid.amount,
            bidder: {
              _id: user._id,
              name: user.name,
            },
            createdAt: result.bid.createdAt,
          },
          currentPrice: result.auction.currentPrice,
          totalBids: result.auction.totalBids,
          winner: result.auction.winner,
          endTime: result.auction.endTime,
        };

        // Do not broadcast a request that was already processed.
        if (!result.isDuplicate) {
          io.to(room).emit("auction:bid:new", bidEvent);
        }

        callback?.({
          success: true,
          message: result.isDuplicate
            ? "This bid request was already processed."
            : "Your bid was placed successfully.",
          data: {
            ...bidEvent,
            isDuplicate: result.isDuplicate,
          },
        });

        console.log(
          `${user.name} ${result.isDuplicate ? "retried" : "placed"} bid ${result.bid.amount} on ${auctionId}`,
        );
      } catch (error) {
        console.error("Bid placement error:", error.message);

        callback?.({
          success: false,
          message: error.message || "Unable to place your bid.",
        });
      }
    });

    socket.on("disconnect", (reason) => {
      console.log(`Socket disconnected: ${user.name} - ${reason}`);
    });
  });
};

export default auctionSocket;
