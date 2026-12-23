import api from "./api.js";

const getAuctions = async (params = {}) => {
  const response = await api.get("/auctions", { params });
  return response.data;
};

const getMyAuctions = async (params = {}) => {
  const response = await api.get("/auctions/my", { params });
  return response.data;
};

const getAuctionById = async (auctionId) => {
  const response = await api.get(`/auctions/${auctionId}`);
  return response.data;
};

const createAuction = async (auctionData) => {
  const response = await api.post("/auctions", auctionData);
  return response.data;
};

const updateAuction = async (auctionId, auctionData) => {
  const response = await api.put(`/auctions/${auctionId}`, auctionData);
  return response.data;
};

const deleteAuction = async (auctionId) => {
  const response = await api.delete(`/auctions/${auctionId}`);
  return response.data;
};

const auctionService = {
  getAuctions,
  getMyAuctions,
  getAuctionById,
  createAuction,
  updateAuction,
  deleteAuction,
};

export default auctionService;
