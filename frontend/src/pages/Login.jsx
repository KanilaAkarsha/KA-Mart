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
        width: 320,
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
    <div className="login-shell min-h-screen flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="login-card card w-full max-w-sm space-y-3"
      >
        <div className="text-center">
          <BrandLogo className="mx-auto w-full max-w-[280px] h-auto" />
          {(settings.logoUrl || settings.businessName !== "KA Mart") && (
            <p className="font-semibold">{settings.businessName}</p>
          )}
          <p className="login-caption">
            {step === "business"
              ? "Set up your business workspace"
              : "Retail management workspace"}
          </p>
        </div>
        {err && <div className="text-sm text-red-600">{err}</div>}
        {notice && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </div>
        )}
        {step === "business" ? (
          <>
            <p className="text-sm text-slate-600">
              Your Google account is verified. Choose a business name to create
              a private workspace.
            </p>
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
            <button
              className="btn w-full justify-center"
              disabled={loading || !registrationToken}
              aria-busy={loading}
            >
              {loading ? "Creating business…" : "Create business"}
            </button>
            <button
              type="button"
              className="btn-ghost w-full justify-center"
              disabled={loading}
              onClick={() => {
                setRegistrationToken("");
                setStep("login");
                setErr("");
              }}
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
                <div className="flex items-center gap-3 py-1">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    or continue securely
                  </span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
                <div className="flex justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-sm" ref={googleButton} />
              </>
            )}
            {!googleClientId && (
              <p className="text-center text-xs text-slate-500">
                Google sign-in is not configured.
              </p>
            )}
          </>
        )}
      </form>
    </div>
  );
}
