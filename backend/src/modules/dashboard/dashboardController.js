import Auction from "../../models/Auction.js";
import Bid from "../../models/Bid.js";
import Payment from "../../models/Payment.js";
import Notification from "../../models/Notification.js";

// GET /api/dashboard
export const getDashboard = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const [
      activeAuctions,
      myBids,
      wonAuctions,
      collection,
      recentActivity,
      unreadNotifications,
    ] = await Promise.all([
      // Number of auctions currently accepting bids.
      Auction.countDocuments({
        status: "live",
      }),

      // Total bids placed by the authenticated user.
      Bid.countDocuments({
        bidder: userId,
      }),

      // All auctions won by the authenticated user.
      Auction.find({
        winner: userId,
        status: "ended",
      })
        .select(
          "title description category images currentPrice currency condition seller winner endTime totalBids",
        )
        .populate("seller", "name")
        .sort({ endTime: -1 })
        .lean(),

      // Items won and successfully paid for by this user.
      Payment.find({
        buyer: userId,
        status: "captured",
      })
        .select("auction amount currency status capturedAt")
        .populate({
          path: "auction",
          match: {
            winner: userId,
            status: "ended",
          },
          select:
            "title description category images currentPrice currency condition seller winner endTime totalBids",
          populate: {
            path: "seller",
            select: "name",
          },
        })
        .sort({ capturedAt: -1 })
        .lean(),

      // Latest notifications belonging to this user.
      Notification.find({
        userId,
      })
        .sort({ createdAt: -1, _id: -1 })
        .limit(10)
        .lean(),

      // Number of unread notifications.
      Notification.countDocuments({
        userId,
        readAt: null,
      }),
    ]);

    // Remove payments whose auction does not match the buyer's
    // winning auction, and shape the collection response.
    const myCollection = collection
      .filter((payment) => payment.auction)
      .map((payment) => ({
        auction: payment.auction,
        payment: {
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          capturedAt: payment.capturedAt,
        },
      }));

    return res.status(200).json({
      success: true,
      message: "Dashboard data retrieved successfully.",
      data: {
        stats: {
          activeAuctions,
          myBids,
          wonAuctions: wonAuctions.length,
          collection: myCollection.length,
        },
        wonAuctions,
        myCollection,
        recentActivity,
        unreadNotifications,
      },
    });
  } catch (error) {
    next(error);
  }
};
