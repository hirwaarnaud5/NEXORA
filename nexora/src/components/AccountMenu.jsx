import { useEffect, useRef, useState } from "react";

export default function AccountMenu({ email, onSignOut }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    setSigningOut(true);
    setError("");
    try {
      await onSignOut();
      setOpen(false);
    } catch (signOutError) {
      setError(signOutError.message || "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="account-menu" ref={menuRef}>
      <button
        className="account-menu__trigger"
        type="button"
        aria-label="Open account menu"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="account-menu-panel"
        onClick={() => {
          setError("");
          setOpen((isOpen) => !isOpen);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          className="account-menu__icon"
        >
          <circle cx="12" cy="12" r="11" fill="currentColor" />
          <circle cx="12" cy="9" r="3.3" fill="white" />
          <path
            d="M5.8 19.3c.75-3.1 3.1-4.9 6.2-4.9s5.45 1.8 6.2 4.9"
            fill="white"
          />
        </svg>
      </button>

      {open && (
        <div
          className="account-menu__panel"
          id="account-menu-panel"
          aria-label="Account options"
        >
          <span className="account-menu__label">Signed in as</span>
          <span className="account-menu__email" title={email}>{email}</span>
          {error && <p className="account-menu__error" role="alert">{error}</p>}
          <button
            className="button button--quiet account-menu__signout"
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
