import { useEffect, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import api, { errMsg } from "../api";
import { rs } from "../utils";
import LowStock from "../components/LowStock";
import RecentTransactions from "../components/RecentTransactions";
import PageHeading from "../components/PageHeading";
import { DashboardSkeleton } from "../components/LoadingSkeleton";

export default function StaffDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api
      .get("/reports/dashboard")
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)));
  }, []);
  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!data) return <DashboardSkeleton />;
  return (
    <div className="space-y-4">
      <PageHeading title="Sales Dashboard" subtitle="Sales activity and stock alerts for your store." icon={LayoutDashboard} />
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="card">
          <div className="text-xs text-slate-500">Sales today</div>
          <div className="text-xl font-bold text-navy">
            {rs(data.salesToday)}
          </div>
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">Sales in period</div>
          <div className="text-xl font-bold text-navy">{rs(data.revenue)}</div>
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">Net profit</div>
          <div className="text-xl font-bold text-navy">
            {rs(data.netProfit)}
          </div>
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">Products</div>
          <div className="text-xl font-bold text-navy">
            {data.totalProducts}
          </div>
        </div>
      </div>
      <LowStock products={data.lowStock} />
      <RecentTransactions
        transactions={data.recentTransactions}
        hasMore={data.recentTransactionsHasMore}
      />
    </div>
  );
}
