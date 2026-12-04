import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import api, { errMsg } from "../api";
import { rs, presets } from "../utils";
import LowStock from "../components/LowStock";
import RecentTransactions from "../components/RecentTransactions";
import { DashboardChartsSkeleton, DashboardSkeleton } from "../components/LoadingSkeleton";
import { useBusinessSettings } from "../components/BusinessSettings";

const Card = ({ t, v, hint, tone = "green" }) => (
  <div className={`card metric-card metric-${tone} flex flex-col justify-between`}>
    <div className="metric-label">{t}</div>
    <div className="metric-value">{v}</div>
    {hint && <div className="metric-hint">{hint}</div>}
  </div>
);

const DashboardCharts = lazy(() => import("../components/DashboardCharts"));

export default function Dashboard() {
  const { settings } = useBusinessSettings();
  const P = useMemo(() => presets(), []);
  const [range, setRange] = useState(P["This year"]);
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setD(null);
    setErr("");
    api
      .get(`/reports/dashboard?from=${range[0]}&to=${range[1]}`, {
        signal: controller.signal,
      })
      .then((r) => setD(r.data))
      .catch((e) => {
        if (!controller.signal.aborted) setErr(errMsg(e));
      });
    return () => controller.abort();
  }, [range]);
  const chartSeries = useMemo(
    () =>
      (d?.series || []).map((s) => ({
        ...s,
        sales: s.sales / 100,
        expenses: s.expenses / 100,
        profit: (s.sales - s.expenses) / 100,
      })),
    [d?.series],
  );
  const position = useMemo(() => {
    if (!d) return null;
    const assets =
      d.cashBalance +
      d.bankBalance +
      d.inventoryValue +
      d.customerOutstanding +
      (d.loanReceivables || 0);
    const liabilities = d.supplierOutstanding + (d.loanPayables || 0);
    return { assets, liabilities, net: assets - liabilities };
  }, [d]);
  return (
    <div className="space-y-5 dashboard-page">
      <section className="dashboard-hero">
        <div className="dashboard-heading">
          <span className="dashboard-kicker">
            {settings.businessName || "KA Mart"} · BUSINESS OVERVIEW
          </span>
          <h1 className="text-2xl font-bold text-navy">Dashboard</h1>
          <p>Sales, cash position and account activity at a glance.</p>
        </div>
        <div className="dashboard-filters">
          <div className="dashboard-presets">
            {Object.entries(P).map(([k, v]) => (
              <button
                key={k}
                className={range === v ? "dashboard-preset active" : "dashboard-preset"}
                onClick={() => setRange(v)}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="dashboard-dates">
            <input
              type="date"
              className="input w-auto"
              aria-label="From date"
              value={range[0]}
              onChange={(e) => setRange([e.target.value, range[1]])}
            />
            <span>to</span>
            <input
              type="date"
              className="input w-auto"
              aria-label="To date"
              value={range[1]}
              onChange={(e) => setRange([range[0], e.target.value])}
            />
          </div>
        </div>
      </section>
      {err && <div className="text-red-600 text-sm">{err}</div>}
      {!d ? (
        !err && <DashboardSkeleton />
      ) : (
        <>
          <section className="metric-section">
            <header className="metric-section-heading">
              <div>
                <span>PERIOD SUMMARY</span>
                <h2>Financial performance</h2>
              </div>
              <p>Sales, costs and profit for the selected dates</p>
            </header>
            <div className="metric-grid metric-grid-performance">
              <Card t="Revenue · net sales" v={rs(d.revenue)} hint="Billed sales after returns" tone="blue" />
              <Card t="Cost of goods sold" v={rs(d.cogs)} hint="Cost of products sold" tone="slate" />
              <Card t="Gross profit" v={rs(d.grossProfit)} hint="Revenue less product cost" tone="green" />
              <Card t="Operating expenses" v={rs(d.opex)} hint="Operating costs" tone="amber" />
              <Card t="Net profit" v={rs(d.netProfit)} hint="After operating expenses" tone="navy" />
            </div>
          </section>

          <section className="metric-section">
            <header className="metric-section-heading">
              <div>
                <span>AVAILABLE FUNDS & CREDIT</span>
                <h2>Cash and balances</h2>
              </div>
              <p>Money held and balances due to or from the business</p>
            </header>
            <div className="metric-grid metric-grid-balances">
              <Card t="Cash in hand" v={rs(d.cashBalance)} tone="green" />
              <Card t="Bank & other accounts" v={rs(d.bankBalance)} tone="blue" />
              <Card t="Owed by customers" v={rs(d.customerOutstanding)} hint="Receivables" tone="teal" />
              <Card t="Owed to suppliers" v={rs(d.supplierOutstanding)} hint="Payables" tone="amber" />
            </div>
          </section>

          <section className="metric-section">
            <header className="metric-section-heading">
              <div>
                <span>STOCK & TODAY</span>
                <h2>Operations at a glance</h2>
              </div>
              <p>Inventory value is recorded at cost, not profit</p>
            </header>
            <div className="metric-grid metric-grid-operations">
              <Card t="Inventory value" v={rs(d.inventoryValue)} hint="At recorded cost" tone="teal" />
              <Card t="Products · low stock" v={`${d.totalProducts} · ${d.lowStock.length}`} hint="Total products / items to restock" tone="amber" />
              <Card t="Sales today" v={rs(d.salesToday)} tone="green" />
              <Card t="Purchases today" v={rs(d.purchasesToday)} tone="blue" />
            </div>
          </section>
          <Suspense fallback={<DashboardChartsSkeleton />}>
            <DashboardCharts series={chartSeries} bestSellers={d.bestSellers} />
          </Suspense>
          {!!d.lowStock.length && <LowStock products={d.lowStock} />}
          <RecentTransactions
            transactions={d.recentTransactions}
            hasMore={d.recentTransactionsHasMore}
          />
          <section className="business-position">
            <header className="position-hero">
              <div>
                <span className="position-eyebrow">FINANCIAL SNAPSHOT</span>
                <h2>Business position today</h2>
                <p>What the business owns and is owed, less what it owes.</p>
              </div>
              <div className="position-net">
                <span>Net position</span>
                <strong>{rs(position.net)}</strong>
                <small>Assets − liabilities</small>
              </div>
            </header>

            <div className="position-summary-grid">
              <div className="position-summary-card assets-summary">
                <span>Total assets</span>
                <strong>{rs(position.assets)}</strong>
                <small>Across accounts, stock and receivables</small>
              </div>
              <div className="position-summary-card liabilities-summary">
                <span>Total liabilities</span>
                <strong>{rs(position.liabilities)}</strong>
                <small>Supplier balances and borrowed loans</small>
              </div>
            </div>

            <div className="position-detail-grid">
              <div className="position-detail-panel">
                <div className="position-panel-heading">
                  <span className="position-icon asset-icon">＋</span>
                  <div>
                    <h3>Assets</h3>
                    <p>Resources available to the business</p>
                  </div>
                  <strong>{rs(position.assets)}</strong>
                </div>
                <div className="position-lines">
                  <div className="position-line position-line-total">
                    <span>Cash in hand</span><strong>{rs(d.cashBalance)}</strong>
                  </div>
                  {d.accountBalances?.filter((account) => account.type === "cash").map((account) => (
                    <div className="position-line position-line-sub" key={account.name}>
                      <span>{account.name}</span><span>{rs(account.balance)}</span>
                    </div>
                  ))}
                  <div className="position-line position-line-total">
                    <span>Bank & other accounts</span><strong>{rs(d.bankBalance)}</strong>
                  </div>
                  {d.accountBalances?.filter((account) => account.type !== "cash").map((account) => (
                    <div className="position-line position-line-sub" key={account.name}>
                      <span>{account.name}</span><span>{rs(account.balance)}</span>
                    </div>
                  ))}
                  <div className="position-line position-line-total">
                    <span>Inventory at cost</span><strong>{rs(d.inventoryValue)}</strong>
                  </div>
                  <div className="position-line position-line-sub">
                    <span>{d.inventoryUnits || 0} units across {d.totalProducts} products</span>
                    <span>Stock on hand</span>
                  </div>
                  <div className="position-line position-line-total">
                    <span>Customer receivables</span><strong>{rs(d.customerOutstanding)}</strong>
                  </div>
                  <div className="position-line position-line-total">
                    <span>Loans given · outstanding</span><strong>{rs(d.loanReceivables || 0)}</strong>
                  </div>
                </div>
              </div>

              <div className="position-detail-panel liabilities-panel">
                <div className="position-panel-heading">
                  <span className="position-icon liability-icon">−</span>
                  <div>
                    <h3>Liabilities</h3>
                    <p>Balances the business needs to repay</p>
                  </div>
                  <strong>{rs(position.liabilities)}</strong>
                </div>
                <div className="position-lines">
                  <div className="position-line position-line-total">
                    <span>Supplier payables</span><strong>{rs(d.supplierOutstanding)}</strong>
                  </div>
                  <div className="position-line position-line-sub">
                    <span>Outstanding supplier bills</span><span>To be paid</span>
                  </div>
                  <div className="position-line position-line-total">
                    <span>Loans borrowed · outstanding</span><strong>{rs(d.loanPayables || 0)}</strong>
                  </div>
                  <div className="position-note">
                    <span>Position is a balance snapshot, not profit.</span>
                    <span>Inventory is valued at recorded cost.</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
