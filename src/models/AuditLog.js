const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      default: null,
      index: true,
    },
    action: {
      type: String,
      enum: [
        "REGISTER",
        "LOGIN_SUCCESS",
        "LOGIN_FAILED",
        "KEY_CREATED",
        "KEY_REVOKED",
        "KEY_ROTATED",
      ],
      required: true,
    },
    ip: {
      type: String,
      required: true,
    },
    details: {
      type: String,
      default: "",
      maxlength: 200,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
