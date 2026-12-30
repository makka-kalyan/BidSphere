import crypto from "node:crypto";
import mongoose from "mongoose";

import Auction from "../../models/Auction.js";
import Payment from "../../models/Payment.js";
import WebhookEvent from "../../models/WebhookEvent.js";
import { capturePayment } from "./paymentCaptureService.js";

const PROCESSING_LEASE_MS = 5 * 60 * 1000;

const createWebhookError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const verifyWebhookSignature = (rawBody, signature) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw createWebhookError("Razorpay webhook secret is not configured.", 500);
  }

  if (
    !Buffer.isBuffer(rawBody) ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    throw createWebhookError("Invalid webhook signature or request body.", 401);
  }

  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const receivedBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    throw createWebhookError("Webhook signature verification failed.", 401);
  }

  return true;
};

const validatePaymentEntity = (entity) => {
  if (
    !entity ||
    typeof entity.id !== "string" ||
    !entity.id ||
    typeof entity.order_id !== "string" ||
    !entity.order_id ||
    !Number.isSafeInteger(entity.amount) ||
    entity.amount <= 0 ||
    entity.currency !== "INR"
  ) {
    throw createWebhookError("Invalid Razorpay payment event payload.");
  }
};

const validateExistingEvent = async (existingEvent, eventType, entity) => {
  const incomingPaymentId = entity?.id ?? null;
  const incomingOrderId = entity?.order_id ?? null;
  const incomingAmount = entity?.amount ?? null;
  const incomingCurrency = entity?.currency ?? null;

  if (
    existingEvent.eventType !== eventType ||
    existingEvent.razorpayPaymentId !== incomingPaymentId ||
    existingEvent.razorpayOrderId !== incomingOrderId
  ) {
    throw createWebhookError(
      "Webhook event ID was reused with different event details.",
      409,
    );
  }

  const hasStoredAmount =
    Number.isSafeInteger(existingEvent.amount) && existingEvent.amount > 0;

  const hasStoredCurrency =
    typeof existingEvent.currency === "string" &&
    existingEvent.currency.length > 0;

  // New records: compare immutable webhook details directly.
  if (hasStoredAmount && hasStoredCurrency) {
    if (
      existingEvent.amount !== incomingAmount ||
      existingEvent.currency !== incomingCurrency
    ) {
      throw createWebhookError(
        "Webhook event ID was reused with different event details.",
        409,
      );
    }

    return;
  }

  // Legacy records: require a matching original BidSphere payment.
  if (
    !incomingOrderId ||
    !Number.isSafeInteger(incomingAmount) ||
    incomingAmount <= 0 ||
    incomingCurrency !== "INR"
  ) {
    throw createWebhookError(
      "Legacy webhook event cannot be safely verified.",
      409,
    );
  }

  const payment = await Payment.findOne({
    razorpayOrderId: incomingOrderId,
  })
    .select("amount currency")
    .lean();

  if (
    !payment ||
    payment.amount !== incomingAmount ||
    payment.currency !== incomingCurrency
  ) {
    throw createWebhookError(
      "Legacy webhook event does not match the original payment.",
      409,
    );
  }
};

