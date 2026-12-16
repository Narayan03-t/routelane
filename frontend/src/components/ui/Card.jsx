export function Card({ children, className = "" }) {
  return <section className={`rl-card ${className}`.trim()}>{children}</section>;
}

export function CardHeader({ children, className = "" }) {
  return <div className={`rl-card-header ${className}`.trim()}>{children}</div>;
}

export function CardTitle({ children, className = "" }) {
  return <h2 className={`rl-card-title ${className}`.trim()}>{children}</h2>;
}

export function CardDescription({ children, className = "" }) {
  return <p className={`rl-card-desc ${className}`.trim()}>{children}</p>;
}
