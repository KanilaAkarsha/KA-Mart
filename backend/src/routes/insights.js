const r = require("express").Router();
const {
  Sale,
  Purchase,
  Expense,
  Return,
  Account,
  Ledger,
  Loan,
  DailyClosing,
  Settings,
} = require("../models/Trade");
const Product = require("../models/Product");
const A = require("../lib/accounting");
const { expectedClosing } = require("../lib/closing");
const { netByAccount } = require("../lib/ledgerQueries");
const wrap = (f) => (q, s, n) => f(q, s, n).catch(n);
const day = (d) =>
  new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
const start = (s) => new Date(`${s}T00:00:00+05:30`);
const end = (s) => new Date(`${s}T23:59:59.999+05:30`);
const ACCOUNT_IN_TYPES = [
  "sale_receipt",
  "customer_payment",
  "supplier_refund",
  "deposit",
  "owner_contribution",
  "transfer_in",
  "other_income",
  "expense_reversal",
  "loan_received",
  "loan_collection",
];
const rng = (q) => ({
  ...(q.from || q.to
    ? {
        date: {
          ...(q.from && { $gte: start(q.from) }),
          ...(q.to && { $lte: end(q.to) }),
        },
      }
    : {}),
});
// Sale/purchase forms send a date only ("2026-12-04"), stored as 00:00 UTC
// (05:30 in Colombo). When it was entered that same day, the creation time is
// the real moment of the transaction; otherwise keep the chosen date.
const effectiveDate = (doc) => {
  const d = new Date(doc.date || doc.createdAt);
  const created = doc.createdAt && new Date(doc.createdAt);
  const dateOnly =
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;
  return created && dateOnly && day(d) === day(created) ? created : d;
};
// True when only a day was chosen (no real time of day is known).
const dayOnly = (doc) => {
  const d = new Date(doc.date || doc.createdAt);
  return +effectiveDate(doc) === +d && d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0;
};
const time = (v) => (v ? new Date(v).getTime() : 0);
const recentTransactions = ({
  sales = [],
  purchases = [],
  returns = [],
  products = [],
  accounts = [],
  ledger = [],
  isStaff = false,
  sortBy = "account",
}) => {
  const productById = new Map(
    products.map((product) => [String(product._id), product.name]),
  );
  const accountById = new Map(
    accounts.map((account) => [String(account._id), account]),
  );
  const accountTypes = {
    sale: ["sale_receipt", "customer_payment"],
    purchase: ["supplier_payment"],
    return: ["customer_refund"],
  };
  const returnsByInvoice = new Map();
  returns.forEach((returned) => {
    returnsByInvoice.set(
      returned.invoice,
      (returnsByInvoice.get(returned.invoice) || 0) + 1,
    );
  });
  const transactions = [
    ...sales.map((sale) => ({
      id: `sale:${sale._id}`,
      type: "sale",
      date: effectiveDate(sale),
      dateOnly: dayOnly(sale),
      createdAt: sale.createdAt,
      reference: sale.invoice,
      // Original invoice value: returns lower sale.total but appear as their own rows.
      amountChange:
        (sale.subtotal ?? sale.total) - (sale.discount || 0) + (sale.charges || 0),
      products: sale.lines.map((line) => ({
        name: productById.get(String(line.product)) || "Product",
        qty: line.qty,
        stockChange: -line.qty,
      })),
    })),
    ...purchases.map((purchase) => ({
      id: `purchase:${purchase._id}`,
      type: "purchase",
      date: effectiveDate(purchase),
      dateOnly: dayOnly(purchase),
      createdAt: purchase.createdAt,
      reference: purchase.number,
      amountChange: -purchase.total,
      products: purchase.lines.map((line) => ({
        name: productById.get(String(line.product)) || "Product",
        qty: line.qty,
        stockChange: line.qty,
      })),
    })),
    ...returns.map((returned) => ({
      id: `return:${returned._id}`,
      type: "return",
      date: effectiveDate(returned),
      dateOnly: dayOnly(returned),
      createdAt: returned.createdAt,
      reference: returned.invoice,
      amountChange: -returned.refundValue,
      products: returned.lines.map((line) => ({
        name: productById.get(String(line.product)) || "Product",
        qty: line.qty,
        stockChange: returned.restock ? line.qty : 0,
      })),
    })),
    ...ledger
      .filter(
        (entry) =>
          !entry.reversed &&
          !(
            (entry.type === "sale_receipt" ||
              entry.type === "customer_payment") &&
            sales.some((sale) => sale.invoice === entry.ref)
          ) &&
          !(
            entry.type === "supplier_payment" &&
            purchases.some((purchase) => purchase.number === entry.ref)
          ) &&
          !(
            entry.type === "customer_refund" &&
            (entry.return
              ? returns.some(
                  (returned) => String(returned._id) === String(entry.return),
                )
              : returnsByInvoice.get(entry.ref) === 1)
          ),
      )
      .map((entry) => {
        const account = accountById.get(String(entry.account));
        const amountChange = A.accountBalance(0, [entry]);
        const descriptions = {
          expense: "Expense",
          expense_reversal: "Expense adjustment",
          transfer_in: "Transfer received",
          transfer_out: "Transfer sent",
          owner_contribution: "Owner contribution",
          owner_withdrawal: "Owner withdrawal",
          other_income: "Other income",
          supplier_refund: "Supplier refund",
          deposit: "Deposit",
          loan_received: "Loan received",
          loan_given: "Loan given",
          loan_repayment: "Loan repayment",
          loan_collection: "Loan collection",
          cancel: "Sale cancellation",
          sale_receipt: "Sale payment received",
          customer_payment: "Customer payment",
          supplier_payment: "Supplier payment",
          customer_refund: "Customer refund",
        };
        return {
          id: `account:${entry._id}`,
          type: "account",
          label: descriptions[entry.type] || "Account update",
          date: effectiveDate(entry),
          dateOnly: dayOnly(entry),
          createdAt: entry.createdAt,
          accountUpdatedAt: entry.updatedAt || entry.createdAt || entry.date,
          reference: entry.ref === "manual" ? "" : entry.ref,
          amountChange,
          products: [],
          accountChanges: account
            ? [{ account: account.name, amount: amountChange }]
            : [],
        };
      }),
  ];
  transactions.forEach((transaction) => {
    const types = accountTypes[transaction.type];
    const movements = types
      ? ledger.filter(
          (entry) =>
            types.includes(entry.type) &&
            (transaction.type === "return"
              ? entry.return
                ? String(entry.return) === transaction.id.slice("return:".length)
                : returnsByInvoice.get(transaction.reference) === 1 &&
                  entry.ref === transaction.reference
              : entry.ref === transaction.reference) &&
            !entry.reversed,
        )
      : [];
    const byAccount = new Map();
    movements.forEach((entry) => {
      const account = accountById.get(String(entry.account));
      if (!account) return;
      const change = A.accountBalance(0, [entry]);
      byAccount.set(
        String(account._id),
        (byAccount.get(String(account._id)) || 0) + change,
      );
    });
    transaction.sortDate =
      sortBy === "date"
        ? time(transaction.date)
        : Math.max(
            time(transaction.accountUpdatedAt),
            ...movements.map((entry) =>
              time(entry.updatedAt || entry.createdAt || entry.date),
            ),
          ) || time(transaction.date);
    // Account rows already carry their own movement; only documents collect theirs.
    if (transaction.type !== "account")
      transaction.accountChanges = [...byAccount].map(([accountId, amount]) => ({
        account: accountById.get(accountId).name,
        amount,
      }));
  });
  // Newest first; ties broken by entry time, then id (ObjectIds grow over time).
  transactions.sort(
    (a, b) =>
      b.sortDate - a.sortDate ||
      time(b.date) - time(a.date) ||
      time(b.createdAt) - time(a.createdAt) ||
      b.id.localeCompare(a.id),
  );
  transactions.forEach((transaction) => {
    delete transaction.sortDate;
    delete transaction.createdAt;
    delete transaction.accountUpdatedAt;
  });
  return isStaff
    ? transactions
        .filter((transaction) => transaction.type === "sale")
        .map(({ accountChanges, ...transaction }) => transaction)
    : transactions;
};
r.get(
  "/pnl",
  wrap(async (req, res) => {
    const f = rng(req.query);
    const [sales, expenses, returns] = await Promise.all([
      Sale.find(f).lean(),
      Expense.find(f).lean(),
      Return.find(f).lean(),
    ]);
    res.json(A.profitAndLoss({ sales, expenses, returns }));
  }),
);
r.get(
  "/transactions",
  wrap(async (req, res) => {
    const offset = Number(req.query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000)
      return res.status(400).json({ error: "Invalid transaction offset" });
    const limit = 20;
    const count = offset + limit + 1;
    const isStaff = req.user.role === "staff";
    const sortBy = req.query.sort === "date" ? "date" : "account";
    const [recentSales, recentPurchases, recentReturns, recentLedger] =
      await Promise.all([
        Sale.find({ status: { $ne: "cancelled" } })
          .sort("-date -_id")
          .limit(count)
          .lean(),
        isStaff
          ? []
          : Purchase.find({ deleted: { $ne: true } })
              .sort("-date -_id")
              .limit(count)
              .lean(),
        isStaff ? [] : Return.find().sort("-date -_id").limit(count).lean(),
        isStaff
          ? []
          : Ledger.find()
              .sort(sortBy === "date" ? "-date -_id" : "-updatedAt -_id")
              .limit(count)
              .lean(),
      ]);
    // "Latest account update": an old sale with a fresh payment must rank by
    // that payment, so also load the documents the recent entries refer to.
    const touched = [
      ...new Set(recentLedger.map((entry) => entry.ref).filter(Boolean)),
    ];
    const [touchedSales, touchedPurchases, touchedReturns] =
      sortBy === "date" || !touched.length
        ? [[], [], []]
        : await Promise.all([
            Sale.find({
              invoice: { $in: touched },
              status: { $ne: "cancelled" },
            }).lean(),
            Purchase.find({
              number: { $in: touched },
              deleted: { $ne: true },
            }).lean(),
            Return.find({ invoice: { $in: touched } }).lean(),
          ]);
    const uniq = (list) => [
      ...new Map(list.map((doc) => [String(doc._id), doc])).values(),
    ];
    const sales = uniq([...recentSales, ...touchedSales]);
    const purchases = uniq([...recentPurchases, ...touchedPurchases]);
    const returns = uniq([...recentReturns, ...touchedReturns]);
    const linkedRefs = [
      ...sales.map((sale) => sale.invoice),
      ...purchases.map((purchase) => purchase.number),
      ...returns.map((returned) => returned.invoice),
    ];
    const linkedLedger = isStaff
      ? []
      : await Ledger.find({ ref: { $in: linkedRefs } }).lean();
    const ledger = [
      ...new Map(
        [...recentLedger, ...linkedLedger].map((entry) => [
          String(entry._id),
          entry,
        ]),
      ).values(),
    ];
    const page = recentTransactions({
      sales,
      purchases,
      returns,
      ledger,
      isStaff,
      sortBy,
    })
      .slice(offset, offset + limit + 1);
    const hasMore = page.length > limit;
    const transactions = page.slice(0, limit);
    const references = transactions
      .map((transaction) => transaction.reference)
      .filter(Boolean);
    const pageIds = new Set(transactions.map((transaction) => transaction.id));
    const pageProductIds = [
      ...new Set(
        [
          ...sales
            .filter((document) => pageIds.has(`sale:${document._id}`)),
          ...purchases
            .filter((document) => pageIds.has(`purchase:${document._id}`)),
          ...returns
            .filter((document) => pageIds.has(`return:${document._id}`)),
        ]
          .flatMap((document) => document.lines.map((line) => line.product)),
      ),
    ];
    const products = await Product.find({
      _id: { $in: pageProductIds },
    }).lean();
    const accounts = isStaff
      ? []
      : await Account.find({
          _id: { $in: ledger.map((entry) => entry.account) },
        }).lean();
    const mapped = recentTransactions({
      sales,
      purchases,
      returns,
      products,
      accounts,
      ledger,
      isStaff,
      sortBy,
    })
      .slice(offset, offset + limit + 1)
      .slice(0, limit);
    res.json({ transactions: mapped, hasMore });
  }),
);
r.get(
  "/dashboard",
  wrap(async (req, res) => {
    const f = rng(req.query);
    const today = day(new Date());
    const isStaff = req.user.role === "staff";
    const todayStart = start(today);
    const todayEnd = end(today);
    const [
      sales,
      salesSummary,
      purchaseSummary,
      recentSales,
      recentPurchases,
      recentReturns,
      expenses,
      returns,
      accts,
      accountTotals,
      recentLedger,
      prods,
      loans,
      settings,
    ] = await Promise.all([
        Sale.find(f).lean(),
        Sale.aggregate([
          { $match: { status: { $ne: "cancelled" } } },
          {
            $group: {
              _id: null,
              customerOutstanding: {
                $sum: {
                  $subtract: [
                    { $ifNull: ["$total", 0] },
                    { $ifNull: ["$paid", 0] },
                  ],
                },
              },
              salesToday: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ["$date", todayStart] },
                        { $lte: ["$date", todayEnd] },
                      ],
                    },
                    { $ifNull: ["$total", 0] },
                    0,
                  ],
                },
              },
            },
          },
        ]),
        isStaff
          ? Promise.resolve([])
          : Purchase.aggregate([
              { $match: { deleted: { $ne: true } } },
              {
                $group: {
                  _id: null,
                  supplierOutstanding: {
                    $sum: {
                      $subtract: [
                        { $ifNull: ["$total", 0] },
                        { $ifNull: ["$paid", 0] },
                      ],
                    },
                  },
                  purchasesToday: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $gte: ["$date", todayStart] },
                            { $lte: ["$date", todayEnd] },
                          ],
                        },
                        { $ifNull: ["$total", 0] },
                        0,
                      ],
                    },
                  },
                },
              },
            ]),
        Sale.find({ status: { $ne: "cancelled" } })
          .sort("-date -_id")
          .limit(21)
          .lean(),
        isStaff
          ? Promise.resolve([])
          : Purchase.find({ deleted: { $ne: true } })
              .sort("-date -_id")
              .limit(21)
              .lean(),
        isStaff
          ? Promise.resolve([])
          : Return.find().sort("-date -_id").limit(21).lean(),
        Expense.find(f).lean(),
        Return.find(f).lean(),
        isStaff ? Promise.resolve([]) : Account.find().lean(),
        isStaff
          ? Promise.resolve([])
          : Ledger.aggregate([
              { $match: { reversed: { $ne: true } } },
              {
                $group: {
                  _id: "$account",
                  balance: {
                    $sum: {
                      $cond: [
                        { $in: ["$type", ACCOUNT_IN_TYPES] },
                        "$amount",
                        { $multiply: ["$amount", -1] },
                      ],
                    },
                  },
                },
              },
            ]),
        isStaff ? [] : Ledger.find().sort("-date -_id").limit(21).lean(),
        Product.find().lean(),
        isStaff ? Promise.resolve([]) : Loan.find().lean(),
        Settings.findById("main").lean(),
      ]);
    const linkedRefs = [
      ...recentSales.map((sale) => sale.invoice),
      ...recentPurchases.map((purchase) => purchase.number),
      ...recentReturns.map((returned) => returned.invoice),
    ].filter(Boolean);
    const linkedLedger = isStaff
      ? []
      : await Ledger.find({ ref: { $in: linkedRefs } }).lean();
    const transactionLedger = [
      ...new Map(
        [...recentLedger, ...linkedLedger].map((entry) => [
          String(entry._id),
          entry,
        ]),
      ).values(),
    ];
    const lowStockDefault = settings?.lowStockDefault ?? 5;
    const prodName = new Map(prods.map((x) => [String(x._id), x.name]));
    const pnl = A.profitAndLoss({ sales, expenses, returns });
    const salesTotals = salesSummary[0] || {};
    const purchaseTotals = purchaseSummary[0] || {};
    const ledgerTotals = new Map(
      accountTotals.map((total) => [String(total._id), total.balance]),
    );
    const bal = accts.map((a) => ({
      ...a,
      balance: a.opening + (ledgerTotals.get(String(a._id)) || 0),
    }));
    const series = {};
    const bump = (d, k, v) => {
      const s = (series[day(d)] ||= { date: day(d), sales: 0, expenses: 0 });
      s[k] += v;
    };
    sales
      .filter((s) => s.status !== "cancelled")
      .forEach((s) => bump(s.date, "sales", s.total));
    expenses.forEach((e) => bump(e.date, "expenses", e.amount));
    const sold = {};
    sales
      .filter((s) => s.status !== "cancelled")
      .forEach((s) =>
        s.lines.forEach(
          (l) => (sold[l.product] = (sold[l.product] || 0) + l.qty),
        ),
      );
    const transactionCandidates = recentTransactions({
      sales: recentSales,
      purchases: recentPurchases,
      returns: recentReturns,
      ledger: transactionLedger,
      accounts: accts,
      products: prods,
      isStaff,
      sortBy: "date",
    });
    const transactionList = transactionCandidates.slice(0, 5);
    res.json({
      recentTransactions: transactionList,
      recentTransactionsHasMore: transactionCandidates.length > 5,
      ...(isStaff
        ? {
            revenue: pnl.netSales,
            netProfit: pnl.netProfit,
            totalProducts: prods.length,
            lowStock: prods
              .filter((p) => p.qty <= lowStockDefault)
              .map((p) => ({ _id: p._id, name: p.name, qty: p.qty })),
            salesToday: salesTotals.salesToday || 0,
            bestSellers: Object.entries(sold)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([p, q]) => ({
                name: prodName.get(p),
                qty: q,
              })),
          }
        : {
            ...pnl,
            revenue: pnl.netSales,
            cashBalance: bal
              .filter((a) => !a.archived && a.type === "cash")
              .reduce((a, b) => a + b.balance, 0),
            bankBalance: bal
              .filter((a) => !a.archived && a.type !== "cash")
              .reduce((a, b) => a + b.balance, 0),
            accountBalances: bal
              .filter((a) => !a.archived)
              .map(({ name, type, balance }) => ({ name, type, balance })),
            inventoryValue: A.inventoryValue(prods),
            inventoryUnits: prods.reduce((sum, product) => sum + product.qty, 0),
            supplierOutstanding: purchaseTotals.supplierOutstanding || 0,
            customerOutstanding: salesTotals.customerOutstanding || 0,
            loanReceivables: loans
              .filter((loan) => loan.direction === "lent")
              .reduce((sum, loan) => sum + loan.principal - loan.paid, 0),
            loanPayables: loans
              .filter((loan) => loan.direction === "borrowed")
              .reduce((sum, loan) => sum + loan.principal - loan.paid, 0),
            totalProducts: prods.length,
            lowStock: prods
              .filter((p) => p.qty <= lowStockDefault)
              .map((p) => ({ _id: p._id, name: p.name, qty: p.qty })),
            salesToday: salesTotals.salesToday || 0,
            purchasesToday: purchaseTotals.purchasesToday || 0,
            series: Object.values(series).sort((a, b) =>
              a.date.localeCompare(b.date),
            ),
            bestSellers: Object.entries(sold)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([p, q]) => ({
                name: prodName.get(p),
                qty: q,
              })),
          }),
    });
  }),
);
r.get(
  "/payables",
  wrap(async (req, res) => {
    const now = new Date();
    res.json(
      (
        await Purchase.find({ deleted: { $ne: true } })
          .populate("supplier", "name phone")
          .lean()
      )
        .filter((p) => p.total > p.paid)
        .map((p) => ({
          ...p,
          outstanding: p.total - p.paid,
          overdue: !!p.dueDate && p.dueDate < now,
        })),
    );
  }),
);
r.get(
  "/receivables",
  wrap(async (req, res) =>
    res.json(
      (
        await Sale.find({ status: { $ne: "cancelled" } })
          .populate("customer", "name phone")
          .lean()
      )
        .filter((s) => s.total > s.paid)
        .map((s) => ({ ...s, outstanding: s.total - s.paid })),
    ),
  ),
);
r.get(
  "/closing/:date",
  wrap(async (req, res) => {
    const { opening, today } = await cashDay(req.params.date);
    const saved = await DailyClosing.findOne({ date: req.params.date }).lean();
    res.json({
      ...expectedClosing({ opening, txns: today, actual: saved?.actual }),
      explanation: saved?.explanation,
    });
  }),
);
r.post(
  "/closing/:date",
  wrap(async (req, res) => {
    const c = await (async () => {
      const r2 = await fetchClosing(req);
      return r2;
    })();
    res.json(c);
  }),
);
// Opening cash = cash-account openings + net movement before the day (summed in
// MongoDB); only the day's own cash transactions are loaded.
async function cashDay(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(start(d).getTime()))
    throw Object.assign(new Error("Invalid date"), { status: 400 });
  const cash = await Account.find({ type: "cash" }).lean();
  const ids = cash.map((a) => a._id);
  const [before, today] = await Promise.all([
    netByAccount({ account: { $in: ids }, date: { $lt: start(d) } }),
    Ledger.find({
      account: { $in: ids },
      date: { $gte: start(d), $lte: end(d) },
    }).lean(),
  ]);
  const opening =
    cash.reduce((a, c) => a + (c.opening || 0), 0) +
    [...before.values()].reduce((a, v) => a + v, 0);
  return { opening, today };
}
async function fetchClosing(req) {
  const d = req.params.date;
  const { opening, today } = await cashDay(d);
  const b = expectedClosing({ opening, txns: today, actual: req.body.actual });
  await DailyClosing.findOneAndUpdate(
    { date: d },
    {
      date: d,
      expected: b.expected,
      actual: b.actual,
      difference: b.difference,
      explanation: req.body.explanation,
      breakdown: b,
    },
    { upsert: true },
  );
  return b;
}
module.exports = r;
