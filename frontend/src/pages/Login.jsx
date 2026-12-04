import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { notifyAuthChange } from "../utils";
import BrandLogo from "../components/BrandLogo";
import { useBusinessSettings } from "../components/BusinessSettings";
export default function Login() {
  const { settings } = useBusinessSettings();
  const [f, set] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErr("");
    try {
      const r = await api.post("/auth/login", f);
      localStorage.setItem("kam_token", r.data.token);
      localStorage.setItem("kam_user", JSON.stringify(r.data.user));
      notifyAuthChange();
      navigate("/", { replace: true });
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="login-shell min-h-screen flex items-center justify-center p-4">
      <form onSubmit={submit} className="login-card card w-full max-w-sm space-y-3">
        <div className="text-center">
          <BrandLogo className="mx-auto w-full max-w-[280px] h-auto" />
          {(settings.logoUrl || settings.businessName !== "KA Mart") && (
            <p className="font-semibold">{settings.businessName}</p>
          )}
          <p className="login-caption">Retail management workspace</p>
        </div>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <input
          className="input"
          type="email"
          placeholder="Email"
          value={f.email}
          onChange={(e) => set({ ...f, email: e.target.value })}
          required
        />
        <input
          className="input"
          type="password"
          placeholder="Password"
          value={f.password}
          onChange={(e) => set({ ...f, password: e.target.value })}
          required
        />
        <button
          className="btn w-full justify-center"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
