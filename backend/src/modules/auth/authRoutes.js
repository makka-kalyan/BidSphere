import express from "express";

import {
  register,
  login,
  getCurrentUser,
  logout,
} from "../../controllers/authController.js";

import authMiddleware from "../../middleware/authMiddleware.js";
import authRateLimiter from "../../middleware/authRateLimiter.js";

const router = express.Router();

// Rate-limited public routes
router.post("/register", authRateLimiter, register);
router.post("/login", authRateLimiter, login);

// Protected routes
router.get("/me", authMiddleware, getCurrentUser);
router.post("/logout", authMiddleware, logout);

export default router;
