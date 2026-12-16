const GATEWAY_LIST = ["GatewayA", "GatewayB", "GatewayC"];

const chaosState = {
  GatewayA: { mode: "normal", latencyMs: 0 },
  GatewayB: { mode: "normal", latencyMs: 0 },
  GatewayC: { mode: "normal", latencyMs: 0 },
};

const getGatewayChaos = () => {
  return Object.fromEntries(
    GATEWAY_LIST.map((name) => [name, { ...chaosState[name] }])
  );
};

const setGatewayChaos = (gatewayName, { mode = "normal", latencyMs = 0 }) => {
  if (!GATEWAY_LIST.includes(gatewayName)) {
    throw new Error("Invalid gateway name.");
  }

  const safeMode = ["normal", "fail", "slow"].includes(mode) ? mode : "normal";
  const safeLatency =
    safeMode === "slow"
      ? Math.min(5000, Math.max(200, Number(latencyMs) || 1800))
      : 0;

  chaosState[gatewayName] = {
    mode: safeMode,
    latencyMs: safeLatency,
  };

  return { ...chaosState[gatewayName] };
};

const pickRealisticFailure = (gatewayName, method) => {
  if (method === "CARD") {
    const roll = Math.random();
    if (roll < 0.4) {
      return {
        errorCode: "CARD_DECLINED",
        message: `${gatewayName} returned CARD_DECLINED from issuer bank.`,
      };
    }
    if (roll < 0.7) {
      return {
        errorCode: "INSUFFICIENT_FUNDS",
        message: `${gatewayName} declined charge due to INSUFFICIENT_FUNDS.`,
      };
    }
  }

  if (Math.random() < 0.5) {
    return {
      errorCode: "GATEWAY_TIMEOUT",
      message: `${gatewayName} timed out waiting for upstream processor response.`,
    };
  }

  return {
    errorCode: "ISSUER_UNAVAILABLE",
    message: `${gatewayName} reported ISSUER_UNAVAILABLE during authorization.`,
  };
};

const simulateGatewayResponse = (gatewayName, successRate, averageLatency) => {
  return (amount, method, context = {}) => {
    return new Promise((resolve) => {
      const chaos = chaosState[gatewayName] || { mode: "normal", latencyMs: 0 };
      const scenario = context.scenario || "normal";
      const attemptIndex = context.attemptIndex || 0;

      if (
        (method === "UPI" && amount > 100000 && chaos.mode === "normal") ||
        (scenario === "upi_limit" && method === "UPI")
      ) {
        return setTimeout(() => {
          resolve({
            success: false,
            latency: 0,
            gateway: gatewayName,
            errorCode: "UPI_LIMIT_EXCEEDED",
            message: "UPI payments above ₹1,00,000 are rejected by NPCI rules.",
          });
        }, 0);
      }

      const baseLatency = Math.max(
        20,
        Math.floor(averageLatency + (Math.random() - 0.5) * 100)
      );
      const extraSlow =
        chaos.mode === "slow"
          ? chaos.latencyMs
          : scenario === "high_latency"
            ? 1400
            : 0;
      const latency = baseLatency + extraSlow;

      setTimeout(() => {
        if (chaos.mode === "fail") {
          resolve({
            success: false,
            latency,
            gateway: gatewayName,
            errorCode: "CHAOS_INJECTED",
            message: `${gatewayName} failed due to Chaos fault injection.`,
          });
          return;
        }

        if (scenario === "gateway_1_down" && attemptIndex === 0) {
          resolve({
            success: false,
            latency,
            gateway: gatewayName,
            errorCode: "ISSUER_UNAVAILABLE",
            message: `${gatewayName} is unreachable (simulated primary outage).`,
          });
          return;
        }

        if (scenario === "insufficient_funds") {
          resolve({
            success: false,
            latency,
            gateway: gatewayName,
            errorCode: "INSUFFICIENT_FUNDS",
            message: `${gatewayName} declined payment: INSUFFICIENT_FUNDS.`,
          });
          return;
        }

        if (method === "UPI" && amount > 50000) {
          resolve({
            success: false,
            latency,
            gateway: gatewayName,
            errorCode: "UPI_LIMIT_EXCEEDED",
            message:
              "UPI payment failed because the simulated gateway limit is ₹50,000.",
          });
          return;
        }

        const isSuccess = Math.random() < successRate;

        if (isSuccess) {
          resolve({
            success: true,
            latency,
            gateway: gatewayName,
            errorCode: "",
            message: `${gatewayName} authorized and captured the payment.`,
          });
          return;
        }

        const failure = pickRealisticFailure(gatewayName, method);
        resolve({
          success: false,
          latency,
          gateway: gatewayName,
          errorCode: failure.errorCode,
          message: failure.message,
        });
      }, latency);
    });
  };
};

const gatewayA = simulateGatewayResponse("GatewayA", 0.8, 120);
const gatewayB = simulateGatewayResponse("GatewayB", 0.65, 80);
const gatewayC = simulateGatewayResponse("GatewayC", 0.9, 250);

module.exports = {
  gatewayA,
  gatewayB,
  gatewayC,
  GATEWAY_LIST,
  getGatewayChaos,
  setGatewayChaos,
};
