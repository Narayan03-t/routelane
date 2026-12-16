const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const ApiKey = require("../models/ApiKey");
const Gateway = require("../models/Gateway");
const Transaction = require("../models/Transaction");
const { processPayment } = require("../services/orchestrator");
const {
  GATEWAY_LIST,
  getGatewayChaos,
  setGatewayChaos,
} = require("../services/gatewaySimulator");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const formatPaymentResponse = (result) => ({
  transactionId: result.transaction.transactionId,
  status: result.transaction.status,
  gateway: result.transaction.gatewayUsed,
  attempts: result.transaction.attempts,
  routingReason: result.transaction.routingReason,
  message: result.message,
});

const initiatePayment = async (request, response, next) => {
  try {
    const { amount, method, paymentInstrument, scenario } = request.body;
    const transactionId = request.body.transactionId ?? uuidv4();
    const merchantId = request.merchant.id;

    const result = await processPayment(merchantId, transactionId, amount, method, {
      paymentInstrument,
      scenario,
      source: "api",
      mode: request.apiKey?.mode || "test",
    });

    if (result.conflict || result.inProgress) {
      return response.status(409).json({
        transactionId: result.transaction.transactionId,
        status: result.transaction.status,
        message: result.message,
      });
    }

    return response.json(formatPaymentResponse(result));
  } catch (error) {
    return next(error);
  }
};

const initiateDashboardTestPayment = async (request, response, next) => {
  try {
    const { amount, method, keyId, paymentInstrument, scenario } = request.body;
    const transactionId = request.body.transactionId ?? uuidv4();
    const merchantId = request.merchant.id;
    let mode = "test";

    if (keyId) {
      if (!mongoose.isValidObjectId(keyId)) {
        return response.status(400).json({ message: "Invalid API key selection." });
      }
      const keyDoc = await ApiKey.findOne({
        _id: keyId,
        merchantId,
        revokedAt: null,
      });
      if (!keyDoc) {
        return response.status(404).json({
          message: "Selected test key was not found or is revoked.",
        });
      }
      mode = keyDoc.mode;
      await ApiKey.updateOne({ _id: keyDoc._id }, { $set: { lastUsedAt: new Date() } });
    }

    const result = await processPayment(merchantId, transactionId, amount, method, {
      paymentInstrument,
      scenario: scenario || "normal",
      source: "dashboard-simulator",
      mode,
    });

    if (result.conflict || result.inProgress) {
      return response.status(409).json({
        transactionId: result.transaction.transactionId,
        status: result.transaction.status,
        message: result.message,
      });
    }

    return response.json(formatPaymentResponse(result));
  } catch (error) {
    return next(error);
  }
};

const createCheckoutSession = async (request, response, next) => {
  try {
    const amount = Number(request.body?.amount) || 2499;
    const description =
      typeof request.body?.description === "string" && request.body.description.trim()
        ? request.body.description.trim().slice(0, 120)
        : "Routelane Pro Plan — Monthly Subscription";

    const checkoutToken = jwt.sign(
      {
        sub: request.merchant.id,
        merchantName: request.merchant.name,
        amount: Math.max(1, Math.round(amount)),
        description,
        type: "checkout",
      },
      process.env.JWT_SECRET,
      { expiresIn: "30m", algorithm: "HS256" }
    );

    return response.status(201).json({
      checkoutToken,
      merchantName: request.merchant.name,
      amount: Math.max(1, Math.round(amount)),
      description,
    });
  } catch (error) {
    return next(error);
  }
};

