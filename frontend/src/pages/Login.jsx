import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { notifyAuthChange } from "../utils";
import BrandLogo from "../components/BrandLogo";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/login", form);
      localStorage.setItem("kam_token", data.token);
      localStorage.setItem("kam_user", JSON.stringify(data.user));
      notifyAuthChange();
      navigate("/", { replace: true });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell flex min-h-screen items-center justify-center px-4 py-10">
      <form
        onSubmit={submit}
        className="login-card card w-full max-w-md space-y-6"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex w-full items-center justify-center rounded-2xl border border-slate-100 bg-white px-4 py-2 shadow-sm">
            <BrandLogo
              className="login-brandmark"
              fallbackTitle="Business Management"
            />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
              BUSINESS WORKSPACE
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="login-caption">Sign in to manage your business</p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          <label className="block">
            <span className="lbl">Email address</span>
            <input
              className="input"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
              required
            />
          </label>
          <label className="block">
            <span className="lbl">Password</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={form.password}
              onChange={(event) =>
                setForm({ ...form, password: event.target.value })
              }
              required
            />
          </label>
          <button
            className="btn w-full justify-center py-3"
            disabled={loading}
            aria-busy={loading}
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </div>
      </form>
    </div>
  );
}
