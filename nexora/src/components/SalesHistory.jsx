import { useEffect, useState } from "react";
import { loadAllSales } from "../lib/data";
import { downloadSalesCsv } from "../lib/csv";
import { formatProductName, formatRwf } from "../lib/money";
import { supabase } from "../lib/supabase";
import {
  cacheSales,
  mergePendingSales,
  removePendingSale,
} from "../lib/offlineStore";

function formatSaleDate(value) {
  return new Intl.DateTimeFormat("en-RW", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function SalesHistory({ userId, pendingSales, reloadKey }) {
  const [sales, setSales] = useState([]);
  const [visibleCount, setVisibleCount] = useState(50);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [discardingId, setDiscardingId] = useState(null);

  useEffect(() => {
    let active = true;
    loadAllSales(userId)
      .then((rows) => {
        if (active) {
          setSales(rows);
          setLoadError("");
        }
      })
      .catch((loadError) => {
        if (active) setLoadError(loadError.message || "Could not load sales.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey, reloadKey, userId]);

  function retry() {
    setLoadError("");
    setLoading(true);
    setRetryKey((key) => key + 1);
  }

  async function deleteSale(sale) {
    const confirmed = window.confirm(
      `Delete this sale of ${sale.quantity} × ${sale.label || formatProductName(sale)}?`,
    );
    if (!confirmed) return;

    setError("");
    setDeletingId(sale.id);
    try {
      const { error: deleteError } = await supabase.from("sales").delete().eq("id", sale.id);
      if (deleteError) {
        setError(`Sale could not be deleted: ${deleteError.message}`);
        return;
      }
      const remainingSales = sales.filter((entry) => entry.id !== sale.id);
      setSales(remainingSales);
      try {
        await cacheSales(userId, remainingSales);
      } catch (cacheError) {
        setError(
          `Sale was deleted, but offline history could not be refreshed: ${cacheError.message}`,
        );
      }
    } catch (deleteError) {
      setError(`Sale could not be deleted: ${deleteError.message || "Unexpected network error."}`);
    } finally {
      setDeletingId(null);
    }
  }

  async function discardFailedSale(sale) {
    const confirmed = window.confirm(
      "Discard this sale saved on this device? Only discard it if you are sure it was not recorded at the shop.",
    );
    if (!confirmed) return;

    setError("");
    setDiscardingId(sale.client_sale_id);
    try {
      await removePendingSale(userId, sale.client_sale_id);
    } catch (discardError) {
      setError(`Sale could not be discarded: ${discardError.message}`);
    } finally {
      setDiscardingId(null);
    }
  }

  const allSales = mergePendingSales(sales, pendingSales);
  const visibleSales = allSales.slice(0, visibleCount);

  return (
    <section className="page-section" aria-labelledby="history-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TRANSACTIONS</div>
          <h2 id="history-title">Sales history</h2>
          <p className="muted">{allSales.length} sale{allSales.length === 1 ? "" : "s"} on this device</p>
        </div>
        <button
          className="button button--secondary"
          type="button"
          disabled={loading || allSales.length === 0}
          onClick={() => {
            try {
              downloadSalesCsv(allSales);
            } catch (exportError) {
              setError(`Could not export sales: ${exportError.message}`);
            }
          }}
        >
          Export CSV
        </button>
      </div>

      {error && <div className="alert alert--error" role="alert">{error}</div>}
      {loading ? (
        <p className="loading-message" role="status">Loading sales history…</p>
      ) : loadError ? (
        <div className="alert alert--error" role="alert">
          Could not load sales history: {loadError}
          <button className="text-button" type="button" onClick={retry}>Try again</button>
        </div>
      ) : allSales.length === 0 ? (
        <div className="empty-state">
          <strong>No sales recorded</strong>
          <span>Completed sales will appear here.</span>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Date</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Sold / item</th>
                  <th scope="col">Cost / item</th>
                  <th scope="col">Income</th>
                  <th scope="col">Profit</th>
                  <th scope="col">Sync status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleSales.map((sale) => (
                  <tr key={sale.id}>
                    <td data-label="Product">{sale.label || formatProductName(sale)}</td>
                    <td data-label="Date">{formatSaleDate(sale.sold_at)}</td>
                    <td data-label="Qty">{sale.quantity}</td>
                    <td data-label="Sold / item">{formatRwf(sale.sold_price)}</td>
                    <td data-label="Cost / item">{formatRwf(sale.buying_price_at_sale)}</td>
                    <td data-label="Income">{formatRwf(sale.sold_price * sale.quantity)}</td>
                    <td data-label="Profit">
                      <strong className={sale.sold_price < sale.buying_price_at_sale ? "negative" : "positive"}>
                        {formatRwf((sale.sold_price - sale.buying_price_at_sale) * sale.quantity)}
                      </strong>
                    </td>
                    <td data-label="Sync status">
                      {sale.sync_status ? (
                        <div className="sale-sync-detail">
                          <span className={`sync-status sync-status--${sale.sync_status}`}>
                            {sale.sync_status === "failed" ? "Needs attention" : "Waiting to sync"}
                          </span>
                          {sale.last_error && <small>{sale.last_error}</small>}
                        </div>
                      ) : (
                        <span className="sync-status sync-status--synced">Synced</span>
                      )}
                    </td>
                    <td data-label="Actions">
                      {sale.sync_status ? (
                        sale.sync_status === "failed" ? (
                          <button
                            className="button button--danger button--small"
                            type="button"
                            disabled={discardingId === sale.client_sale_id}
                            onClick={() => discardFailedSale(sale)}
                          >
                            {discardingId === sale.client_sale_id ? "Discarding…" : "Discard"}
                          </button>
                        ) : (
                          <span className="muted">Sync first</span>
                        )
                      ) : (
                        <button
                          className="button button--danger button--small"
                          type="button"
                          disabled={deletingId === sale.id || !navigator.onLine}
                          onClick={() => deleteSale(sale)}
                          aria-label={`Delete sale of ${sale.label || formatProductName(sale)}`}
                        >
                          {!navigator.onLine
                            ? "Offline"
                            : deletingId === sale.id
                              ? "Deleting…"
                              : "Delete"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visibleCount < allSales.length && (
            <div className="load-more-wrap">
              <button
                className="button button--secondary"
                type="button"
                onClick={() => setVisibleCount((count) => count + 50)}
              >
                Load more sales
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
