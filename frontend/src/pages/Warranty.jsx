import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api";
import { rs, ymd } from "../utils";
import BrandLogo from "../components/BrandLogo";
import { SkeletonPanel } from "../components/LoadingSkeleton";
import { useBusinessSettings } from "../components/BusinessSettings";

const expiry = (date, months) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

export default function Warranty() {
  const { id } = useParams();
  const { settings } = useBusinessSettings();
  const [sale, setSale] = useState(null);

  useEffect(() => {
    api.get(`/sales/${id}`).then((r) => setSale(r.data));
  }, [id]);

  const items = useMemo(
    () =>
      sale?.lines.map((line) => ({
        ...line,
        months: Number(line.product?.warrantyMonths || 0),
      })) || [],
    [sale],
  );

  if (!sale)
    return (
      <div className="document-card max-w-2xl mx-auto bg-white p-8 my-4 border">
        <SkeletonPanel rows={6} />
      </div>
    );
  return (
    <div className="document-card max-w-2xl mx-auto bg-white p-8 my-4 border">
      <div className="no-print flex gap-2 mb-4">
        <button className="btn" onClick={() => window.print()}>
          Print warranty / Save as PDF
        </button>
      </div>
      <div className="flex justify-between gap-4">
        <div>
          <BrandLogo className="w-56 h-auto" />
          {(settings.logoUrl || settings.businessName !== "KA Mart") &&
            settings.businessName && (
              <div className="text-sm font-semibold text-navy">
                {settings.businessName}
              </div>
            )}
          <div className="text-sm">
            {settings.address}
            <br />
            {settings.phone}
          </div>
        </div>
        <div className="text-right">
          <div className="font-bold">WARRANTY CERTIFICATE</div>
          <div className="text-sm">Invoice {sale.invoice}</div>
          <div className="text-sm">{ymd(sale.date)}</div>
        </div>
      </div>
      <div className="my-5 text-sm">
        Customer: <b>{sale.customerName || "Customer"}</b>
        {sale.customerPhone && ` · ${sale.customerPhone}`}
      </div>
      <table className="w-full">
        <thead>
          <tr>
            {["Product", "SKU", "Qty", "Warranty", "Valid until"].map((h) => (
              <th key={h} className="th">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((line, i) => {
            const end = line.months ? expiry(sale.date, line.months) : null;
            return (
              <tr key={i}>
                <td className="td">
                  {line.product?.name || "Product"}
                  {line.product?.brand && (
                    <div className="text-xs text-slate-500">
                      {line.product.brand}
                    </div>
                  )}
                </td>
                <td className="td">{line.product?.sku || "—"}</td>
                <td className="td">{line.qty}</td>
                <td className="td">
                  {line.months ? `${line.months} month${line.months === 1 ? "" : "s"}` : "Not specified"}
                </td>
                <td className="td">{end ? ymd(end) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-6 border-t pt-4 text-sm space-y-2">
        <div className="font-semibold">Warranty terms</div>
        <p>
          Warranty applies only to products with a stated warranty period
          above and begins on the invoice date. Keep this certificate and the
          original bill for any claim.
        </p>
        <p>
          Warranty excludes physical damage, liquid damage, misuse, normal
          wear, and unauthorised repair. Assessment is required before repair
          or replacement.
        </p>
        <div className="text-right pt-6">Total paid: {rs(sale.paid)}</div>
      </div>
    </div>
  );
}
