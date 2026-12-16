const AuditLog = require("../models/AuditLog");
const { maskIp } = require("../utils/ipMask");

const recordAuditEvent = async ({ merchantId = null, action, ip, details = "" }) => {
  try {
    await AuditLog.create({
      merchantId,
      action,
      ip: maskIp(ip),
      details: String(details).slice(0, 200),
    });
  } catch (error) {
    console.error("Failed to record audit log:", error.message);
  }
};

module.exports = {
  recordAuditEvent,
};
