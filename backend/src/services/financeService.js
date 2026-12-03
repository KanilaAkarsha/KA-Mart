const {
  Ledger,
  Expense,
  Sale,
  Return,
  StockMovement,
  Purchase,
} = require("../models/Trade");
const Product = require("../models/Product");
const { inTx, payStatus } = require("./tx");
const { returnedValue, returnSettlement } = require("../lib/accounting");
exports.transfer = ({ from, to, amount, key }) =>
  inTx(async (s) => {
    if (key && (await Ledger.exists({ key: `${key}:o` }).session(s)))
      return { ok: true };
    // not income, not expense
    if (String(from) === String(to)) throw new Error("Same account");
    await Ledger.create(
      [
        {
          account: from,
          type: "transfer_out",
          amount,
          ref: "transfer",
          key: key && `${key}:o`,
        },
        {
          account: to,
          type: "transfer_in",
          amount,
          ref: "transfer",
          key: key && `${key}:i`,
        },
      ],
      { session: s, ordered: true },
    );
    return { ok: true };
  });
exports.createExpense = (b, key) =>
  inTx(async (s) => {
    if (key) {
      const prior = await Ledger.findOne({ key: `exp:${key}` }).session(s);
      if (prior) return Expense.findById(prior.ref).session(s);
    }
    const [e] = await Expense.create([b], { session: s });
    await Ledger.create(
      [
        {
          account: b.account,
          type: "expense",
          amount: b.amount,
          ref: String(e._id),
          date: b.date,
          key: key && `exp:${key}`,
        },
      ],
      { session: s },
    );
    return e;
  });
exports.payPurchase = (id, { amount, account, key, method }) =>
  inTx(async (s) => {
    if (key) {
      const prior = await Ledger.findOne({ key: `spay:${key}` }).session(s);
      if (prior) return Purchase.findById(id).session(s);
    }
    const p = await Purchase.findById(id).session(s);
    if (!p || p.deleted || p.paid + amount > p.total)
      throw new Error("Invalid payment amount");
    await Ledger.create(
      [
        {
          account,
          type: "supplier_payment",
          method,
          amount,
          ref: p.number,
          key: key && `spay:${key}`,
        },
      ],
      { session: s },
    );
    p.paid += amount;
    p.status = payStatus(p.total, p.paid);
    await p.save({ session: s });
    return p;
  });
exports.processReturn = (
  saleId,
  { lines, restock = true, account, reason, key },
) =>
  inTx(async (s) => {
    if (key) {
      const prior = await Return.findOne({ idempotencyKey: key }).session(s);
      if (prior) return prior;
    }
    const requested = new Map();
    for (const line of lines) {
      const product = String(line.product);
      const existing = requested.get(product);
      if (existing) existing.qty += line.qty;
      else requested.set(product, { product: line.product, qty: line.qty });
    }
    const sale = await Sale.findById(saleId).session(s);
    if (!sale || sale.status === "cancelled")
      throw new Error("Sale not returnable");
    const prior = await Return.find({ sale: saleId }).session(s);
    let refundValue = 0,
      restockedCogs = 0;
    const out = [];
    for (const r of requested.values()) {
      const productLines = sale.lines.filter(
        (line) => String(line.product) === String(r.product),
      );
      if (!productLines.length) throw new Error("Product not on sale");
      const done = prior
        .flatMap((p) => p.lines)
        .filter((x) => String(x.product) === String(r.product))
        .reduce((a, x) => a + x.qty, 0);
      const soldQty = productLines.reduce((sum, line) => sum + line.qty, 0);
      if (done + r.qty > soldQty) throw new Error("Return exceeds sold quantity");
      const value = returnedValue(
        sale.lines,
        sale.discount,
        r.product,
        done,
        r.qty,
      );
      const productCogs = productLines.reduce(
        (sum, line) => sum + line.cogs,
        0,
      );
      const cumulativeCogs = (qty) =>
        Math.round((productCogs * qty) / soldQty);
      const cogs =
        cumulativeCogs(done + r.qty) - cumulativeCogs(done);
      refundValue += value;
      out.push({ product: r.product, qty: r.qty, value, cogs });
    }
    const settlement = returnSettlement(sale.total, sale.paid, refundValue);
    if (settlement.refund > 0 && !account)
      throw new Error("Choose an account for the customer refund");
    if (restock) {
      for (const line of out) {
        restockedCogs += line.cogs;
        await Product.updateOne(
          { _id: line.product },
          { $inc: { qty: line.qty, totalCost: line.cogs } },
          { session: s },
        );
        await StockMovement.create(
          [
            {
              product: line.product,
              type: "return",
              qty: line.qty,
              unitCost: Math.round(line.cogs / line.qty),
              ref: sale.invoice,
            },
          ],
          { session: s },
        );
      }
    }
    const [ret] = await Return.create(
      [
        {
          sale: saleId,
          invoice: sale.invoice,
          idempotencyKey: key,
          lines: out,
          refundValue,
          restockedCogs,
          restock,
          reason,
        },
      ],
      { session: s },
    );
    if (settlement.refund > 0) {
      await Ledger.create(
        [
          {
            account,
            type: "customer_refund",
            amount: settlement.refund,
            ref: sale.invoice,
            return: ret._id,
          },
        ],
        { session: s },
      );
    }
    sale.paid = settlement.paid;
    sale.total = settlement.total;
    sale.paymentStatus = payStatus(sale.total, sale.paid);
    await sale.save({ session: s });
    return ret;
  });

exports.updateExpense = (id, b) =>
  inTx(async (s) => {
    // history stays: old posting is reversed, new one is added
    const e = await Expense.findById(id).session(s);
    if (!e) throw new Error("Expense not found");
    const changed =
      (b.amount != null && b.amount !== e.amount) ||
      (b.account && String(b.account) !== String(e.account)) ||
      (b.date && +new Date(b.date) !== +e.date);
    if (changed) {
      const old = await Ledger.findOne({ ref: String(e._id), type: "expense" })
        .sort("-createdAt")
        .session(s);
      if (old)
        await Ledger.create(
          [
            {
              account: old.account,
              type: "expense_reversal",
              amount: old.amount,
              ref: String(e._id),
            },
          ],
          { session: s },
        );
      await Ledger.create(
        [
          {
            account: b.account || e.account,
            type: "expense",
            amount: b.amount ?? e.amount,
            ref: String(e._id),
            date: b.date || e.date,
          },
        ],
        { session: s },
      );
    }
    Object.assign(e, b);
    await e.save({ session: s });
    return e;
  });
