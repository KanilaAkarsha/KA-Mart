import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../api";
import { rs, ymd } from "../utils";
import BrandLogo from "../components/BrandLogo";
import { SkeletonPanel } from "../components/LoadingSkeleton";
import { useBusinessSettings } from "../components/BusinessSettings";
export default function Invoice() {
  const { id } = useParams();
  const { settings } = useBusinessSettings();
  const [s, setS] = useState(null);
  useEffect(() => {
    api.get(`/sales/${id}`).then((r) => setS(r.data));
  }, [id]);
  if (!s)
    return (
      <div className="document-card max-w-2xl mx-auto bg-white p-8 my-4 border">
        <SkeletonPanel rows={8} />
      </div>
    );
  return (
    <div className="document-card max-w-2xl mx-auto bg-white p-8 my-4 border">
      <div className="no-print flex gap-2 mb-4">
        <button className="btn" onClick={() => window.print()}>
          Print bill / Save as PDF
        </button>
      </div>
      <div className="flex justify-between">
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
            {settings.phone}{" "}
            {settings.whatsapp && `· WhatsApp ${settings.whatsapp}`}
          </div>
        </div>
        <div className="text-right">
          <div className="font-bold">INVOICE {s.invoice}</div>
          <div className="text-sm">{ymd(s.date)}</div>
          {s.status === "cancelled" && (
            <div className="text-red-600 font-bold">CANCELLED</div>
          )}
        </div>
      </div>
      <div className="my-4 text-sm">
        Bill to: <b>{s.customerName || "Customer"}</b> {s.customerPhone}
      </div>
      <table className="w-full">
        <thead>
          <tr>
            {["Item", "Qty", "Unit price", "Amount"].map((h) => (
              <th key={h} className="th">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td className="td">{l.product?.name}</td>
              <td className="td">{l.qty}</td>
              <td className="td">{rs(l.unitPrice)}</td>
              <td className="td">{rs(l.qty * l.unitPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="text-sm text-right mt-3 space-y-1">
        <div>Subtotal {rs(s.subtotal)}</div>
        {!!s.discount && <div>Discount −{rs(s.discount)}</div>}
        {!!s.charges && <div>Delivery / charges {rs(s.charges)}</div>}
        <div className="font-bold">Total {rs(s.total)}</div>
        <div>Paid {rs(s.paid)}</div>
        <div className="font-bold">Balance due {rs(s.total - s.paid)}</div>
      </div>
    </div>
  );
}
