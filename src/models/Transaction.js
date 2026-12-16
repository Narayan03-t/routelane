const mongoose = require("mongoose");

const attemptSchema = new mongoose.Schema(
  {
    gateway: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED"],
      required: true,
    },
    latency: {
      type: Number,
      required: true,
    },
    errorCode: {
      type: String,
      default: "",
    },
    message: {
      type: String,
      default: "",
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  }
);

const transactionSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      required: true,
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    method: {
      type: String,
      enum: ["UPI", "CARD", "NETBANKING"],
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED"],
      default: "PENDING",
    },
    gatewayUsed: {
      type: String,
      default: "",
    },
    attempts: {
      type: [attemptSchema],
      default: [],
    },
    routingReason: {
      type: String,
      default: "",
    },
    paymentInstrument: {
      brand: { type: String, default: "" },
      last4: { type: String, default: "" },
      token: { type: String, default: "" },
      vpa: { type: String, default: "" },
      bank: { type: String, default: "" },
    },
    requestMeta: {
      source: { type: String, default: "api" },
      scenario: { type: String, default: "normal" },
      mode: { type: String, default: "test" },
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ merchantId: 1, transactionId: 1 }, { unique: true });
transactionSchema.index({ merchantId: 1, createdAt: -1 });
transactionSchema.index({ merchantId: 1, isDemo: 1 });

module.exports = mongoose.model("Transaction", transactionSchema);
