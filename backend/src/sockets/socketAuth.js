import jwt from "jsonwebtoken";
import User from "../models/User.js";

const socketAuth = async (socket, next) => {
  try {
    const cookieHeader = socket.handshake.headers.cookie;

    if (!cookieHeader) {
      return next(new Error("Authentication required. Please login."));
    }

    const tokenCookie = cookieHeader
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith("token="));

    if (!tokenCookie) {
      return next(new Error("Authentication token not found."));
    }

    const token = decodeURIComponent(tokenCookie.substring(6));

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "bidsphere-api",
      audience: "bidsphere-client",
    });

    const user = await User.findById(decoded.userId).select(
      "name email role isActive",
    );

    if (!user || !user.isActive) {
      return next(new Error("User account not found or inactive."));
    }

    socket.data.user = {
      _id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError" ||
      error.name === "URIError"
    ) {
      return next(new Error("Invalid or expired authentication token."));
    }

    console.error("Socket authentication failed:", error.message);
    next(new Error("Socket authentication failed."));
  }
};

export default socketAuth;
