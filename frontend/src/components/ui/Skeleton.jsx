export function Skeleton({ height = 20, width = "100%" }) {
  return <div className="rl-skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function KpiSkeletonGrid() {
  return (
    <div className="rl-kpi-grid">
      {[1, 2, 3, 4].map((idx) => (
        <div key={idx} className="rl-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Skeleton height={14} width="45%" />
          <Skeleton height={30} width="65%" />
          <Skeleton height={12} width="55%" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} height={40} />
      ))}
    </div>
  );
}
