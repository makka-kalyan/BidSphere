import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";

import Auction from "../../src/models/Auction.js";
import Bid from "../../src/models/Bid.js";
import User from "../../src/models/User.js";
import Payment from "../../src/models/Payment.js";
import WebhookEvent from "../../src/models/WebhookEvent.js";
import AuctionClosingEvent from "../../src/models/AuctionClosingEvent.js";

import {
  createAuction,
  getAllAuctions,
} from "../../src/modules/auctions/auctionController.js";
import placeBid from "../../src/modules/bids/bidService.js";
import placeSimulatedBid from "../../src/modules/bids/simulatedBidService.js";
import closeAuction from "../../src/modules/auctions/auctionClosingService.js";
import { activateScheduledAuctions } from "../../src/modules/auctions/auctionClosingScheduler.js";

// Dummy placeholders required only so config/razorpay.js can load in unit tests.
// No external Razorpay API calls are ever made in this test suite.
process.env.RAZORPAY_KEY_ID =
  process.env.RAZORPAY_KEY_ID || "rzp_test_unit_placeholder";
process.env.RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET || "unit_test_placeholder_secret";
process.env.RAZORPAY_WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET || "unit_test_webhook_secret";

const { createPaymentOrder } = await import(
  "../../src/modules/payments/paymentService.js"
);
const { processRazorpayWebhook } = await import(
  "../../src/modules/payments/paymentWebhookService.js"
);

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const createFakeSession = () => ({
  async withTransaction(fn) {
    return fn();
  },
  async endSession() {},
});

const withMocked = async (targets, fn) => {
  const originals = targets.map(([obj, key, replacement]) => {
    const orig = obj[key];
    obj[key] = replacement;
    return [obj, key, orig];
  });

  try {
    return await fn();
  } finally {
    for (const [obj, key, orig] of originals) {
      obj[key] = orig;
    }
  }
};

const makeLeanQuery = (value) => {
  const query = {
    select() {
      return this;
    },
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    session() {
      return this;
    },
    async lean() {
      return value;
    },
  };
  return query;
};

const signWebhookBody = (rawBody) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

// ---------------- auctionController tests ----------------

