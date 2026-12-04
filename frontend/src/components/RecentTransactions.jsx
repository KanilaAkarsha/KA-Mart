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

export default function RecentTransactions({
  transactions: initialTransactions = [],
  hasMore: initiallyHasMore = false,
}) {
  const [transactions, setTransactions] = useState(initialTransactions);
  const [hasMore, setHasMore] = useState(initiallyHasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState("date");
  const pageOffset = useRef(initialTransactions.length);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get("/reports/transactions", {
        params: { offset: 0, sort: "date" },
      })
      .then(({ data }) => {
        if (!active) return;
        pageOffset.current = Math.min(5, data.transactions.length);
        setTransactions(
          removeLinkedAccountDuplicates(data.transactions).slice(0, 5),
        );
        setHasMore(data.hasMore || data.transactions.length > 5);
      })
      .catch((e) => {
        if (active) {
          setTransactions(removeLinkedAccountDuplicates(initialTransactions));
          setHasMore(initiallyHasMore);
          setError(errMsg(e));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadMore = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/reports/transactions", {
        params: { offset: pageOffset.current, sort: sortBy },
      });
      pageOffset.current += data.transactions.length;
      setTransactions((current) =>
        removeLinkedAccountDuplicates([...current, ...data.transactions]),
      );
      setHasMore(data.hasMore);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  const showLess = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/reports/transactions", {
        params: { offset: 0, sort: sortBy },
      });
      pageOffset.current = Math.min(5, data.transactions.length);
      setTransactions(
        removeLinkedAccountDuplicates(data.transactions).slice(0, 5),
      );
      setHasMore(data.hasMore || data.transactions.length > 5);
    } catch (e) {
      setTransactions((current) =>
        removeLinkedAccountDuplicates(current).slice(0, 5),
      );
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  const changeSort = async (value) => {
    setSortBy(value);
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/reports/transactions", {
        params: { offset: 0, sort: value },
      });
      pageOffset.current = Math.min(5, data.transactions.length);
      setTransactions(
        removeLinkedAccountDuplicates(data.transactions).slice(0, 5),
      );
      setHasMore(data.hasMore || data.transactions.length > 5);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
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
            <option value="account">Latest account update</option>
            <option value="date">Transaction date</option>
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
                      timeStyle: "short",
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
