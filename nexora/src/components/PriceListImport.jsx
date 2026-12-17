import { useState } from "react";
import { parsePriceListCsv } from "../lib/csv";
import { supabase } from "../lib/supabase";

function productKey(product) {
  return [product.category, product.size, product.density || "", product.variant || ""].join("\u0000");
}

export default function PriceListImport({ products, onImported }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleImport(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setMessage("");
    if (!file) {
      setError("Choose a CSV file first.");
      return;
    }

    setBusy(true);
    try {
      const { products: imported, skipped } = parsePriceListCsv(await file.text());
      const currentByKey = new Map(products.map((product) => [productKey(product), product]));
      const rows = imported.map((product) => {
        const existing = currentByKey.get(productKey(product));
        return {
          ...product,
          selling_price: existing?.selling_price ?? null,
        };
      });

      for (let offset = 0; offset < rows.length; offset += 500) {
        const { error: importError } = await supabase
          .from("products")
          .upsert(rows.slice(offset, offset + 500), {
            onConflict: "category,size,density,variant",
          });
        if (importError) throw importError;
      }

      setMessage(
        `Imported or updated ${rows.length} products.${skipped ? ` Skipped ${skipped} unavailable (“-”) rows.` : ""}`,
      );
      setFile(null);
      form.reset();
      onImported();
    } catch (importError) {
      setError(
        `The price list import stopped: ${importError.message || "unknown error"}. If it failed during a large import, earlier batches may already have been saved; importing the same file again is safe.`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel import-panel" aria-labelledby="import-title">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">RWANDAFOAM PRICE LIST</div>
          <h3 id="import-title">Import buying prices</h3>
        </div>
      </div>
      <p className="muted">
        CSV columns must be <code>category,size,density,variant,buying_price</code>.
        Rows containing “-” are skipped. Existing selling prices are kept.
      </p>
      <form className="import-form" onSubmit={handleImport}>
        <label className="field file-field">
          <span>Price list CSV</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setError("");
              setMessage("");
            }}
          />
        </label>
        <button className="button button--primary" disabled={busy || !file}>
          {busy ? "Importing…" : "Import price list"}
        </button>
      </form>
      {error && <div className="alert alert--error" role="alert">{error}</div>}
      {message && <div className="alert alert--success" role="status">{message}</div>}
    </section>
  );
}
