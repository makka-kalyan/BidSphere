import express from "express";

import {
  promoteToSeller,
  getPendingInventory,
  approveInventory,
  rejectInventory,
} from "./adminController.js";

import authMiddleware from "../../middleware/authMiddleware.js";
import authorizeRoles from "../../middleware/authorizeRoles.js";

const router = express.Router();

// All admin routes require authentication and admin role.
router.use(authMiddleware);
router.use(authorizeRoles("admin"));

// Seller account approval.
router.patch("/users/:id/promote-to-seller", promoteToSeller);

// Seller inventory moderation.
router.get("/inventory/pending", getPendingInventory);

router.patch("/inventory/:id/approve", approveInventory);

router.patch("/inventory/:id/reject", rejectInventory);

export default router;
