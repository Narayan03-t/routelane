import { useState } from "react";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { Button, Card, CardDescription, CardHeader, CardTitle } from "../components/ui";

function AuthPage() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      if (mode === "register") {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rl-auth-shell">
      <div style={{ position: "fixed", top: 16, right: 16 }}>
        <Button
          variant="secondary"
          size="sm"
          className="rl-btn-icon"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
        >
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
        </Button>
      </div>

      <div className="rl-brand">
        <div className="rl-brand-mark" aria-hidden="true">
          R
        </div>
        <div>
          <div className="rl-brand-name">Routelane</div>
          <div className="rl-brand-tag">Payment Orchestration</div>
        </div>
      </div>

      <Card className="rl-auth-card">
        <CardHeader>
          <div>
            <CardTitle>
              {mode === "login" ? "Sign in to merchant dashboard" : "Create merchant account"}
            </CardTitle>
            <CardDescription>
              {mode === "login"
                ? "Monitor smart routing, failover recovery, and gateway health."
                : "Isolated multi-merchant ledger with rotated session cookies."}
            </CardDescription>
          </div>
        </CardHeader>

        <form className="rl-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <div className="rl-field">
              <label htmlFor="auth-name">Merchant Name</label>
              <input
                id="auth-name"
                className="rl-input"
                type="text"
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Payments"
                required
              />
            </div>
          )}

          <div className="rl-field">
            <label htmlFor="auth-email">Work Email</label>
            <input
              id="auth-email"
              className="rl-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="merchant@company.com"
              required
            />
          </div>

          <div className="rl-field">
            <label htmlFor="auth-password">
              {mode === "register" ? "Password (8–72 characters)" : "Password"}
            </label>
            <input
              id="auth-password"
              className="rl-input"
              type="password"
              minLength={mode === "register" ? 8 : 1}
              maxLength={72}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <Button type="submit" loading={isLoading}>
            <ShieldCheck size={15} />
            {mode === "login" ? "Sign In" : "Create Account"}
          </Button>
        </form>

        {error && (
          <div className="rl-error-box" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}

        <p style={{ margin: "18px 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
          {mode === "login" ? "New to Routelane? " : "Already have an account? "}
          <button
            type="button"
            className="rl-btn rl-btn-ghost rl-btn-sm"
            style={{ padding: "2px 6px", textDecoration: "underline" }}
            onClick={() => {
              setMode((prev) => (prev === "login" ? "register" : "login"));
              setError("");
            }}
          >
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </Card>
    </div>
  );
}

export default AuthPage;
