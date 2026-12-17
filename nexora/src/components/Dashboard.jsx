import { useEffect, useMemo, useState } from "react";
import { loadAllSales } from "../lib/data";
import { formatProductName, formatRwf } from "../lib/money";
import { mergePendingSales } from "../lib/offlineStore";

const currency = formatRwf;

function localDayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function getPeriods(now) {
  const today = localDayStart(now);
  const week = new Date(today);
  const daysSinceMonday = (today.getDay() + 6) % 7;
  week.setDate(week.getDate() - daysSinceMonday);
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  return [
    ["Today", today],
    ["This week", week],
    ["This month", month],
    ["All time", null],
  ];
}

function totalsFor(sales) {
  return sales.reduce(
    (totals, sale) => {
      totals.income += sale.sold_price * sale.quantity;
      totals.cost += sale.buying_price_at_sale * sale.quantity;
      totals.profit += (sale.sold_price - sale.buying_price_at_sale) * sale.quantity;
      return totals;
    },
    { income: 0, cost: 0, profit: 0 },
  );
}

function formatSaleDate(value) {
  return new Intl.DateTimeFormat("en-RW", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function Dashboard({
  productsLoading,
  productsCount,
  userId,
  pendingSales,
  reloadKey,
}) {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    loadAllSales(userId)
      .then((rows) => {
        if (active) {
          setSales(rows);
          setError("");
        }
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Could not load sales.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryKey, reloadKey, userId]);

  function retry() {
    setError("");
    setLoading(true);
    setRetryKey((key) => key + 1);
  }

  const allSales = useMemo(
    () => mergePendingSales(sales, pendingSales),
    [pendingSales, sales],
  );
  const periods = useMemo(() => {
    const now = new Date();
    return getPeriods(now).map(([label, start]) => {
      const periodSales = start
        ? allSales.filter((sale) => new Date(sale.sold_at) >= start && new Date(sale.sold_at) <= now)
        : allSales;
      return { label, ...totalsFor(periodSales), count: periodSales.length };
    });
  }, [allSales]);

  const recentSales = allSales.slice(0, 6);

  return (
    <section className="page-section" aria-labelledby="dashboard-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">SHOP OVERVIEW</div>
          <h2 id="dashboard-title">Dashboard</h2>
          <p className="muted">Track your sales income, product costs and profit.</p>
        </div>
        <div className="dashboard-context">
          <span className="status-dot" aria-hidden="true" />
          {productsLoading ? "Loading products…" : `${productsCount} products`}
        </div>
      </div>

      {loading ? (
        <p className="loading-message" role="status">Loading shop totals…</p>
      ) : error ? (
        <div className="alert alert--error" role="alert">
          Could not load sales totals: {error}
          <button className="text-button" type="button" onClick={retry}>Try again</button>
        </div>
      ) : (
        <>
          <div className="period-grid">
            {periods.map((period) => (
              <article className="period-card" key={period.label}>
                <div className="period-card__top">
                  <h3>{period.label}</h3>
                  <span>{period.count} sale{period.count === 1 ? "" : "s"}</span>
                </div>
                <div className="metric-row">
                  <span>Income</span>
                  <strong>{currency(period.income)}</strong>
                </div>
                <div className="metric-row">
                  <span>Cost of goods</span>
                  <strong>{currency(period.cost)}</strong>
                </div>
                <div className="metric-row metric-row--profit">
                  <span>Profit</span>
                  <strong>{currency(period.profit)}</strong>
                </div>
              </article>
            ))}
          </div>

          <div className="section-title-row">
            <div>
              <h3>Recent sales</h3>
              <p className="muted">Amounts use the buying and selling prices saved at sale time.</p>
            </div>
          </div>
          {recentSales.length === 0 ? (
            <div className="empty-state">
              <strong>No sales recorded yet</strong>
              <span>Record your first sale to see income and profit here.</span>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Date</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Income</th>
                    <th scope="col">Profit</th>
                    <th scope="col">Sync</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((sale) => (
                    <tr key={sale.id}>
                      <td data-label="Product">{sale.label || formatProductName(sale)}</td>
                      <td data-label="Date">{formatSaleDate(sale.sold_at)}</td>
                      <td data-label="Qty">{sale.quantity}</td>
                      <td data-label="Income">{currency(sale.sold_price * sale.quantity)}</td>
                      <td data-label="Profit">
                        <span className={sale.sold_price < sale.buying_price_at_sale ? "negative" : "positive"}>
                          {currency((sale.sold_price - sale.buying_price_at_sale) * sale.quantity)}
                        </span>
                      </td>
                      <td data-label="Sync">
                        {sale.sync_status ? (
                          <span className={`sync-status sync-status--${sale.sync_status}`}>
                            {sale.sync_status === "failed" ? "Needs attention" : "Waiting to sync"}
                          </span>
                        ) : (
                          <span className="sync-status sync-status--synced">Synced</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
