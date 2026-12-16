const ALLOWED_METHODS = ["UPI", "CARD", "NETBANKING"];
const ALLOWED_SCENARIOS = [
  "normal",
  "gateway_1_down",
  "high_latency",
  "upi_limit",
  "insufficient_funds",
];
const MAX_TRANSACTION_ID_LENGTH = 128;
const FORBIDDEN_CARD_FIELDS = [
  "cardNumber",
  "number",
  "cvc",
  "cvv",
  "expiry",
  "expMonth",
  "expYear",
  "pan",
];

const hasForbiddenCardField = (obj) => {
  if (!obj || typeof obj !== "object") {
    return false;
  }
  return FORBIDDEN_CARD_FIELDS.some((key) =>
    Object.prototype.hasOwnProperty.call(obj, key)
  );
};

const validateInitiatePayment = (request, response, next) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({
      message: "Request body must be a JSON object.",
    });
  }

  if (
    hasForbiddenCardField(request.body) ||
    hasForbiddenCardField(request.body.paymentInstrument)
  ) {
    return response.status(400).json({
      message:
        "Raw card details are never accepted. Send only a tokenized test instrument.",
    });
  }

  const { amount, method, transactionId, scenario } = request.body;

  if (amount === undefined) {
    return response.status(400).json({
      message: "Amount is required.",
    });
  }

  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return response.status(400).json({
      message: "Amount must be a finite positive number.",
    });
  }

  if (!method) {
    return response.status(400).json({
      message: "Method is required.",
    });
  }

  if (!ALLOWED_METHODS.includes(method)) {
    return response.status(400).json({
      message: "Method must be UPI, CARD, or NETBANKING.",
    });
  }

  if (transactionId !== undefined) {
    if (typeof transactionId !== "string") {
      return response.status(400).json({
        message: "Transaction ID must be a string if provided.",
      });
    }

    const trimmedId = transactionId.trim();

    if (!trimmedId || trimmedId.length > MAX_TRANSACTION_ID_LENGTH) {
      return response.status(400).json({
        message: `Transaction ID must be between 1 and ${MAX_TRANSACTION_ID_LENGTH} characters.`,
      });
    }

    request.body.transactionId = trimmedId;
  }

  if (scenario !== undefined && !ALLOWED_SCENARIOS.includes(scenario)) {
    return response.status(400).json({
      message: "Invalid simulation scenario.",
    });
  }

  next();
};

const validateTransactionIdParam = (request, response, next) => {
  const transactionId = request.params.transactionId?.trim();

  if (!transactionId || transactionId.length > MAX_TRANSACTION_ID_LENGTH) {
    return response.status(400).json({
      message: "Valid Transaction ID is required.",
    });
  }

  request.params.transactionId = transactionId;
  next();
};

const validateTransactionStatusFilter = (request, response, next) => {
  const { status } = request.query;
  const allowedStatuses = ["PENDING", "SUCCESS", "FAILED"];

  if (status && !allowedStatuses.includes(status)) {
    return response.status(400).json({
      message: "Status filter must be PENDING, SUCCESS, or FAILED.",
    });
  }

  next();
};

module.exports = {
  validateInitiatePayment,
  validateTransactionIdParam,
  validateTransactionStatusFilter,
};
