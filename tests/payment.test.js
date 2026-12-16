const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateInitiatePayment,
  validateTransactionIdParam,
  validateTransactionStatusFilter,
} = require("../src/middleware/paymentValidation");
const { gatewayA, GATEWAY_LIST } = require("../src/services/gatewaySimulator");
const Transaction = require("../src/models/Transaction");
const Gateway = require("../src/models/Gateway");
const orchestrator = require("../src/services/orchestrator");

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("validateInitiatePayment rejects missing body, non-finite amount, bad method, and whitespace transactionId", () => {
  const invalidPayloads = [
    undefined,
    { amount: -10, method: "CARD" },
    { amount: Infinity, method: "CARD" },
    { amount: 100, method: "CRYPTO" },
    { amount: 100, method: "UPI", transactionId: "   " },
  ];

  for (const body of invalidPayloads) {
    const req = { body };
    const res = createMockRes();
    let nextCalled = false;
    validateInitiatePayment(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
  }
});

test("validateInitiatePayment trims transactionId and calls next for valid payload", () => {
  const req = { body: { amount: 250, method: "UPI", transactionId: "  order-42  " } };
  const res = createMockRes();
  let nextCalled = false;

  validateInitiatePayment(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.body.transactionId, "order-42");
});

test("validateTransactionIdParam and validateTransactionStatusFilter validate inputs", () => {
  const res1 = createMockRes();
  let next1 = false;
  validateTransactionIdParam({ params: { transactionId: "   " } }, res1, () => {
    next1 = true;
  });
  assert.equal(next1, false);
  assert.equal(res1.statusCode, 400);

  const res2 = createMockRes();
  let next2 = false;
  validateTransactionStatusFilter({ query: { status: "UNKNOWN" } }, res2, () => {
    next2 = true;
  });
  assert.equal(next2, false);
  assert.equal(res2.statusCode, 400);
});

test("gatewaySimulator enforces UPI amount limits", async () => {
  const overMax = await gatewayA(150000, "UPI");
  assert.equal(overMax.success, false);
  assert.equal(overMax.latency, 0);
  assert.equal(overMax.errorCode, "UPI_LIMIT_EXCEEDED");

  const overFiftyK = await gatewayA(60000, "UPI");
  assert.equal(overFiftyK.success, false);
  assert.equal(overFiftyK.errorCode, "UPI_LIMIT_EXCEEDED");
  assert.match(overFiftyK.message, /₹50,000/);
});

test("getSmartGatewayOrder sorts by successRate desc then avgLatency asc and appends missing gateways", async () => {
  const originalFind = Gateway.find;
  Gateway.find = () => ({
    lean: async () => [
      { name: "GatewayB", successRate: 80, avgLatency: 90 },
      { name: "GatewayA", successRate: 80, avgLatency: 50 },
    ],
  });

  try {
    const order = await orchestrator.getSmartGatewayOrder("CARD");
    assert.deepEqual(order, ["GatewayA", "GatewayB", "GatewayC"]);
    assert.equal(order.length, GATEWAY_LIST.length);
  } finally {
    Gateway.find = originalFind;
  }
});

test("processPayment enforces idempotency for SUCCESS, PENDING, and mismatched payloads", async () => {
  const originalFindOne = Transaction.findOne;

  try {
    Transaction.findOne = async () => ({
      transactionId: "tx-1",
      amount: 500,
      method: "CARD",
      status: "SUCCESS",
    });

    const ok = await orchestrator.processPayment("merchant-1", "tx-1", 500, "CARD");
    assert.equal(ok.success, true);

    const conflict = await orchestrator.processPayment("merchant-1", "tx-1", 999, "CARD");
    assert.equal(conflict.conflict, true);
    assert.equal(conflict.success, false);

    Transaction.findOne = async () => ({
      transactionId: "tx-2",
      amount: 500,
      method: "CARD",
      status: "PENDING",
    });

    const inProgress = await orchestrator.processPayment("merchant-1", "tx-2", 500, "CARD");
    assert.equal(inProgress.inProgress, true);
    assert.equal(inProgress.success, false);
  } finally {
    Transaction.findOne = originalFindOne;
  }
});
