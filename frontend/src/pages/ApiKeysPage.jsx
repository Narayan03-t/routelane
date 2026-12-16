import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, RefreshCw, RotateCw, ShieldOff } from "lucide-react";
import { authFetch } from "../api/client";
import { useToast } from "../context/ToastContext";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  TableSkeleton,
} from "../components/ui";

function ApiKeysPage({ onKeyGenerated }) {
  const { addToast } = useToast();

  const [keys, setKeys] = useState([]);
  const [name, setName] = useState("");
  const [mode, setMode] = useState("test");
  const [newKeySecret, setNewKeySecret] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadKeys = useCallback(async () => {
    setError("");
    try {
      const response = await authFetch("/api/keys");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Unable to load API keys.");
      }
      setKeys(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    setNewKeySecret("");

    try {
      const response = await authFetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mode }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to create API key.");
      }
      setNewKeySecret(data.apiKey);
      if (onKeyGenerated) onKeyGenerated(data.apiKey);
      setName("");
      addToast("API key created. Copy it now—it is shown only once.", "success");
      await loadKeys();
    } catch (err) {
      setError(err.message);
      addToast(err.message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokeConfirmed = async () => {
    if (!confirmRevokeId) return;
    try {
      const response = await authFetch(`/api/keys/${confirmRevokeId}/revoke`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to revoke API key.");
      }
      addToast("API key revoked.", "info");
      setConfirmRevokeId(null);
      await loadKeys();
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const handleRotate = async (id) => {
    setNewKeySecret("");
    try {
      const response = await authFetch(`/api/keys/${id}/rotate`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to rotate API key.");
      }
      setNewKeySecret(data.apiKey);
      if (onKeyGenerated) onKeyGenerated(data.apiKey);
      addToast("API key rotated. Copy the replacement key now.", "success");
      await loadKeys();
    } catch (err) {
      addToast(err.message, "error");
    }
  };

  const handleCopy = async () => {
    if (!newKeySecret) return;
    await navigator.clipboard.writeText(newKeySecret);
    addToast("API key copied to clipboard.", "success");
  };

  return (
    <>
      <div className="rl-grid-12">
        <div className="col-span-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Create API Key</CardTitle>
                <CardDescription>
                  Server-to-server keys for <code className="mono">POST /api/pay</code>
                </CardDescription>
              </div>
            </CardHeader>

            <form className="rl-form" onSubmit={handleCreate}>
              <div className="rl-field">
                <label htmlFor="key-name">Key Name</label>
                <input
                  id="key-name"
                  className="rl-input"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Checkout Service"
                  maxLength={64}
                  required
                />
              </div>

              <div className="rl-field">
                <label htmlFor="key-mode">Environment Mode</label>
                <select
                  id="key-mode"
                  className="rl-select"
                  value={mode}
                  onChange={(event) => setMode(event.target.value)}
                >
                  <option value="test">test</option>
                  <option value="live">live</option>
                </select>
              </div>

              <Button type="submit" loading={isSubmitting}>
                <KeyRound size={14} /> Generate API Key
              </Button>
            </form>

            {newKeySecret && (
              <div className="rl-secret-banner" style={{ marginTop: 16 }}>
                <strong>Copy this secret key now — shown once only:</strong>
                <code className="mono" style={{ fontSize: "0.8rem" }}>
                  {newKeySecret}
                </code>
                <Button variant="secondary" size="sm" onClick={handleCopy}>
                  <Copy size={13} /> Copy Full Key
                </Button>
              </div>
            )}
          </Card>
        </div>

        <div className="col-span-8">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Issued API Keys</CardTitle>
                <CardDescription>
                  Only prefixes are stored in plaintext; secrets are verified via SHA-256 + timingSafeEqual.
                </CardDescription>
              </div>
            </CardHeader>

            {isLoading && <TableSkeleton rows={4} />}

            {error && (
              <div className="rl-error-box">
                <span>{error}</span>
                <Button size="sm" variant="secondary" onClick={loadKeys}>
                  <RefreshCw size={14} /> Retry
                </Button>
              </div>
            )}

            {!isLoading && !error && keys.length === 0 && (
              <EmptyState
                icon={KeyRound}
                title="No API keys yet"
                description="Generate a key to start sending authenticated server-to-server payment requests."
              />
            )}

            {!isLoading && !error && keys.length > 0 && (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Name</TableHeaderCell>
                    <TableHeaderCell>Prefix</TableHeaderCell>
                    <TableHeaderCell>Mode</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Last Used</TableHeaderCell>
                    <TableHeaderCell>Actions</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {keys.map((keyItem) => (
                    <TableRow key={keyItem.id}>
                      <TableCell>
                        <strong>{keyItem.name}</strong>
                      </TableCell>
                      <TableCell className="mono">{keyItem.keyPrefix}…</TableCell>
                      <TableCell>
                        <Badge variant={keyItem.mode === "live" ? "info" : "neutral"}>
                          {keyItem.mode}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={keyItem.revokedAt ? "danger" : "success"} dot>
                          {keyItem.revokedAt ? "REVOKED" : "ACTIVE"}
                        </Badge>
                      </TableCell>
                      <TableCell style={{ color: "var(--text-muted)" }}>
                        {keyItem.lastUsedAt
                          ? new Date(keyItem.lastUsedAt).toLocaleString()
                          : "Never"}
                      </TableCell>
                      <TableCell>
                        {!keyItem.revokedAt && (
                          <div style={{ display: "flex", gap: 6 }}>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleRotate(keyItem.id)}
                            >
                              <RotateCw size={13} /> Rotate
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => setConfirmRevokeId(keyItem.id)}
                            >
                              <ShieldOff size={13} /> Revoke
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(confirmRevokeId)}
        onClose={() => setConfirmRevokeId(null)}
        title="Revoke API Key?"
      >
        <p style={{ marginTop: 12, color: "var(--text-secondary)" }}>
          Any backend service using this key will immediately receive{" "}
          <code className="mono">401 Unauthorized</code>. This action cannot be undone.
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
          <Button variant="secondary" onClick={() => setConfirmRevokeId(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleRevokeConfirmed}>
            Revoke Key
          </Button>
        </div>
      </Modal>
    </>
  );
}

export default ApiKeysPage;
