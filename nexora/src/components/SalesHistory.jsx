import { useEffect, useState } from "react";
import { loadAllSales } from "../lib/data";
import { downloadSalesCsv } from "../lib/csv";
import { formatProductName, formatRwf } from "../lib/money";
import { supabase } from "../lib/supabase";

function formatSaleDate(value) {
  return new Intl.DateTimeFormat("en-RW", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function SalesHistory() {
  const [sales, setSales] = useState([]);
  const [visibleCount, setVisibleCount] = useState(50);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    loadAllSales()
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
  }, [reloadKey]);

  function retry() {
    setLoadError("");
    setLoading(true);
    setReloadKey((key) => key + 1);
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
      setSales((current) => current.filter((entry) => entry.id !== sale.id));
    } catch (deleteError) {
      setError(`Sale could not be deleted: ${deleteError.message || "Unexpected network error."}`);
    } finally {
      setDeletingId(null);
    }
  }

  const visibleSales = sales.slice(0, visibleCount);

  return (
    <section className="page-section" aria-labelledby="history-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TRANSACTIONS</div>
          <h2 id="history-title">Sales history</h2>
          <p className="muted">{sales.length} recorded sale{sales.length === 1 ? "" : "s"}</p>
        </div>
        <button
          className="button button--secondary"
          type="button"
          disabled={loading || sales.length === 0}
          onClick={() => {
            try {
              downloadSalesCsv(sales);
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
      ) : sales.length === 0 ? (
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
                    <td data-label="Actions">
                      <button
                        className="button button--danger button--small"
                        type="button"
                        disabled={deletingId === sale.id}
                        onClick={() => deleteSale(sale)}
                        aria-label={`Delete sale of ${sale.label || formatProductName(sale)}`}
                      >
                        {deletingId === sale.id ? "Deleting…" : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visibleCount < sales.length && (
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
