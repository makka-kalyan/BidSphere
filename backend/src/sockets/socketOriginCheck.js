const allowedOrigins = new Set(
  (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      try {
        return new URL(origin).origin;
      } catch {
        throw new Error(`Invalid CLIENT_URL origin: ${origin}`);
      }
    }),
);

const socketOriginCheck = (req, callback) => {
  const origin = req.headers.origin;

  // Socket.IO browser connections must provide an Origin.
  if (!origin) {
    return callback("Origin header is required.", false);
  }

  if (!allowedOrigins.has(origin)) {
    return callback("Origin not allowed.", false);
  }

  return callback(null, true);
};

export default socketOriginCheck;
