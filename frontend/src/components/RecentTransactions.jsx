import { useEffect, useRef, useState } from "react";
import api, { errMsg } from "../api";
import { rs } from "../utils";

const labels = {
  sale: "Sale",
  purchase: "Purchase",
  return: "Return",
  account: "Account update",
};

const removeLinkedAccountDuplicates = (transactions) => {
  const documentReferences = new Set(
    transactions
      .filter((transaction) => transaction.type !== "account")
      .map((transaction) => transaction.reference?.trim().toUpperCase())
      .filter(Boolean),
  );
  return transactions.filter(
    (transaction) =>
      transaction.type !== "account" ||
      !documentReferences.has(transaction.reference?.trim().toUpperCase()),
  );
};

const DEFAULT_SORT = "date"; // the dashboard sends its list in this order

export default function RecentTransactions({
  transactions: initialTransactions = [],
  hasMore: initiallyHasMore = false,
}) {
  const [transactions, setTransactions] = useState(initialTransactions);
  const [hasMore, setHasMore] = useState(initiallyHasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState(DEFAULT_SORT);
  const pageOffset = useRef(initialTransactions.length);
  const requestId = useRef(0);

  // Fetch the first page in the given order; responses from superseded
  // requests are ignored so the list always matches the selected option.
  const loadFirstPage = async (sort) => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/reports/transactions", {
        params: { offset: 0, sort },
      });
      if (id !== requestId.current) return;
      pageOffset.current = Math.min(5, data.transactions.length);
      setTransactions(
        removeLinkedAccountDuplicates(data.transactions).slice(0, 5),
      );
      setHasMore(data.hasMore || data.transactions.length > 5);
    } catch (e) {
      if (id !== requestId.current) return;
      setTransactions((current) =>
        removeLinkedAccountDuplicates(current).slice(0, 5),
      );
      setError(errMsg(e));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  // New dashboard data arrives in the default order; keep a different
  // selected order instead of silently showing the list in the wrong one.
  useEffect(() => {
    if (sortBy !== DEFAULT_SORT) {
      loadFirstPage(sortBy);
      return;
    }
    requestId.current++;
    setTransactions(removeLinkedAccountDuplicates(initialTransactions));
    setHasMore(initiallyHasMore);
    pageOffset.current = initialTransactions.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTransactions, initiallyHasMore]);

  const loadMore = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/reports/transactions", {
        params: { offset: pageOffset.current, sort: sortBy },
      });
      if (id !== requestId.current) return;
      pageOffset.current += data.transactions.length;
      setTransactions((current) =>
        removeLinkedAccountDuplicates([...current, ...data.transactions]),
      );
      setHasMore(data.hasMore);
    } catch (e) {
      if (id === requestId.current) setError(errMsg(e));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const showLess = () => loadFirstPage(sortBy);

  const changeSort = (value) => {
    setSortBy(value);
    loadFirstPage(value);
  };

  return (
    <section className="card recent-transactions-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-navy">Recent transactions</h2>
          <p className="mt-1 text-xs text-slate-500">
            Latest sales, purchases and account activity
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500">
          Order by
          <select
            className="input w-auto py-1 text-xs"
            value={sortBy}
            onChange={(event) => changeSort(event.target.value)}
            disabled={loading}
            aria-label="Order transactions by"
          >
            <option value="date">Transaction date</option>
            <option value="account">Latest account update</option>
          </select>
        </label>
      </div>
      {!transactions.length ? (
        <p className="text-sm text-slate-500">No recent transactions.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {transactions.map((transaction, index) => (
            <article
              key={transaction.id || `${transaction.type}-${transaction.reference}-${index}`}
              className="transaction-row py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <div>
                  <span className="font-medium text-sm">
                    {transaction.label ||
                      labels[transaction.type] ||
                      "Transaction"}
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
                      ...(!transaction.dateOnly && { timeStyle: "short" }),
                    })}
                  </time>
                </div>
                <span
                  title="Document value; account movements below show the money actually received or paid."
                  className={`text-right text-sm font-semibold tabular-nums ${
                    transaction.amountChange < 0
                      ? "text-red-600"
                      : "text-green-700"
                  }`}
                >
                  <span className="block text-[10px] font-medium text-slate-400">
                    Document value
                  </span>
                  {transaction.amountChange < 0 ? "−" : "+"}
                  {rs(Math.abs(transaction.amountChange))}
                </span>
              </div>
              {!!transaction.products?.length && (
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
              )}
              {transaction.accountChanges && (
                <div className="actual-movement mt-2 text-xs text-slate-600">
                  <span className="actual-movement-label">
                    Cash / account movement
                  </span>
                  {transaction.accountChanges.length ? (
                    <div className="mt-1 flex flex-wrap gap-2">
                      {transaction.accountChanges.map((change, changeIndex) => (
                        <span
                          className="movement-chip"
                          key={`${change.account}-${changeIndex}`}
                        >
                          <span>{change.account}</span>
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
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 text-slate-400">
                      No money moved through an account
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
      {(transactions.length > 5 || hasMore) && (
        <button
          type="button"
          className="btn-ghost mt-3 w-full justify-center text-xs"
          onClick={transactions.length > 5 ? showLess : loadMore}
          disabled={loading}
        >
          {loading
            ? "Updating transactions…"
            : transactions.length > 5
              ? "See less"
              : "See more transactions"}
        </button>
      )}
      <p className="mt-3 text-xs text-slate-400">
        Document values show the sale, purchase or refund total. Account
        movements show money actually received or paid. Stock changes show units
        added to or removed from inventory.
      </p>
    </section>
  );
}
