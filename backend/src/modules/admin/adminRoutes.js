import express from "express";

import { promoteToSeller } from "./adminController.js";
import authMiddleware from "../../middleware/authMiddleware.js";
import authorizeRoles from "../../middleware/authorizeRoles.js";

const router = express.Router();

// Only authenticated admins can approve seller accounts.
router.patch(
  "/users/:id/promote-to-seller",
  authMiddleware,
  authorizeRoles("admin"),
  promoteToSeller,
);

export default router;
