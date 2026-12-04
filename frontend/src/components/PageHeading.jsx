import { LayoutDashboard } from "lucide-react";

export default function PageHeading({
  title,
  subtitle,
  icon: Icon = LayoutDashboard,
  className = "",
}) {
  return (
    <div className={`page-heading ${className}`}>
      <span className="page-heading-icon" aria-hidden="true">
        <Icon size={18} strokeWidth={2} />
      </span>
      <div className="page-heading-copy">
        <span className="page-heading-eyebrow">KA MART WORKSPACE</span>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </div>
  );
}
