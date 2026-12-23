import mongoose from "mongoose";

export const getHealth = (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;

  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected
      ? "BidSphere API is running"
      : "Database connection unavailable",
    data: {
      application: "BidSphere",
      environment: process.env.NODE_ENV,
      database: databaseConnected ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    },
  });
};
