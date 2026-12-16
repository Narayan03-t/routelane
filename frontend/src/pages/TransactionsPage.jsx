import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Rows3, Search, X } from "lucide-react";
import { authFetch } from "../api/client";
import { GATEWAY_IDS, getGatewayMeta } from "../config/gateways";
import { useToast } from "../context/ToastContext";
import { formatRelativeTime } from "../utils/time";
import { TransactionDrawer } from "../components/TransactionDrawer";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  GatewayChip,
  MethodChip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  TableSkeleton,
} from "../components/ui";

const statusVariant = (status) => {
  if (status === "SUCCESS") return "success";
  if (status === "FAILED") return "danger";
  return "warning";
};

function TransactionsPage({ initialSearch = "", refreshSignal, onLoadDemo, isSeedingDemo }) {
  const { addToast } = useToast();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [query, setQuery] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("");
  const [gatewayFilter, setGatewayFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [compactDensity, setCompactDensity] = useState(false);

  const [selectedTx, setSelectedTx] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialSearch) {
      setSearchInput(initialSearch);
      setQuery(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

  const buildParams = useCallback(
    (overrides = {}) => {
      const params = new URLSearchParams({
        paginated: "true",
        page: String(overrides.page ?? page),
        limit: String(overrides.limit ?? 12),
      });
      if (query) params.set("q", query);
      if (statusFilter) params.set("status", statusFilter);
      if (gatewayFilter) params.set("gateway", gatewayFilter);
      if (methodFilter) params.set("method", methodFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (minAmount) params.set("minAmount", minAmount);
      if (maxAmount) params.set("maxAmount", maxAmount);
      return params;
    },
    [page, query, statusFilter, gatewayFilter, methodFilter, fromDate, toDate, minAmount, maxAmount]
  );

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await authFetch(`/api/transactions?${buildParams().toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to load transactions.");
      }

      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [buildParams, refreshSignal]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(searchInput.trim());
  };

  const handleClearAll = () => {
    setSearchInput("");
    setQuery("");
    setStatusFilter("");
    setGatewayFilter("");
    setMethodFilter("");
    setFromDate("");
    setToDate("");
    setMinAmount("");
    setMaxAmount("");
    setPage(1);
  };

  const handleExportCsv = async () => {
    try {
      const params = buildParams({ page: 1, limit: 50 });
      params.delete("paginated");
      params.set("limit", "500");
      const response = await authFetch(`/api/transactions?${params.toString()}`);
      const rows = await response.json();
      if (!response.ok) {
        throw new Error(rows.message || "Export failed.");
      }

      const header = ["transactionId", "amount", "method", "status", "gatewayUsed", "attempts", "createdAt"];
      const csvLines = [
        header.join(","),
        ...rows.map((r) =>
          [
            `"${r.transactionId}"`,
            r.amount,
            r.method,
            r.status,
            `"${r.gatewayUsed || ""}"`,
            r.attempts?.length || 0,
            `"${new Date(r.createdAt).toISOString()}"`,
          ].join(",")
        ),
      ];

      const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `routelane-transactions-${Date.now()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      addToast(`Exported ${rows.length} transaction(s) to CSV.`, "success");
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const activeChips = [];
  if (query) activeChips.push({ label: `Search: ${query}`, clear: () => { setQuery(""); setSearchInput(""); setPage(1); } });
  if (statusFilter) activeChips.push({ label: `Status: ${statusFilter}`, clear: () => { setStatusFilter(""); setPage(1); } });
  if (gatewayFilter) activeChips.push({ label: `Gateway: ${getGatewayMeta(gatewayFilter)?.shortName || gatewayFilter}`, clear: () => { setGatewayFilter(""); setPage(1); } });
  if (methodFilter) activeChips.push({ label: `Method: ${methodFilter}`, clear: () => { setMethodFilter(""); setPage(1); } });
  if (fromDate) activeChips.push({ label: `From: ${fromDate}`, clear: () => { setFromDate(""); setPage(1); } });
  if (toDate) activeChips.push({ label: `To: ${toDate}`, clear: () => { setToDate(""); setPage(1); } });
  if (minAmount) activeChips.push({ label: `Min: ₹${minAmount}`, clear: () => { setMinAmount(""); setPage(1); } });
  if (maxAmount) activeChips.push({ label: `Max: ₹${maxAmount}`, clear: () => { setMaxAmount(""); setPage(1); } });

  return (
    <>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Transactions Ledger</CardTitle>
            <CardDescription>
              Isolated per merchant. Click or press Enter on any row to inspect the attempt trace.
            </CardDescription>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Badge variant="neutral" className="tnum">
              {total} total
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setCompactDensity((prev) => !prev)}
              aria-pressed={compactDensity}
            >
              <Rows3 size={14} />
              {compactDensity ? "Comfortable" : "Compact"}
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExportCsv}>
              <Download size={14} />
              Export CSV
            </Button>
          </div>
        </CardHeader>

        <form className="rl-filter-bar" onSubmit={handleSearchSubmit}>
          <div className="rl-field rl-filter-item" style={{ flex: "2 1 180px" }}>
            <label htmlFor="tx-search">Transaction ID</label>
            <input
              id="tx-search"
              className="rl-input rl-input-sm mono"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search ID..."
            />
          </div>

          <div className="rl-field rl-filter-item">
            <label htmlFor="tx-status">Status</label>
            <select
              id="tx-status"
              className="rl-select rl-select-sm"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="">All statuses</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="FAILED">FAILED</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>

          <div className="rl-field rl-filter-item">
            <label htmlFor="tx-gateway">Gateway</label>
            <select
              id="tx-gateway"
              className="rl-select rl-select-sm"
              value={gatewayFilter}
              onChange={(e) => { setGatewayFilter(e.target.value); setPage(1); }}
            >
              <option value="">All gateways</option>
              {GATEWAY_IDS.map((id) => (
                <option key={id} value={id}>
                  {getGatewayMeta(id).displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="rl-field rl-filter-item">
            <label htmlFor="tx-method">Method</label>
            <select
              id="tx-method"
              className="rl-select rl-select-sm"
              value={methodFilter}
              onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }}
            >
              <option value="">All methods</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="NETBANKING">Netbanking</option>
            </select>
          </div>

          <div className="rl-field rl-filter-item">
            <label htmlFor="tx-from">From</label>
            <input
              id="tx-from"
              className="rl-input rl-input-sm"
              type="date"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
            />
          </div>

          <div className="rl-field rl-filter-item">
            <label htmlFor="tx-to">To</label>
            <input
              id="tx-to"
              className="rl-input rl-input-sm"
              type="date"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPage(1); }}
            />
          </div>

          <div className="rl-field rl-filter-item" style={{ flex: "0.7 1 90px" }}>
            <label htmlFor="tx-min">Min ₹</label>
            <input
              id="tx-min"
              className="rl-input rl-input-sm tnum"
              type="number"
              min="0"
              value={minAmount}
              onChange={(e) => { setMinAmount(e.target.value); setPage(1); }}
              placeholder="0"
            />
          </div>

          <div className="rl-field rl-filter-item" style={{ flex: "0.7 1 90px" }}>
            <label htmlFor="tx-max">Max ₹</label>
            <input
              id="tx-max"
              className="rl-input rl-input-sm tnum"
              type="number"
              min="0"
              value={maxAmount}
              onChange={(e) => { setMaxAmount(e.target.value); setPage(1); }}
              placeholder="Any"
            />
          </div>

          <Button type="submit" size="sm">
            <Search size={14} /> Apply
          </Button>
        </form>

        {activeChips.length > 0 && (
          <div className="rl-filter-chips">
            {activeChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                className="rl-filter-chip"
                onClick={chip.clear}
              >
                <span>{chip.label}</span>
                <X size={12} aria-hidden="true" />
              </button>
            ))}
            <Button size="sm" variant="ghost" onClick={handleClearAll}>
              Clear all
            </Button>
          </div>
        )}

        {isLoading && <TableSkeleton rows={6} />}

        {error && (
          <div className="rl-error-box">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={loadTransactions}>
              <RefreshCw size={14} /> Retry
            </Button>
          </div>
        )}

        {!isLoading && !error && items.length === 0 && (
          <EmptyState
            title="No matching transactions"
            description="Adjust your active filters or load realistic demo data to explore failover traces."
            action={
              activeChips.length > 0 ? (
                <Button size="sm" variant="secondary" onClick={handleClearAll}>
                  Clear all filters
                </Button>
              ) : (
                <Button size="sm" onClick={onLoadDemo} loading={isSeedingDemo}>
                  Load demo data
                </Button>
              )
            }
          />
        )}

        {!isLoading && !error && items.length > 0 && (
          <>
            <div className="rl-table-wrap">
              <table className={`rl-table ${compactDensity ? "compact" : ""}`}>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Time</TableHeaderCell>
                    <TableHeaderCell>Transaction ID</TableHeaderCell>
                    <TableHeaderCell>Method</TableHeaderCell>
                    <TableHeaderCell>Gateway</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="right">Amount</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((tx) => {
                    const failedOver = tx.status === "SUCCESS" && (tx.attempts?.length || 0) > 1;
                    return (
                      <TableRow
                        key={tx._id}
                        onClick={() => setSelectedTx(tx)}
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedTx(tx);
                          }
                        }}
                      >
                        <TableCell title={new Date(tx.createdAt).toLocaleString()}>
                          <span style={{ color: "var(--text-muted)" }}>
                            {formatRelativeTime(tx.createdAt)}
                          </span>
                        </TableCell>
                        <TableCell className="mono" title={tx.transactionId}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span>
                              {tx.transactionId.length > 18
                                ? `${tx.transactionId.slice(0, 18)}…`
                                : tx.transactionId}
                            </span>
                            {failedOver && <Badge variant="warning">failed over</Badge>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <MethodChip method={tx.method} instrument={tx.paymentInstrument} />
                        </TableCell>
                        <TableCell>
                          <GatewayChip gatewayId={tx.gatewayUsed} compact />
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(tx.status)} dot>
                            {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="right mono tnum">
                          ₹{Number(tx.amount).toLocaleString("en-IN")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </table>
            </div>

            <div className="rl-pagination">
              <span className="tnum">
                Page {page} of {totalPages} ({total} results)
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <TransactionDrawer transaction={selectedTx} onClose={() => setSelectedTx(null)} />
    </>
  );
}

export default TransactionsPage;
