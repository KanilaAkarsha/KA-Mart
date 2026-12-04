import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { rs } from "../utils";

const compactMoney = (value) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `Rs ${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `Rs ${(value / 1_000).toFixed(0)}k`;
  return `Rs ${Math.round(value)}`;
};

const chartDate = (value) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString("en-LK", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function MoneyTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{chartDate(label)}</div>
      {payload.map((item) => (
        <div className="chart-tooltip-row" key={item.dataKey}>
          <span>
            <i style={{ background: item.color }} />
            {item.name || item.dataKey}
          </span>
          <strong>{rs(item.value * 100)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function DashboardCharts({ series, bestSellers }) {
  return (
    <section className="dashboard-charts-grid">
      <article className="dashboard-chart-card">
        <header className="chart-card-heading">
          <span className="chart-icon sales-chart-icon">↗</span>
          <div>
            <h2>Sales & expenses</h2>
            <p>Daily totals for the selected period</p>
          </div>
          <span className="chart-period">{series.length} days</span>
        </header>
        <div className="chart-canvas">
          {series.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 10, right: 8, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#20a464" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#20a464" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#eaf0ed" strokeDasharray="4 6" />
                <XAxis
                  dataKey="date"
                  tickFormatter={chartDate}
                  tick={{ fill: "#8997a6", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={compactMoney}
                  tick={{ fill: "#8997a6", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={66}
                />
                <Tooltip content={<MoneyTooltip />} cursor={{ stroke: "#c8d8d0", strokeDasharray: "4 4" }} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="circle"
                  iconSize={7}
                  wrapperStyle={{ fontSize: 10, color: "#738197", paddingBottom: 8 }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke="#16945a"
                  strokeWidth={2.5}
                  fill="url(#salesFill)"
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
                <Line
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#e27a5b"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
                <Line
                  type="monotone"
                  dataKey="profit"
                  name="Sales − expenses"
                  stroke="#31577a"
                  strokeWidth={1.8}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No sales or expenses in this period.</div>
          )}
        </div>
      </article>

      <article className="dashboard-chart-card">
        <header className="chart-card-heading">
          <span className="chart-icon products-chart-icon">#</span>
          <div>
            <h2>Best-selling products</h2>
            <p>Top products by units sold</p>
          </div>
          <span className="chart-period">{bestSellers.length} products</span>
        </header>
        <div className="chart-canvas product-chart-canvas">
          {bestSellers.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={bestSellers}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 2 }}
                barCategoryGap="28%"
              >
                <CartesianGrid horizontal={false} stroke="#eaf0ed" strokeDasharray="4 6" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: "#8997a6", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={112}
                  tick={{ fill: "#52657a", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <Tooltip
                  cursor={{ fill: "#f2f8f4" }}
                  formatter={(value) => [`${value} units`, "Sold"]}
                  contentStyle={{ border: "1px solid #e3ebe6", borderRadius: 10, boxShadow: "0 8px 24px #17355014", fontSize: 12 }}
                />
                <Bar dataKey="qty" name="Units sold" fill="#209b60" radius={[0, 7, 7, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No product sales in this period.</div>
          )}
        </div>
      </article>
    </section>
  );
}