const claimWebhookEvent = async ({
  eventId,
  eventType,
  entity,
  processingToken,
}) => {
  const eventData = {
    eventId,
    eventType,
    razorpayPaymentId: entity?.id ?? null,
    razorpayOrderId: entity?.order_id ?? null,
    amount: entity?.amount ?? null,
    currency: entity?.currency ?? null,
  };

  try {
    const createdEvent = await WebhookEvent.create({
      ...eventData,
      status: "processing",
      processingToken,
      processingStartedAt: new Date(),
    });

    return {
      duplicate: false,
      record: createdEvent,
    };
  } catch (error) {
    const duplicateEventId =
      error.code === 11000 &&
      (error.keyPattern?.eventId === 1 ||
        error.keyValue?.eventId !== undefined);

    if (!duplicateEventId) {
      throw error;
    }
  }

  const existingEvent = await WebhookEvent.findOne({ eventId });

  if (!existingEvent) {
    throw createWebhookError(
      "Unable to retrieve the existing webhook event.",
      500,
    );
  }

  await validateExistingEvent(existingEvent, eventType, entity);

  if (existingEvent.status === "processed") {
    return {
      duplicate: true,
      record: existingEvent,
    };
  }

  const now = new Date();
  const staleBefore = new Date(now.getTime() - PROCESSING_LEASE_MS);

  const claimedEvent = await WebhookEvent.findOneAndUpdate(
    {
      _id: existingEvent._id,
      $or: [
        {
          status: { $in: ["received", "failed"] },
        },
        {
          status: "processing",
          $or: [
            { processingStartedAt: { $lte: staleBefore } },
            { processingStartedAt: null },
          ],
        },
      ],
    },
    {
      $set: {
        status: "processing",
        processingToken,
        processingStartedAt: now,
        failureReason: null,
        processedAt: null,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!claimedEvent) {
    throw createWebhookError(
      "Webhook event is already being processed. Please retry later.",
      409,
    );
  }

  return {
    duplicate: false,
    record: claimedEvent,
  };
};

const completeWebhookTransaction = async ({
  webhookRecord,
  processingToken,
  eventType,
  entity,
}) => {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      if (
        eventType === "payment.authorized" ||
        eventType === "payment.failed"
      ) {
        const payment = await Payment.findOne({
          razorpayOrderId: entity.order_id,
        }).session(session);

        if (!payment) {
          throw createWebhookError(
            "No matching BidSphere payment order was found.",
            404,
          );
        }

        const auction = await Auction.findById(payment.auction)
          .select("_id simulated autoGenerated")
          .session(session);

        if (!auction) {
          throw createWebhookError("Associated auction not found.", 404);
        }

        if (auction.simulated === true || auction.autoGenerated === true) {
          throw createWebhookError(
            "Payments are disabled for simulated auctions.",
            409,
          );
        }

        if (
          payment.amount !== entity.amount ||
          payment.currency !== entity.currency
        ) {
          throw createWebhookError(
            "Webhook payment amount or currency does not match the local order.",
            409,
          );
        }

        if (
          eventType === "payment.authorized" &&
          !["captured", "refunded"].includes(payment.status)
        ) {
          await Payment.updateOne(
            {
              _id: payment._id,
              status: {
                $in: ["created", "failed", "authorized"],
              },
            },
            {
              $set: {
                status: "authorized",
                failureReason: null,
              },
            },
            { session },
          );
        }

        // payment.failed describes an individual attempt.
        // It must not automatically fail the entire auction payment.
      }

      const completion = await WebhookEvent.updateOne(
        {
          _id: webhookRecord._id,
          status: "processing",
          processingToken,
        },
        {
          $set: {
            status: "processed",
            processedAt: new Date(),
            processingToken: null,
            processingStartedAt: null,
            failureReason: null,
          },
        },
        { session },
      );

      if (completion.modifiedCount !== 1) {
        throw createWebhookError(
          "Webhook processing lease was lost before completion.",
          409,
        );
      }
    });
  } finally {
    await session.endSession();
  }
};

const processRazorpayWebhook = async ({ rawBody, signature, eventId }) => {
  verifyWebhookSignature(rawBody, signature);

  if (typeof eventId !== "string" || !eventId.trim() || eventId.length > 255) {
    throw createWebhookError("Missing or invalid Razorpay event ID.");
  }

  let payload;

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw createWebhookError("Invalid webhook JSON payload.");
  }

  if (typeof payload.event !== "string" || !payload.event) {
    throw createWebhookError("Webhook event type is missing.");
  }

  const supportedEvents = [
    "payment.authorized",
    "payment.captured",
    "payment.failed",
  ];

  const isSupported = supportedEvents.includes(payload.event);
  const entity = payload.payload?.payment?.entity ?? null;

  if (isSupported) {
    validatePaymentEntity(entity);
  }

  const normalizedEventId = eventId.trim();
  const processingToken = crypto.randomUUID();

  const claim = await claimWebhookEvent({
    eventId: normalizedEventId,
    eventType: payload.event,
    entity,
    processingToken,
  });

  if (claim.duplicate) {
    return {
      received: true,
      duplicate: true,
      eventId: normalizedEventId,
    };
  }

  const webhookRecord = claim.record;

  try {
    if (payload.event === "payment.captured") {
      await capturePayment({
        orderId: entity.order_id,
        paymentId: entity.id,
        amount: entity.amount,
        currency: entity.currency,
        webhookEvent: {
          eventRecordId: webhookRecord._id,
          processingToken,
        },
      });
    } else {
      await completeWebhookTransaction({
        webhookRecord,
        processingToken,
        eventType: payload.event,
        entity,
      });
    }

    return {
      received: true,
      duplicate: false,
      eventId: normalizedEventId,
      eventType: payload.event,
    };
  } catch (error) {
    await WebhookEvent.updateOne(
      {
        _id: webhookRecord._id,
        status: "processing",
        processingToken,
      },
      {
        $set: {
          status: "failed",
          failureReason: String(error.message).slice(0, 500),
          processingToken: null,
          processingStartedAt: null,
        },
      },
    ).catch((updateError) => {
      console.error(
        "Failed to update webhook event status:",
        updateError.message,
      );
    });

    throw error;
  }
};

export { verifyWebhookSignature, processRazorpayWebhook };
