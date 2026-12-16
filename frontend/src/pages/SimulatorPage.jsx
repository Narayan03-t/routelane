import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, RotateCcw, Send, Zap } from "lucide-react";
import { authFetch } from "../api/client";
import { GATEWAY_IDS, formatGatewayCopy, getGatewayMeta } from "../config/gateways";
import { useToast } from "../context/ToastContext";
import { formatRelativeTime } from "../utils/time";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  GatewayChip,
  MethodChip,
} from "../components/ui";

const PAYMENT_METHODS = ["UPI", "CARD", "NETBANKING"];
const SCENARIO_PRESETS = [
  { id: "normal", label: "Normal", amount: 1499, method: "CARD" },
  { id: "gateway_1_down", label: "Gateway 1 down", amount: 2200, method: "CARD" },
  { id: "high_latency", label: "High latency", amount: 950, method: "UPI" },
  { id: "upi_limit", label: "UPI limit exceeded", amount: 65000, method: "UPI" },
  { id: "insufficient_funds", label: "Insufficient funds", amount: 1800, method: "CARD" },
];

function SimulatorPage({ refreshSignal, onPaymentComplete }) {
  const { addToast } = useToast();

  const [keys, setKeys] = useState([]);
  const [selectedKeyId, setSelectedKeyId] = useState("");
  const [amount, setAmount] = useState("1499");
  const [method, setMethod] = useState("CARD");
  const [scenario, setScenario] = useState("normal");
  const [transactionId, setTransactionId] = useState("");
  const [isPaying, setIsPaying] = useState(false);
  const [result, setResult] = useState(null);
  const [payError, setPayError] = useState("");

  const [chaos, setChaos] = useState({
    GatewayA: { mode: "normal", latencyMs: 0 },
    GatewayB: { mode: "normal", latencyMs: 0 },
    GatewayC: { mode: "normal", latencyMs: 0 },
  });
  const [updatingChaos, setUpdatingChaos] = useState("");
  const [miniFeed, setMiniFeed] = useState([]);

  const loadAux = useCallback(async () => {
    try {
      const [keysRes, chaosRes, feedRes] = await Promise.all([
        authFetch("/api/keys"),
        authFetch("/api/gateways/chaos"),
        authFetch("/api/transactions?limit=5"),
      ]);
      if (keysRes.ok) {
        const list = await keysRes.json();
        setKeys(list.filter((k) => !k.revokedAt));
      }
      if (chaosRes.ok) {
        setChaos(await chaosRes.json());
      }
      if (feedRes.ok) {
        setMiniFeed(await feedRes.json());
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    loadAux();
  }, [loadAux, refreshSignal]);

  const activeChaosGateways = GATEWAY_IDS.filter(
    (id) => chaos[id]?.mode && chaos[id].mode !== "normal"
  );

  const handleChaosChange = async (gateway, mode) => {
    setUpdatingChaos(gateway);
    try {
      const response = await authFetch("/api/gateways/chaos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway,
          mode,
          latencyMs: mode === "slow" ? 2000 : 0,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to update chaos mode.");
      }
      setChaos(data.all);
      addToast(`${getGatewayMeta(gateway).displayName} set to ${mode.toUpperCase()}`, "info");
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setUpdatingChaos("");
    }
  };

  const handleResetAllChaos = async () => {
    try {
      const response = await authFetch("/api/gateways/chaos/reset", { method: "POST" });
      if (response.ok) {
        setChaos(await response.json());
        addToast("All gateway chaos states reset to normal.", "success");
      }
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const applyPreset = (preset) => {
    setScenario(preset.id);
    setAmount(String(preset.amount));
    setMethod(preset.method);
  };

  const handleOpenCheckout = async () => {
    try {
      const response = await authFetch("/api/checkout/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount) || 2499 }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to create checkout session.");
      }
      window.open(
        `/checkout?token=${encodeURIComponent(data.checkoutToken)}`,
        "_blank",
        "noopener,noreferrer"
      );
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const handleSubmitPayment = async (event) => {
    event.preventDefault();
    setIsPaying(true);
    setPayError("");
    setResult(null);

    try {
      const payload = {
        amount: Number(amount),
        method,
        scenario,
      };
      if (selectedKeyId) payload.keyId = selectedKeyId;
      if (transactionId.trim()) payload.transactionId = transactionId.trim();

      const response = await authFetch("/api/payments/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Test payment failed.");
      }

      setResult(data);
      addToast(
        `Payment ${data.status}${data.gateway ? ` via ${getGatewayMeta(data.gateway).shortName}` : ""}`,
        data.status === "SUCCESS" ? "success" : "error"
      );
      await loadAux();
      if (onPaymentComplete) onPaymentComplete();
    } catch (err) {
      setPayError(err.message);
      addToast(err.message, "error");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {activeChaosGateways.length > 0 && (
        <div className="rl-checkout-banner" style={{ maxWidth: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={16} aria-hidden="true" />
            <span>
              Active Chaos fault injection on:{" "}
              {activeChaosGateways
                .map((id) => `${getGatewayMeta(id).shortName} (${chaos[id].mode.toUpperCase()})`)
                .join(", ")}
            </span>
          </div>
          <Button size="sm" variant="secondary" onClick={handleResetAllChaos}>
            <RotateCcw size={13} /> Reset all
          </Button>
        </div>
      )}

      <div className="rl-grid-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Test Payments</CardTitle>
              <CardDescription>
                Uses your authenticated merchant test session — no manual key pasting required.
              </CardDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={handleOpenCheckout}>
              <ExternalLink size={14} /> Open checkout in new tab
            </Button>
          </CardHeader>

          <div style={{ marginBottom: 14 }}>
            <span className="rl-label" style={{ display: "block", marginBottom: 6 }}>
              Scenario Presets
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {SCENARIO_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="sm"
                  variant={scenario === preset.id ? "primary" : "secondary"}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>

          <form className="rl-form" onSubmit={handleSubmitPayment}>
            <div className="rl-field">
              <label htmlFor="test-key-select">Test Key</label>
              <select
                id="test-key-select"
                className="rl-select"
                value={selectedKeyId}
                onChange={(e) => setSelectedKeyId(e.target.value)}
              >
                <option value="">Managed Dashboard Test Key (default)</option>
                {keys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.keyPrefix}… · {k.mode})
                  </option>
                ))}
              </select>
            </div>

            <div className="rl-grid-2">
              <div className="rl-field">
                <label htmlFor="sim-amount">Amount (INR)</label>
                <input
                  id="sim-amount"
                  className="rl-input tnum"
                  type="number"
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="rl-field">
                <label htmlFor="sim-method">Method</label>
                <select
                  id="sim-method"
                  className="rl-select"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rl-field">
              <label htmlFor="sim-txid">Idempotency Key (Optional)</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  id="sim-txid"
                  className="rl-input mono"
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="Auto-generated UUID if empty"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setTransactionId(`ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`)
                  }
                >
                  Generate
                </Button>
              </div>
            </div>

            <Button type="submit" loading={isPaying}>
              <Send size={14} /> Send a test payment
            </Button>
          </form>

          {payError && (
            <div className="rl-error-box" style={{ marginTop: 14 }}>
              {payError}
            </div>
          )}

          {result && (
            <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Badge variant={result.status === "SUCCESS" ? "success" : "danger"} dot>
                  {result.status}
                </Badge>
                <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                  {result.transactionId}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.88rem", fontWeight: 600 }}>{result.message}</p>
              <div className="rl-timeline">
                {(result.attempts || []).map((a, idx) => (
                  <div key={idx} className="rl-timeline-step" style={{ marginTop: idx > 0 ? 6 : 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <GatewayChip gatewayId={a.gateway} compact />
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span className="mono tnum" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {a.latency} ms
                        </span>
                        <Badge variant={a.status === "SUCCESS" ? "success" : "danger"}>
                          {a.errorCode || a.status}
                        </Badge>
                      </div>
                    </div>
                    <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {formatGatewayCopy(a.message)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Chaos Controls</CardTitle>
                <CardDescription>
                  Degrade or shut down simulated gateways to observe failover live.
                </CardDescription>
              </div>
              <Zap size={16} style={{ color: "var(--warning-fg)" }} aria-hidden="true" />
            </CardHeader>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {GATEWAY_IDS.map((gwId) => {
                const mode = chaos[gwId]?.mode || "normal";
                return (
                  <div
                    key={gwId}
                    style={{
                      border: "1px solid var(--border-default)",
                      borderRadius: 10,
                      padding: "12px 14px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <GatewayChip gatewayId={gwId} />

                    <div className="rl-segmented" role="group" aria-label={`${gwId} chaos mode`}>
                      {["normal", "slow", "fail"].map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={updatingChaos === gwId}
                          className={`rl-seg-btn ${mode === m ? `active-${m}` : ""}`}
                          onClick={() => handleChaosChange(gwId, m)}
                        >
                          {m === "normal" ? "Normal" : m === "slow" ? "Slow" : "Fail"}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Live Failover Mini-Feed</CardTitle>
                <CardDescription>Last 5 payments processed</CardDescription>
              </div>
            </CardHeader>

            {miniFeed.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>
                Send a test payment to see live routing traces here.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {miniFeed.map((tx) => {
                  const failedOver = tx.status === "SUCCESS" && (tx.attempts?.length || 0) > 1;
                  return (
                    <div
                      key={tx._id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        padding: "9px 11px",
                        borderRadius: 9,
                        background: "var(--bg-subtle)",
                        fontSize: "0.82rem",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <MethodChip method={tx.method} />
                        <strong className="tnum">₹{Number(tx.amount).toLocaleString("en-IN")}</strong>
                        {failedOver && <Badge variant="warning">failed over</Badge>}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <GatewayChip gatewayId={tx.gatewayUsed} compact />
                        <Badge variant={tx.status === "SUCCESS" ? "success" : "danger"}>
                          {tx.status}
                        </Badge>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem", whiteSpace: "nowrap" }}>
                          {formatRelativeTime(tx.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default SimulatorPage;
