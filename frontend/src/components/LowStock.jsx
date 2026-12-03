import { AlertTriangle } from "lucide-react";

export default function LowStock({ products, emptyMessage }) {
  return (
    <section className="card">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-600">
            <AlertTriangle size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-navy">Low stock</h2>
            <p className="text-[11px] text-slate-400">Products to replenish</p>
          </div>
        </div>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
          {products.length} {products.length === 1 ? "item" : "items"}
        </span>
      </div>
      {!products.length ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {emptyMessage || "No low-stock products."}
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const critical = product.qty <= 2;
            return (
              <div
                key={product._id}
                className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <span
                  className="truncate text-xs font-medium text-slate-700"
                  title={product.name}
                >
                  {product.name}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                    critical
                      ? "bg-red-50 text-red-600"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {product.qty} left
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
