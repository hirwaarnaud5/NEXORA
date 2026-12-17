import { useCallback, useEffect, useMemo, useState } from "react";
import Header from "./components/Header";
import Dashboard from "./components/Dashboard";
import AccountMenu from "./components/AccountMenu";
import LoginForm from "./components/LoginForm";
import ProductManager from "./components/ProductManager";
import ProductGallery from "./components/ProductGallery";
import SaleForm from "./components/SaleForm";
import SalesHistory from "./components/SalesHistory";
import StockManager from "./components/StockManager";
import OfflineSyncStatus from "./components/OfflineSyncStatus";
import { loadProducts } from "./lib/data";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import "./App.css";

const TABS = [
  ["dashboard", "Dashboard"],
  ["sale", "Record sale"],
  ["history", "Sales history"],
  ["stock", "Stock"],
  ["gallery", "In-stock mattresses"],
  ["products", "Products & prices"],
];

function StartupScreen() {
  return (
    <main className="startup-screen">
      <img
        className="startup-screen__logo"
        src="/Nexora%20Mattress%20Logo%20Icon.png"
        alt="Nexora Mattress"
        width="160"
        height="160"
      />
      <span className="startup-screen__spinner" aria-hidden="true" />
      <p className="startup-screen__status" role="status">Starting your shop…</p>
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingSales, setPendingSales] = useState([]);
  const [pendingSalesLoading, setPendingSalesLoading] = useState(true);
  const [salesRefreshKey, setSalesRefreshKey] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let active = true;
    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data.session);
      setProductsLoading(Boolean(data.session));
      setPendingSalesLoading(Boolean(data.session));
      setAuthLoading(false);
    };

    loadSession();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setProductsLoading(Boolean(nextSession));
      setPendingSalesLoading(Boolean(nextSession));
      if (!nextSession) {
        setProducts([]);
        setPendingSales([]);
      }
      setAuthError("");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      return undefined;
    }

    let active = true;
    loadProducts(session.user.id)
      .then((rows) => {
        if (active) setProducts(rows);
      })
      .catch((error) => {
        if (active) setProductsError(error.message || "Could not load products.");
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session, refreshKey]);

  const refreshProducts = useCallback(() => {
    setProductsLoading(true);
    setProductsError("");
    setRefreshKey((key) => key + 1);
  }, []);

  const refreshAfterSync = useCallback(() => {
    setSalesRefreshKey((key) => key + 1);
    refreshProducts();
  }, [refreshProducts]);

  const availableProducts = useMemo(() => {
    const queuedByProduct = new Map();
    pendingSales.forEach((sale) => {
      queuedByProduct.set(
        sale.product_id,
        (queuedByProduct.get(sale.product_id) || 0) + sale.quantity,
      );
    });
    return products.map((product) => ({
      ...product,
      stock_quantity: Math.max(
        0,
        (product.stock_quantity || 0) - (queuedByProduct.get(product.id) || 0),
      ),
    }));
  }, [pendingSales, products]);

  if (!isSupabaseConfigured) {
    return (
      <main className="setup-screen">
        <Header title="Nexora Shop" subtitle="Rwandafoam shop manager" />
        <section className="setup-card" aria-labelledby="setup-title">
          <h2 id="setup-title">Connect your Supabase project</h2>
          <p>
            Add <code>VITE_SUPABASE_URL</code> and{" "}
            <code>VITE_SUPABASE_ANON_KEY</code> to your local{" "}
            <code>.env</code> file, then restart Vite.
          </p>
        </section>
      </main>
    );
  }

  if (authLoading) {
    return <StartupScreen />;
  }

  if (!session) {
    return (
      <LoginForm
        onLogin={async (email, password) => {
          setAuthError("");
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) {
            setAuthError(error.message);
            throw error;
          }
        }}
        error={authError}
      />
    );
  }

  return (
    <div className="app-shell">
      <Header title="Nexora Shop" subtitle="Rwandafoam · Shop manager">
        <AccountMenu
          email={session.user.email}
          onSignOut={async () => {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            setAuthError("");
          }}
        />
      </Header>

      <main className="app-main">
        <nav className="main-nav" aria-label="Main navigation">
          {TABS.map(([id, label]) => (
            <button
              className={`nav-tab${activeTab === id ? " nav-tab--active" : ""}`}
              key={id}
              type="button"
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <OfflineSyncStatus
          userId={session.user.id}
          pendingSales={pendingSales}
          onPendingChange={setPendingSales}
          onPendingLoadingChange={setPendingSalesLoading}
          onSynced={refreshAfterSync}
        />

        {productsError && (
          <div className="alert alert--error" role="alert">
            Products could not be loaded: {productsError}
            <button className="text-button" type="button" onClick={refreshProducts}>
              Try again
            </button>
          </div>
        )}
        {authError && <div className="alert alert--error" role="alert">{authError}</div>}

        {activeTab === "dashboard" && (
          <Dashboard
            productsLoading={productsLoading}
            productsCount={products.length}
            userId={session.user.id}
            pendingSales={pendingSales}
            reloadKey={salesRefreshKey}
          />
        )}
        {activeTab === "sale" && (
          <SaleForm
            products={availableProducts}
            productsLoading={productsLoading}
            pendingSalesLoading={pendingSalesLoading}
            userId={session.user.id}
            onGoToProducts={() => setActiveTab("products")}
            onSaved={refreshProducts}
          />
        )}
        {activeTab === "history" && (
          <SalesHistory
            userId={session.user.id}
            pendingSales={pendingSales}
            reloadKey={salesRefreshKey}
          />
        )}
        {activeTab === "stock" && (
          <StockManager
            products={availableProducts}
            loading={productsLoading}
            onReload={refreshProducts}
          />
        )}
        {activeTab === "gallery" && (
          <ProductGallery products={availableProducts} loading={productsLoading} />
        )}
        {activeTab === "products" && (
          <ProductManager
            products={products}
            loading={productsLoading}
            onReload={refreshProducts}
          />
        )}
      </main>
      <footer className="app-footer">Nexora Shop · Rwanda · RWF</footer>
    </div>
  );
}
