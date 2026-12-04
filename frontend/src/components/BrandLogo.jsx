import { useBusinessSettings } from "./BusinessSettings";
import { imgUrl } from "../utils";

export default function BrandLogo({
  className = "",
  fallbackTitle,
}) {
  const { settings } = useBusinessSettings();
  if (!settings.logoUrl) {
    const title = fallbackTitle || settings.businessName || "Business";
    return (
      <div className={`brand-wordmark ${className}`} aria-label={title}>
        <span className="brand-wordmark-mark" aria-hidden="true">
          {fallbackTitle
            ? "BM"
            : (settings.businessName || "B").trim().slice(0, 1).toUpperCase()}
        </span>
        <span className="brand-wordmark-copy">
          <strong>{title}</strong>
          {!fallbackTitle && <span>Business Management</span>}
        </span>
      </div>
    );
  }
  return (
    <img
      src={imgUrl(settings.logoUrl)}
      alt={`${settings.businessName || "Business"} logo`}
      className={`object-contain ${className}`}
    />
  );
}
