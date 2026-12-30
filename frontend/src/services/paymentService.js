import api from "./api.js";

// Create a Razorpay order for the authenticated auction winner.
const createPaymentOrder = async (auctionId) => {
  const response = await api.post(`/payments/auctions/${auctionId}/order`);

  return response.data;
};

// Verify the payment using the Razorpay Checkout response.
const verifyPayment = async (paymentDetails) => {
  const response = await api.post("/payments/verify", paymentDetails);

  return response.data;
};

// Retrieve payment status after page load or refresh.
const getPaymentStatus = async (auctionId) => {
  const response = await api.get(`/payments/auctions/${auctionId}`);

  return response.data;
};

const paymentService = {
  createPaymentOrder,
  verifyPayment,
  getPaymentStatus,
};

export default paymentService;
