
import express from "express";

import authMiddleware from "../../middleware/authMiddleware.js";
import { getDashboard } from "./dashboardController.js";

const router = express.Router();

// All dashboard data requires authentication.
router.use(authMiddleware);

// GET /api/dashboard
router.get("/", getDashboard);

export default router;
