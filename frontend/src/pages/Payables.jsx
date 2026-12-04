import { useEffect, useState } from "react";
import { Scale } from "lucide-react";
import api from "../api";
import { rs, ymd } from "../utils";
import PageHeading from "../components/PageHeading";
import { SkeletonRows } from "../components/LoadingSkeleton";
export default function Payables() {
  const [tab, setTab] = useState("payables");
  const [rows, setRows] = useState([]);
  const [only, setOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/reports/${tab}`)
      .then((r) => active && setRows(r.data))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [tab]);
  const list = only ? rows.filter((x) => x.overdue) : rows;
  const total = list.reduce((a, x) => a + x.outstanding, 0);
  const pay = tab === "payables";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PageHeading title="Payables & Receivables" subtitle="See supplier bills due and customer balances outstanding." icon={Scale} className="mr-auto" />
        <button
          className={pay ? "btn" : "btn-ghost"}
          onClick={() => setTab("payables")}
        >
          I owe suppliers
        </button>
        <button
          className={!pay ? "btn" : "btn-ghost"}
          onClick={() => setTab("receivables")}
        >
          Customers owe me
        </button>
        {pay && (
          <label className="text-sm flex gap-1">
            <input
              type="checkbox"
              checked={only}
              onChange={(e) => setOnly(e.target.checked)}
            />
            Overdue only
          </label>
        )}
      </div>
      <div className="card font-semibold">Total outstanding: {rs(total)}</div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead>
            <tr>
              {[
                "No.",
                "Date",
                pay ? "Supplier" : "Customer",
                "Total",
                "Paid",
                "Outstanding",
                pay ? "Due" : "",
              ].map((h) => (
                <th
                  key={h}
                  className={`th ${["Total", "Paid", "Outstanding"].includes(h) ? "num" : ""}`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows columns={7} rows={5} />
            ) : !list.length ? (
              <tr>
                <td className="td text-slate-500" colSpan={7}>
                  Nothing outstanding.
                </td>
              </tr>
            ) : null}
            {!loading && list.map((x) => (
              <tr key={x._id}>
                <td className="td">{x.number || x.invoice}</td>
                <td className="td">{ymd(x.date)}</td>
                <td className="td">
                  {pay
                    ? x.supplier?.name
                    : x.customer?.name || x.customerName || "—"}
                </td>
                <td className="td num">{rs(x.total)}</td>
                <td className="td num">{rs(x.paid)}</td>
                <td className="td num font-semibold">{rs(x.outstanding)}</td>
                <td
                  className={`td ${x.overdue ? "text-red-600 font-semibold" : ""}`}
                >
                  {pay && x.dueDate
                    ? ymd(x.dueDate) + (x.overdue ? " (overdue)" : "")
                    : ""}
                </td>
              </tr>
            ))}
          </tbody>
          {list.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 font-semibold text-navy">
                <td className="td border-t-2 border-slate-300" colSpan={3}>
                  Total ({list.length})
                </td>
                <td className="td num border-t-2 border-slate-300">
                  {rs(list.reduce((a, x) => a + x.total, 0))}
                </td>
                <td className="td num border-t-2 border-slate-300">
                  {rs(list.reduce((a, x) => a + x.paid, 0))}
                </td>
                <td className="td num border-t-2 border-slate-300">
                  {rs(total)}
                </td>
                <td className="td border-t-2 border-slate-300" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="text-xs text-slate-500">
        Record payments from the Sales and Purchases pages; partial payments
        keep the balance here until it reaches zero.
      </p>
    </div>
  );
}
