const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const WEBHOOK_PATH = "/api/payments/webhook";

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

const getRequestOrigin = (req) => {
  const origin = req.get("origin");

  if (origin) {
    try {
      return new URL(origin).origin === origin ? origin : null;
    } catch {
      return null;
    }
  }

  const referer = req.get("referer");

  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }

  return undefined;
};

const csrfProtection = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const requestPath = req.originalUrl.split("?")[0];

  // Razorpay webhook uses independent signature verification.
  if (requestPath === WEBHOOK_PATH) {
    return next();
  }

  const requestOrigin = getRequestOrigin(req);

  if (requestOrigin === null) {
    return res.status(403).json({
      success: false,
      message: "Invalid request origin.",
    });
  }

  if (requestOrigin === undefined) {
    // Cookie-authenticated mutations must identify their origin.
    if (req.cookies?.token) {
      return res.status(403).json({
        success: false,
        message: "Request origin is required.",
      });
    }

    return next();
  }

  if (!allowedOrigins.has(requestOrigin)) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  return next();
};

export default csrfProtection;
