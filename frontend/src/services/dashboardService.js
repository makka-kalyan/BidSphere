import api from "./api.js";

const getDashboard = async () => {
  const response = await api.get("/dashboard");
  return response.data;
};

const dashboardService = {
  getDashboard,
};

export default dashboardService;
