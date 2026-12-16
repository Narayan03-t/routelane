const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test-access-secret-at-least-32-chars-long";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-chars-long";

const { createApp } = require("../src/app");
const Merchant = require("../src/models/Merchant");
const RefreshToken = require("../src/models/RefreshToken");
const ApiKey = require("../src/models/ApiKey");
const Transaction = require("../src/models/Transaction");
const Gateway = require("../src/models/Gateway");
const AuditLog = require("../src/models/AuditLog");

function setupInMemoryModels() {
  const store = {
    merchants: [],
    refreshTokens: [],
    apiKeys: [],
    transactions: [],
    gateways: [
      { _id: new mongoose.Types.ObjectId(), name: "GatewayA", totalAttempts: 0, successCount: 0, successRate: 100, avgLatency: 50 },
    ],
    auditLogs: [],
  };

  const originals = {
    Merchant: { findOne: Merchant.findOne, create: Merchant.create, findById: Merchant.findById },
    RefreshToken: { create: RefreshToken.create, findOne: RefreshToken.findOne, updateMany: RefreshToken.updateMany, updateOne: RefreshToken.updateOne },
    ApiKey: { create: ApiKey.create, find: ApiKey.find, findOne: ApiKey.findOne, updateOne: ApiKey.updateOne },
    Transaction: { findOne: Transaction.findOne, create: Transaction.create, find: Transaction.find, insertMany: Transaction.insertMany, deleteMany: Transaction.deleteMany },
    Gateway: { find: Gateway.find, findOne: Gateway.findOne, findOneAndUpdate: Gateway.findOneAndUpdate },
    AuditLog: { create: AuditLog.create },
  };

  const makeQuery = (doc) => ({
    select() {
      return Promise.resolve(doc);
    },
    lean() {
      return Promise.resolve(doc);
    },
    then(resolve, reject) {
      return Promise.resolve(doc).then(resolve, reject);
    },
  });

  Merchant.findOne = (query) => {
    const doc = store.merchants.find((m) => m.email === query.email) || null;
    return makeQuery(doc);
  };
  Merchant.findById = (id) => {
    const doc = store.merchants.find((m) => m._id.toString() === String(id)) || null;
    return makeQuery(doc);
  };
  Merchant.create = async (data) => {
    if (store.merchants.some((m) => m.email === data.email)) {
      const err = new Error("Duplicate email");
      err.code = 11000;
      throw err;
    }
    const doc = { _id: new mongoose.Types.ObjectId(), createdAt: new Date(), ...data };
    store.merchants.push(doc);
    return doc;
  };

  RefreshToken.create = async (data) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      revokedAt: null,
      ...data,
      async save() {
        return this;
      },
    };
    store.refreshTokens.push(doc);
    return doc;
  };
  RefreshToken.findOne = async (query) =>
    store.refreshTokens.find((t) => t.tokenHash === query.tokenHash) || null;
  RefreshToken.updateMany = async (filter, update) => {
    for (const t of store.refreshTokens) {
      if (String(t.merchantId) === String(filter.merchantId) && t.revokedAt === null) {
        t.revokedAt = update.$set.revokedAt;
      }
    }
  };
  RefreshToken.updateOne = async (filter, update) => {
    const t = store.refreshTokens.find(
      (item) => item.tokenHash === filter.tokenHash && item.revokedAt === null
    );
    if (t) t.revokedAt = update.$set.revokedAt;
  };

  ApiKey.create = async (data) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date(),
      ...data,
      async save() {
        return this;
      },
    };
    store.apiKeys.push(doc);
    return doc;
  };
  ApiKey.find = (query) => {
    const matches = store.apiKeys.filter((k) => {
      if (query.keyPrefix && k.keyPrefix !== query.keyPrefix) return false;
      if (query.merchantId && String(k.merchantId) !== String(query.merchantId)) return false;
      return true;
    });
    return {
      select() {
        return Promise.resolve(matches);
      },
      sort() {
        return Promise.resolve([...matches].reverse());
      },
    };
  };
  ApiKey.findOne = async (query) =>
    store.apiKeys.find(
      (k) => String(k._id) === String(query._id) && String(k.merchantId) === String(query.merchantId)
    ) || null;
  ApiKey.updateOne = async (filter, update) => {
    const k = store.apiKeys.find((item) => String(item._id) === String(filter._id));
    if (k && update.$set?.lastUsedAt) k.lastUsedAt = update.$set.lastUsedAt;
  };

  Transaction.findOne = async (query) => {
    return (
      store.transactions.find((t) => {
        if (query.merchantId && String(t.merchantId) !== String(query.merchantId)) return false;
        if (query.transactionId && t.transactionId !== query.transactionId) return false;
        if (query.$or) {
          return query.$or.some(
            (cond) =>
              (cond.transactionId && t.transactionId === cond.transactionId) ||
              (cond._id && String(t._id) === String(cond._id))
          );
        }
        return true;
      }) || null
    );
  };
  Transaction.create = async (data) => {
    const duplicate = store.transactions.some(
      (t) => String(t.merchantId) === String(data.merchantId) && t.transactionId === data.transactionId
    );
    if (duplicate) {
      const err = new Error("Duplicate compound key");
      err.code = 11000;
      throw err;
    }
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
      ...data,
      async save() {
        return this;
      },
    };
    store.transactions.push(doc);
    return doc;
  };
  Transaction.find = (query) => {
    const matches = store.transactions.filter((t) => {
      if (query.merchantId && String(t.merchantId) !== String(query.merchantId)) return false;
      if (query.status && t.status !== query.status) return false;
      return true;
    });
    return {
      sort() {
        return {
          limit(n) {
            return Promise.resolve([...matches].reverse().slice(0, n));
          },
        };
      },
    };
  };

  Transaction.insertMany = async (docs) => {
    for (const d of docs) {
      store.transactions.push({ _id: new mongoose.Types.ObjectId(), ...d });
    }
    return docs;
  };
  Transaction.deleteMany = async (filter) => {
    const before = store.transactions.length;
    store.transactions = store.transactions.filter((t) => {
      if (filter.merchantId && String(t.merchantId) !== String(filter.merchantId)) return true;
      if (filter.isDemo !== undefined && Boolean(t.isDemo) !== Boolean(filter.isDemo)) return true;
      return false;
    });
    return { deletedCount: before - store.transactions.length };
  };

  Gateway.find = () => ({
    lean: async () => store.gateways,
    sort: async () => ({ lean: async () => store.gateways }),
  });
  Gateway.findOne = async (filter) =>
    store.gateways.find((g) => g.name === filter.name) || null;
  Gateway.findOneAndUpdate = async (filter) => {
    let gw = store.gateways.find((g) => g.name === filter.name);
    if (!gw) {
      gw = { _id: new mongoose.Types.ObjectId(), name: filter.name, totalAttempts: 1, successCount: 1, successRate: 100, avgLatency: 50 };
      store.gateways.push(gw);
    }
    return gw;
  };

  AuditLog.create = async (entry) => {
    store.auditLogs.push(entry);
    return entry;
  };

  const restore = () => {
    Object.assign(Merchant, originals.Merchant);
    Object.assign(RefreshToken, originals.RefreshToken);
    Object.assign(ApiKey, originals.ApiKey);
    Object.assign(Transaction, originals.Transaction);
    Object.assign(Gateway, originals.Gateway);
    Object.assign(AuditLog, originals.AuditLog);
  };

  return { store, restore };
}