test("createAuction blocks sellers with 403", async () => {
  const res = createMockRes();
  await createAuction(
    { user: { _id: new mongoose.Types.ObjectId(), role: "seller" }, body: {} },
    res,
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
});

test("createAuction blocks admins with 403 (requires approved SellerInventory)", async () => {
  const res = createMockRes();
  await createAuction(
    { user: { _id: new mongoose.Types.ObjectId(), role: "admin" }, body: {} },
    res,
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
});

test("getAllAuctions default filter excludes ended, cancelled, and expired auctions", async () => {
  let capturedFilter = null;
  let capturedCountFilter = null;

  await withMocked(
    [
      [
        Auction,
        "find",
        (filter) => {
          capturedFilter = filter;
          return makeLeanQuery([]);
        },
      ],
      [
        Auction,
        "countDocuments",
        async (filter) => {
          capturedCountFilter = filter;
          return 0;
        },
      ],
    ],
    async () => {
      const res = createMockRes();
      await getAllAuctions({ query: {} }, res, (err) => {
        throw err;
      });
      assert.equal(res.statusCode, 200);
      assert.deepEqual(capturedFilter.status, { $in: ["scheduled", "live"] });
      assert.ok(capturedFilter.endTime?.$gt instanceof Date);
      assert.deepEqual(capturedCountFilter.status, {
        $in: ["scheduled", "live"],
      });
      assert.ok(capturedCountFilter.endTime?.$gt instanceof Date);
    },
  );
});

test("getAllAuctions with status=live also excludes expired auctions", async () => {
  let capturedFilter = null;

  await withMocked(
    [
      [
        Auction,
        "find",
        (filter) => {
          capturedFilter = filter;
          return makeLeanQuery([]);
        },
      ],
      [Auction, "countDocuments", async () => 0],
    ],
    async () => {
      const res = createMockRes();
      await getAllAuctions({ query: { status: "live" } }, res, (err) => {
        throw err;
      });
      assert.equal(res.statusCode, 200);
      assert.equal(capturedFilter.status, "live");
      assert.ok(capturedFilter.endTime?.$gt instanceof Date);
    },
  );
});

test("getAllAuctions with status=ended or cancelled keeps historical records unrestricted by endTime", async () => {
  for (const status of ["ended", "cancelled"]) {
    let capturedFilter = null;

    await withMocked(
      [
        [
          Auction,
          "find",
          (filter) => {
            capturedFilter = filter;
            return makeLeanQuery([]);
          },
        ],
        [Auction, "countDocuments", async () => 0],
      ],
      async () => {
        const res = createMockRes();
        await getAllAuctions({ query: { status } }, res, (err) => {
          throw err;
        });
        assert.equal(res.statusCode, 200);
        assert.equal(capturedFilter.status, status);
        assert.equal(capturedFilter.endTime, undefined);
      },
    );
  }
});

// ---------------- bidService tests ----------------

test("placeBid genuine happy path persists simulated:false bid", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const sellerId = new mongoose.Types.ObjectId();
  const bidderId = new mongoose.Types.ObjectId();
  const requestId = "44444444-4444-4444-8444-444444444444";
  const createdBidId = new mongoose.Types.ObjectId();
  let createdBidDoc = null;

  await withMocked(
    [
      [
        User,
        "findById",
        () => makeLeanQuery({ _id: bidderId, role: "buyer", isActive: true }),
      ],
      [mongoose, "startSession", async () => createFakeSession()],
      [Bid, "findOne", () => makeLeanQuery(null)],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Genuine Camera",
            seller: sellerId,
            winner: null,
            simulated: false,
            autoGenerated: false,
            status: "live",
            startTime: new Date(Date.now() - 60000),
            endTime: new Date(Date.now() + 60000),
            currentPrice: 5000,
            bidIncrement: 100,
          }),
      ],
      [
        Auction,
        "findOneAndUpdate",
        async () => ({
          _id: auctionId,
          currentPrice: 5100,
          totalBids: 1,
          winner: bidderId,
          endTime: new Date(Date.now() + 60000),
        }),
      ],
      [
        Bid,
        "create",
        async (docs) => {
          createdBidDoc = docs[0];
          return [
            {
              _id: createdBidId,
              ...docs[0],
              createdAt: new Date(),
            },
          ];
        },
      ],
    ],
    async () => {
      const result = await placeBid({
        auctionId: auctionId.toString(),
        bidderId: bidderId.toString(),
        amount: 5100,
        requestId,
      });
      assert.equal(result.isDuplicate, false);
      assert.equal(result.bid.amount, 5100);
      assert.equal(createdBidDoc.simulated, false);
      assert.equal(result.auction.currentPrice, 5100);
    },
  );
});

test("placeBid genuine idempotent retry returns isDuplicate:true without creating a new bid", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const bidderId = new mongoose.Types.ObjectId();
  const requestId = "55555555-5555-4555-8555-555555555555";
  let createCalled = false;

  await withMocked(
    [
      [
        User,
        "findById",
        () => makeLeanQuery({ _id: bidderId, role: "buyer", isActive: true }),
      ],
      [mongoose, "startSession", async () => createFakeSession()],
      [
        Bid,
        "findOne",
        () =>
          makeLeanQuery({
            _id: new mongoose.Types.ObjectId(),
            auction: auctionId,
            bidder: bidderId,
            amount: 5100,
            createdAt: new Date(),
          }),
      ],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            simulated: false,
            autoGenerated: false,
            currentPrice: 5100,
            totalBids: 1,
            winner: bidderId,
            endTime: new Date(Date.now() + 60000),
          }),
      ],
      [
        Bid,
        "create",
        async () => {
          createCalled = true;
          throw new Error("Should not create duplicate bid");
        },
      ],
    ],
    async () => {
      const result = await placeBid({
        auctionId: auctionId.toString(),
        bidderId: bidderId.toString(),
        amount: 5100,
        requestId,
      });
      assert.equal(result.isDuplicate, true);
      assert.equal(createCalled, false);
    },
  );
});

