import { useBusinessSettings } from "./BusinessSettings";
import { imgUrl } from "../utils";

export default function BrandLogo({
  className = "",
}) {
  const { settings } = useBusinessSettings();
  return (
    <img
      src={settings.logoUrl ? imgUrl(settings.logoUrl) : "/ka-mart-logo.jpg"}
      alt={`${settings.businessName || "Business"} logo`}
      className={`object-contain ${className}`}
    />
  );
}