async function startTestServer() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test("auth, API keys, and multi-merchant transaction isolation work end-to-end", async () => {
  const { store, restore } = setupInMemoryModels();
  const server = await startTestServer();

  try {
    // 1. Register Merchant A & Merchant B
    const regA = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Merchant A", email: "a@example.com", password: "StrongPassword1!" }),
    });
    assert.equal(regA.status, 201);
    const regAData = await regA.json();
    assert.ok(regAData.accessToken);
    assert.equal(regAData.merchant.passwordHash, undefined);
    const cookieA = regA.headers.get("set-cookie").split(";")[0];

    const regB = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Merchant B", email: "b@example.com", password: "StrongPassword2!" }),
    });
    assert.equal(regB.status, 201);
    const regBData = await regB.json();

    // 2. Wrong password returns generic 401
    const badLogin = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@example.com", password: "WrongPassword!" }),
    });
    assert.equal(badLogin.status, 401);
    const badLoginData = await badLogin.json();
    assert.equal(badLoginData.message, "Invalid credentials.");

    // 3. Refresh rotation + reuse detection
    const refreshRes = await fetch(`${server.baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    assert.equal(refreshRes.status, 200);
    const refreshData = await refreshRes.json();
    assert.ok(refreshData.accessToken);

    const reuseRes = await fetch(`${server.baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { Cookie: cookieA },
    });
    assert.equal(reuseRes.status, 401);

    // Login again to get a fresh access token for Merchant A
    const loginA = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@example.com", password: "StrongPassword1!" }),
    });
    assert.equal(loginA.status, 200);
    const tokenA = (await loginA.json()).accessToken;
    const tokenB = regBData.accessToken;

    // 4. Create API keys for A and B
    const keyResA = await fetch(`${server.baseUrl}/api/keys`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ name: "Key A", mode: "test" }),
    });
    assert.equal(keyResA.status, 201);
    const keyDataA = await keyResA.json();
    assert.ok(keyDataA.apiKey.startsWith("pk_test_"));

    const listKeysA = await fetch(`${server.baseUrl}/api/keys`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const keysListA = await listKeysA.json();
    assert.equal(keysListA.length, 1);
    assert.equal(keysListA[0].apiKey, undefined);
    assert.equal(keysListA[0].keyHash, undefined);

    const keyResB = await fetch(`${server.baseUrl}/api/keys`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ name: "Key B", mode: "test" }),
    });
    const keyDataB = await keyResB.json();

    // 5. Missing & invalid API key rejected
    const missingKeyRes = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 500, method: "CARD" }),
    });
    assert.equal(missingKeyRes.status, 401);

    const invalidKeyRes = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": "pk_test_invalid_00000000000000000000000000000000",
      },
      body: JSON.stringify({ amount: 500, method: "CARD" }),
    });
    assert.equal(invalidKeyRes.status, 401);

    // 6. Same transactionId works independently across two merchants + idempotency per merchant
    const payA = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": keyDataA.apiKey },
      body: JSON.stringify({ amount: 500, method: "CARD", transactionId: "shared-order-1" }),
    });
    assert.equal(payA.status, 200);

    const payB = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": keyDataB.apiKey },
      body: JSON.stringify({ amount: 750, method: "CARD", transactionId: "shared-order-1" }),
    });
    assert.equal(payB.status, 200);

    // Idempotency mismatch on Merchant A returns 409
    const mismatchA = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": keyDataA.apiKey },
      body: JSON.stringify({ amount: 999, method: "CARD", transactionId: "shared-order-1" }),
    });
    assert.equal(mismatchA.status, 409);

    // 7. Merchant A cannot see Merchant B's transactions
    const txListA = await (
      await fetch(`${server.baseUrl}/api/transactions`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    ).json();
    assert.equal(txListA.length, 1);
    assert.equal(txListA[0].amount, 500);

    const txBRecord = store.transactions.find((t) => t.amount === 750);
    const crossTenantFetch = await fetch(
      `${server.baseUrl}/api/transactions/${txBRecord._id.toString()}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert.equal(crossTenantFetch.status, 404);

    // 8. Revoked API key rejected
    const revokeA = await fetch(`${server.baseUrl}/api/keys/${keyDataA.id}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(revokeA.status, 200);

    const payRevoked = await fetch(`${server.baseUrl}/api/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": keyDataA.apiKey },
      body: JSON.stringify({ amount: 200, method: "CARD", transactionId: "after-revoke" }),
    });
    assert.equal(payRevoked.status, 401);

    // 9. /api/logs requires JWT and masks IPs
    const unauthLogs = await fetch(`${server.baseUrl}/api/logs`);
    assert.equal(unauthLogs.status, 401);

    const authLogs = await fetch(`${server.baseUrl}/api/logs`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(authLogs.status, 200);
    const logs = await authLogs.json();
    assert.ok(logs.length > 0);
    assert.ok(logs[0].ip.endsWith(".x.x") || logs[0].ip === "::x");

    // 10. Audit logs recorded for register, login failure/success, key create/revoke
    const actions = store.auditLogs.map((a) => a.action);
    assert.ok(actions.includes("REGISTER"));
    assert.ok(actions.includes("LOGIN_FAILED"));
    assert.ok(actions.includes("LOGIN_SUCCESS"));
    assert.ok(actions.includes("KEY_CREATED"));
    assert.ok(actions.includes("KEY_REVOKED"));

    // 11. Raw card fields are rejected, tokenized test payment & hosted checkout work
    const rawCardReject = await fetch(`${server.baseUrl}/api/payments/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ amount: 500, method: "CARD", cardNumber: "4242424242424242" }),
    });
    assert.equal(rawCardReject.status, 400);

    const testPayRes = await fetch(`${server.baseUrl}/api/payments/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        amount: 1250,
        method: "CARD",
        scenario: "gateway_1_down",
        paymentInstrument: { token: "tok_test_abc", last4: "4242", brand: "Visa" },
      }),
    });
    assert.equal(testPayRes.status, 200);
    const testPayData = await testPayRes.json();
    assert.equal(testPayData.attempts[0].status, "FAILED");
    assert.equal(testPayData.attempts[0].errorCode, "ISSUER_UNAVAILABLE");

    const sessionRes = await fetch(`${server.baseUrl}/api/checkout/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ amount: 1999 }),
    });
    assert.equal(sessionRes.status, 201);
    const { checkoutToken } = await sessionRes.json();

    const checkoutPay = await fetch(`${server.baseUrl}/api/checkout/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checkoutToken,
        amount: 1999,
        method: "CARD",
        paymentInstrument: { token: "tok_test_xyz", last4: "4242", brand: "Visa" },
      }),
    });
    assert.equal(checkoutPay.status, 200);

    // 12. Demo seed (400 tx) and reset only clears demo transactions
    const seedRes = await fetch(`${server.baseUrl}/api/demo/seed`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(seedRes.status, 201);
    const seedData = await seedRes.json();
    assert.equal(seedData.inserted, 400);

    const resetRes = await fetch(`${server.baseUrl}/api/demo/reset`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(resetData.deleted, 400);

    // 13. Chaos set and reset
    const chaosSet = await fetch(`${server.baseUrl}/api/gateways/chaos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ gateway: "GatewayA", mode: "fail" }),
    });
    assert.equal(chaosSet.status, 200);
    const chaosReset = await fetch(`${server.baseUrl}/api/gateways/chaos/reset`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(chaosReset.status, 200);
    assert.equal((await chaosReset.json()).GatewayA.mode, "normal");
  } finally {
    await server.close();
    restore();
  }
});
