import { getGatewayMeta } from "../../config/gateways";

export function GatewayChip({ gatewayId, showSimulated = true, compact = false }) {
  const meta = getGatewayMeta(gatewayId);

  if (!meta) {
    return <span style={{ color: "var(--text-muted)" }}>—</span>;
  }

  return (
    <span className="rl-gw-chip" title={meta.displayName}>
      <span
        className="rl-gw-logo"
        style={{ backgroundColor: meta.softBg, color: meta.color, borderColor: `${meta.color}33` }}
        aria-hidden="true"
      >
        {meta.initials}
      </span>
      <span className="rl-gw-label">
        {compact ? meta.shortName : meta.displayName}
        {!compact && !showSimulated ? "" : ""}
      </span>
    </span>
  );
}
