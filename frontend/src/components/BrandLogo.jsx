import { useBusinessSettings } from "./BusinessSettings";
import { imgUrl } from "../utils";

export default function BrandLogo({ className = "" }) {
  const { settings } = useBusinessSettings();
  if (!settings.logoUrl)
    return (
      <div className={`brand-wordmark ${className}`} aria-label="Business Management">
        <span className="brand-wordmark-mark" aria-hidden="true">
          {(settings.businessName || "B").trim().slice(0, 1).toUpperCase()}
        </span>
        <span className="brand-wordmark-copy">
          <strong>{settings.businessName || "Business"}</strong>
          <span>Business Management</span>
        </span>
      </div>
    );
  return (
    <img
      src={imgUrl(settings.logoUrl)}
      alt={`${settings.businessName || "Business"} logo`}
      className={`object-contain ${className}`}
    />
  );
}
