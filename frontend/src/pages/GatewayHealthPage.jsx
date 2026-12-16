import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { authFetch } from "../api/client";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  GatewayChip,
  Skeleton,
} from "../components/ui";

const getGatewayStatus = (gateway) => {
  const chaosMode = gateway.chaos?.mode || "normal";

  if (chaosMode === "fail" || (gateway.totalAttempts > 0 && gateway.successRate < 50)) {
    return { label: "Down", variant: "danger" };
  }

  if (
    chaosMode === "slow" ||
    (gateway.totalAttempts > 0 && (gateway.successRate < 80 || gateway.avgLatency >= 500))
  ) {
    return { label: "Degraded", variant: "warning" };
  }

  return { label: "Healthy", variant: "success" };
};

function GatewayHealthPage({ refreshSignal }) {
  const [gateways, setGateways] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadGateways = useCallback(async () => {
    try {
      const response = await authFetch("/api/gateways");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to load gateways.");
      }
      setGateways(data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGateways();
    const timer = setInterval(loadGateways, 5000);
    return () => clearInterval(timer);
  }, [loadGateways, refreshSignal]);

  if (isLoading) {
    return (
      <div className="rl-grid-3">
        {[1, 2, 3].map((idx) => (
          <Card key={idx}>
            <Skeleton height={200} />
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rl-error-box">
        <span>{error}</span>
        <Button size="sm" variant="secondary" onClick={loadGateways}>
          <RefreshCw size={14} /> Retry
        </Button>
      </div>
    );
  }

  if (gateways.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Activity}
          title="No gateways registered"
          description="Run the gateway seed script to initialize simulated payment processors."
        />
      </Card>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Simulated Gateway Fleet</CardTitle>
            <CardDescription>
              Ranked dynamically by success rate descending, then average latency ascending. Polls every 5 seconds.
            </CardDescription>
          </div>
          <Badge variant="info" dot>
            Live Telemetry
          </Badge>
        </CardHeader>
      </Card>

      <div className="rl-grid-3">
        {gateways.map((gateway, index) => {
          const status = getGatewayStatus(gateway);
          const chaosMode = gateway.chaos?.mode || "normal";

          return (
            <Card key={gateway.name}>
              <CardHeader>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className="rl-kpi-label">Routing Priority #{index + 1}</span>
                  <GatewayChip gatewayId={gateway.name} />
                </div>
                <Badge variant={status.variant} dot>
                  {status.label}
                </Badge>
              </CardHeader>

              <p className="rl-kpi-value tnum">
                {Number(gateway.successRate ?? 0).toFixed(2)}%
              </p>
              <p className="rl-kpi-sub" style={{ marginBottom: 16 }}>
                Historical Success Rate
              </p>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  borderTop: "1px solid var(--border-default)",
                  paddingTop: 14,
                  fontSize: "0.86rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Average Latency</span>
                  <strong className="mono tnum">{Math.round(gateway.avgLatency || 0)} ms</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Total Attempts</span>
                  <strong className="tnum">{gateway.totalAttempts || 0}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "var(--text-muted)" }}>Successful Charges</span>
                  <strong className="tnum">{gateway.successCount || 0}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "var(--text-muted)" }}>Chaos State</span>
                  <Badge
                    variant={
                      chaosMode === "fail"
                        ? "danger"
                        : chaosMode === "slow"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {chaosMode.toUpperCase()}
                  </Badge>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default GatewayHealthPage;