test("placeBid rejects real buyer bidding on simulated auction with 403", async () => {
  const auctionId = new mongoose.Types.ObjectId().toString();
  const bidderId = new mongoose.Types.ObjectId().toString();
  const requestId = "11111111-1111-4111-8111-111111111111";

  await withMocked(
    [
      [
        User,
        "findById",
        () => makeLeanQuery({ _id: bidderId, role: "buyer", isActive: true }),
      ],
      [mongoose, "startSession", async () => createFakeSession()],
      [Bid, "findOne", () => makeLeanQuery(null)],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            seller: new mongoose.Types.ObjectId(),
            simulated: true,
            autoGenerated: true,
            status: "live",
            startTime: new Date(Date.now() - 60000),
            endTime: new Date(Date.now() + 60000),
            currentPrice: 100,
            bidIncrement: 10,
          }),
      ],
    ],
    async () => {
      await assert.rejects(
        () => placeBid({ auctionId, bidderId, amount: 110, requestId }),
        (error) => {
          assert.equal(error.statusCode, 403);
          assert.match(error.message, /disabled for simulated auctions/i);
          return true;
        },
      );
    },
  );
});

test("placeBid rejects idempotent retry against simulated auction with 403", async () => {
  const auctionId = new mongoose.Types.ObjectId().toString();
  const bidderId = new mongoose.Types.ObjectId().toString();
  const requestId = "22222222-2222-4222-8222-222222222222";
  let capturedBidQuery = null;

  await withMocked(
    [
      [
        User,
        "findById",
        () => makeLeanQuery({ _id: bidderId, role: "buyer", isActive: true }),
      ],
      [mongoose, "startSession", async () => createFakeSession()],
      [
        Bid,
        "findOne",
        (query) => {
          capturedBidQuery = query;
          return makeLeanQuery({
            _id: new mongoose.Types.ObjectId(),
            auction: auctionId,
            bidder: bidderId,
            amount: 110,
            createdAt: new Date(),
          });
        },
      ],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            simulated: true,
            autoGenerated: false,
            currentPrice: 110,
            totalBids: 1,
          }),
      ],
    ],
    async () => {
      await assert.rejects(
        () => placeBid({ auctionId, bidderId, amount: 110, requestId }),
        (error) => {
          assert.equal(error.statusCode, 403);
          assert.match(error.message, /disabled for simulated auctions/i);
          return true;
        },
      );
      assert.equal(capturedBidQuery.simulated, false);
    },
  );
});

test("placeBid enforces simulated:false and autoGenerated:false in atomic update filter", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const sellerId = new mongoose.Types.ObjectId();
  const bidderId = new mongoose.Types.ObjectId();
  const requestId = "33333333-3333-4333-8333-333333333333";
  let capturedUpdateFilter = null;

  await withMocked(
    [
      [
        User,
        "findById",
        () => makeLeanQuery({ _id: bidderId, role: "buyer", isActive: true }),
      ],
      [mongoose, "startSession", async () => createFakeSession()],
      [Bid, "findOne", () => makeLeanQuery(null)],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Genuine Watch",
            seller: sellerId,
            simulated: false,
            autoGenerated: false,
            status: "live",
            startTime: new Date(Date.now() - 60000),
            endTime: new Date(Date.now() + 60000),
            currentPrice: 1000,
            bidIncrement: 100,
          }),
      ],
      [
        Auction,
        "findOneAndUpdate",
        async (filter) => {
          capturedUpdateFilter = filter;
          return null;
        },
      ],
    ],
    async () => {
      await assert.rejects(() =>
        placeBid({
          auctionId: auctionId.toString(),
          bidderId: bidderId.toString(),
          amount: 1100,
          requestId,
        }),
      );
      assert.equal(capturedUpdateFilter.simulated, false);
      assert.equal(capturedUpdateFilter.autoGenerated, false);
    },
  );
});

