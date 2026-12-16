import { lazy, Suspense, useState } from "react";
import {
  Activity,
  ChevronDown,
  Database,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import { authFetch } from "./api/client";
import { ProtectedRoute, useAuth } from "./context/AuthContext";
import { useTheme } from "./context/ThemeContext";
import { useToast } from "./context/ToastContext";
import { Badge, Button, Card, Modal, Skeleton } from "./components/ui";

const AuthPage = lazy(() => import("./pages/AuthPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const GatewayHealthPage = lazy(() => import("./pages/GatewayHealthPage"));
const TransactionsPage = lazy(() => import("./pages/TransactionsPage"));
const SimulatorPage = lazy(() => import("./pages/SimulatorPage"));
const ApiKeysPage = lazy(() => import("./pages/ApiKeysPage"));

const NAV_GROUPS = [
  {
    label: "Monitor",
    items: [
      {
        id: "overview",
        label: "Overview",
        subtitle: "Routing volume, failover recovery, and gateway telemetry.",
        icon: LayoutDashboard,
      },
      {
        id: "transactions",
        label: "Transactions",
        subtitle: "Searchable payment ledger with step-by-step attempt traces.",
        icon: ListOrdered,
      },
      {
        id: "gateways",
        label: "Gateway Health",
        subtitle: "Live reliability, latency ranking, and fault status.",
        icon: Activity,
      },
    ],
  },
  {
    label: "Developers",
    items: [
      {
        id: "simulator",
        label: "Test payments",
        subtitle: "Simulate checkouts, scenario presets, and live gateway chaos.",
        icon: FlaskConical,
      },
      {
        id: "keys",
        label: "API Keys",
        subtitle: "Manage server-to-server keys for POST /api/pay.",
        icon: KeyRound,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

function PageFallback() {
  return (
    <Card>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Skeleton height={24} width="35%" />
        <Skeleton height={220} />
      </div>
    </Card>
  );
}

const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "RL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

function App() {
  const isCheckoutRoute =
    typeof window !== "undefined" && window.location.pathname === "/checkout";

  const { merchant, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [activePage, setActivePage] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dateRange, setDateRange] = useState("7d");
  const [globalSearch, setGlobalSearch] = useState("");
  const [txInitialSearch, setTxInitialSearch] = useState("");
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);

  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  if (isCheckoutRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <CheckoutPage />
      </Suspense>
    );
  }

  const currentNav = ALL_NAV_ITEMS.find((item) => item.id === activePage) || ALL_NAV_ITEMS[0];

  const handleLoadDemoData = async () => {
    setDemoMenuOpen(false);
    setIsSeedingDemo(true);
    try {
      const response = await authFetch("/api/demo/seed", { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to load demo data.");
      }
      setRefreshSignal((prev) => prev + 1);
      addToast(data.message || "Demo data loaded.", "success");
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleResetDemoData = async () => {
    setConfirmResetOpen(false);
    try {
      const response = await authFetch("/api/demo/reset", { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to reset demo data.");
      }
      setRefreshSignal((prev) => prev + 1);
      addToast(data.message || "Demo data cleared.", "info");
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const handleGlobalSearchSubmit = (event) => {
    event.preventDefault();
    if (!globalSearch.trim()) return;
    setTxInitialSearch(globalSearch.trim());
    setActivePage("transactions");
  };

  return (
    <ProtectedRoute
      fallback={
        <Suspense fallback={<PageFallback />}>
          <AuthPage />
        </Suspense>
      }
    >
      <div className={`rl-layout ${sidebarCollapsed ? "collapsed" : ""}`}>
        {mobileNavOpen && (
          <div
            className="rl-mobile-nav-backdrop"
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        <aside
          className={`rl-sidebar ${mobileNavOpen ? "open" : ""}`}
          aria-label="Primary navigation"
        >
          <div className="rl-sidebar-header">
            <div className="rl-brand">
              <div className="rl-brand-mark" aria-hidden="true">
                R
              </div>
              <div className="rl-brand-text">
                <div className="rl-brand-name">Routelane</div>
                <div className="rl-brand-tag">Orchestration</div>
              </div>
            </div>

            {mobileNavOpen ? (
              <Button
                variant="ghost"
                size="sm"
                className="rl-btn-icon"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={16} />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="rl-btn-icon"
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              </Button>
            )}
          </div>

          <div className="rl-nav-groups">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="rl-nav-group-label">{group.label}</div>
                <nav className="rl-nav">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        className={`rl-nav-item ${activePage === item.id ? "active" : ""}`}
                        onClick={() => {
                          setActivePage(item.id);
                          setMobileNavOpen(false);
                          window.scrollTo({ top: 0 });
                        }}
                      >
                        <Icon size={17} strokeWidth={2} aria-hidden="true" />
                        <span className="rl-nav-label">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>

          {merchant && (
            <div className="rl-sidebar-footer">
              <button
                type="button"
                className="rl-user-trigger"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-expanded={userMenuOpen}
                aria-label="Merchant account menu"
              >
                <span className="rl-avatar">{getInitials(merchant.name)}</span>
                <span className="rl-user-text">
                  <span className="rl-merchant-name">{merchant.name}</span>
                  <span className="rl-merchant-email">{merchant.email}</span>
                </span>
                <ChevronDown size={14} className="rl-user-text" aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div className="rl-dropdown up" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="rl-dropdown-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setProfileModalOpen(true);
                    }}
                  >
                    <User size={14} /> Profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rl-dropdown-item danger"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                  >
                    <LogOut size={14} /> Logout
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>

        <div className="rl-main-col">
          <header className="rl-topbar">
            <div className="rl-topbar-left">
              <Button
                variant="secondary"
                size="sm"
                className="rl-mobile-menu-btn rl-btn-icon"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-label="Toggle navigation menu"
              >
                <Menu size={16} />
              </Button>
              <div className="rl-topbar-title-wrap">
                <div className="rl-topbar-title-row">
                  <h1 className="rl-topbar-title">{currentNav.label}</h1>
                  <Badge variant="warning">Test mode</Badge>
                </div>
                <p className="rl-topbar-subtitle">{currentNav.subtitle}</p>
              </div>
            </div>

            <div className="rl-topbar-actions">
              <form className="rl-global-search" onSubmit={handleGlobalSearchSubmit}>
                <Search size={14} aria-hidden="true" />
                <input
                  id="global-tx-search"
                  name="globalTxSearch"
                  type="search"
                  aria-label="Search transaction ID"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Jump to tx ID…"
                />
              </form>

              <select
                id="date-range-select"
                name="dateRange"
                aria-label="Date range"
                className="rl-select rl-select-sm"
                style={{ width: "auto" }}
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
              >
                <option value="24h">Last 24h</option>
                <option value="7d">Last 7d</option>
                <option value="30d">Last 30d</option>
              </select>

              <Button
                size="sm"
                variant="secondary"
                className="rl-btn-icon"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
              >
                {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
              </Button>

              <div style={{ position: "relative" }}>
                <Button
                  size="sm"
                  variant="secondary"
                  className="rl-btn-icon"
                  onClick={() => setDemoMenuOpen((prev) => !prev)}
                  aria-expanded={demoMenuOpen}
                  aria-label="Demo data actions"
                  title="Demo data actions"
                >
                  <MoreVertical size={15} />
                </Button>

                {demoMenuOpen && (
                  <div className="rl-dropdown down" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      className="rl-dropdown-item"
                      disabled={isSeedingDemo}
                      onClick={handleLoadDemoData}
                    >
                      <Database size={14} /> Load demo data (400 tx)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="rl-dropdown-item danger"
                      onClick={() => {
                        setDemoMenuOpen(false);
                        setConfirmResetOpen(true);
                      }}
                    >
                      <Trash2 size={14} /> Reset demo data
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="rl-content">
            <Suspense fallback={<PageFallback />}>
              {activePage === "overview" && (
                <OverviewPage
                  dateRange={dateRange}
                  refreshSignal={refreshSignal}
                  onLoadDemo={handleLoadDemoData}
                  isSeedingDemo={isSeedingDemo}
                  onNavigate={setActivePage}
                />
              )}
              {activePage === "gateways" && (
                <GatewayHealthPage refreshSignal={refreshSignal} />
              )}
              {activePage === "transactions" && (
                <TransactionsPage
                  initialSearch={txInitialSearch}
                  refreshSignal={refreshSignal}
                  onLoadDemo={handleLoadDemoData}
                  isSeedingDemo={isSeedingDemo}
                />
              )}
              {activePage === "simulator" && (
                <SimulatorPage
                  refreshSignal={refreshSignal}
                  onPaymentComplete={() => setRefreshSignal((prev) => prev + 1)}
                />
              )}
              {activePage === "keys" && <ApiKeysPage />}
            </Suspense>
          </main>
        </div>
      </div>

      {/* Merchant Profile Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Merchant Profile"
      >
        {merchant && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14, fontSize: "0.9rem" }}>
            <div>
              <span className="rl-kpi-label">Name</span>
              <div>{merchant.name}</div>
            </div>
            <div>
              <span className="rl-kpi-label">Email</span>
              <div className="mono">{merchant.email}</div>
            </div>
            <div>
              <span className="rl-kpi-label">Merchant ID</span>
              <div className="mono">{merchant.id}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Reset Demo Data Modal */}
      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset Demo Data?"
      >
        <p style={{ marginTop: 12, color: "var(--text-secondary)" }}>
          This deletes all transactions tagged as demo data for your merchant account. Real test payments you ran manually are preserved.
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
          <Button variant="secondary" onClick={() => setConfirmResetOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleResetDemoData}>
            Reset Demo Data
          </Button>
        </div>
      </Modal>
    </ProtectedRoute>
  );
}

export default App;
