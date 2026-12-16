export function Badge({ children, variant = "neutral", dot = false }) {
  return (
    <span className={`rl-badge rl-badge-${variant}`}>
      {dot && <span className="rl-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
