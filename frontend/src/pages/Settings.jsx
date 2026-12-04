import { useEffect, useState } from "react";
import { Settings as SettingsIcon } from "lucide-react";
import api, { errMsg } from "../api";
import { useToast } from "../components/DataPage";
import { currentUser, imgUrl } from "../utils";
import PageHeading from "../components/PageHeading";
import PageSkeleton from "../components/LoadingSkeleton";
import LoginActivity from "../components/LoginActivity";
import BrandLogo from "../components/BrandLogo";
import { useBusinessSettings } from "../components/BusinessSettings";
const LISTS = [
  ["expenseCategories", "Expense categories"],
  ["productCategories", "Product categories"],
  ["paymentMethods", "Payment methods"],
  ["salesChannels", "Sales channels"],
];
export default function Settings() {
  const [s, setS] = useState(null);
  const [txt, setTxt] = useState({});
  const [pw, setPw] = useState({ current: "", next: "" });
  const [users, setUsers] = useState([]);
  const [logoSaving, setLogoSaving] = useState(false);
  const [faviconSaving, setFaviconSaving] = useState(false);
  const [toast, show] = useToast();
  const { error: brandingError, updateSettings } = useBusinessSettings();
  const isAdmin = currentUser().role === "admin";
  useEffect(() => {
    api.get("/settings").then((r) => {
      setS(r.data);
      setTxt(
        Object.fromEntries(
          LISTS.map(([k]) => [k, (r.data[k] || []).join("\n")]),
        ),
      );
    });
    if (isAdmin) api.get("/users").then((r) => setUsers(r.data));
  }, []);
  const setCashierAccess = async (user, enabled) => {
    try {
      const r = await api.put(`/users/${user._id}`, {
        cashierAccess: enabled,
      });
      setUsers((all) => all.map((x) => (x._id === r.data._id ? r.data : x)));
      show(`${user.name}'s cashier access ${enabled ? "enabled" : "disabled"}`);
    } catch (e) {
      show(errMsg(e), true);
    }
  };
  const save = async (e) => {
    e.preventDefault();
    const lists = Object.fromEntries(
      LISTS.map(([k]) => [
        k,
        txt[k]
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      ]),
    );
    try {
      const r = await api.put("/settings", {
        businessName: s.businessName,
        address: s.address || "",
        phone: s.phone || "",
        whatsapp: s.whatsapp || "",
        lowStockDefault: Number(s.lowStockDefault ?? 5),
        ...(isAdmin
          ? { sessionTimeoutHours: Number(s.sessionTimeoutHours ?? 2) }
          : {}),
        ...lists,
      });
      setS(r.data);
      updateSettings(r.data);
      show("Settings saved");
    } catch (x) {
      show(errMsg(x), true);
    }
  };
  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoSaving(true);
    const form = new FormData();
    form.append("logo", file);
    try {
      const r = await api.put("/settings/logo", form);
      setS(r.data);
      updateSettings(r.data);
      show("Business logo updated");
    } catch (x) {
      show(errMsg(x), true);
    } finally {
      setLogoSaving(false);
    }
  };
  const removeLogo = async () => {
    setLogoSaving(true);
    try {
      const r = await api.delete("/settings/logo");
      setS(r.data);
      updateSettings(r.data);
      show("Default logo restored");
    } catch (x) {
      show(errMsg(x), true);
    } finally {
      setLogoSaving(false);
    }
  };
  const uploadFavicon = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFaviconSaving(true);
    const form = new FormData();
    form.append("favicon", file);
    try {
      const r = await api.put("/settings/favicon", form);
      setS(r.data);
      updateSettings(r.data);
      show("Browser tab icon updated");
    } catch (x) {
      show(errMsg(x), true);
    } finally {
      setFaviconSaving(false);
    }
  };
  const removeFavicon = async () => {
    setFaviconSaving(true);
    try {
      const r = await api.delete("/settings/favicon");
      setS(r.data);
      updateSettings(r.data);
      show("Default browser icon restored");
    } catch (x) {
      show(errMsg(x), true);
    } finally {
      setFaviconSaving(false);
    }
  };
  const change = async (e) => {
    e.preventDefault();
    try {
      await api.post("/auth/change-password", pw);
      show("Password changed");
      setPw({ current: "", next: "" });
    } catch (x) {
      show(errMsg(x), true);
    }
  };
  if (!s) return <PageSkeleton />;
  const F = (k, l, type = "text") => (
    <label className="block">
      <span className="lbl">{l}</span>
      <input
        className="input"
        type={type}
        value={s[k] ?? ""}
        required={k === "businessName"}
        maxLength={k === "businessName" ? 100 : undefined}
        onChange={(e) => setS({ ...s, [k]: e.target.value })}
      />
    </label>
  );
  return (
    <div className="max-w-3xl space-y-4">
      {toast}
      <PageHeading title="Settings" subtitle="Configure your store, preferences and team access." icon={SettingsIcon} />
      {isAdmin && (
        <form onSubmit={save} className="space-y-4">
        <div className="card space-y-3">
          <div className="font-semibold">Business identity</div>
          <p className="text-xs text-slate-500">
            The business name and logo appear throughout the system and on
            printed invoices and reports.
          </p>
          {brandingError && (
            <p className="text-sm text-red-600">
              Could not load the current business branding: {brandingError}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            {F("businessName", "Business name")}
            {F("phone", "Phone")}
            {F("whatsapp", "WhatsApp")}
            {F("lowStockDefault", "Default low-stock level", "number")}
          </div>
          {F("address", "Address")}
          <div className="flex flex-wrap items-center gap-4 border-t pt-3">
            <BrandLogo className="h-16 w-40 rounded border bg-white p-2" />
            <div className="space-y-2">
              <label className="btn-ghost inline-flex cursor-pointer">
                {logoSaving ? "Updating logo…" : "Upload logo"}
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={logoSaving}
                  onChange={uploadLogo}
                />
              </label>
              {s.logoUrl && (
                <button
                  type="button"
                  className="btn-ghost ml-2"
                  disabled={logoSaving}
                  onClick={removeLogo}
                >
                  Restore default logo
                </button>
              )}
              <p className="text-xs text-slate-500">
                JPG, PNG or WebP, up to 2 MB.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t pt-3">
            <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
              {s.faviconUrl ? (
                <img
                  src={imgUrl(s.faviconUrl)}
                  alt="Current browser tab icon"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs font-semibold text-slate-400">
                  Default
                </span>
              )}
            </div>
            <div className="space-y-2">
              <div>
                <div className="font-semibold">Browser tab icon</div>
                <p className="text-xs text-slate-500">
                  Shown beside your business name in browser tabs and bookmarks.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn-ghost inline-flex cursor-pointer">
                  {faviconSaving ? "Updating icon…" : "Upload tab icon"}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={faviconSaving}
                    onChange={uploadFavicon}
                  />
                </label>
                {s.faviconUrl && (
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={faviconSaving}
                    onClick={removeFavicon}
                  >
                    Restore default
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                JPG, PNG or WebP, up to 1 MB.
              </p>
            </div>
          </div>
          {isAdmin ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {F("sessionTimeoutHours", "Session timeout (hours)", "number")}
            </div>
          ) : null}
          {isAdmin ? (
            <p className="text-xs text-slate-500">
              Admin setting. Users are logged out when their login session
              expires. This applies to new logins.
            </p>
          ) : null}
          <div className="text-xs text-slate-500">
            Currency LKR · Timezone Asia/Colombo · Money format Rs. 1,250.00
          </div>
          <p className="text-xs text-slate-500">
            Saving this changes existing products that still use the previous
            default and sets the default for new products. Product-specific
            stock levels are preserved.
          </p>
        </div>
        <div className="card space-y-3">
          <div className="font-semibold">Lists used in forms</div>
          <p className="text-xs text-slate-500">
            One item per line. These fill the dropdowns on Products, Expenses,
            Sales and payments.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {LISTS.map(([k, l]) => (
              <label key={k} className="block">
                <span className="lbl">{l}</span>
                <textarea
                  rows={6}
                  className="input"
                  value={txt[k] || ""}
                  onChange={(e) => setTxt({ ...txt, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </div>
        <button className="btn">Save settings</button>
        </form>
      )}
      {isAdmin && (
        <div className="card space-y-3">
          <div className="font-semibold">Cashier access</div>
          <p className="text-xs text-slate-500">
            Control which staff members can open Cashier and create sales.
            Admin access is always enabled.
          </p>
          {!users.length ? (
            <div className="text-sm text-slate-500">No staff users found.</div>
          ) : (
            users
              .filter((u) => u.role === "staff")
              .map((u) => (
                <label
                  key={u._id}
                  className="flex items-center justify-between border-b py-2 text-sm"
                >
                  <span>
                    <b>{u.name}</b>
                    <span className="text-slate-500 ml-2">{u.email}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span>{u.cashierAccess === false ? "Disabled" : "Enabled"}</span>
                    <input
                      type="checkbox"
                      checked={u.cashierAccess !== false}
                      onChange={(e) => setCashierAccess(u, e.target.checked)}
                    />
                  </span>
                </label>
              ))
          )}
        </div>
      )}
      {isAdmin && <LoginActivity users={users} />}
      <form onSubmit={change} className="card space-y-3">
        <div className="font-semibold">Change password</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            className="input"
            type="password"
            placeholder="Current password"
            value={pw.current}
            onChange={(e) => setPw({ ...pw, current: e.target.value })}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="New password (10+ characters)"
            minLength={10}
            value={pw.next}
            onChange={(e) => setPw({ ...pw, next: e.target.value })}
            required
          />
        </div>
        <button className="btn">Change password</button>
      </form>
    </div>
  );
}
