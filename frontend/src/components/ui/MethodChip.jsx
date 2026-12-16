import { CreditCard, Landmark, Smartphone } from "lucide-react";

export function MethodChip({ method, instrument }) {
  const normalized = (method || "").toUpperCase();

  let Icon = CreditCard;
  let label = normalized || "Unknown";

  if (normalized === "UPI") {
    Icon = Smartphone;
    label = "UPI";
  } else if (normalized === "CARD") {
    Icon = CreditCard;
    if (instrument?.brand && instrument?.last4) {
      label = `${instrument.brand} •••• ${instrument.last4}`;
    } else if (instrument?.brand) {
      label = `Card (${instrument.brand})`;
    } else {
      label = "Card";
    }
  } else if (normalized === "NETBANKING") {
    Icon = Landmark;
    label = instrument?.bank ? `Netbanking (${instrument.bank})` : "Netbanking";
  }

  return (
    <span className="rl-method-chip">
      <Icon size={14} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
