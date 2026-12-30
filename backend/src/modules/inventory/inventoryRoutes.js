import express from "express";

import authMiddleware from "../../middleware/authMiddleware.js";
import authorizeRoles from "../../middleware/authorizeRoles.js";
import { uploadInventoryImages } from "../../middleware/uploadMiddleware.js";

import { submitInventory, getMyInventory } from "./inventoryController.js";

import { validateInventorySubmission } from "./inventoryValidator.js";

const router = express.Router();

// All inventory routes require authentication.
router.use(authMiddleware);

// Seller submits real product inventory with images.
router.post(
  "/",
  authorizeRoles("seller", "admin"),
  uploadInventoryImages,
  validateInventorySubmission,
  submitInventory,
);

// Seller views their own submitted inventory.
router.get("/my", authorizeRoles("seller", "admin"), getMyInventory);

export default router;
