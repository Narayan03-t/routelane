const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");

const healthRoutes = require("./routes/healthRoutes");
const authRoutes = require("./routes/authRoutes");
const apiKeyRoutes = require("./routes/apiKeyRoutes");
const paymentRoutes = require("./routes/payment");
const { apiLimiter } = require("./middleware/rateLimiter");
const { logger } = require("./middleware/logger");
const { errorHandler } = require("./middleware/errorHandler");

const createApp = () => {
  const app = express();

  const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(logger);
  app.use(cookieParser());
  app.use(express.json({ limit: "16kb" }));
  app.use(apiLimiter);

  app.use("/health", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/keys", apiKeyRoutes);
  app.use("/api", paymentRoutes);

  app.use(errorHandler);

  return app;
};

module.exports = {
  createApp,
};
