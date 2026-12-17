import { useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { formatProductName, formatRwf, parsePositiveWholeNumber } from "../lib/money";
import { isMattressProduct } from "../lib/stock";

function unique(values) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function ProductSelect({ label, options, value, onChange, displayEmpty = false }) {
  if (options.length <= 1) return null;
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ""} onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>Select {label.toLowerCase()}</option>
        {options.map((option) => (
          <option value={option} key={option || "__empty"}>
            {option || (displayEmpty ? "Not specified" : "—")}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SaleForm({ products, productsLoading, onGoToProducts, onSaved }) {
  const [category, setCategory] = useState(null);
  const [size, setSize] = useState(null);
  const [density, setDensity] = useState(null);
  const [variant, setVariant] = useState(null);
  const [manualPrice, setManualPrice] = useState(null);
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const categories = useMemo(() => unique(products.map((product) => product.category)), [products]);
  const effectiveCategory = category ?? (categories.length === 1 ? categories[0] : null);
  const categoryProducts = products.filter((product) => product.category === effectiveCategory);
  const sizes = unique(categoryProducts.map((product) => product.size));
  const effectiveSize = size ?? (sizes.length === 1 ? sizes[0] : null);
  const sizeProducts = categoryProducts.filter((product) => product.size === effectiveSize);
  const densities = unique(sizeProducts.map((product) => product.density));
  const effectiveDensity = density ?? (densities.length === 1 ? densities[0] : null);
  const densityProducts = sizeProducts.filter((product) => product.density === effectiveDensity);
  const variants = unique(densityProducts.map((product) => product.variant));
  const effectiveVariant = variant ?? (variants.length === 1 ? variants[0] : null);
  const selectedProduct =
    effectiveCategory !== null &&
    effectiveSize !== null &&
    effectiveDensity !== null &&
    effectiveVariant !== null
      ? products.find(
          (product) =>
            product.category === effectiveCategory &&
            product.size === effectiveSize &&
            product.density === effectiveDensity &&
            product.variant === effectiveVariant,
        )
      : null;

  const priceValue = manualPrice ?? (selectedProduct?.selling_price ?? "");
  const quantityNumber = /^\d+$/.test(quantity) ? Number(quantity) : 0;
  const priceNumber = /^\d+$/.test(String(priceValue)) ? Number(priceValue) : 0;
  const liveIncome = priceNumber * quantityNumber;
  const liveProfit = selectedProduct
    ? (priceNumber - selectedProduct.buying_price) * quantityNumber
    : 0;
  const tracksStock = selectedProduct ? isMattressProduct(selectedProduct) : false;
  const availableStock = selectedProduct?.stock_quantity ?? 0;

  function chooseCategory(value) {
    setCategory(value);
    setSize(null);
    setDensity(null);
    setVariant(null);
    setManualPrice(null);
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!selectedProduct) {
      setError("Choose a complete product before saving the sale.");
      return;
    }

    let parsedPrice;
    let parsedQuantity;
    try {
      parsedPrice = parsePositiveWholeNumber(priceValue, "Selling price");
      parsedQuantity = parsePositiveWholeNumber(quantity, "Quantity");
    } catch (validationError) {
      setError(validationError.message);
      return;
    }
    if (tracksStock && parsedQuantity > availableStock) {
      setError(`Only ${availableStock} unit${availableStock === 1 ? "" : "s"} in stock.`);
      return;
    }

    setSaving(true);
    try {
      const { error: saveError } = await supabase.rpc("record_sale", {
        p_product_id: selectedProduct.id,
        p_quantity: parsedQuantity,
        p_sold_price: parsedPrice,
      });
      if (saveError) {
        setError(`Sale was not saved: ${saveError.message}`);
        return;
      }
      setSuccess("Sale saved successfully.");
      setQuantity("1");
      onSaved();
    } catch (saveError) {
      setError(`Sale was not saved: ${saveError.message || "Unexpected network error."}`);
    } finally {
      setSaving(false);
    }
  }

  if (productsLoading && products.length === 0) {
    return <p className="loading-message" role="status">Loading products…</p>;
  }

  if (products.length === 0) {
    return (
      <section className="page-section">
        <div className="empty-state">
          <strong>No products are ready for sale</strong>
          <span>Import the Rwandafoam price list to start recording sales.</span>
          <button className="button button--primary" type="button" onClick={onGoToProducts}>
            Go to products & prices
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-section" aria-labelledby="sale-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">QUICK ENTRY</div>
          <h2 id="sale-title">Record a sale</h2>
          <p className="muted">Choose a product, confirm the price and quantity, then save.</p>
        </div>
      </div>

      <form className="sale-layout" onSubmit={handleSubmit}>
        <div className="panel sale-form-panel">
          <h3>1. Choose product</h3>
          {categories.length > 1 && (
            <fieldset className="choice-group">
              <legend>Category</legend>
              <div className="choice-grid">
                {categories.map((option) => (
                  <button
                    className={`choice-button${effectiveCategory === option ? " choice-button--selected" : ""}`}
                    key={option}
                    type="button"
                    aria-pressed={effectiveCategory === option}
                    onClick={() => chooseCategory(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="form-grid">
            <ProductSelect
              label="Size"
              options={sizes}
              value={effectiveSize}
              onChange={(value) => {
                setSize(value);
                setDensity(null);
                setVariant(null);
                setManualPrice(null);
              }}
            />
            <ProductSelect
              label="Density"
              options={densities}
              value={effectiveDensity}
              displayEmpty
              onChange={(value) => {
                setDensity(value);
                setVariant(null);
                setManualPrice(null);
              }}
            />
            <ProductSelect
              label="Variant"
              options={variants}
              value={effectiveVariant}
              displayEmpty
              onChange={(value) => {
                setVariant(value);
                setManualPrice(null);
              }}
            />
          </div>
          {selectedProduct && (
            <div className="selected-product">
              <span className="selected-product__label">Selected product</span>
              <strong>{formatProductName(selectedProduct)}</strong>
              <span>Buying price: {formatRwf(selectedProduct.buying_price)}</span>
              {tracksStock && <span>In stock: {availableStock}</span>}
            </div>
          )}

          <h3 className="form-subheading">2. Enter sale details</h3>
          <div className="form-grid">
            <label className="field">
              <span>Selling price per item (RWF)</span>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={priceValue}
                onChange={(event) => {
                  setManualPrice(event.target.value);
                  setSuccess("");
                }}
                disabled={!selectedProduct}
                required
              />
              <small>Can be lowered for a discount.</small>
            </label>
            <label className="field">
              <span>Quantity</span>
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setSuccess("");
                }}
                required
              />
            </label>
          </div>
          {selectedProduct && priceNumber > 0 && priceNumber < selectedProduct.buying_price && (
            <div className="alert alert--warning" role="alert">
              This sale is below cost. You will lose{" "}
              <strong>{formatRwf((selectedProduct.buying_price - priceNumber) * quantityNumber)}</strong>.
            </div>
          )}
          {selectedProduct && tracksStock && availableStock === 0 && (
            <div className="alert alert--warning" role="alert">
              This mattress is out of stock. Add stock before recording this sale.
            </div>
          )}
          {error && <div className="alert alert--error" role="alert">{error}</div>}
          {success && <div className="alert alert--success" role="status">{success}</div>}
          <button className="button button--primary button--large" disabled={saving || !selectedProduct}>
            {saving ? "Saving sale…" : "Save sale"}
          </button>
        </div>

        <aside className="panel sale-summary" aria-live="polite">
          <div className="eyebrow">SALE TOTAL</div>
          <h3>{selectedProduct ? formatProductName(selectedProduct) : "Choose a product"}</h3>
          <div className="summary-line">
            <span>Quantity</span>
            <strong>{quantityNumber || "—"}</strong>
          </div>
          <div className="summary-line">
            <span>Income</span>
            <strong>{formatRwf(liveIncome)}</strong>
          </div>
          <div className="summary-line">
            <span>Cost of goods</span>
            <strong>{formatRwf((selectedProduct?.buying_price || 0) * quantityNumber)}</strong>
          </div>
          <div className={`summary-profit${liveProfit < 0 ? " summary-profit--loss" : ""}`}>
            <span>Estimated profit</span>
            <strong>{formatRwf(liveProfit)}</strong>
          </div>
          <p className="summary-note">The buying and selling prices are saved with this sale.</p>
        </aside>
      </form>
    </section>
  );
}
