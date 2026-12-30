import test from "node:test";
import assert from "node:assert/strict";

import { validateInventorySubmission } from "../../src/modules/inventory/inventoryValidator.js";

const createValidRequest = (overrides = {}) => ({
  body: {
    title: "Apple iPhone 15 Pro",
    description:
      "Apple iPhone 15 Pro in excellent condition with original accessories included.",
    category: "electronics",
    startingPrice: "10000",
    reservePrice: "12000",
    bidIncrement: "500",
    condition: "like-new",
    auctionDurationHours: "24",
    ownershipConfirmed: "true",
    autoAuctionEnabled: "false",
    ...overrides.body,
  },
  files: overrides.files ?? [
    {
      mimetype: "image/jpeg",
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    },
  ],
});

const createResponse = () => {
  const response = {
    statusCode: null,
    responseBody: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.responseBody = body;
      return this;
    },
  };

  return response;
};

const executeMiddleware = (req) => {
  const res = createResponse();
  let nextCalled = false;

  validateInventorySubmission(req, res, () => {
    nextCalled = true;
  });

  return { req, res, nextCalled };
};

test("accepts valid inventory submission", () => {
  const result = executeMiddleware(createValidRequest());

  assert.equal(result.nextCalled, true);
  assert.equal(result.res.statusCode, null);
});

test("rejects title shorter than 5 characters", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { title: "ABCD" },
    }),
  );

  assert.equal(result.res.statusCode, 400);
  assert.ok(
    result.res.responseBody.errors.includes(
      "Title must contain between 5 and 100 characters.",
    ),
  );
});

test("rejects description shorter than 20 characters", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { description: "Too short" },
    }),
  );

  assert.equal(result.res.statusCode, 400);
  assert.ok(
    result.res.responseBody.errors.includes(
      "Description must contain between 20 and 3000 characters.",
    ),
  );
});

test("rejects invalid inventory category", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { category: "food" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Please provide a valid inventory category.",
    ),
  );
});

test("rejects starting price below minimum", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { startingPrice: "0" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Starting price must be greater than zero.",
    ),
  );
});

test("rejects non-numeric starting price", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { startingPrice: "invalid" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Starting price must be greater than zero.",
    ),
  );
});

test("rejects reserve price below starting price", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: {
        startingPrice: "10000",
        reservePrice: "9000",
      },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Reserve price must be at least the starting price.",
    ),
  );
});

test("rejects invalid bid increment", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { bidIncrement: "0" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Bid increment must be greater than zero.",
    ),
  );
});

test("rejects invalid product condition", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { condition: "damaged" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Please provide a valid product condition.",
    ),
  );
});

test("rejects auction duration below 1 hour", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { auctionDurationHours: "0" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Auction duration must be between 1 and 168 hours.",
    ),
  );
});

test("rejects auction duration above 168 hours", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { auctionDurationHours: "169" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Auction duration must be between 1 and 168 hours.",
    ),
  );
});

test("rejects missing ownership confirmation", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { ownershipConfirmed: "false" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "You must confirm ownership of this item.",
    ),
  );
});

test("rejects invalid automatic auction consent", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { autoAuctionEnabled: "yes" },
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Please provide a valid automatic auction consent value.",
    ),
  );
});

test("rejects missing product images", () => {
  const result = executeMiddleware(createValidRequest({ files: [] }));

  assert.ok(
    result.res.responseBody.errors.includes(
      "At least one product image is required.",
    ),
  );
});

test("rejects more than 10 product images", () => {
  const files = Array.from({ length: 11 }, () => ({
    mimetype: "image/jpeg",
    buffer: Buffer.from([0xff, 0xd8, 0xff]),
  }));

  const result = executeMiddleware(createValidRequest({ files }));

  assert.ok(
    result.res.responseBody.errors.includes(
      "Maximum 10 product images are allowed.",
    ),
  );
});

test("rejects image with mismatched content signature", () => {
  const result = executeMiddleware(
    createValidRequest({
      files: [
        {
          mimetype: "image/jpeg",
          buffer: Buffer.from("not-an-image"),
        },
      ],
    }),
  );

  assert.ok(
    result.res.responseBody.errors.includes(
      "Image content does not match an allowed image format.",
    ),
  );
});

test("returns all validation errors together", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: {
        title: "Bad",
        category: "unknown",
        ownershipConfirmed: "false",
      },
      files: [],
    }),
  );

  assert.equal(result.res.statusCode, 400);
  assert.equal(result.res.responseBody.success, false);
  assert.equal(result.res.responseBody.message, "Inventory validation failed.");
  assert.ok(result.res.responseBody.errors.length >= 4);
});

test("accepts minimum auction duration of 1 hour", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { auctionDurationHours: "1" },
    }),
  );

  assert.equal(result.nextCalled, true);
});

test("accepts maximum auction duration of 168 hours", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { auctionDurationHours: "168" },
    }),
  );

  assert.equal(result.nextCalled, true);
});

test("accepts automatic auction consent when false", () => {
  const result = executeMiddleware(
    createValidRequest({
      body: { autoAuctionEnabled: "false" },
    }),
  );

  assert.equal(result.nextCalled, true);
});
