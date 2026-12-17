import { useEffect, useState } from "react";
import Header from "./components/Header";
import Dashboard from "./components/Dashboard";
import LoginForm from "./components/LoginForm";
import ProductManager from "./components/ProductManager";
import ProductGallery from "./components/ProductGallery";
import SaleForm from "./components/SaleForm";
import SalesHistory from "./components/SalesHistory";
import StockManager from "./components/StockManager";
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

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let active = true;
    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data.session);
      setProductsLoading(Boolean(data.session));
      setAuthLoading(false);
    };

    loadSession();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setProductsLoading(Boolean(nextSession));
      if (!nextSession) setProducts([]);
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
    loadProducts()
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

  const refreshProducts = () => {
    setProductsLoading(true);
    setProductsError("");
    setRefreshKey((key) => key + 1);
  };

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
    return (
      <main className="setup-screen">
        <Header title="Nexora Shop" subtitle="Rwandafoam shop manager" />
        <p className="loading-message" role="status">Checking your session…</p>
      </main>
    );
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
        <div className="header-account">
          <span className="account-email">{session.user.email}</span>
          <button
            className="button button--quiet header-signout"
            type="button"
            onClick={async () => {
              const { error } = await supabase.auth.signOut();
              if (error) setAuthError(error.message);
            }}
          >
            Sign out
          </button>
        </div>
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
          <Dashboard productsLoading={productsLoading} productsCount={products.length} />
        )}
        {activeTab === "sale" && (
          <SaleForm
            products={products}
            productsLoading={productsLoading}
            onGoToProducts={() => setActiveTab("products")}
            onSaved={refreshProducts}
          />
        )}
        {activeTab === "history" && <SalesHistory />}
        {activeTab === "stock" && (
          <StockManager
            products={products}
            loading={productsLoading}
            onReload={refreshProducts}
          />
        )}
        {activeTab === "gallery" && (
          <ProductGallery products={products} loading={productsLoading} />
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
