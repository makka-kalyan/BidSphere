import api from "./api.js";

const submitInventory = async (formData) => {
  const response = await api.post("/inventory", formData);
  return response.data;
};

const getMyInventory = async () => {
  const response = await api.get("/inventory/my");
  return response.data;
};

const getPendingInventory = async () => {
  const response = await api.get("/admin/inventory/pending");
  return response.data.inventory || [];
};

const approveInventory = async (inventoryId) => {
  const response = await api.patch(`/admin/inventory/${inventoryId}/approve`);

  return response.data;
};

const rejectInventory = async (inventoryId, reason) => {
  const response = await api.patch(`/admin/inventory/${inventoryId}/reject`, {
    reason,
  });

  return response.data;
};

const inventoryService = {
  submitInventory,
  getMyInventory,
  getPendingInventory,
  approveInventory,
  rejectInventory,
};

export default inventoryService;
