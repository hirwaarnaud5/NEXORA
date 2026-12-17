import { useState } from "react";
import Header from "./Header";

export default function LoginForm({ onLogin, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    if (!email.trim() || !password) {
      setFormError("Enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(email.trim(), password);
    } catch (loginError) {
      setFormError(loginError.message || "Sign-in failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-screen">
      <Header title="Nexora Shop" subtitle="Rwandafoam · Shop manager" variant="bottom" />
      <section className="login-card" aria-labelledby="login-title">
        <div className="eyebrow">WELCOME BACK</div>
        <h2 id="login-title">Sign in to your shop</h2>
        <p className="muted">Use the account created for your shop in Supabase.</p>
        <form className="form-stack" onSubmit={handleSubmit}>
          <label className="field">
            <span>Email address</span>
            <input
              autoComplete="username"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {(formError || error) && (
            <div className="alert alert--error" role="alert">{formError || error}</div>
          )}
          <button className="button button--primary button--large" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="login-note">Public account registration is disabled for this shop.</p>
      </section>
    </main>
  );
}
