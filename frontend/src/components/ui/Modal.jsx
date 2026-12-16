import { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";

export function Modal({ open, onClose, title, children, drawer = false }) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={`rl-backdrop ${drawer ? "drawer-mode" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={drawer ? "rl-drawer" : "rl-modal"}>
        <div className="rl-modal-header">
          <h2 className="rl-card-title">{title}</h2>
          <Button
            variant="ghost"
            size="sm"
            className="rl-btn-icon"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={16} />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
