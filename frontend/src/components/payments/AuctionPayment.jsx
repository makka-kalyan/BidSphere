import { useEffect, useState } from "react";
import { CheckCircle2, CreditCard, Loader2, ShieldCheck } from "lucide-react";

import paymentService from "../../services/paymentService.js";

const RAZORPAY_CHECKOUT_URL = "https://checkout.razorpay.com/v1/checkout.js";

let razorpayScriptPromise;

const loadRazorpayScript = () => {
  if (window.Razorpay) {
    return Promise.resolve(true);
  }

  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const existingScript = document.querySelector(
        `script[src="${RAZORPAY_CHECKOUT_URL}"]`,
      );

      if (existingScript) {
        existingScript.addEventListener("load", () => resolve(true), {
          once: true,
        });
        existingScript.addEventListener("error", () => resolve(false), {
          once: true,
        });
        return;
      }

      const script = document.createElement("script");
      script.src = RAZORPAY_CHECKOUT_URL;
      script.async = true;

      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);

      document.body.appendChild(script);
    }).then((loaded) => {
      if (!loaded) {
        razorpayScriptPromise = null;
      }

      return loaded;
    });
  }

  return razorpayScriptPromise;
};

const formatPrice = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100);

function AuctionPayment({ auction, user, isAuthenticated }) {
  const [paymentStatus, setPaymentStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState("");

  const userId = user?.id?.toString() || user?._id?.toString();

  const winnerId =
    auction?.winner?._id?.toString() || auction?.winner?.toString();

  const isWinner = Boolean(
    isAuthenticated && userId && winnerId && userId === winnerId,
  );

  const canPay = Boolean(isWinner && auction?.status === "ended");

  useEffect(() => {
    let active = true;

    const loadPaymentStatus = async () => {
      if (!canPay || !auction?._id) {
        setPaymentStatus(null);
        return;
      }

      setStatusLoading(true);
      setPaymentError("");

      try {
        const response = await paymentService.getPaymentStatus(auction._id);

        if (active) {
          setPaymentStatus(response.data);
        }
      } catch (error) {
        if (active) {
          setPaymentError(
            error.response?.data?.message ||
              "Unable to retrieve payment status. Please refresh the page.",
          );
        }
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    };

    loadPaymentStatus();

    return () => {
      active = false;
    };
  }, [auction?._id, canPay]);

  const handlePayment = async () => {
    if (paymentLoading || !canPay) return;

    setPaymentLoading(true);
    setPaymentError("");
    setPaymentSuccess("");

    try {
      // Load Razorpay Checkout.
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          "Unable to load Razorpay Checkout. Please check your internet connection.",
        );
      }

      // Ask the backend to create or retrieve the payment order.
      const orderResponse = await paymentService.createPaymentOrder(
        auction._id,
      );

      const order = orderResponse.data;

      if (
        !order?.orderId ||
        !order?.keyId ||
        !Number.isSafeInteger(order?.amount) ||
        order.amount <= 0 ||
        order.currency !== "INR"
      ) {
        throw new Error("The server returned invalid payment order details.");
      }

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "BidSphere",
        description: `Payment for ${auction.title}`,
        order_id: order.orderId,

        prefill: {
          name: user?.name || "",
          email: user?.email || "",
        },

        theme: {
          color: "#6366f1",
        },

        handler: async (response) => {
          setPaymentLoading(true);
          setPaymentError("");
          setPaymentSuccess("");

          try {
            // The backend verifies the signature and independently
            // checks the actual payment with Razorpay.
            const verification = await paymentService.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            setPaymentStatus({
              exists: true,
              status: "captured",
              paymentId: verification.data?.paymentId,
            });

            setPaymentSuccess("Payment completed and verified successfully!");
          } catch (error) {
            // Do not assume payment failed just because verification
            // could not be confirmed by the browser.
            try {
              const latestStatus = await paymentService.getPaymentStatus(
                auction._id,
              );

              setPaymentStatus(latestStatus.data);

              if (latestStatus.data?.status === "captured") {
                setPaymentSuccess(
                  "Your payment was successfully captured and verified.",
                );
                setPaymentError("");
              } else {
                setPaymentError(
                  error.response?.data?.message ||
                    "Payment verification is pending. Please check the payment status before retrying.",
                );
              }
            } catch {
              setPaymentError(
                "We received your payment response, but could not confirm its status. Please refresh the page or contact support before trying again.",
              );
            }
          } finally {
            setPaymentLoading(false);
          }
        },

        modal: {
          ondismiss: () => {
            setPaymentLoading(false);
          },
        },
      });

      checkout.on("payment.failed", (response) => {
        setPaymentLoading(false);

        setPaymentError(
          response.error?.description ||
            "Payment attempt failed. You can try again.",
        );
      });

      checkout.open();
    } catch (error) {
      setPaymentError(
        error.response?.data?.message ||
          error.message ||
          "Unable to initiate payment.",
      );
      setPaymentLoading(false);
    }
  };

  if (!canPay) {
    return null;
  }

  return (
    <section className="mt-6 rounded-2xl border border-emerald-500/20 bg-[#111827] p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck size={21} className="text-emerald-400" />
        <h2 className="text-lg font-semibold">Winner Payment</h2>
      </div>

      <p className="mt-3 text-sm text-slate-400">
        Congratulations! You won this auction. Complete your payment securely
        through Razorpay.
      </p>

      <div className="mt-5 rounded-xl border border-white/10 bg-[#080d18] p-4">
        <p className="text-sm text-slate-400">Winning Bid Amount</p>

        <p className="mt-1 text-3xl font-bold text-emerald-400">
          {formatPrice(Math.round((auction.currentPrice || 0) * 100))}
        </p>
      </div>

      {statusLoading ? (
        <div className="mt-5 flex items-center gap-2 text-sm text-slate-400">
          <Loader2 size={17} className="animate-spin" />
          Checking payment status...
        </div>
      ) : paymentStatus?.status === "captured" ? (
        <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-2 text-emerald-300">
            <CheckCircle2 size={20} />
            <span className="font-semibold">Payment Completed</span>
          </div>

          <p className="mt-2 text-sm text-emerald-200/80">
            Your payment has been successfully verified.
          </p>
        </div>
      ) : paymentStatus?.status === "refunded" ? (
        <div className="mt-5 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-300">
          This payment has been refunded. Please contact support for assistance.
        </div>
      ) : paymentStatus?.status === "authorized" ? (
        <div className="mt-5 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-300">
          Your payment is authorized and awaiting confirmation. Please don't
          submit another payment.
        </div>
      ) : (
        <button
          type="button"
          onClick={handlePayment}
          disabled={paymentLoading || statusLoading}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {paymentLoading ? (
            <Loader2 size={19} className="animate-spin" />
          ) : (
            <CreditCard size={19} />
          )}

          {paymentLoading ? "Processing..." : "Pay Securely with Razorpay"}
        </button>
      )}

      {paymentError && (
        <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">
          {paymentError}
        </p>
      )}

      {paymentSuccess && (
        <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {paymentSuccess}
        </p>
      )}

      <p className="mt-4 text-center text-xs text-slate-500">
        Secure payment powered by Razorpay · INR
      </p>
    </section>
  );
}

export default AuctionPayment;
