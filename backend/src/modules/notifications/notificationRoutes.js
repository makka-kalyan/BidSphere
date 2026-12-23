import express from "express";

import authMiddleware from "../../middleware/authMiddleware.js";

import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notificationController.js";

const router = express.Router();

// All notification routes require authentication.
router.use(authMiddleware);

// Read notifications.
router.get("/", getNotifications);
router.get("/unread-count", getUnreadCount);

// Update notification read status.
router.patch("/read-all", markAllNotificationsAsRead);
router.patch("/:id/read", markNotificationAsRead);

export default router;
