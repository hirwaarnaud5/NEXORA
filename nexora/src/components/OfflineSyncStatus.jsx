import { useCallback, useEffect, useState } from "react";
import { syncPendingSales } from "../lib/offlineSales";
import { getPendingSales, subscribeToPendingSales } from "../lib/offlineStore";

export default function OfflineSyncStatus({
  userId,
  pendingSales,
  onPendingChange,
  onPendingLoadingChange,
  onSynced,
}) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");

  const refreshPending = useCallback(async () => {
    try {
      const sales = await getPendingSales(userId);
      onPendingChange(sales);
      onPendingLoadingChange(false);
      setStorageError("");
      return sales;
    } catch (loadError) {
      onPendingLoadingChange(false);
      setStorageError(`Offline sales storage is unavailable: ${loadError.message}`);
      return [];
    }
  }, [onPendingChange, onPendingLoadingChange, userId]);

  const syncNow = useCallback(async (retryFailed = false) => {
    if (!navigator.onLine) {
      setOnline(false);
      return;
    }

    setSyncing(true);
    setError("");
    try {
      const result = await syncPendingSales(userId, { retryFailed });
      await refreshPending();
      if (result.synced > 0) onSynced();
      if (result.failed > 0) {
        setError(
          `${result.failed} sale${result.failed === 1 ? "" : "s"} could not sync. Check the message in Sales history, correct stock if needed, then retry.`,
        );
      } else if (result.synced > 0) {
        setError("");
      }
    } catch (syncError) {
      setError(`Sales could not sync: ${syncError.message || "Unexpected sync error."}`);
    } finally {
      setSyncing(false);
    }
  }, [onSynced, refreshPending, userId]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const sales = await getPendingSales(userId);
        if (active) {
          onPendingChange(sales);
          onPendingLoadingChange(false);
          setStorageError("");
        }
      } catch (loadError) {
        if (active) {
          onPendingLoadingChange(false);
          setStorageError(`Offline sales storage is unavailable: ${loadError.message}`);
        }
      }
    };
    const unsubscribe = subscribeToPendingSales((change) => {
      if (change?.userId !== userId) return;
      void refresh();
      if (change.shouldSync && navigator.onLine) void syncNow(false);
    });
    const handleOnline = () => {
      setOnline(true);
      void syncNow(false);
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    void refresh();
    const initialSyncTimeout = navigator.onLine
      ? window.setTimeout(() => void syncNow(false), 0)
      : null;

    return () => {
      active = false;
      if (initialSyncTimeout !== null) window.clearTimeout(initialSyncTimeout);
      unsubscribe();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [onPendingChange, onPendingLoadingChange, syncNow, userId]);

  const pendingCount = pendingSales.length;
  const failedCount = pendingSales.filter((sale) => sale.status === "failed").length;

  if (online && pendingCount === 0 && !syncing && !error && !storageError) return null;

  return (
    <aside
      className={`offline-sync-banner${online ? "" : " offline-sync-banner--offline"}`}
      role={error || storageError ? "alert" : "status"}
      aria-live="polite"
    >
      <div className="offline-sync-banner__message">
        <strong>{online ? "Connection available" : "You’re offline"}</strong>
        <span>
          {storageError ||
            error ||
            (syncing
              ? "Syncing saved sales…"
              : online
                ? `${pendingCount} sale${pendingCount === 1 ? "" : "s"} waiting to sync.`
                : pendingCount
                  ? `${pendingCount} sale${pendingCount === 1 ? "" : "s"} saved on this device. They’ll sync when you’re back online.`
                  : "You can record sales; they’ll sync when you’re back online.")}
        </span>
      </div>
      {online && pendingCount > 0 && (
        <button
          className="button button--secondary button--small"
          type="button"
          disabled={syncing}
          onClick={() => syncNow(failedCount > 0)}
        >
          {syncing ? "Syncing…" : "Sync sales"}
        </button>
      )}
      {online && pendingCount === 0 && error && (
        <button
          className="button button--secondary button--small"
          type="button"
          disabled={syncing}
          onClick={() => syncNow(true)}
        >
          Try again
        </button>
      )}
    </aside>
  );
}
