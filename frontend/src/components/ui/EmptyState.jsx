import { Inbox } from "lucide-react";

export function EmptyState({ icon: IconComponent = Inbox, title, description, action }) {
  const Icon = typeof IconComponent === "function" ? IconComponent : Inbox;

  return (
    <div className="rl-empty">
      <div className="rl-empty-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={2} />
      </div>
      <h3 className="rl-card-title">{title}</h3>
      {description && (
        <p className="rl-card-desc" style={{ maxWidth: 420 }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}
