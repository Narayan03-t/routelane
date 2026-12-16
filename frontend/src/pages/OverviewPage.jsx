import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Copy,
  Database,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { authFetch } from "../api/client";
import { GATEWAY_IDS, getGatewayMeta } from "../config/gateways";
import { useToast } from "../context/ToastContext";
import { formatRelativeTime, getLocalDayKey, getLocalHourKey } from "../utils/time";
import { TransactionDrawer } from "../components/TransactionDrawer";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  GatewayChip,
  KpiSkeletonGrid,
  MethodChip,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "../components/ui";

const OverviewCharts = lazy(() => import("../components/charts/OverviewCharts"));

const RANGE_OPTIONS = {
  "24h": { label: "Last 24h", ms: 24 * 3600 * 1000, bucket: "hour", count: 24 },
  "7d": { label: "Last 7d", ms: 7 * 24 * 3600 * 1000, bucket: "day", count: 7 },
  "30d": { label: "Last 30d", ms: 30 * 24 * 3600 * 1000, bucket: "day", count: 30 },
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function MiniSparkline({ points, color = "var(--accent-primary)" }) {
  const safe = points.length > 1 ? points : [0, 0];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const width = 84;
  const height = 24;

  const coords = safe
    .map((val, idx) => {
      const x = (idx / (safe.length - 1)) * width;
      const y = height - 3 - ((val - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={coords}
      />
    </svg>
  );
}

function DeltaPill({ current, previous, suffix = "%", invert = false }) {
  if (previous === 0 && current === 0) {
    return <span className="rl-delta flat tnum">0{suffix} vs prev</span>;
  }
  if (previous === 0) {
    return (
      <span className="rl-delta up tnum">
        <ArrowUpRight size={13} aria-hidden="true" />
        New
      </span>
    );
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const isPositive = pct >= 0;
  const isGood = invert ? !isPositive : isPositive;
  const Icon = isPositive ? ArrowUpRight : ArrowDownRight;

  return (
    <span className={`rl-delta ${isGood ? "up" : "down"} tnum`}>
      <Icon size={13} aria-hidden="true" />
      {Math.abs(pct).toFixed(1)}% vs prev
    </span>
  );
}

const computePeriodStats = (txList) => {
  const total = txList.length;
  const successTxs = txList.filter((t) => t.status === "SUCCESS");
  const failedTxs = txList.filter((t) => t.status === "FAILED");
  const recoveredTxs = successTxs.filter((t) => (t.attempts?.length || 0) > 1);
  const volume = successTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const recoveredVolume = recoveredTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const successRate = total === 0 ? 0 : (successTxs.length / total) * 100;
  const latencies = txList.flatMap((t) => (t.attempts || []).map((a) => a.latency || 0));
  const avgLatency =
    latencies.length === 0
      ? 0
      : latencies.reduce((s, v) => s + v, 0) / latencies.length;

  return {
    total,
    volume,
    successRate,
    avgLatency,
    failedCount: failedTxs.length,
    recoveredCount: recoveredTxs.length,
    recoveredVolume,
  };
};

function OverviewPage({ dateRange, refreshSignal, onLoadDemo, isSeedingDemo, onNavigate }) {
  const { addToast } = useToast();
  const [transactions, setTransactions] = useState([]);
  const [gateways, setGateways] = useState([]);
  const [selectedTx, setSelectedTx] = useState(null);
  const [copiedId, setCopiedId] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [txRes, gwRes] = await Promise.all([
        authFetch("/api/transactions?limit=600"),
        authFetch("/api/gateways"),
      ]);
      const txData = await txRes.json();
      const gwData = await gwRes.json();

      if (!txRes.ok) {
        throw new Error(txData.message || txData.error || "Unable to load transactions.");
      }
      if (!gwRes.ok) {
        throw new Error(gwData.message || gwData.error || "Unable to load gateways.");
      }

      setTransactions(txData);
      setGateways(gwData);
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 10000);
    return () => clearInterval(timer);
  }, [loadData, refreshSignal]);

  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <KpiSkeletonGrid />
        <Card>
          <Skeleton height={300} />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rl-error-box">
        <span>{error}</span>
        <Button size="sm" variant="secondary" onClick={loadData}>
          <RefreshCw size={14} /> Retry
        </Button>
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Database}
          title="No payment traffic yet"
          description="Load 400 realistic multi-gateway transactions across the last 7 days or run a test payment in Simulator to inspect live routing."
          action={
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
              <Button onClick={onLoadDemo} loading={isSeedingDemo}>
                Load demo data
              </Button>
              <Button variant="secondary" onClick={() => onNavigate("simulator")}>
                Open Test payments
              </Button>
            </div>
          }
        />
      </Card>
    );
  }

  const rangeCfg = RANGE_OPTIONS[dateRange] || RANGE_OPTIONS["7d"];
  const nowMs = Date.now();
  const currentStart = nowMs - rangeCfg.ms;
  const prevStart = currentStart - rangeCfg.ms;

  const currentTxs = transactions.filter((t) => new Date(t.createdAt).getTime() >= currentStart);
  const prevTxs = transactions.filter((t) => {
    const ts = new Date(t.createdAt).getTime();
    return ts >= prevStart && ts < currentStart;
  });

  const cur = computePeriodStats(currentTxs);
  const prev = computePeriodStats(prevTxs);

  // Build time buckets (local time) — leave null for zero-traffic intervals
  const buckets = [];
  const bucketMap = {};
  const nowDate = new Date();

  for (let i = rangeCfg.count - 1; i >= 0; i -= 1) {
    const d = new Date(nowDate);
    if (rangeCfg.bucket === "hour") {
      d.setMinutes(0, 0, 0);
      d.setHours(d.getHours() - i);
      const key = getLocalHourKey(d);
      const b = {
        key,
        label: d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        volume: 0,
        success: 0,
        settledAmt: 0,
        failed: 0,
        recovered: 0,
        latencySum: 0,
        attemptCount: 0,
      };
      buckets.push(b);
      bucketMap[key] = b;
    } else {
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = getLocalDayKey(d);
      const b = {
        key,
        label: d.toLocaleDateString([], { month: "short", day: "numeric" }),
        volume: 0,
        success: 0,
        settledAmt: 0,
        failed: 0,
        recovered: 0,
        latencySum: 0,
        attemptCount: 0,
      };
      buckets.push(b);
      bucketMap[key] = b;
    }
  }

  currentTxs.forEach((tx) => {
    const d = new Date(tx.createdAt);
    const key = rangeCfg.bucket === "hour" ? getLocalHourKey(d) : getLocalDayKey(d);
    const b = bucketMap[key];
    if (!b) return;
    b.volume += 1;
    if (tx.status === "SUCCESS") {
      b.success += 1;
      b.settledAmt += Number(tx.amount) || 0;
      if ((tx.attempts?.length || 0) > 1) {
        b.recovered += 1;
      }
    } else if (tx.status === "FAILED") {
      b.failed += 1;
    }
    (tx.attempts || []).forEach((a) => {
      b.latencySum += a.latency || 0;
      b.attemptCount += 1;
    });
  });

  const trendData = buckets.map((b) => ({
    label: b.label,
    volume: b.volume,
    successRate: b.volume === 0 ? null : Number(((b.success / b.volume) * 100).toFixed(1)),
  }));

  const sparkVolume = buckets.slice(-12).map((b) => b.settledAmt);
  const sparkRate = buckets.slice(-12).map((b) => (b.volume === 0 ? 0 : (b.success / b.volume) * 100));
  const sparkLatency = buckets.slice(-12).map((b) => (b.attemptCount === 0 ? 0 : b.latencySum / b.attemptCount));
  const sparkFailed = buckets.slice(-12).map((b) => b.failed);
  const sparkRecovered = buckets.slice(-12).map((b) => b.recovered);

  // Per-gateway traffic share & 12-point mini trend from currentTxs
  const gwTraffic = {};
  GATEWAY_IDS.forEach((id) => {
    gwTraffic[id] = { attempts: 0, success: 0, latencySum: 0, points: Array(12).fill(100) };
  });

  let totalAttemptsInRange = 0;
  currentTxs.forEach((tx) => {
    (tx.attempts || []).forEach((att) => {
      if (!gwTraffic[att.gateway]) return;
      gwTraffic[att.gateway].attempts += 1;
      if (att.status === "SUCCESS") gwTraffic[att.gateway].success += 1;
      gwTraffic[att.gateway].latencySum += att.latency || 0;
      totalAttemptsInRange += 1;
    });
  });

  // 12-bucket mini trend per gateway
  const recentSlices = buckets.slice(-12);
  const sliceIndexMap = recentSlices.reduce((acc, b, idx) => {
    acc[b.key] = idx;
    return acc;
  }, {});
  const gwSliceStats = {};
  GATEWAY_IDS.forEach((id) => {
    gwSliceStats[id] = Array.from({ length: 12 }, () => ({ total: 0, ok: 0 }));
  });
  currentTxs.forEach((tx) => {
    const d = new Date(tx.createdAt);
    const key = rangeCfg.bucket === "hour" ? getLocalHourKey(d) : getLocalDayKey(d);
    const sIdx = sliceIndexMap[key];
    if (sIdx === undefined) return;
    (tx.attempts || []).forEach((att) => {
      if (!gwSliceStats[att.gateway]) return;
      gwSliceStats[att.gateway][sIdx].total += 1;
      if (att.status === "SUCCESS") gwSliceStats[att.gateway][sIdx].ok += 1;
    });
  });

  const gwMap = gateways.reduce((acc, g) => {
    acc[g.name] = g;
    return acc;
  }, {});

  const gatewayCards = GATEWAY_IDS.map((id) => {
    const dbGw = gwMap[id] || { totalAttempts: 0, successRate: 100, avgLatency: 0, chaos: { mode: "normal" } };
    const rangeGw = gwTraffic[id];
    const attempts = rangeGw.attempts || dbGw.totalAttempts || 0;
    const rate =
      rangeGw.attempts > 0
        ? (rangeGw.success / rangeGw.attempts) * 100
        : Number(dbGw.successRate || 0);
    const latency =
      rangeGw.attempts > 0
        ? rangeGw.latencySum / rangeGw.attempts
        : Number(dbGw.avgLatency || 0);
    const share = totalAttemptsInRange > 0 ? (rangeGw.attempts / totalAttemptsInRange) * 100 : 0;
    const miniTrend = gwSliceStats[id].map((slot) =>
      slot.total === 0 ? rate : (slot.ok / slot.total) * 100
    );
    const chaosMode = dbGw.chaos?.mode || "normal";
    const status =
      chaosMode === "fail" || (attempts > 0 && rate < 50)
        ? { label: "Down", variant: "danger" }
        : chaosMode === "slow" || (attempts > 0 && (rate < 80 || latency >= 500))
          ? { label: "Degraded", variant: "warning" }
          : { label: "Healthy", variant: "success" };

    return {
      id,
      meta: getGatewayMeta(id),
      rate,
      latency,
      attempts,
      share,
      miniTrend,
      status,
    };
  });

  // Top failure reasons
  const reasonCounts = {};
  currentTxs.forEach((tx) => {
    (tx.attempts || []).forEach((att) => {
      if (att.status === "FAILED") {
        const code = att.errorCode || "GATEWAY_ERROR";
        reasonCounts[code] = (reasonCounts[code] || 0) + 1;
      }
    });
  });
  const topReasons = Object.entries(reasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Real-data Alerts & Insights
  const insights = [];
  if (cur.recoveredCount > 0) {
    insights.push({
      variant: "success",
      text: `Failover recovered ${cur.recoveredCount} payment(s) worth ${formatCurrency(cur.recoveredVolume)} in the ${rangeCfg.label.toLowerCase()}.`,
    });
  }
  gatewayCards.forEach((gw) => {
    if (gw.attempts > 0 && gw.rate < 80) {
      insights.push({
        variant: gw.rate < 50 ? "danger" : "warning",
        text: `${gw.meta.displayName} success rate is ${gw.rate.toFixed(1)}% (${Math.round(gw.latency)}ms avg latency).`,
      });
    }
  });
  const upiFails = currentTxs.filter((t) => t.method === "UPI" && t.status === "FAILED").length;
  if (upiFails > 0 && cur.failedCount > 0) {
    const sharePct = Math.round((upiFails / cur.failedCount) * 100);
    insights.push({
      variant: "info",
      text: `UPI accounted for ${sharePct}% of failed payments (${upiFails} of ${cur.failedCount}).`,
    });
  }
  if (insights.length === 0) {
    insights.push({
      variant: "success",
      text: "All gateways are operating within healthy SLA thresholds.",
    });
  }

  const recentEight = transactions.slice(0, 8);

  const handleCopyId = async (event, id) => {
    event.stopPropagation();
    await navigator.clipboard.writeText(id);
    setCopiedId(id);
    addToast("Transaction ID copied.", "success");
    setTimeout(() => setCopiedId(""), 1500);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Live status bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Badge variant="success" dot>
            Live
          </Badge>
          <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
            Auto-refreshing every 10s
          </span>
        </div>
        {lastUpdated && (
          <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            Last updated: {lastUpdated.toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* 5 KPI Cards */}
      <div className="rl-kpi-row-5">
        <Card>
          <p className="rl-kpi-label">Settled Volume</p>
          <p className="rl-kpi-value tnum">{formatCurrency(cur.volume)}</p>
          <div className="rl-kpi-foot">
            <DeltaPill current={cur.volume} previous={prev.volume} />
            <MiniSparkline points={sparkVolume} />
          </div>
        </Card>

        <Card>
          <p className="rl-kpi-label">Success Rate</p>
          <p className="rl-kpi-value tnum">{cur.successRate.toFixed(1)}%</p>
          <div className="rl-kpi-foot">
            <DeltaPill current={cur.successRate} previous={prev.successRate} />
            <MiniSparkline points={sparkRate} color="var(--success-fg)" />
          </div>
        </Card>

        <Card>
          <p className="rl-kpi-label">Avg Latency</p>
          <p className="rl-kpi-value tnum">{Math.round(cur.avgLatency)} ms</p>
          <div className="rl-kpi-foot">
            <DeltaPill current={cur.avgLatency} previous={prev.avgLatency} invert />
            <MiniSparkline points={sparkLatency} color="var(--info-fg)" />
          </div>
        </Card>

        <Card>
          <p className="rl-kpi-label">Failed Payments</p>
          <p className="rl-kpi-value tnum">{cur.failedCount}</p>
          <div className="rl-kpi-foot">
            <DeltaPill current={cur.failedCount} previous={prev.failedCount} invert />
            <MiniSparkline points={sparkFailed} color="var(--danger-fg)" />
          </div>
        </Card>

        <Card className="highlight">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <p className="rl-kpi-label" style={{ color: "var(--success-fg)" }}>
              Recovered by Failover
            </p>
            <ShieldCheck size={15} style={{ color: "var(--success-fg)" }} aria-hidden="true" />
          </div>
          <p className="rl-kpi-value tnum">
            {cur.recoveredCount}{" "}
            <span style={{ fontSize: "0.95rem", fontWeight: 600, color: "var(--text-secondary)" }}>
              ({formatCurrency(cur.recoveredVolume)})
            </span>
          </p>
          <div className="rl-kpi-foot">
            <DeltaPill current={cur.recoveredCount} previous={prev.recoveredCount} />
            <MiniSparkline points={sparkRecovered} color="var(--success-fg)" />
          </div>
        </Card>
      </div>

      {/* 12-Col Grid: Main Chart + Alerts & Top Failure Reasons */}
      <div className="rl-grid-12">
        <div className="col-span-8">
          <Suspense
            fallback={
              <Card>
                <Skeleton height={340} />
              </Card>
            }
          >
            <OverviewCharts trendData={trendData} rangeLabel={rangeCfg.label} />
          </Suspense>
        </div>

        <div className="col-span-4" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Alerts & Insights</CardTitle>
                <CardDescription>Computed from live orchestration telemetry</CardDescription>
              </div>
              <Sparkles size={16} style={{ color: "var(--accent-primary)" }} aria-hidden="true" />
            </CardHeader>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {insights.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "9px 11px",
                    borderRadius: 9,
                    background: "var(--bg-subtle)",
                    border: "1px solid var(--border-default)",
                    fontSize: "0.82rem",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                  }}
                >
                  <AlertTriangle
                    size={15}
                    style={{
                      flexShrink: 0,
                      marginTop: 2,
                      color:
                        item.variant === "danger"
                          ? "var(--danger-fg)"
                          : item.variant === "warning"
                            ? "var(--warning-fg)"
                            : "var(--accent-primary)",
                    }}
                    aria-hidden="true"
                  />
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Top Failure Reasons</CardTitle>
                <CardDescription>Error codes across failed attempts</CardDescription>
              </div>
            </CardHeader>
            {topReasons.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>
                No failed attempts recorded in this window.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {topReasons.map(([code, count]) => (
                  <div
                    key={code}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "0.82rem",
                    }}
                  >
                    <Badge variant="danger">
                      <span className="mono">{code}</span>
                    </Badge>
                    <strong className="tnum">{count} attempts</strong>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Per-Gateway Cards */}
        <div className="col-span-12">
          <div className="rl-grid-3">
            {gatewayCards.map((gw) => (
              <Card key={gw.id}>
                <CardHeader>
                  <GatewayChip gatewayId={gw.id} />
                  <Badge variant={gw.status.variant} dot>
                    {gw.status.label}
                  </Badge>
                </CardHeader>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10 }}>
                  <div>
                    <div className="rl-kpi-value tnum" style={{ margin: 0, fontSize: "1.4rem" }}>
                      {gw.rate.toFixed(1)}%
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }} className="tnum">
                      {Math.round(gw.latency)} ms avg latency
                    </div>
                  </div>
                  <MiniSparkline points={gw.miniTrend} color={gw.meta.color} />
                </div>

                <div style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", marginBottom: 5 }}>
                    <span style={{ color: "var(--text-muted)" }}>Share of traffic</span>
                    <strong className="tnum">{gw.share.toFixed(1)}%</strong>
                  </div>
                  <div className="rl-share-track">
                    <div
                      className="rl-share-fill"
                      style={{ width: `${Math.min(100, gw.share)}%`, backgroundColor: gw.meta.color }}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Compact Gateway Comparison Table */}
        <div className="col-span-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Gateway Comparison</CardTitle>
                <CardDescription>Routing priority summary ({rangeCfg.label})</CardDescription>
              </div>
            </CardHeader>
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Gateway</TableHeaderCell>
                  <TableHeaderCell className="right">Attempts</TableHeaderCell>
                  <TableHeaderCell className="right">Success</TableHeaderCell>
                  <TableHeaderCell className="right">Latency</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {gatewayCards.map((gw) => (
                  <TableRow key={gw.id}>
                    <TableCell>
                      <GatewayChip gatewayId={gw.id} compact />
                    </TableCell>
                    <TableCell className="right tnum">{gw.attempts}</TableCell>
                    <TableCell className="right tnum">{gw.rate.toFixed(1)}%</TableCell>
                    <TableCell className="right tnum mono">{Math.round(gw.latency)} ms</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>

        {/* Recent Payments (8 rows) */}
        <div className="col-span-7">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Payments</CardTitle>
                <CardDescription>Latest 8 transactions — click a row for attempt trace</CardDescription>
              </div>
              <Button size="sm" variant="secondary" onClick={() => onNavigate("transactions")}>
                View all
              </Button>
            </CardHeader>
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Time</TableHeaderCell>
                  <TableHeaderCell>ID</TableHeaderCell>
                  <TableHeaderCell>Method</TableHeaderCell>
                  <TableHeaderCell className="right">Amount</TableHeaderCell>
                  <TableHeaderCell>Gateway</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recentEight.map((tx) => (
                  <TableRow key={tx._id} onClick={() => setSelectedTx(tx)}>
                    <TableCell title={new Date(tx.createdAt).toLocaleString()}>
                      <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                        {formatRelativeTime(tx.createdAt)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span className="mono" style={{ fontSize: "0.8rem" }}>
                          {tx.transactionId.slice(0, 12)}…
                        </span>
                        <button
                          type="button"
                          className="rl-btn rl-btn-ghost rl-btn-sm rl-btn-icon"
                          onClick={(e) => handleCopyId(e, tx.transactionId)}
                          aria-label={`Copy transaction ID ${tx.transactionId}`}
                        >
                          {copiedId === tx.transactionId ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <MethodChip method={tx.method} instrument={tx.paymentInstrument} />
                    </TableCell>
                    <TableCell className="right mono tnum">
                      ₹{Number(tx.amount).toLocaleString("en-IN")}
                    </TableCell>
                    <TableCell>
                      <GatewayChip gatewayId={tx.gatewayUsed} compact />
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          tx.status === "SUCCESS"
                            ? "success"
                            : tx.status === "FAILED"
                              ? "danger"
                              : "warning"
                        }
                        dot
                      >
                        {tx.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      </div>

      <TransactionDrawer transaction={selectedTx} onClose={() => setSelectedTx(null)} />
    </div>
  );
}

export default OverviewPage;
