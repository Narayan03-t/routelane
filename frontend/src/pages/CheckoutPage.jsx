import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Landmark,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  XCircle,
} from "lucide-react";
import API_URL from "../config";
import { authFetch } from "../api/client";
import { useTheme } from "../context/ThemeContext";
import {
  ALLOWED_TEST_NUMBERS,
  TEST_CARDS,
  detectCardBrand,
  formatCardNumber,
  passesLuhn,
} from "../utils/testCards";
import { Badge, Button, Card, GatewayChip } from "../components/ui";

const BANKS = ["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra"];

function CheckoutPage() {
  const { theme, toggleTheme } = useTheme();
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get("token") || "";

  const [checkoutToken, setCheckoutToken] = useState(urlToken);
  const [session, setSession] = useState({
    merchantName: "Routelane Demo Store",
    amount: 2499,
    description: "Routelane Pro Plan — Monthly Subscription",
  });
  const [sessionError, setSessionError] = useState("");

  const [method, setMethod] = useState("UPI");
  const [upiId, setUpiId] = useState("alex@okaxis");
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [cardExpiry, setCardExpiry] = useState("12/29");
  const [cardCvc, setCardCvc] = useState("424");
  const [cardName, setCardName] = useState("Alex Sharma");
  const [bank, setBank] = useState(BANKS[0]);

  const [phase, setPhase] = useState("form"); // form | processing | success | failed
  const [formError, setFormError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;

    const initSession = async () => {
      try {
        if (urlToken) {
          const res = await fetch(
            `${API_URL}/api/checkout/session?token=${encodeURIComponent(urlToken)}`
          );
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.message || "Checkout session is invalid.");
          }
          if (active) setSession(data);
          return;
        }

        // If opened directly while logged into dashboard, auto-create a test session
        const res = await authFetch("/api/checkout/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: 2499 }),
        });
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setCheckoutToken(data.checkoutToken);
            setSession({
              merchantName: data.merchantName,
              amount: data.amount,
              description: data.description,
            });
          }
        } else {
          if (active) {
            setSessionError("Sign in to the dashboard and launch Checkout from Test payments.");
          }
        }
      } catch (err) {
        if (active) setSessionError(err.message);
      }
    };

    initSession();
    return () => {
      active = false;
    };
  }, [urlToken]);

  const cardDigits = cardNumber.replace(/\D/g, "");
  const detectedBrand = detectCardBrand(cardDigits);

  const handlePay = async (event) => {
    event.preventDefault();
    setFormError("");

    let paymentInstrument = {};

    if (method === "UPI") {
      if (!/^[\w.-]+@[\w.-]+$/.test(upiId.trim())) {
        setFormError("Enter a valid UPI ID (e.g. name@okaxis).");
        return;
      }
      paymentInstrument = { vpa: upiId.trim() };
    } else if (method === "CARD") {
      if (!passesLuhn(cardDigits) || !ALLOWED_TEST_NUMBERS.has(cardDigits)) {
        setFormError("Use one of the provided Luhn-valid test card numbers.");
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setFormError("Enter expiry in MM/YY format.");
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc.trim())) {
        setFormError("Enter a 3 or 4 digit test CVC.");
        return;
      }
      if (cardName.trim().length < 2) {
        setFormError("Enter cardholder name.");
        return;
      }

      // NEVER transmit raw card number, CVC, or expiry to backend — send fake token only
      const fakeToken = `tok_test_${Math.random().toString(36).slice(2, 12)}`;
      paymentInstrument = {
        token: fakeToken,
        last4: cardDigits.slice(-4),
        brand: detectedBrand,
      };
    } else {
      paymentInstrument = { bank };
    }

    setPhase("processing");

    try {
      const response = await fetch(`${API_URL}/api/checkout/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutToken,
          amount: session.amount,
          method,
          paymentInstrument,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Payment failed.");
      }

      setResult(data);
      setPhase(data.status === "SUCCESS" ? "success" : "failed");
    } catch (err) {
      setFormError(err.message);
      setPhase("form");
    }
  };

  return (
    <div className="rl-checkout-shell">
      <div className="rl-checkout-banner" role="note">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AlertTriangle size={16} aria-hidden="true" />
          <span>Test mode: no real money is charged and raw card data never leaves your browser.</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button size="sm" variant="secondary" onClick={toggleTheme}>
            {theme === "light" ? "Dark" : "Light"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              window.location.href = "/";
            }}
          >
            Back to Dashboard
          </Button>
        </div>
      </div>

      {sessionError ? (
        <Card className="rl-auth-card">
          <div className="rl-error-box">{sessionError}</div>
        </Card>
      ) : (
        <div className="rl-checkout-grid">
          {/* Left: Order Summary */}
          <Card>
            <div className="rl-brand" style={{ marginBottom: 18 }}>
              <div className="rl-brand-mark" aria-hidden="true">
                R
              </div>
              <div>
                <div className="rl-brand-name">{session.merchantName}</div>
                <div className="rl-brand-tag">Powered by Routelane</div>
              </div>
            </div>

            <p className="rl-kpi-label">Total Payable</p>
            <p className="rl-kpi-value tnum" style={{ fontSize: "2.1rem" }}>
              ₹{Number(session.amount).toLocaleString("en-IN")}.00
            </p>

            <div
              style={{
                marginTop: 20,
                borderTop: "1px solid var(--border-default)",
                paddingTop: 16,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                fontSize: "0.88rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span>{session.description}</span>
                <strong className="tnum">₹{Number(session.amount).toLocaleString("en-IN")}.00</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)" }}>
                <span>Orchestration & Gateway Fee</span>
                <span className="tnum">₹0.00</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: "1px solid var(--border-default)",
                  paddingTop: 12,
                  fontWeight: 700,
                }}
              >
                <span>Amount Due</span>
                <span className="tnum">₹{Number(session.amount).toLocaleString("en-IN")}.00</span>
              </div>
            </div>

            <div
              style={{
                marginTop: 22,
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.78rem",
                color: "var(--text-muted)",
              }}
            >
              <Lock size={13} aria-hidden="true" />
              <span>Protected by smart multi-gateway failover & idempotency</span>
            </div>
          </Card>

          {/* Right: Payment Form / Processing / Receipt */}
          <Card>
            {phase === "processing" && (
              <div className="rl-empty" style={{ padding: "56px 20px" }}>
                <div
                  className="rl-spinner"
                  style={{ width: 32, height: 32, borderWidth: 3, color: "var(--accent-primary)" }}
                />
                <h2 className="rl-card-title" style={{ marginTop: 12 }}>
                  Routing your payment…
                </h2>
                <p className="rl-card-desc">
                  Selecting the highest-reliability gateway and handling automatic failover if needed.
                </p>
              </div>
            )}

            {phase === "success" && result && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", textAlign: "center", padding: "16px 6px" }}>
                <CheckCircle2 size={48} style={{ color: "var(--success-fg)" }} aria-hidden="true" />
                <div>
                  <h2 className="rl-card-title" style={{ fontSize: "1.2rem" }}>
                    Payment Successful
                  </h2>
                  <p className="rl-card-desc">Your test payment was authorized and captured.</p>
                </div>

                <div
                  style={{
                    width: "100%",
                    textAlign: "left",
                    border: "1px solid var(--border-default)",
                    borderRadius: 10,
                    padding: 14,
                    background: "var(--bg-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    fontSize: "0.84rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <span style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>Transaction ID</span>
                    <span className="mono" style={{ wordBreak: "break-all", textAlign: "right" }}>
                      {result.transactionId}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "var(--text-muted)" }}>Amount Paid</span>
                    <strong className="tnum">₹{Number(session.amount).toLocaleString("en-IN")}.00</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "var(--text-muted)" }}>Method</span>
                    <span>{method}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: "var(--text-muted)" }}>Routed Via</span>
                    <GatewayChip gatewayId={result.gateway} compact />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "var(--text-muted)" }}>Timestamp</span>
                    <span>{new Date().toLocaleTimeString()}</span>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  onClick={() => {
                    setResult(null);
                    setPhase("form");
                  }}
                >
                  Make another test payment
                </Button>
              </div>
            )}

            {phase === "failed" && result && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", textAlign: "center", padding: "16px 6px" }}>
                <XCircle size={48} style={{ color: "var(--danger-fg)" }} aria-hidden="true" />
                <div>
                  <h2 className="rl-card-title" style={{ fontSize: "1.2rem" }}>
                    Payment Failed
                  </h2>
                  <p className="rl-card-desc">{result.message}</p>
                </div>

                <div style={{ width: "100%", textAlign: "left" }} className="rl-trace-list">
                  {(result.attempts || []).map((a, idx) => (
                    <div key={idx} className="rl-timeline-step">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <GatewayChip gatewayId={a.gateway} compact />
                        <Badge variant="danger">{a.errorCode || "FAILED"}</Badge>
                      </div>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {a.message}
                      </span>
                    </div>
                  ))}
                </div>

                <Button onClick={() => setPhase("form")}>Try another method</Button>
              </div>
            )}

            {phase === "form" && (
              <form className="rl-form" onSubmit={handlePay}>
                <div>
                  <h2 className="rl-card-title">Choose payment method</h2>
                  <p className="rl-card-desc">Simulated checkout powered by Routelane</p>
                </div>

                <div className="rl-tabs" role="tablist" aria-label="Payment methods">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === "UPI"}
                    className={`rl-tab ${method === "UPI" ? "active" : ""}`}
                    onClick={() => { setMethod("UPI"); setFormError(""); }}
                  >
                    <Smartphone size={14} /> UPI
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === "CARD"}
                    className={`rl-tab ${method === "CARD" ? "active" : ""}`}
                    onClick={() => { setMethod("CARD"); setFormError(""); }}
                  >
                    <CreditCard size={14} /> Card
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === "NETBANKING"}
                    className={`rl-tab ${method === "NETBANKING" ? "active" : ""}`}
                    onClick={() => { setMethod("NETBANKING"); setFormError(""); }}
                  >
                    <Landmark size={14} /> Netbanking
                  </button>
                </div>

                {method === "UPI" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div className="rl-field">
                      <label htmlFor="co-upi">UPI ID / VPA</label>
                      <input
                        id="co-upi"
                        className="rl-input mono"
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="name@okaxis"
                        required
                      />
                    </div>
                    <div
                      style={{
                        border: "1px dashed var(--border-strong)",
                        borderRadius: 10,
                        padding: 16,
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        background: "var(--bg-subtle)",
                      }}
                    >
                      <QrCode size={44} style={{ color: "var(--accent-primary)", flexShrink: 0 }} aria-hidden="true" />
                      <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        <strong>Simulated UPI QR</strong>
                        <div>Scan with GPay, PhonePe, or Paytm in real production checkouts.</div>
                      </div>
                    </div>
                  </div>
                )}

                {method === "CARD" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {TEST_CARDS.map((tc) => (
                        <Button
                          key={tc.number}
                          size="sm"
                          variant="secondary"
                          onClick={() => setCardNumber(formatCardNumber(tc.number))}
                        >
                          {tc.label}
                        </Button>
                      ))}
                    </div>

                    <div className="rl-field">
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <label htmlFor="co-card">Test Card Number</label>
                        <Badge variant="info">{detectedBrand}</Badge>
                      </div>
                      <input
                        id="co-card"
                        className="rl-input mono"
                        type="text"
                        inputMode="numeric"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        required
                      />
                    </div>

                    <div className="rl-grid-2">
                      <div className="rl-field">
                        <label htmlFor="co-exp">Expiry (MM/YY)</label>
                        <input
                          id="co-exp"
                          className="rl-input mono"
                          type="text"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          maxLength={5}
                          required
                        />
                      </div>
                      <div className="rl-field">
                        <label htmlFor="co-cvc">Test CVC</label>
                        <input
                          id="co-cvc"
                          name="testCvc"
                          autoComplete="off"
                          className="rl-input mono"
                          type="password"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          maxLength={4}
                          required
                        />
                      </div>
                    </div>

                    <div className="rl-field">
                      <label htmlFor="co-name">Cardholder Name</label>
                      <input
                        id="co-name"
                        className="rl-input"
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}

                {method === "NETBANKING" && (
                  <div className="rl-field">
                    <label htmlFor="co-bank">Select Bank</label>
                    <select
                      id="co-bank"
                      className="rl-select"
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                    >
                      {BANKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {formError && <div className="rl-error-box">{formError}</div>}

                <Button type="submit">
                  <ShieldCheck size={16} />
                  Pay ₹{Number(session.amount).toLocaleString("en-IN")}.00 (Test)
                </Button>
              </form>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

export default CheckoutPage;
