import { useMemo, useState } from "react";
import { formatProductName, parsePositiveWholeNumber } from "../lib/money";
import { LOW_STOCK_THRESHOLD, isMattressProduct } from "../lib/stock";
import { supabase } from "../lib/supabase";

const ROWS_PER_PAGE = 40;
const PRODUCT_IMAGE_BUCKET = "product-images";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function createImagePath(productId, extension) {
  return `products/${productId}/${crypto.randomUUID()}.${extension}`;
}

export default function StockManager({ products, loading, onReload }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [receiveQuantities, setReceiveQuantities] = useState({});
  const [busyProductId, setBusyProductId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const mattresses = useMemo(
    () => products.filter(isMattressProduct),
    [products],
  );
  const filteredMattresses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return mattresses;
    return mattresses.filter((product) =>
      formatProductName(product).toLocaleLowerCase().includes(query),
    );
  }, [mattresses, search]);
  const pageCount = Math.max(1, Math.ceil(filteredMattresses.length / ROWS_PER_PAGE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageMattresses = filteredMattresses.slice(
    currentPage * ROWS_PER_PAGE,
    (currentPage + 1) * ROWS_PER_PAGE,
  );
  const totalUnits = mattresses.reduce(
    (total, product) => total + (product.stock_quantity || 0),
    0,
  );
  const lowStockCount = mattresses.filter(
    (product) => (product.stock_quantity || 0) <= LOW_STOCK_THRESHOLD,
  ).length;

  async function receiveStock(product) {
    setError("");
    setMessage("");
    let quantity;
    try {
      quantity = parsePositiveWholeNumber(
        receiveQuantities[product.id] ?? "",
        "Received quantity",
      );
    } catch (validationError) {
      setError(`${formatProductName(product)}: ${validationError.message}`);
      return;
    }

    setBusyProductId(product.id);
    try {
      const { data, error: receiveError } = await supabase.rpc("receive_stock", {
        p_product_id: product.id,
        p_quantity: quantity,
      });
      if (receiveError) throw receiveError;
      setMessage(
        `Added ${quantity} unit${quantity === 1 ? "" : "s"} of ${formatProductName(product)}. New stock: ${data}.`,
      );
      setReceiveQuantities((current) => ({ ...current, [product.id]: "" }));
      onReload();
    } catch (receiveError) {
      setError(`Stock was not updated: ${receiveError.message || "Unexpected network error."}`);
    } finally {
      setBusyProductId(null);
    }
  }

  async function uploadImage(product, file) {
    setError("");
    setMessage("");
    const extension = IMAGE_EXTENSIONS[file.type];
    if (!extension) {
      setError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError("Images must be 5 MB or smaller.");
      return;
    }

    const imagePath = createImagePath(product.id, extension);
    setBusyProductId(product.id);
    try {
      const { error: uploadError } = await supabase.storage
        .from(PRODUCT_IMAGE_BUCKET)
        .upload(imagePath, file, {
          cacheControl: "0",
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase
        .from("products")
        .update({ image_path: imagePath })
        .eq("id", product.id);
      if (updateError) {
        const { error: cleanupError } = await supabase.storage
          .from(PRODUCT_IMAGE_BUCKET)
          .remove([imagePath]);
        throw new Error(
          cleanupError
            ? `${updateError.message}. Uploaded image cleanup failed: ${cleanupError.message}`
            : updateError.message,
        );
      }

      let cleanupNotice = "";
      if (product.image_path) {
        const { error: cleanupError } = await supabase.storage
          .from(PRODUCT_IMAGE_BUCKET)
          .remove([product.image_path]);
        if (cleanupError) {
          cleanupNotice = ` The previous image could not be removed: ${cleanupError.message}`;
        }
      }

      setMessage(`Image saved for ${formatProductName(product)}.${cleanupNotice}`);
      onReload();
    } catch (uploadError) {
      setError(`Image was not saved: ${uploadError.message || "Unexpected upload error."}`);
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <section className="page-section" aria-labelledby="stock-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">INVENTORY</div>
          <h2 id="stock-title">Mattress stock</h2>
          <p className="muted">Track mattresses on hand and add stock received from Rwandafoam.</p>
        </div>
      </div>

      <div className="stock-summary-grid">
        <article className="stock-summary-card">
          <span>Total mattresses on hand</span>
          <strong>{totalUnits.toLocaleString("en-RW")}</strong>
        </article>
        <article className="stock-summary-card">
          <span>Mattress products</span>
          <strong>{mattresses.length.toLocaleString("en-RW")}</strong>
        </article>
        <article className={`stock-summary-card${lowStockCount ? " stock-summary-card--warning" : ""}`}>
          <span>Low or out of stock</span>
          <strong>{lowStockCount.toLocaleString("en-RW")}</strong>
          <small>Low stock means {LOW_STOCK_THRESHOLD} or fewer units.</small>
        </article>
      </div>

      {error && <div className="alert alert--error" role="alert">{error}</div>}
      {message && <div className="alert alert--success" role="status">{message}</div>}

      <section className="panel catalogue-panel" aria-labelledby="stock-catalogue-title">
        <div className="catalogue-heading">
          <div>
            <h3 id="stock-catalogue-title">Mattresses in the shop</h3>
            <p className="muted">
              {filteredMattresses.length} matching product{filteredMattresses.length === 1 ? "" : "s"}
            </p>
          </div>
          <label className="field search-field">
            <span>Search mattresses</span>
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
          <p className="loading-message" role="status">Loading mattress stock…</p>
        ) : mattresses.length === 0 ? (
          <div className="empty-state">
            <strong>No mattress products found</strong>
            <span>Import your mattress products from the Rwandafoam price list first.</span>
          </div>
        ) : filteredMattresses.length === 0 ? (
          <div className="empty-state">
            <strong>No mattresses match your search</strong>
            <span>Try a different product name or size.</span>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table stock-table">
                <thead>
                  <tr>
                    <th scope="col">Mattress</th>
                    <th scope="col">On hand</th>
                    <th scope="col">Status</th>
                    <th scope="col">Product image</th>
                    <th scope="col">Add received units</th>
                  </tr>
                </thead>
                <tbody>
                  {pageMattresses.map((product) => {
                    const quantity = product.stock_quantity || 0;
                    const status =
                      quantity === 0
                        ? "Out of stock"
                        : quantity <= LOW_STOCK_THRESHOLD
                          ? "Low stock"
                          : "In stock";
                    return (
                      <tr key={product.id}>
                        <td data-label="Mattress">
                          <strong>{formatProductName(product)}</strong>
                        </td>
                        <td data-label="On hand">
                          <strong>{quantity.toLocaleString("en-RW")}</strong>
                        </td>
                        <td data-label="Status">
                          <span
                            className={`stock-badge ${
                              quantity === 0
                                ? "stock-badge--empty"
                                : quantity <= LOW_STOCK_THRESHOLD
                                  ? "stock-badge--low"
                                  : "stock-badge--available"
                            }`}
                          >
                            {status}
                          </span>
                        </td>
                        <td data-label="Product image">
                          <label className="button button--secondary button--small upload-image-button">
                            {product.image_path ? "Replace image" : "Upload image"}
                            <input
                              className="upload-image-input"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              aria-label={`Upload image for ${formatProductName(product)}`}
                              disabled={busyProductId !== null}
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (file) uploadImage(product, file);
                              }}
                            />
                          </label>
                        </td>
                        <td data-label="Add received units">
                          <div className="stock-receive">
                            <label className="field stock-receive__input">
                              <span className="sr-only">
                                Units received for {formatProductName(product)}
                              </span>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                inputMode="numeric"
                                placeholder="Qty"
                                value={receiveQuantities[product.id] ?? ""}
                                onChange={(event) =>
                                  setReceiveQuantities((current) => ({
                                    ...current,
                                    [product.id]: event.target.value,
                                  }))
                                }
                              />
                            </label>
                            <button
                              className="button button--secondary button--small"
                              type="button"
                              disabled={busyProductId !== null}
                              onClick={() => receiveStock(product)}
                            >
                              {busyProductId === product.id ? "Adding…" : "Add stock"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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
