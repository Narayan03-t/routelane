const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const rateLimitHandler = (request, response) => {
  return response.status(429).json({
    error: "Too many requests, please slow down",
  });
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (request) => {
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "unknown";
    return `${ipKeyGenerator(request.ip)}:${email}`;
  },
  handler: rateLimitHandler,
});

const paymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (request) => {
    if (request.apiKey?.id) {
      return `key:${request.apiKey.id}`;
    }
    if (request.merchant?.id) {
      return `merchant:${request.merchant.id}`;
    }
    return ipKeyGenerator(request.ip);
  },
  handler: rateLimitHandler,
});

module.exports = {
  apiLimiter,
  loginLimiter,
  paymentLimiter,
};
