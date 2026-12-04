import { useBusinessSettings } from "./BusinessSettings";
import { imgUrl } from "../utils";

export default function BrandLogo({
  className = "",
}) {
  const { settings } = useBusinessSettings();
  const defaultLogo = "/ka-mart-logo.jpg";
  return (
    <img
      src={settings.logoUrl ? imgUrl(settings.logoUrl) : defaultLogo}
      onError={(event) => {
        if (event.currentTarget.src.endsWith(defaultLogo)) return;
        event.currentTarget.onerror = null;
        event.currentTarget.src = defaultLogo;
      }}
      alt={`${settings.businessName || "Business"} logo`}
      className={`object-contain ${className}`}
    />
  );
}
