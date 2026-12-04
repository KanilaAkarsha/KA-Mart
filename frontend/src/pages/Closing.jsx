import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import api, { errMsg } from "../api";
import { rs, toMinor, ymd } from "../utils";
import PageHeading from "../components/PageHeading";
import { useToast } from "../components/DataPage";
import { SkeletonPanel } from "../components/LoadingSkeleton";
const L = [
  ["opening", "Opening cash balance", 1],
  ["cashSales", "+ Cash sales received"],
  ["customerPayments", "+ Customer payments received"],
  ["otherIncome", "+ Other cash income"],
  ["supplierPayments", "− Supplier payments"],
  ["expenses", "− Operating expenses paid"],
  ["refunds", "− Refunds paid"],
  ["otherOutflows", "− Other cash outflows"],
  ["expected", "= Expected closing cash", 1],
];
export default function Closing() {
  const [date, setDate] = useState(ymd(new Date()));
  const [d, setD] = useState(null);
  const [actual, setActual] = useState("");
  const [why, setWhy] = useState("");
  const [toast, show] = useToast();
  const load = () =>
    api
      .get(`/reports/closing/${date}`)
      .then((r) => {
        setD(r.data);
        setActual(r.data.actual != null ? r.data.actual / 100 : "");
        setWhy(r.data.explanation || "");
      })
      .catch((e) => show(errMsg(e), true));
  useEffect(() => {
    load();
  }, [date]);
  const save = async () => {
    try {
      await api.post(`/reports/closing/${date}`, {
        actual: toMinor(actual),
        explanation: why,
      });
      show("Closing saved");
      load();
    } catch (e) {
      show(errMsg(e), true);
    }
  };
  const diff = d && actual !== "" ? toMinor(actual) - d.expected : null;
  return (
    <div className="max-w-xl space-y-4">
      {toast}
      <div className="flex items-center justify-between">
        <PageHeading title="Daily Closing" subtitle="Compare counted cash with expected account balances." icon={ClipboardCheck} />
        <input
          type="date"
          className="input w-auto"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="card">
        {d
          ? L.map(([k, l, b]) => (
              <div
                key={k}
                className={`flex justify-between py-1.5 border-b border-slate-100 text-sm ${b ? "font-bold" : ""}`}
              >
                <span>{l}</span>
                <span>{rs(d[k])}</span>
              </div>
            ))
          : <SkeletonPanel rows={7} />}
        <div className="mt-3 space-y-2">
          <input
            className="input"
            type="number"
            step="0.01"
            placeholder="Actual cash counted (Rs.)"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
          />
          {diff != null && (
            <div
              className={`text-sm font-semibold ${diff ? "text-red-600" : "text-brand"}`}
            >
              Difference: {rs(diff)}
            </div>
          )}
          <textarea
            className="input"
            placeholder="Explanation for any difference"
            value={why}
            onChange={(e) => setWhy(e.target.value)}
          />
          <button className="btn" disabled={actual === ""} onClick={save}>
            Save closing
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Covers cash accounts only; bank and mobile accounts stay separate.
      </p>
    </div>
  );
}
