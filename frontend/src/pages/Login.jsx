import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { notifyAuthChange } from "../utils";
import BrandLogo from "../components/BrandLogo";
import { useBusinessSettings } from "../components/BusinessSettings";
export default function Login() {
  const { settings } = useBusinessSettings();
  const [f, set] = useState({ email: "", password: "" });
  const [businessName, setBusinessName] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [createBusiness, setCreateBusiness] = useState(false);
  const googleButton = useRef(null);
  const googleHandler = useRef(null);
  const navigate = useNavigate();
  const establishSession = (data) => {
    localStorage.setItem("kam_token", data.token);
    localStorage.setItem("kam_user", JSON.stringify(data.user));
    notifyAuthChange();
    navigate("/", { replace: true });
  };
  const googleSignIn = async (credential) => {
    if (loading) return;
    if (createBusiness && !businessName.trim()) {
      setErr("Enter a business name to create your business");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      const r = await api.post("/auth/google", {
        idToken: credential,
        ...(createBusiness ? { businessName } : {}),
      });
      establishSession(r.data);
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setLoading(false);
    }
  };
  googleHandler.current = googleSignIn;
  useEffect(() => {
    let active = true;
    api
      .get("/auth/config")
      .then((r) => active && setGoogleClientId(r.data.googleClientId || ""))
      .catch((x) => active && setErr(errMsg(x)));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!googleClientId) return undefined;
    let active = true;
    const renderGoogleButton = () => {
      if (!active || !window.google?.accounts?.id || !googleButton.current)
        return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: ({ credential }) => googleHandler.current?.(credential),
      });
      googleButton.current.replaceChildren();
      window.google.accounts.id.renderButton(googleButton.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: createBusiness ? "signup_with" : "continue_with",
        shape: "rectangular",
        width: 280,
      });
    };
    let script = document.querySelector("script[data-google-identity]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = "true";
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    } else {
      renderGoogleButton();
      script.addEventListener("load", renderGoogleButton);
    }
    return () => {
      active = false;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [googleClientId, createBusiness]);
  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErr("");
    try {
      const r = await api.post("/auth/login", f);
      establishSession(r.data);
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
        {createBusiness ? (
          <>
            <label className="block">
              <span className="lbl">Business name</span>
              <input
                className="input"
                value={businessName}
                maxLength={100}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Your business name"
                required
              />
            </label>
            <div className="flex justify-center" ref={googleButton} />
            {!googleClientId && (
              <p className="text-xs text-slate-500 text-center">
                Google sign-in is not configured yet.
              </p>
            )}
            <button
              type="button"
              className="btn-ghost w-full justify-center"
              onClick={() => setCreateBusiness(false)}
            >
              Back to sign in
            </button>
          </>
        ) : (
          <>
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
            {googleClientId && (
              <>
                <div className="text-center text-xs text-slate-500">or</div>
                <div className="flex justify-center" ref={googleButton} />
              </>
            )}
            <button
              type="button"
              className="btn-ghost w-full justify-center"
              onClick={() => setCreateBusiness(true)}
            >
              Create a business
            </button>
          </>
        )}
      </form>
    </div>
  );
}