const getCheckoutSessionDetails = async (request, response) => {
  const token = request.query.token;
  if (!token || typeof token !== "string") {
    return response.status(400).json({ message: "Missing checkout token." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    if (decoded.type !== "checkout") {
      return response.status(401).json({ message: "Invalid checkout token." });
    }
    return response.json({
      merchantName: decoded.merchantName,
      amount: decoded.amount,
      description: decoded.description,
    });
  } catch {
    return response.status(401).json({ message: "Checkout session expired or invalid." });
  }
};

const submitHostedCheckoutPayment = async (request, response, next) => {
  try {
    const { checkoutToken, method, paymentInstrument, transactionId: bodyTxId } = request.body;

    if (!checkoutToken || typeof checkoutToken !== "string") {
      return response.status(400).json({ message: "Checkout token is required." });
    }

    let decoded;
    try {
      decoded = jwt.verify(checkoutToken, process.env.JWT_SECRET, {
        algorithms: ["HS256"],
      });
    } catch {
      return response.status(401).json({ message: "Checkout session expired or invalid." });
    }

    if (decoded.type !== "checkout" || !decoded.sub) {
      return response.status(401).json({ message: "Invalid checkout token." });
    }

    const transactionId = bodyTxId ?? uuidv4();
    const result = await processPayment(
      decoded.sub,
      transactionId,
      decoded.amount || request.body.amount,
      method,
      {
        paymentInstrument,
        scenario: "normal",
        source: "hosted-checkout",
        mode: "test",
      }
    );

    if (result.conflict || result.inProgress) {
      return response.status(409).json({
        transactionId: result.transaction.transactionId,
        status: result.transaction.status,
        message: result.message,
      });
    }

    return response.json(formatPaymentResponse(result));
  } catch (error) {
    return next(error);
  }
};

const getTransaction = async (request, response, next) => {
  try {
    const identifier = (
      request.params.id ||
      request.params.transactionId ||
      ""
    ).trim();

    if (!identifier) {
      return response.status(400).json({
        message: "Valid Transaction ID is required.",
      });
    }

    const matchConditions = [{ transactionId: identifier }];
    if (mongoose.isValidObjectId(identifier)) {
      matchConditions.push({ _id: identifier });
    }

    const transaction = await Transaction.findOne({
      merchantId: request.merchant.id,
      $or: matchConditions,
    });

    if (!transaction) {
      return response.status(404).json({
        message: "Transaction not found.",
      });
    }

    return response.json(transaction);
  } catch (error) {
    return next(error);
  }
};

const getAllTransactions = async (request, response, next) => {
  try {
    const filter = {
      merchantId: request.merchant.id,
    };

    if (request.query.status) {
      filter.status = request.query.status;
    }

    if (
      request.query.method &&
      ["UPI", "CARD", "NETBANKING"].includes(request.query.method)
    ) {
      filter.method = request.query.method;
    }

    if (request.query.gateway && GATEWAY_LIST.includes(request.query.gateway)) {
      filter.$or = [
        { gatewayUsed: request.query.gateway },
        { "attempts.gateway": request.query.gateway },
      ];
    }

    if (typeof request.query.q === "string" && request.query.q.trim()) {
      filter.transactionId = {
        $regex: escapeRegex(request.query.q.trim().slice(0, 64)),
        $options: "i",
      };
    }

    if (request.query.minAmount || request.query.maxAmount) {
      const amountRange = {};
      const min = Number(request.query.minAmount);
      const max = Number(request.query.maxAmount);
      if (Number.isFinite(min) && min >= 0 && request.query.minAmount !== "") {
        amountRange.$gte = min;
      }
      if (Number.isFinite(max) && max >= 0 && request.query.maxAmount !== "") {
        amountRange.$lte = max;
      }
      if (Object.keys(amountRange).length > 0) {
        filter.amount = amountRange;
      }
    }

    if (request.query.from || request.query.to) {
      const dateRange = {};
      if (request.query.from) {
        const fromDate = new Date(request.query.from);
        if (!Number.isNaN(fromDate.getTime())) {
          dateRange.$gte = fromDate;
        }
      }
      if (request.query.to) {
        const toDate = new Date(request.query.to);
        if (!Number.isNaN(toDate.getTime())) {
          toDate.setHours(23, 59, 59, 999);
          dateRange.$lte = toDate;
        }
      }
      if (Object.keys(dateRange).length > 0) {
        filter.createdAt = dateRange;
      }
    }

    if (request.query.paginated === "true") {
      const page = Math.max(1, parseInt(request.query.page, 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(request.query.limit, 10) || 10));
      const skip = (page - 1) * limit;

      const [items, total] = await Promise.all([
        Transaction.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Transaction.countDocuments(filter),
      ]);

      return response.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    }

    const limit = Math.min(600, Math.max(1, parseInt(request.query.limit, 10) || 50));
    const transactions = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit);

    return response.json(transactions);
  } catch (error) {
    return next(error);
  }
};

const getGatewayStats = async (request, response, next) => {
  try {
    const gateways = await Gateway.find().sort({ successRate: -1, avgLatency: 1 }).lean();
    const chaos = getGatewayChaos();

    const byName = gateways.reduce((acc, gw) => {
      acc[gw.name] = gw;
      return acc;
    }, {});

    const result = GATEWAY_LIST.map((name) => {
      const gw = byName[name] || {
        name,
        totalAttempts: 0,
        successCount: 0,
        successRate: 100,
        avgLatency: 0,
      };
      return {
        ...gw,
        chaos: chaos[name],
      };
    });

    result.sort((a, b) => {
      if (b.successRate !== a.successRate) return b.successRate - a.successRate;
      return a.avgLatency - b.avgLatency;
    });

    return response.json(result);
  } catch (error) {
    return next(error);
  }
};

const getGatewayChaosConfig = (request, response) => {
  return response.json(getGatewayChaos());
};

const updateGatewayChaosConfig = (request, response) => {
  const { gateway, mode, latencyMs } = request.body || {};

  if (!GATEWAY_LIST.includes(gateway)) {
    return response.status(400).json({
      message: "Gateway must be GatewayA, GatewayB, or GatewayC.",
    });
  }

  if (!["normal", "fail", "slow"].includes(mode)) {
    return response.status(400).json({
      message: "Mode must be normal, fail, or slow.",
    });
  }

  const updated = setGatewayChaos(gateway, { mode, latencyMs });
  return response.json({
    gateway,
    ...updated,
    all: getGatewayChaos(),
  });
};

const resetAllChaos = (request, response) => {
  for (const gw of GATEWAY_LIST) {
    setGatewayChaos(gw, { mode: "normal", latencyMs: 0 });
  }
  return response.json(getGatewayChaos());
};

const pickPeakWeightedHourOffset = (index) => {
  // Bias timestamps toward 11:00 and 20:00 local-time peaks across last 7 days
  const daysAgo = index % 7;
  const peakHours = [10, 11, 11, 12, 19, 20, 20, 21, 14, 16, 9, 22];
  const targetHour = peakHours[index % peakHours.length];
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(targetHour, (index * 17) % 60, (index * 13) % 60, 0);
  if (date.getTime() > Date.now()) {
    date.setDate(date.getDate() - 1);
  }
  return date;
};

const pickRealisticAmount = (index) => {
  const bucket = index % 20;
  if (bucket < 14) {
    return 149 + ((index * 137) % 1850); // mostly under 2,000
  }
  if (bucket < 18) {
    return 2100 + ((index * 613) % 9500); // mid-ticket
  }
  if (bucket === 18) {
    return 18500 + ((index * 419) % 24000); // high-ticket
  }
  return 54000 + ((index * 711) % 22000); // large (>50k triggers UPI limit occasionally)
};

const seedDemoTransactions = async (request, response, next) => {
  try {
    const merchantId = request.merchant.id;
    const TOTAL_DEMO = 400;
    const docs = [];
    const gwCounters = {
      GatewayA: { attempts: 0, success: 0, latencySum: 0 },
      GatewayB: { attempts: 0, success: 0, latencySum: 0 },
      GatewayC: { attempts: 0, success: 0, latencySum: 0 },
    };

    const recordAttempt = (gw, ok, latency) => {
      gwCounters[gw].attempts += 1;
      if (ok) gwCounters[gw].success += 1;
      gwCounters[gw].latencySum += latency;
    };

    // Simulated 2-hour GatewayB degradation window yesterday between 19:00 and 21:00
    const degradationStart = new Date();
    degradationStart.setDate(degradationStart.getDate() - 1);
    degradationStart.setHours(19, 0, 0, 0);
    const degradationEnd = new Date(degradationStart.getTime() + 2 * 3600 * 1000);

    for (let index = 0; index < TOTAL_DEMO; index += 1) {
      const createdAt = pickPeakWeightedHourOffset(index);
      const rollMethod = index % 10;
      const method = rollMethod < 6 ? "UPI" : rollMethod < 9 ? "CARD" : "NETBANKING";
      const amount = pickRealisticAmount(index);
      const transactionId = `rl_demo_${Date.now().toString(36)}_${index}_${uuidv4().slice(0, 5)}`;

      const inGatewayBOutage =
        createdAt >= degradationStart && createdAt <= degradationEnd;

      const attempts = [];
      let finalStatus = "FAILED";
      let gatewayUsed = "";
      const routingReason = inGatewayBOutage
        ? "Ranked GatewayC #1 (90.2% success rate, 240ms avg latency)."
        : "Ranked GatewayC #1 (89.5% success rate, 245ms avg latency); GatewayB prioritized for low latency.";

      if (method === "UPI" && amount > 50000) {
        for (const gw of ["GatewayC", "GatewayA", "GatewayB"]) {
          const latency = gw === "GatewayB" ? 85 : gw === "GatewayA" ? 120 : 210;
          attempts.push({
            gateway: gw,
            status: "FAILED",
            latency,
            errorCode: "UPI_LIMIT_EXCEEDED",
            message: "UPI payment failed because the simulated gateway limit is ₹50,000.",
            timestamp: createdAt,
          });
          recordAttempt(gw, false, latency);
        }
      } else if (index % 23 === 0) {
        // Hard customer/issuer failure across gateways
        const errCode = method === "CARD" ? "CARD_DECLINED" : "INSUFFICIENT_FUNDS";
        const errMsg =
          errCode === "CARD_DECLINED"
            ? "Issuer returned CARD_DECLINED."
            : "Customer account has INSUFFICIENT_FUNDS.";
        for (const gw of ["GatewayC", "GatewayA", "GatewayB"]) {
          const latency = 95 + ((index * 19) % 160);
          attempts.push({
            gateway: gw,
            status: "FAILED",
            latency,
            errorCode: errCode,
            message: `${gw}: ${errMsg}`,
            timestamp: createdAt,
          });
          recordAttempt(gw, false, latency);
        }
      } else if (inGatewayBOutage || index % 7 === 0) {
        // Failover path: first gateway fails (70% drop in GatewayB degradation window), second succeeds
        const firstGw = inGatewayBOutage ? "GatewayB" : index % 2 === 0 ? "GatewayA" : "GatewayB";
        const secondGw = firstGw === "GatewayB" ? "GatewayC" : "GatewayB";
        const firstCode = inGatewayBOutage ? "GATEWAY_TIMEOUT" : "ISSUER_UNAVAILABLE";
        const firstLatency = inGatewayBOutage ? 460 + (index % 220) : 135 + (index % 80);
        const secondLatency = secondGw === "GatewayC" ? 235 + (index % 60) : 92 + (index % 40);

        attempts.push({
          gateway: firstGw,
          status: "FAILED",
          latency: firstLatency,
          errorCode: firstCode,
          message:
            firstCode === "GATEWAY_TIMEOUT"
              ? `${firstGw} timed out during degraded window.`
              : `${firstGw} reported ISSUER_UNAVAILABLE.`,
          timestamp: createdAt,
        });
        recordAttempt(firstGw, false, firstLatency);

        attempts.push({
          gateway: secondGw,
          status: "SUCCESS",
          latency: secondLatency,
          errorCode: "",
          message: `${secondGw} authorized and captured the payment.`,
          timestamp: createdAt,
        });
        recordAttempt(secondGw, true, secondLatency);
        finalStatus = "SUCCESS";
        gatewayUsed = secondGw;
      } else {
        const primary = index % 3 === 0 ? "GatewayC" : index % 3 === 1 ? "GatewayA" : "GatewayB";
        const latency =
          primary === "GatewayB"
            ? 72 + (index % 35)
            : primary === "GatewayA"
              ? 112 + (index % 45)
              : 225 + (index % 70);
        attempts.push({
          gateway: primary,
          status: "SUCCESS",
          latency,
          errorCode: "",
          message: `${primary} authorized and captured the payment.`,
          timestamp: createdAt,
        });
        recordAttempt(primary, true, latency);
        finalStatus = "SUCCESS";
        gatewayUsed = primary;
      }

      docs.push({
        merchantId,
        transactionId,
        amount,
        method,
        status: finalStatus,
        gatewayUsed,
        attempts,
        routingReason,
        paymentInstrument:
          method === "CARD"
            ? { brand: index % 2 === 0 ? "Visa" : "Mastercard", last4: index % 2 === 0 ? "4242" : "4444", token: `tok_test_demo_${index}` }
            : method === "UPI"
              ? { vpa: "customer@okaxis" }
              : { bank: "HDFC Bank" },
        requestMeta: { source: "demo-seed", scenario: "normal", mode: "test" },
        isDemo: true,
        createdAt,
        updatedAt: createdAt,
      });
    }

    await Transaction.insertMany(docs);

    for (const gw of GATEWAY_LIST) {
      const stats = gwCounters[gw];
      if (stats.attempts === 0) continue;
      const existing = await Gateway.findOne({ name: gw });
      const prevAttempts = existing ? existing.totalAttempts : 0;
      const prevSuccess = existing ? existing.successCount : 0;
      const prevLatency = existing ? existing.avgLatency : 0;
      const newAttempts = prevAttempts + stats.attempts;
      const newSuccess = prevSuccess + stats.success;
      const newAvgLatency =
        (prevLatency * prevAttempts + stats.latencySum) / newAttempts;

      await Gateway.findOneAndUpdate(
        { name: gw },
        {
          $set: {
            totalAttempts: newAttempts,
            successCount: newSuccess,
            successRate: (newSuccess / newAttempts) * 100,
            avgLatency: newAvgLatency,
          },
        },
        { upsert: true, returnDocument: "after" }
      );
    }

    return response.status(201).json({
      inserted: docs.length,
      message: `Loaded ${docs.length} realistic demo transactions over the last 7 days.`,
    });
  } catch (error) {
    return next(error);
  }
};

const resetDemoTransactions = async (request, response, next) => {
  try {
    const result = await Transaction.deleteMany({
      merchantId: request.merchant.id,
      isDemo: true,
    });

    return response.json({
      deleted: result.deletedCount,
      message: `Cleared ${result.deletedCount} demo transaction(s).`,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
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
};
