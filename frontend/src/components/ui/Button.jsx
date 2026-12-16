export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  className = "",
  disabled,
  ...rest
}) {
  const sizeClass = size === "sm" ? "rl-btn-sm" : "";
  return (
    <button
      type={type}
      className={`rl-btn rl-btn-${variant} ${sizeClass} ${className}`.trim()}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <span className="rl-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
