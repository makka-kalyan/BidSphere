import test from "node:test";
import assert from "node:assert/strict";

import { validateInventorySubmission } from "../../src/modules/inventory/inventoryValidator.js";

const validBody = {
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
};

const validImage = () => ({
  mimetype: "image/jpeg",
  buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
});

const execute = (body = {}, files = [validImage()]) => {
  const req = {
    body: { ...validBody, ...body },
    files,
  };

  const res = {
    statusCode: null,
    responseBody: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.responseBody = data;
      return this;
    },
  };

  let nextCalled = false;

  validateInventorySubmission(req, res, () => {
    nextCalled = true;
  });

  return { res, nextCalled };
};

test("accepts title with exactly 5 characters", () => {
  const { nextCalled } = execute({ title: "Phone" });

  assert.equal(nextCalled, true);
});

test("accepts title with exactly 100 characters", () => {
  const { nextCalled } = execute({ title: "A".repeat(100) });

  assert.equal(nextCalled, true);
});

test("rejects title exceeding 100 characters", () => {
  const { res } = execute({ title: "A".repeat(101) });

  assert.ok(
    res.responseBody.errors.includes(
      "Title must contain between 5 and 100 characters.",
    ),
  );
});

test("accepts description with exactly 20 characters", () => {
  const { nextCalled } = execute({
    description: "A".repeat(20),
  });

  assert.equal(nextCalled, true);
});

test("accepts description with exactly 3000 characters", () => {
  const { nextCalled } = execute({
    description: "A".repeat(3000),
  });

  assert.equal(nextCalled, true);
});

test("rejects description exceeding 3000 characters", () => {
  const { res } = execute({
    description: "A".repeat(3001),
  });

  assert.ok(
    res.responseBody.errors.includes(
      "Description must contain between 20 and 3000 characters.",
    ),
  );
});

test("accepts decimal starting price", () => {
  const { nextCalled } = execute({
    startingPrice: "100.50",
    reservePrice: "150.75",
  });

  assert.equal(nextCalled, true);
});

test("rejects negative starting price", () => {
  const { res } = execute({
    startingPrice: "-10",
  });

  assert.ok(
    res.responseBody.errors.includes(
      "Starting price must be greater than zero.",
    ),
  );
});

test("accepts reserve price equal to starting price", () => {
  const { nextCalled } = execute({
    startingPrice: "10000",
    reservePrice: "10000",
  });

  assert.equal(nextCalled, true);
});

test("accepts decimal bid increment", () => {
  const { nextCalled } = execute({
    bidIncrement: "10.50",
  });

  assert.equal(nextCalled, true);
});

test("rejects negative bid increment", () => {
  const { res } = execute({
    bidIncrement: "-5",
  });

  assert.ok(
    res.responseBody.errors.includes(
      "Bid increment must be greater than zero.",
    ),
  );
});

test("accepts exactly 10 valid product images", () => {
  const files = Array.from({ length: 10 }, () => validImage());

  const { nextCalled } = execute({}, files);

  assert.equal(nextCalled, true);
});

test("rejects multiple invalid image signatures", () => {
  const files = [
    {
      mimetype: "image/jpeg",
      buffer: Buffer.from("invalid-one"),
    },
    {
      mimetype: "image/png",
      buffer: Buffer.from("invalid-two"),
    },
  ];

  const { res } = execute({}, files);

  assert.equal(
    res.responseBody.errors.filter(
      (error) =>
        error === "Image content does not match an allowed image format.",
    ).length,
    2,
  );
});

test("accepts inventory without optional reserve price", () => {
  const { reservePrice, ...bodyWithoutReserve } = validBody;

  const { nextCalled } = execute(bodyWithoutReserve);

  assert.equal(nextCalled, true);
});

test("accepts inventory without optional bid increment", () => {
  const { bidIncrement, ...bodyWithoutIncrement } = validBody;

  const { nextCalled } = execute(bodyWithoutIncrement);

  assert.equal(nextCalled, true);
});
