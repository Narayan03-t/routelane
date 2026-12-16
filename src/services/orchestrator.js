const Transaction = require("../models/Transaction");
const Gateway = require("../models/Gateway");
const {
  gatewayA,
  gatewayB,
  gatewayC,
  GATEWAY_LIST,
} = require("./gatewaySimulator");

const gatewayHandlers = {
  GatewayA: gatewayA,
  GatewayB: gatewayB,
  GatewayC: gatewayC,
};

const getSmartGatewayPlan = async () => {
  const gateways = await Gateway.find().lean();

  if (gateways.length === 0) {
    return {
      order: GATEWAY_LIST,
      routingReason: `Default gateway order used (${GATEWAY_LIST[0]} first; no historical metrics yet).`,
    };
  }

  const sorted = [...gateways].sort((firstGateway, secondGateway) => {
    if (secondGateway.successRate !== firstGateway.successRate) {
      return secondGateway.successRate - firstGateway.successRate;
    }

    return firstGateway.avgLatency - secondGateway.avgLatency;
  });

  const sortedNames = sorted.map((gateway) => gateway.name);
  const missingGateways = GATEWAY_LIST.filter(
    (gatewayName) => !sortedNames.includes(gatewayName)
  );

  const order = [...sortedNames, ...missingGateways];
  const top = sorted[0];
  const routingReason = top
    ? `Ranked ${top.name} #1 (${Number(top.successRate || 0).toFixed(1)}% success rate, ${Math.round(top.avgLatency || 0)}ms avg latency).`
    : "Default routing order applied.";

  return { order, routingReason };
};

const getSmartGatewayOrder = async (method) => {
  const { order } = await getSmartGatewayPlan(method);
  return order;
};

const updateGatewayStats = async (gatewayName, success, latency) => {
  const successIncrement = success ? 1 : 0;

  return Gateway.findOneAndUpdate(
    { name: gatewayName },
    [
      {
        $set: {
          name: { $ifNull: ["$name", gatewayName] },
          totalAttempts: { $add: [{ $ifNull: ["$totalAttempts", 0] }, 1] },
          successCount: {
            $add: [{ $ifNull: ["$successCount", 0] }, successIncrement],
          },
          _prevAttempts: { $ifNull: ["$totalAttempts", 0] },
          _prevLatency: { $ifNull: ["$avgLatency", 0] },
        },
      },
      {
        $set: {
          successRate: {
            $multiply: [{ $divide: ["$successCount", "$totalAttempts"] }, 100],
          },
          avgLatency: {
            $divide: [
              {
                $add: [
                  { $multiply: ["$_prevLatency", "$_prevAttempts"] },
                  latency,
                ],
              },
              "$totalAttempts",
            ],
          },
        },
      },
      {
        $unset: ["_prevAttempts", "_prevLatency"],
      },
    ],
    {
      returnDocument: "after",
      upsert: true,
      updatePipeline: true,
    }
  );
};

const resolveExistingTransaction = (existingTransaction, amount, method) => {
  if (
    existingTransaction.amount !== amount ||
    existingTransaction.method !== method
  ) {
    return {
      success: false,
      conflict: true,
      transaction: existingTransaction,
      message:
        "Transaction ID already exists with different payment details.",
    };
  }

  if (existingTransaction.status === "SUCCESS") {
    return {
      success: true,
      transaction: existingTransaction,
      message: "Transaction already processed successfully.",
    };
  }

  if (existingTransaction.status === "PENDING") {
    return {
      success: false,
      inProgress: true,
      transaction: existingTransaction,
      message: "Transaction is already in progress. Please retry shortly.",
    };
  }

  return {
    success: false,
    transaction: existingTransaction,
    message: "Transaction already exists and will not be processed again.",
  };
};

const sanitizeInstrument = (instrument) => {
  if (!instrument || typeof instrument !== "object") {
    return undefined;
  }

  return {
    brand: typeof instrument.brand === "string" ? instrument.brand.slice(0, 32) : "",
    last4: typeof instrument.last4 === "string" ? instrument.last4.slice(0, 4) : "",
    token: typeof instrument.token === "string" ? instrument.token.slice(0, 64) : "",
    vpa: typeof instrument.vpa === "string" ? instrument.vpa.slice(0, 64) : "",
    bank: typeof instrument.bank === "string" ? instrument.bank.slice(0, 64) : "",
  };
};

const processPayment = async (
  merchantId,
  transactionId,
  amount,
  method,
  options = {}
) => {
  const existingTransaction = await Transaction.findOne({
    merchantId,
    transactionId,
  });

  if (existingTransaction) {
    return resolveExistingTransaction(existingTransaction, amount, method);
  }

  const { order: gatewayOrder, routingReason } = await getSmartGatewayPlan(method);

  let transaction;

  try {
    transaction = await Transaction.create({
      merchantId,
      transactionId,
      amount,
      method,
      status: "PENDING",
      gatewayUsed: "",
      attempts: [],
      routingReason,
      paymentInstrument: sanitizeInstrument(options.paymentInstrument),
      requestMeta: {
        source: options.source || "api",
        scenario: options.scenario || "normal",
        mode: options.mode || "test",
      },
      isDemo: Boolean(options.isDemo),
    });
  } catch (error) {
    if (error.code === 11000) {
      const concurrentTransaction = await Transaction.findOne({
        merchantId,
        transactionId,
      });

      if (concurrentTransaction) {
        return resolveExistingTransaction(concurrentTransaction, amount, method);
      }
    }

    throw error;
  }

  const gatewaysToTry = gatewayOrder.slice(0, 3);

  for (let attemptIndex = 0; attemptIndex < gatewaysToTry.length; attemptIndex += 1) {
    const gatewayName = gatewaysToTry[attemptIndex];
    const gatewayFunction = gatewayHandlers[gatewayName];

    if (!gatewayFunction) {
      continue;
    }

    const gatewayResult = await gatewayFunction(amount, method, {
      scenario: options.scenario || "normal",
      attemptIndex,
    });

    transaction.attempts.push({
      gateway: gatewayName,
      status: gatewayResult.success ? "SUCCESS" : "FAILED",
      latency: gatewayResult.latency,
      errorCode: gatewayResult.errorCode || "",
      message: gatewayResult.message || "",
      timestamp: new Date(),
    });

    await updateGatewayStats(
      gatewayName,
      gatewayResult.success,
      gatewayResult.latency
    );

    if (gatewayResult.success) {
      transaction.status = "SUCCESS";
      transaction.gatewayUsed = gatewayName;

      await transaction.save();

      return {
        success: true,
        transaction,
        gatewayResponse: gatewayResult,
        message: "Payment processed successfully.",
      };
    }
  }

  transaction.status = "FAILED";
  await transaction.save();

  return {
    success: false,
    transaction,
    message: "Payment failed on all available gateways.",
  };
};

module.exports = {
  getSmartGatewayOrder,
  getSmartGatewayPlan,
  updateGatewayStats,
  processPayment,
};
