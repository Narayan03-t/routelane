export const GATEWAY_CONFIG = {
  GatewayA: {
    id: "GatewayA",
    displayName: "Razorpay (simulated)",
    shortName: "Razorpay",
    initials: "RZ",
    color: "#2563eb",
    softBg: "rgba(37, 99, 235, 0.12)",
  },
  GatewayB: {
    id: "GatewayB",
    displayName: "PayU (simulated)",
    shortName: "PayU",
    initials: "PU",
    color: "#059669",
    softBg: "rgba(5, 150, 105, 0.12)",
  },
  GatewayC: {
    id: "GatewayC",
    displayName: "Cashfree (simulated)",
    shortName: "Cashfree",
    initials: "CF",
    color: "#7c3aed",
    softBg: "rgba(124, 58, 237, 0.12)",
  },
};

export const GATEWAY_IDS = Object.keys(GATEWAY_CONFIG);

export const getGatewayMeta = (gatewayId) => {
  if (!gatewayId) return null;
  return (
    GATEWAY_CONFIG[gatewayId] || {
      id: gatewayId,
      displayName: `${gatewayId} (simulated)`,
      shortName: gatewayId,
      initials: gatewayId.slice(0, 2).toUpperCase(),
      color: "#64748b",
      softBg: "rgba(100, 116, 139, 0.12)",
    }
  );
};

export const formatGatewayCopy = (text = "") => {
  if (!text) return "";
  return text.replace(
    /\b(GatewayA|GatewayB|GatewayC)\b/g,
    (match) => GATEWAY_CONFIG[match]?.displayName || match
  );
};