// ---------------- simulatedBidService tests ----------------

test("placeSimulatedBid rejects bot bidding on a genuine auction", async () => {
  const prevSeller = process.env.AUTO_AUCTION_SELLER_ID;
  const prevBots = process.env.AUTO_AUCTION_BOT_IDS;
  const demoSellerId = new mongoose.Types.ObjectId().toString();
  const botA = new mongoose.Types.ObjectId().toString();
  const botB = new mongoose.Types.ObjectId().toString();
  const genuineAuctionId = new mongoose.Types.ObjectId().toString();
  let capturedAuctionQuery = null;

  process.env.AUTO_AUCTION_SELLER_ID = demoSellerId;
  process.env.AUTO_AUCTION_BOT_IDS = `${botA},${botB}`;

  try {
    await withMocked(
      [
        [mongoose, "startSession", async () => createFakeSession()],
        [Bid, "findOne", () => makeLeanQuery(null)],
        [
          Auction,
          "findOne",
          (query) => {
            capturedAuctionQuery = query;
            return makeLeanQuery(null);
          },
        ],
        [
          User,
          "findOne",
          () => makeLeanQuery({ _id: botA }),
        ],
      ],
      async () => {
        await assert.rejects(
          () =>
            placeSimulatedBid({
              auctionId: genuineAuctionId,
              bidderId: botA,
              requestId: "66666666-6666-4666-8666-666666666666",
            }),
          /not eligible for simulated bidding/i,
        );
        assert.equal(capturedAuctionQuery.simulated, true);
        assert.equal(capturedAuctionQuery.autoGenerated, true);
        assert.equal(capturedAuctionQuery.seller, demoSellerId);
      },
    );
  } finally {
    process.env.AUTO_AUCTION_SELLER_ID = prevSeller;
    process.env.AUTO_AUCTION_BOT_IDS = prevBots;
  }
});

// ---------------- paymentService & webhook tests ----------------

test("createPaymentOrder rejects simulated and autoGenerated auctions with 409", async () => {
  const auctionId = new mongoose.Types.ObjectId().toString();
  const buyerId = new mongoose.Types.ObjectId().toString();
  let paymentCreateCalled = false;

  await withMocked(
    [
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Demo Phone",
            seller: new mongoose.Types.ObjectId(),
            winner: buyerId,
            currentPrice: 5000,
            currency: "INR",
            status: "ended",
            simulated: true,
            autoGenerated: true,
          }),
      ],
      [
        Payment,
        "create",
        async () => {
          paymentCreateCalled = true;
          throw new Error("Should never create payment for demo auction");
        },
      ],
    ],
    async () => {
      await assert.rejects(
        () => createPaymentOrder({ auctionId, buyerId }),
        (error) => {
          assert.equal(error.statusCode, 409);
          assert.match(error.message, /disabled for simulated auctions/i);
          return true;
        },
      );
      assert.equal(paymentCreateCalled, false);
    },
  );
});

