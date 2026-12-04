import { createContext, useContext, useEffect, useState } from "react";
import api, { errMsg } from "../api";

const DEFAULT_SETTINGS = { businessName: "KA Mart", logoUrl: "" };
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
