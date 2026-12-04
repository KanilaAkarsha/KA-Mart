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
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");
  const [step, setStep] = useState("login");
  const [registrationToken, setRegistrationToken] = useState("");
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
    setLoading(true);
    setErr("");
    try {
      const r = await api.post("/auth/google", { idToken: credential });
      if (r.data.businessRequired) {
        setRegistrationToken(r.data.registrationToken);
        setStep("business");
        setNotice("");
      } else {
        establishSession(r.data);
      }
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
      if (
        !active ||
        step !== "login" ||
        !window.google?.accounts?.id ||
        !googleButton.current
      )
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
        text: "continue_with",
        shape: "rectangular",
        width: 360,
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
  }, [googleClientId, step]);
  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setErr("");
    try {
      if (step === "business") {
        await api.post("/auth/google/create-business", {
          registrationToken,
          businessName,
        });
        setRegistrationToken("");
        setBusinessName("");
        setStep("login");
        setNotice("Business created. Sign in with Google to continue.");
      } else {
        const r = await api.post("/auth/login", f);
        establishSession(r.data);
      }
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="login-shell min-h-screen flex items-center justify-center px-4 py-10">
      <form
        onSubmit={submit}
        className="login-card card w-full max-w-md space-y-6"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex w-full items-center justify-center rounded-2xl border border-slate-100 bg-white px-4 py-2 shadow-sm">
            <BrandLogo className="login-brandmark" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
              {settings.businessName || "KA Mart"}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {step === "business" ? "Create your workspace" : "Welcome back"}
            </h1>
            <p className="login-caption">
              {step === "business"
                ? "Your business gets a private, secure workspace."
                : "Sign in to manage your business"}
            </p>
          </div>
        </div>
        {err && (
          <div
            role="alert"
            className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {err}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {notice}
          </div>
        )}
        {step === "business" ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
              Your Google account is verified. Choose a name for your business
              workspace.
            </div>
            <label className="block">
              <span className="lbl">Business name</span>
              <input
                className="input"
                value={businessName}
                maxLength={100}
                onChange={(e) => setBusinessName(e.target.value.slice(0, 100))}
                placeholder="Your business name"
                required
              />
            </label>
            <button
              className="btn w-full justify-center py-3"
              disabled={loading || !registrationToken}
              aria-busy={loading}
            >
              {loading ? "Creating business…" : "Create business"}
            </button>
            <button
              type="button"
              className="w-full py-2 text-sm font-medium text-slate-500 transition hover:text-slate-800"
              disabled={loading}
              onClick={() => {
                setRegistrationToken("");
                setStep("login");
                setErr("");
              }}
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-4">
              <label className="block">
                <span className="lbl">Email address</span>
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  value={f.email}
                  onChange={(e) => set({ ...f, email: e.target.value })}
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
                  value={f.password}
                  onChange={(e) => set({ ...f, password: e.target.value })}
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
            {googleClientId ? (
              <>
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400">
                    OR
                  </span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
                <div className="flex min-h-12 justify-center" ref={googleButton} />
              </>
            ) : (
              <p className="text-center text-xs text-slate-500">
                Google sign-in is not configured.
              </p>
            )}
          </div>
        )}
        {step === "login" && (
          <div className="border-t border-slate-100 pt-5 text-center">
            <p className="text-sm text-slate-600">New to the system?</p>
            <button
              type="button"
              className="mt-1 text-sm font-semibold text-emerald-700 transition hover:text-emerald-800"
              disabled={!googleClientId}
              onClick={() => {
                setErr("");
                setNotice("");
                setF({ email: "", password: "" });
                window.google?.accounts?.id.prompt();
              }}
            >
              Create a business with Google
            </button>
            {!googleClientId && (
              <p className="mt-1 text-xs text-slate-400">
                Google sign-in must be enabled to create a business.
              </p>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