for (const eventType of [
  "payment.authorized",
  "payment.failed",
  "payment.captured",
]) {
  test(`processRazorpayWebhook rejects simulated auction for ${eventType}`, async () => {
    const auctionId = new mongoose.Types.ObjectId();
    const webhookId = new mongoose.Types.ObjectId();
    const paymentId = new mongoose.Types.ObjectId();
    const rawBody = Buffer.from(
      JSON.stringify({
        event: eventType,
        payload: {
          payment: {
            entity: {
              id: "pay_test123",
              order_id: "order_test123",
              amount: 500000,
              currency: "INR",
            },
          },
        },
      }),
    );
    const signature = signWebhookBody(rawBody);

    await withMocked(
      [
        [
          WebhookEvent,
          "create",
          async (doc) => ({ _id: webhookId, ...doc }),
        ],
        [WebhookEvent, "updateOne", async () => ({ modifiedCount: 1 })],
        [mongoose, "startSession", async () => createFakeSession()],
        [
          Payment,
          "findOne",
          () => ({
            session() {
              return {
                _id: paymentId,
                auction: auctionId,
                buyer: new mongoose.Types.ObjectId(),
                amount: 500000,
                currency: "INR",
                status: "created",
              };
            },
          }),
        ],
        [
          Auction,
          "findById",
          () => ({
            select() {
              return {
                session() {
                  return {
                    _id: auctionId,
                    simulated: true,
                    autoGenerated: true,
                  };
                },
              };
            },
          }),
        ],
      ],
      async () => {
        await assert.rejects(
          () =>
            processRazorpayWebhook({
              rawBody,
              signature,
              eventId: `evt_${eventType}_sim`,
            }),
          (error) => {
            assert.equal(error.statusCode, 409);
            assert.match(error.message, /disabled for simulated auctions/i);
            return true;
          },
        );
      },
    );
  });
}

// ---------------- auctionClosingService & concurrency tests ----------------

test("closeAuction isolates demo bids and creates zero notification events for demo auctions", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const sellerId = new mongoose.Types.ObjectId();
  const botId = new mongoose.Types.ObjectId();
  let capturedBidQuery = null;
  let closingEventsCreated = false;

  await withMocked(
    [
      [mongoose, "startSession", async () => createFakeSession()],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Demo Auction Item",
            seller: sellerId,
            status: "live",
            endTime: new Date(Date.now() - 1000),
            reservePrice: null,
            simulated: true,
            autoGenerated: true,
          }),
      ],
      [
        Bid,
        "findOne",
        (query) => {
          capturedBidQuery = query;
          return makeLeanQuery({
            _id: new mongoose.Types.ObjectId(),
            bidder: botId,
            amount: 2500,
          });
        },
      ],
      [
        Auction,
        "findOneAndUpdate",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Demo Auction Item",
            seller: sellerId,
            status: "ended",
            winner: botId,
            reservePrice: null,
            totalBids: 3,
            endTime: new Date(Date.now() - 1000),
          }),
      ],
      [
        AuctionClosingEvent,
        "create",
        async () => {
          closingEventsCreated = true;
        },
      ],
    ],
    async () => {
      const result = await closeAuction(auctionId.toString());
      assert.equal(result.status, "closed");
      assert.equal(result.simulated, true);
      assert.equal(result.notificationEventsCreated, 0);
      assert.equal(capturedBidQuery.simulated, true);
      assert.equal(closingEventsCreated, false);
    },
  );
});

test("closeAuction isolates genuine bids and creates outbox events for genuine auctions", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const sellerId = new mongoose.Types.ObjectId();
  const winnerId = new mongoose.Types.ObjectId();
  let capturedBidQuery = null;
  let capturedEvents = null;

  await withMocked(
    [
      [mongoose, "startSession", async () => createFakeSession()],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Genuine Painting",
            seller: sellerId,
            status: "live",
            endTime: new Date(Date.now() - 1000),
            reservePrice: 1000,
            simulated: false,
            autoGenerated: false,
          }),
      ],
      [
        Bid,
        "findOne",
        (query) => {
          capturedBidQuery = query;
          return makeLeanQuery({
            _id: new mongoose.Types.ObjectId(),
            bidder: winnerId,
            amount: 3500,
          });
        },
      ],
      [
        Auction,
        "findOneAndUpdate",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Genuine Painting",
            seller: sellerId,
            status: "ended",
            winner: winnerId,
            reservePrice: 1000,
            totalBids: 4,
            endTime: new Date(Date.now() - 1000),
          }),
      ],
      [
        AuctionClosingEvent,
        "create",
        async (events) => {
          capturedEvents = events;
        },
      ],
    ],
    async () => {
      const result = await closeAuction(auctionId.toString());
      assert.equal(result.status, "closed");
      assert.equal(result.simulated, false);
      assert.equal(result.notificationEventsCreated, 2);
      assert.equal(capturedBidQuery.simulated, false);
      assert.equal(capturedEvents.length, 2);
      assert.equal(capturedEvents[0].type, "AUCTION_ENDED");
      assert.equal(capturedEvents[1].type, "AUCTION_WON");
    },
  );
});

