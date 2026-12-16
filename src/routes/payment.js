const express = require("express");

const {
  initiatePayment,
  initiateDashboardTestPayment,
  createCheckoutSession,
  getCheckoutSessionDetails,
  submitHostedCheckoutPayment,
  getTransaction,
  getAllTransactions,
  getGatewayStats,
  getGatewayChaosConfig,
  updateGatewayChaosConfig,
  resetAllChaos,
  seedDemoTransactions,
  resetDemoTransactions,
} = require("../controllers/paymentController");
const {
  validateInitiatePayment,
  validateTransactionIdParam,
  validateTransactionStatusFilter,
} = require("../middleware/paymentValidation");
const { requireAuth } = require("../middleware/authMiddleware");
const { requireApiKey } = require("../middleware/apiKeyMiddleware");
const { paymentLimiter } = require("../middleware/rateLimiter");
const { getRecentLogs } = require("../middleware/logger");

const router = express.Router();

router.post(
  "/pay",
  requireApiKey,
  paymentLimiter,
  validateInitiatePayment,
  initiatePayment
);
router.post(
  "/payments/test",
  requireAuth,
  paymentLimiter,
  validateInitiatePayment,
  initiateDashboardTestPayment
);
router.post("/checkout/session", requireAuth, createCheckoutSession);
router.get("/checkout/session", getCheckoutSessionDetails);
router.post(
  "/checkout/pay",
  paymentLimiter,
  validateInitiatePayment,
  submitHostedCheckoutPayment
);

router.get(
  "/transaction/:transactionId",
  requireAuth,
  validateTransactionIdParam,
  getTransaction
);
router.get("/transactions/:id", requireAuth, getTransaction);
router.get(
  "/transactions",
  requireAuth,
  validateTransactionStatusFilter,
  getAllTransactions
);
router.get("/gateways", requireAuth, getGatewayStats);
router.get("/gateways/chaos", requireAuth, getGatewayChaosConfig);
router.post("/gateways/chaos", requireAuth, updateGatewayChaosConfig);
router.post("/gateways/chaos/reset", requireAuth, resetAllChaos);
router.post("/demo/seed", requireAuth, seedDemoTransactions);
router.post("/demo/reset", requireAuth, resetDemoTransactions);
router.get("/logs", requireAuth, getRecentLogs);

module.exports = router;
