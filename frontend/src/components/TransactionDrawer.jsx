import { ArrowDown, Check, Copy, GitBranch, Info } from "lucide-react";
import { useState } from "react";
import { formatGatewayCopy } from "../config/gateways";
import { useToast } from "../context/ToastContext";
import { Badge, Button, GatewayChip, MethodChip, Modal } from "./ui";

const statusVariant = (status) => {
  if (status === "SUCCESS") return "success";
  if (status === "FAILED") return "danger";
  return "warning";
};

export function TransactionDrawer({ transaction, onClose }) {
  const { addToast } = useToast();
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyId = async () => {
    if (!transaction) return;
    await navigator.clipboard.writeText(transaction.transactionId);
    setCopiedId(true);
    addToast("Transaction ID copied.", "success");
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <Modal
      open={Boolean(transaction)}
      onClose={onClose}
      title="Payment Attempt Trace"
      drawer
    >
      {transaction && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Header summary */}
          <div
            style={{
              padding: "14px 16px",
              borderRadius: 11,
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span className="rl-kpi-value tnum" style={{ margin: 0, fontSize: "1.5rem" }}>
                ₹{Number(transaction.amount).toLocaleString("en-IN")}
              </span>
              <Badge variant={statusVariant(transaction.status)} dot>
                {transaction.status}
              </Badge>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-secondary)", wordBreak: "break-all" }}>
                {transaction.transactionId}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyId}
                aria-label="Copy transaction ID"
              >
                {copiedId ? <Check size={13} /> : <Copy size={13} />}
                {copiedId ? "Copied" : "Copy"}
              </Button>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem" }}>
              <MethodChip
                method={transaction.method}
                instrument={transaction.paymentInstrument}
              />
              <span style={{ color: "var(--text-muted)" }}>
                {new Date(transaction.createdAt).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Attempt Timeline */}
          <div>
            <h3 className="rl-card-title" style={{ marginBottom: 10 }}>
              Attempt Timeline ({transaction.attempts?.length || 0})
            </h3>
            <div className="rl-timeline">
              {(transaction.attempts || []).map((attempt, idx) => (
                <div key={`${attempt.gateway}-${idx}`}>
                  <div className="rl-timeline-step">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          #{idx + 1}
                        </span>
                        <GatewayChip gatewayId={attempt.gateway} compact />
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="mono tnum" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          {attempt.latency} ms
                        </span>
                        <Badge variant={statusVariant(attempt.status)}>
                          {attempt.status}
                        </Badge>
                      </div>
                    </div>

                    {attempt.errorCode && (
                      <div>
                        <Badge variant="danger">
                          <span className="mono">{attempt.errorCode}</span>
                        </Badge>
                      </div>
                    )}

                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {formatGatewayCopy(
                        attempt.message ||
                          (attempt.status === "SUCCESS"
                            ? "Payment authorized and captured."
                            : "Gateway attempt failed.")
                      )}
                    </p>
                  </div>

                  {idx < (transaction.attempts?.length || 0) - 1 && (
                    <div className="rl-timeline-connector">
                      <span className="rl-timeline-line" aria-hidden="true" />
                      <ArrowDown size={13} aria-hidden="true" />
                      <span>Failed over to next gateway</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Routing Decision & Metadata */}
          <div
            style={{
              borderTop: "1px solid var(--border-default)",
              paddingTop: 14,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              fontSize: "0.82rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
              <GitBranch size={14} aria-hidden="true" />
              <span>Routing Decision</span>
            </div>
            <p style={{ margin: 0, color: "var(--text-secondary)" }}>
              {formatGatewayCopy(
                transaction.routingReason ||
                  "Selected highest historical successRate gateway first, breaking ties by lowest avgLatency."
              )}
            </p>

            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 650, marginTop: 4 }}>
              <Info size={14} aria-hidden="true" />
              <span>Request Metadata & Idempotency</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, color: "var(--text-secondary)" }}>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block" }}>Idempotency Key</span>
                <span className="mono" style={{ wordBreak: "break-all" }}>
                  {transaction.transactionId}
                </span>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)", display: "block" }}>Source / Mode</span>
                <span className="mono">
                  {transaction.requestMeta?.source || "api"} · {transaction.requestMeta?.mode || "test"}
                </span>
              </div>
              {transaction.paymentInstrument?.token && (
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block" }}>Instrument Token</span>
                  <span className="mono">{transaction.paymentInstrument.token}</span>
                </div>
              )}
              <div>
                <span style={{ color: "var(--text-muted)", display: "block" }}>Settled Gateway</span>
                <span>
                  {transaction.gatewayUsed ? (
                    <GatewayChip gatewayId={transaction.gatewayUsed} compact />
                  ) : (
                    "None"
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
