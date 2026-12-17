import { useMemo, useState } from "react";
import PriceListImport from "./PriceListImport";
import { formatProductName, formatRwf, parsePositiveWholeNumber } from "../lib/money";
import { supabase } from "../lib/supabase";

const ROWS_PER_PAGE = 40;

export default function ProductManager({ products, loading, onReload }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [manualPrices, setManualPrices] = useState({});
  const [markupMode, setMarkupMode] = useState("percent");
  const [markupValue, setMarkupValue] = useState("");
  const [bulkScope, setBulkScope] = useState("unset");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      formatProductName(product).toLocaleLowerCase().includes(query),
    );
  }, [products, search]);
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / ROWS_PER_PAGE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageProducts = filteredProducts.slice(
    currentPage * ROWS_PER_PAGE,
    (currentPage + 1) * ROWS_PER_PAGE,
  );

  function reloadProducts() {
    setManualPrices({});
    onReload();
  }

  async function saveManualPrice(product) {
    setError("");
    setMessage("");
    let price;
    try {
      price = parsePositiveWholeNumber(
        manualPrices[product.id] ?? product.selling_price ?? "",
        "Selling price",
      );
    } catch (validationError) {
      setError(`${formatProductName(product)}: ${validationError.message}`);
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase
        .from("products")
        .update({ selling_price: price })
        .eq("id", product.id);
      if (updateError) {
        setError(`Price was not saved: ${updateError.message}`);
        return;
      }
      setMessage(`Selling price saved for ${formatProductName(product)}.`);
      reloadProducts();
    } catch (updateError) {
      setError(`Price was not saved: ${updateError.message || "Unexpected network error."}`);
    } finally {
      setBusy(false);
    }
  }

  async function applyBulkMarkup(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const targets =
      bulkScope === "unset"
        ? filteredProducts.filter((product) => product.selling_price == null)
        : filteredProducts;
    if (!targets.length) {
      setError(
        bulkScope === "unset"
          ? "There are no products without a selling price in this list."
          : "No products match the current search.",
      );
      return;
    }

    let value;
    try {
      if (markupMode === "fixed") {
        value = parsePositiveWholeNumber(markupValue, "Fixed markup");
      } else {
        value = Number(markupValue);
        if (!Number.isFinite(value) || value < 0) {
          throw new Error("Markup percent must be zero or more.");
        }
      }
    } catch (validationError) {
      setError(validationError.message);
      return;
    }

    let updated;
    try {
      updated = targets.map((product) => {
        const sellingPrice =
          markupMode === "percent"
            ? Math.round((product.buying_price * (1 + value / 100)) / 100) * 100
            : product.buying_price + value;
        if (!Number.isSafeInteger(sellingPrice) || sellingPrice <= 0) {
          throw new Error(`Markup results in an invalid price for ${formatProductName(product)}.`);
        }
        return { ...product, selling_price: sellingPrice };
      });
    } catch (validationError) {
      setError(validationError.message);
      return;
    }

    setBusy(true);
    try {
      for (let offset = 0; offset < updated.length; offset += 500) {
        const { error: updateError } = await supabase
          .from("products")
          .upsert(updated.slice(offset, offset + 500), {
            onConflict: "category,size,density,variant",
          });
        if (updateError) throw updateError;
      }
      setMessage(`Updated selling prices for ${updated.length} product${updated.length === 1 ? "" : "s"}.`);
      reloadProducts();
    } catch (updateError) {
      setError(
        `Bulk price update failed: ${updateError.message}. Some earlier batches may have been saved; applying the same markup again is safe.`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-section" aria-labelledby="products-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">PRODUCT CATALOGUE</div>
          <h2 id="products-title">Products & prices</h2>
          <p className="muted">{products.length} product{products.length === 1 ? "" : "s"} in your price list.</p>
        </div>
      </div>

      <PriceListImport products={products} onImported={reloadProducts} />

      <section className="panel bulk-panel" aria-labelledby="bulk-title">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">SELLING PRICES</div>
            <h3 id="bulk-title">Set prices in bulk</h3>
          </div>
        </div>
        <form className="bulk-form" onSubmit={applyBulkMarkup}>
          <label className="field">
            <span>Markup type</span>
            <select
              value={markupMode}
              onChange={(event) => setMarkupMode(event.target.value)}
            >
              <option value="percent">Percent (rounded to nearest 100 RWF)</option>
              <option value="fixed">Fixed RWF amount added to cost</option>
            </select>
          </label>
          <label className="field">
            <span>{markupMode === "percent" ? "Markup percent" : "Markup amount (RWF)"}</span>
            <input
              type="number"
              min="0"
              step={markupMode === "percent" ? "0.1" : "1"}
              inputMode="decimal"
              value={markupValue}
              onChange={(event) => setMarkupValue(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Apply to</span>
            <select value={bulkScope} onChange={(event) => setBulkScope(event.target.value)}>
              <option value="unset">Products with no selling price</option>
              <option value="filtered">All products in the filtered list</option>
            </select>
          </label>
          <button className="button button--primary" disabled={busy || loading}>
            {busy ? "Updating…" : "Apply markup"}
          </button>
        </form>
        <p className="hint">
          The current search controls the filtered list. Use an empty search to apply to every product.
        </p>
      </section>

      {error && <div className="alert alert--error" role="alert">{error}</div>}
      {message && <div className="alert alert--success" role="status">{message}</div>}

      <section className="panel catalogue-panel" aria-labelledby="catalogue-title">
        <div className="catalogue-heading">
          <div>
            <h3 id="catalogue-title">Catalogue</h3>
            <p className="muted">{filteredProducts.length} matching product{filteredProducts.length === 1 ? "" : "s"}</p>
          </div>
          <label className="field search-field">
            <span>Search products</span>
            <input
              type="search"
              placeholder="Category, size, density or variant"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
            />
          </label>
        </div>
        {loading ? (
          <p className="loading-message" role="status">Loading products…</p>
        ) : filteredProducts.length === 0 ? (
          <div className="empty-state">
            <strong>{products.length ? "No products match your search" : "No products imported yet"}</strong>
            <span>{products.length ? "Try a different search." : "Import the Rwandafoam CSV above."}</span>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table product-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Buying price</th>
                    <th scope="col">Selling price</th>
                    <th scope="col"><span className="sr-only">Save</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pageProducts.map((product) => (
                    <tr key={product.id}>
                      <td data-label="Product">
                        <strong>{formatProductName(product)}</strong>
                      </td>
                      <td data-label="Buying price">{formatRwf(product.buying_price)}</td>
                      <td data-label="Selling price">
                        <label className="field table-price-field">
                          <span className="sr-only">Selling price for {formatProductName(product)}</span>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            inputMode="numeric"
                            placeholder="Not set"
                            value={
                              manualPrices[product.id] ??
                              (product.selling_price == null ? "" : String(product.selling_price))
                            }
                            onChange={(event) =>
                              setManualPrices((current) => ({
                                ...current,
                                [product.id]: event.target.value,
                              }))
                            }
                          />
                        </label>
                      </td>
                      <td data-label="Actions">
                        <button
                          className="button button--secondary button--small"
                          type="button"
                          disabled={busy}
                          onClick={() => saveManualPrice(product)}
                        >
                          Save
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <div className="pagination">
                <span>Page {currentPage + 1} of {pageCount}</span>
                <div>
                  <button
                    className="button button--secondary button--small"
                    type="button"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </button>
                  <button
                    className="button button--secondary button--small"
                    type="button"
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </section>
  );
}
