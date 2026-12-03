import { rs } from "../utils";

const labels = {
  sale: "Sale",
  purchase: "Purchase",
  return: "Return",
};

export default function RecentTransactions({ transactions = [] }) {
  return (
    <section className="card">
      <h2 className="font-semibold text-navy mb-3">Recent transactions</h2>
      {!transactions.length ? (
        <p className="text-sm text-slate-500">No recent product transactions.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {transactions.map((transaction, index) => (
            <article
              key={`${transaction.type}-${transaction.reference}-${index}`}
              className="py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div>
                  <span className="font-medium text-sm">
                    {labels[transaction.type] || "Transaction"}
                  </span>
                  {transaction.reference && (
                    <span className="ml-2 text-sm text-slate-500">
                      {transaction.reference}
                    </span>
                  )}
                  <time
                    className="block text-xs text-slate-400"
                    dateTime={transaction.date}
                  >
                    {new Date(transaction.date).toLocaleString("en-LK", {
                      timeZone: "Asia/Colombo",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </div>
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    transaction.amountChange < 0
                      ? "text-red-600"
                      : "text-green-700"
                  }`}
                >
                  {transaction.amountChange < 0 ? "−" : "+"}
                  {rs(Math.abs(transaction.amountChange))}
                </span>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                {transaction.products.map((product, productIndex) => (
                  <li key={`${product.name}-${productIndex}`}>
                    {product.name} ·{" "}
                    {transaction.type === "return" &&
                    product.stockChange === 0
                      ? `${product.qty} returned, not restocked`
                      : `${product.stockChange > 0 ? "+" : "−"}${Math.abs(
                          product.stockChange,
                        )} in stock`}
                  </li>
                ))}
              </ul>
              {transaction.accountChanges && (
                <div className="mt-2 text-xs text-slate-600">
                  <span className="font-medium">Account balance change: </span>
                  {transaction.accountChanges.length ? (
                    transaction.accountChanges.map((change, changeIndex) => (
                      <span key={`${change.account}-${changeIndex}`}>
                        {changeIndex > 0 && " · "}
                        {change.account}{" "}
                        <span
                          className={
                            change.amount < 0
                              ? "text-red-600"
                              : "text-green-700"
                          }
                        >
                          {change.amount < 0 ? "−" : "+"}
                          {rs(Math.abs(change.amount))}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">
                      No account movement recorded
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-slate-400">
        Positive values show sales; purchases and returns are negative
        transaction values, not necessarily cash received. Stock changes show
        units added to or removed from inventory.
      </p>
    </section>
  );
}