test("closeAuction concurrent race produces only one closed result", async () => {
  const auctionId = new mongoose.Types.ObjectId();
  const sellerId = new mongoose.Types.ObjectId();
  const winnerId = new mongoose.Types.ObjectId();
  let updateAttempts = 0;
  let eventsCreated = 0;

  await withMocked(
    [
      [mongoose, "startSession", async () => createFakeSession()],
      [
        Auction,
        "findById",
        () =>
          makeLeanQuery({
            _id: auctionId,
            title: "Race Item",
            seller: sellerId,
            status: "live",
            endTime: new Date(Date.now() - 1000),
            reservePrice: null,
            simulated: false,
            autoGenerated: false,
          }),
      ],
      [
        Bid,
        "findOne",
        () =>
          makeLeanQuery({
            _id: new mongoose.Types.ObjectId(),
            bidder: winnerId,
            amount: 999,
          }),
      ],
      [
        Auction,
        "findOneAndUpdate",
        () => {
          updateAttempts += 1;
          // Only the first worker atomically transitions live -> ended.
          return makeLeanQuery(
            updateAttempts === 1
              ? {
                  _id: auctionId,
                  title: "Race Item",
                  seller: sellerId,
                  status: "ended",
                  winner: winnerId,
                  reservePrice: null,
                  totalBids: 1,
                  endTime: new Date(Date.now() - 1000),
                }
              : null,
          );
        },
      ],
      [
        AuctionClosingEvent,
        "create",
        async () => {
          eventsCreated += 1;
        },
      ],
    ],
    async () => {
      const [first, second] = await Promise.all([
        closeAuction(auctionId.toString()),
        closeAuction(auctionId.toString()),
      ]);
      const statuses = [first.status, second.status].sort();
      assert.deepEqual(statuses, ["already_closed", "closed"]);
      assert.equal(eventsCreated, 1);
    },
  );
});

// ---------------- activateScheduledAuctions tests ----------------

test("activateScheduledAuctions broadcasts only auctions whose transition actually modified a record", async () => {
  const idActivated1 = new mongoose.Types.ObjectId();
  const idCancelledConcurrently = new mongoose.Types.ObjectId();
  const idActivated2 = new mongoose.Types.ObjectId();
  const broadcastedBatches = [];

  await withMocked(
    [
      [
        Auction,
        "find",
        () =>
          makeLeanQuery([
            { _id: idActivated1 },
            { _id: idCancelledConcurrently },
            { _id: idActivated2 },
          ]),
      ],
      [
        Auction,
        "updateOne",
        async (filter) => ({
          modifiedCount:
            filter._id.toString() === idCancelledConcurrently.toString()
              ? 0
              : 1,
        }),
      ],
    ],
    async () => {
      const count = await activateScheduledAuctions(new Date(), (ids) => {
        broadcastedBatches.push(ids);
      });
      assert.equal(count, 2);
      assert.equal(broadcastedBatches.length, 1);
      assert.deepEqual(broadcastedBatches[0], [
        idActivated1.toString(),
        idActivated2.toString(),
      ]);
    },
  );
});

test("activateScheduledAuctions does not broadcast when all candidates were unmodified", async () => {
  let callbackCalled = false;

  await withMocked(
    [
      [
        Auction,
        "find",
        () => makeLeanQuery([{ _id: new mongoose.Types.ObjectId() }]),
      ],
      [Auction, "updateOne", async () => ({ modifiedCount: 0 })],
    ],
    async () => {
      const count = await activateScheduledAuctions(new Date(), () => {
        callbackCalled = true;
      });
      assert.equal(count, 0);
      assert.equal(callbackCalled, false);
    },
  );
});
