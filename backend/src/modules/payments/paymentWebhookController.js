import { processRazorpayWebhook } from "./paymentWebhookService.js";

const handleRazorpayWebhook = async (req, res) => {
  try {
    const rawBody = req.body;
    const signature = req.headers["x-razorpay-signature"];
    const eventId = req.headers["x-razorpay-event-id"];

    const result = await processRazorpayWebhook({
      rawBody,
      signature,
      eventId,
    });

    return res.status(200).json({
      success: true,
      message: result.duplicate
        ? "Webhook event was already processed."
        : "Webhook event received successfully.",
      data: result,
    });
  } catch (error) {
    // Razorpay retries webhook deliveries when it receives a failure.
    // Return a failure status so unsuccessful processing is not acknowledged.
    const statusCode = error.statusCode || 500;

    console.error("Razorpay webhook processing failed:", error.message);

    return res.status(statusCode).json({
      success: false,
      message:
        statusCode >= 500
          ? "Webhook processing failed. Please retry."
          : error.message,
    });
  }
};

export { handleRazorpayWebhook };
