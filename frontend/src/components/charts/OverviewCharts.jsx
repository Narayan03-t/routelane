import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardDescription, CardHeader, CardTitle } from "../ui";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div
      style={{
        backgroundColor: "var(--chart-tooltip-bg)",
        border: "1px solid var(--border-strong)",
        borderRadius: 10,
        padding: "10px 12px",
        fontSize: "0.82rem",
        boxShadow: "var(--shadow-md)",
      }}
    >
      <div style={{ fontWeight: 650, marginBottom: 4 }}>{label}</div>
      <div style={{ color: "var(--text-secondary)" }}>
        Transactions: <strong className="tnum">{row.volume}</strong>
      </div>
      <div style={{ color: "var(--success-fg)" }}>
        Success Rate:{" "}
        <strong className="tnum">
          {row.successRate === null ? "No traffic" : `${row.successRate}%`}
        </strong>
      </div>
    </div>
  );
}

function OverviewCharts({ trendData, rangeLabel }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Success Rate & Transaction Volume ({rangeLabel})</CardTitle>
          <CardDescription>
            Hourly/daily success rate (line, gaps on zero-traffic intervals) over transaction volume (bars)
          </CardDescription>
        </div>
      </CardHeader>

      <ResponsiveContainer width="100%" height={290}>
        <ComposedChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="label"
            minTickGap={24}
            stroke="var(--chart-axis)"
            fontSize={11}
          />
          <YAxis
            yAxisId="rate"
            domain={[0, 100]}
            stroke="var(--chart-axis)"
            fontSize={11}
            unit="%"
          />
          <YAxis
            yAxisId="vol"
            orientation="right"
            allowDecimals={false}
            stroke="var(--chart-axis)"
            fontSize={11}
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar
            yAxisId="vol"
            dataKey="volume"
            name="Volume"
            fill="var(--accent-soft)"
            stroke="var(--accent-primary)"
            strokeOpacity={0.35}
            radius={[4, 4, 0, 0]}
            barSize={18}
          />
          <Line
            yAxisId="rate"
            type="linear"
            dataKey="successRate"
            name="Success Rate"
            stroke="var(--success-fg)"
            strokeWidth={2.25}
            dot={{ r: 2.5, fill: "var(--success-fg)" }}
            activeDot={{ r: 4.5 }}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </Card>
  );
}

export default OverviewCharts;
