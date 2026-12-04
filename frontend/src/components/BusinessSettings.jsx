import { createContext, useContext, useEffect, useState } from "react";
import api, { errMsg } from "../api";
import { imgUrl } from "../utils";

const DEFAULT_SETTINGS = { businessName: "KA Mart", logoUrl: "", faviconUrl: "" };
const BusinessSettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  error: "",
  updateSettings: () => {},
});

export function BusinessSettingsProvider({ token, children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    const request = token ? api.get("/settings") : api.get("/auth/branding");
    request
      .then((r) => {
        if (active) setSettings({ ...DEFAULT_SETTINGS, ...r.data });
      })
      .catch((e) => {
        if (active) setError(errMsg(e));
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    document.title = settings.businessName || DEFAULT_SETTINGS.businessName;
    const icon = document.querySelector('link[rel="icon"]');
    if (icon)
      icon.href = settings.faviconUrl
        ? imgUrl(settings.faviconUrl)
        : "/1F999A8F-B861-4C1C-AC87-952327E9D94D.jpg";
  }, [settings]);

  const updateSettings = (next) => {
    setSettings((current) => ({ ...current, ...next }));
    setError("");
  };

  return (
    <BusinessSettingsContext.Provider
      value={{ settings, error, updateSettings }}
    >
      {children}
    </BusinessSettingsContext.Provider>
  );
}

export const useBusinessSettings = () => useContext(BusinessSettingsContext);
