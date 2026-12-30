import "dotenv/config";

import crypto from "node:crypto";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import WebhookEvent from "../src/models/WebhookEvent.js";
import { processRazorpayWebhook } from "../src/modules/payments/paymentWebhookService.js";

const runTests = async () => {
  const testUri = process.env.MONGODB_TEST_URI;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!testUri) {
    throw new Error("MONGODB_TEST_URI is not configured.");
  }

  if (!webhookSecret) {
    throw new Error("Razorpay webhook secret is missing.");
  }

  const databaseMatch = testUri.match(
    /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)(?:\?.*)?$/i,
  );

  if (!databaseMatch) {
    throw new Error("Could not identify the test database name.");
  }

  const databaseName = decodeURIComponent(databaseMatch[1]);

  if (databaseName !== "bidsphere_test") {
    throw new Error(
      `Unsafe test database: ${databaseName}. Expected bidsphere_test.`,
    );
  }

  const eventId = `bidsphere-isolated-test-${crypto.randomUUID()}`;

  const baseEntity = {
    id: "pay_test_webhook_123",
    order_id: "order_test_webhook_123",
    amount: 250000,
    currency: "INR",
  };

  const createSignedWebhook = (eventType, entity = baseEntity) => {
    const rawBody = Buffer.from(
      JSON.stringify({
        event: eventType,
        payload: {
          payment: {
            entity,
          },
        },
      }),
    );

    const signature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    return {
      rawBody,
      signature,
      eventId,
    };
  };

  const assertEventIdReuseRejected = async (webhook, description) => {
    await assert.rejects(
      () => processRazorpayWebhook(webhook),
      (error) => {
        assert.equal(error.statusCode, 409);
        assert.match(error.message, /reused with different event details/i);
        return true;
      },
    );

    console.log(`PASS: ${description}`);
  };

  try {
    await mongoose.connect(testUri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("Connected to isolated database:", databaseName);

    // TEST 1: First valid signed webhook.
    const first = await processRazorpayWebhook(
      createSignedWebhook("bidsphere.test"),
    );

    assert.equal(first.received, true);
    assert.equal(first.duplicate, false);
    assert.equal(first.eventId, eventId);

    console.log("PASS: Valid signed webhook accepted.");

    // TEST 2: Replay the same event with identical details.
    const duplicate = await processRazorpayWebhook(
      createSignedWebhook("bidsphere.test"),
    );

    assert.equal(duplicate.received, true);
    assert.equal(duplicate.duplicate, true);

    console.log("PASS: Duplicate webhook handled safely.");

    // TEST 3: Reuse the event ID with a different event type.
    await assertEventIdReuseRejected(
      createSignedWebhook("bidsphere.modified"),
      "Reused event ID with different event type rejected.",
    );

    // TEST 4: Reuse the event ID with a different amount.
    const changedAmount = {
      ...baseEntity,
      amount: 300000,
    };

    await assertEventIdReuseRejected(
      createSignedWebhook("bidsphere.test", changedAmount),
      "Reused event ID with different amount rejected.",
    );

    // TEST 5: Reuse the event ID with a different currency.
    const changedCurrency = {
      ...baseEntity,
      currency: "USD",
    };

    await assertEventIdReuseRejected(
      createSignedWebhook("bidsphere.test", changedCurrency),
      "Reused event ID with different currency rejected.",
    );

    // TEST 6: Verify the original event remains unchanged.
    const storedEvent = await WebhookEvent.findOne({ eventId });

    assert.ok(storedEvent);
    assert.equal(storedEvent.status, "processed");
    assert.equal(storedEvent.eventType, "bidsphere.test");
    assert.equal(storedEvent.razorpayPaymentId, baseEntity.id);
    assert.equal(storedEvent.razorpayOrderId, baseEntity.order_id);
    assert.equal(storedEvent.amount, baseEntity.amount);
    assert.equal(storedEvent.currency, baseEntity.currency);

    console.log("PASS: Original webhook event persisted without modification.");

    console.log("\nAll isolated webhook tests passed.");
  } finally {
    if (mongoose.connection.readyState === 1) {
      await WebhookEvent.deleteOne({ eventId });
      console.log("Isolated test event cleanup completed.");

      await mongoose.disconnect();
      console.log("Test database connection closed.");
    }
  }
};

runTests().catch((error) => {
  console.error("\nIsolated webhook test failed:", error.message);
  process.exitCode = 1;

  if (mongoose.connection.readyState !== 0) {
    mongoose.disconnect().catch(() => {});
  }
});
