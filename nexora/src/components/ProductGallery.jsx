import { useEffect, useMemo, useState } from "react";
import { formatProductName, formatRwf } from "../lib/money";
import { isMattressProduct } from "../lib/stock";
import { supabase } from "../lib/supabase";

function ProductImage({ product }) {
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    if (!product.image_path) return undefined;
    let active = true;
    supabase.storage
      .from("product-images")
      .createSignedUrl(product.image_path, 3600)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setImageError(error.message);
          return;
        }
        setImageUrl(data.signedUrl);
      })
      .catch((error) => {
        if (active) setImageError(error.message || "Image could not be loaded.");
      });

    return () => {
      active = false;
    };
  }, [product.image_path]);

  if (!product.image_path) {
    return <div className="gallery-photo-placeholder">No image uploaded</div>;
  }
  if (imageError) {
    return (
      <div className="gallery-photo-placeholder" role="status">
        Image unavailable: {imageError}
      </div>
    );
  }
  if (!imageUrl) {
    return <div className="gallery-photo-placeholder" role="status">Loading image…</div>;
  }
  return (
    <img
      src={imageUrl}
      alt={formatProductName(product)}
      loading="lazy"
      onError={() => setImageError("the signed image link may have expired")}
    />
  );
}

export default function ProductGallery({ products, loading }) {
  const [search, setSearch] = useState("");
  const inStockMattresses = useMemo(
    () => products.filter((product) => isMattressProduct(product) && product.stock_quantity > 0),
    [products],
  );
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return inStockMattresses;
    return inStockMattresses.filter((product) =>
      formatProductName(product).toLocaleLowerCase().includes(query),
    );
  }, [inStockMattresses, search]);

  return (
    <section className="page-section" aria-labelledby="gallery-title">
      <div className="page-heading gallery-heading">
        <div>
          <div className="eyebrow">MATTRESS CATALOGUE</div>
          <h2 id="gallery-title">In-stock mattresses</h2>
          <p className="muted">Mattresses currently available in the shop, with their images and prices.</p>
        </div>
        <label className="field gallery-search">
          <span>Search mattresses</span>
          <input
            type="search"
            placeholder="Search category, size or variant"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {loading ? (
        <p className="loading-message" role="status">Loading available mattresses…</p>
      ) : inStockMattresses.length === 0 ? (
        <div className="empty-state">
          <strong>No mattresses are in stock yet</strong>
          <span>Add mattress quantities in the Stock tab to show them here.</span>
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="empty-state">
          <strong>No in-stock mattresses match your search</strong>
          <span>Try a different search.</span>
        </div>
      ) : (
        <div className="gallery-grid">
          {visibleProducts.map((product) => (
            <article className="gallery-card" key={product.id}>
              <div className="gallery-card__photo">
                <ProductImage
                  key={`${product.id}:${product.image_path || "no-image"}`}
                  product={product}
                />
              </div>
              <div className="gallery-card__content">
                <div className="eyebrow">{product.category}</div>
                <h3>{formatProductName(product)}</h3>
                <div className="gallery-prices">
                  <div>
                    <span>Buying price</span>
                    <strong>{formatRwf(product.buying_price)}</strong>
                  </div>
                  <div className="gallery-prices__selling">
                    <span>Selling price</span>
                    <strong>
                      {product.selling_price == null
                        ? "Not set"
                        : formatRwf(product.selling_price)}
                    </strong>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
