const express = require("express");
const { z } = require("zod");
const { Supplier, Customer } = require("../models/Party");
const { Purchase, Sale, Ledger } = require("../models/Trade");
const F = require("../services/financeService");
const wrap = (f) => (q, s, n) => f(q, s, n).catch(n);
const id = z.string().length(24);
const body = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
});
function crud(Model, kind) {
  const r = express.Router();
  r.get(
    "/",
    wrap(async (req, res) => {
      const q = req.query.q ? String(req.query.q).slice(0, 100) : "";
      const [list, sums] = await Promise.all([
        Model.find(
          q
            ? { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }
            : {},
        ).lean(),
        (kind === "supplier" ? Purchase : Sale).aggregate([
          {
            $match:
              kind === "supplier"
                ? { deleted: { $ne: true }, supplier: { $ne: null } }
                : { status: { $ne: "cancelled" }, customer: { $ne: null } },
          },
          {
            $group: {
              _id: `$${kind}`,
              total: { $sum: { $ifNull: ["$total", 0] } },
              paid: { $sum: { $ifNull: ["$paid", 0] } },
            },
          },
        ]),
      ]);
      const byParty = new Map(sums.map((x) => [String(x._id), x]));
      res.json(
        list.map((p) => {
          const { total = 0, paid = 0 } = byParty.get(String(p._id)) || {};
          return { ...p, total, paid, outstanding: total - paid };
        }),
      );
    }),
  );
  r.post(
    "/",
    wrap(async (req, res) => {
      const key = z.string().uuid().optional().parse(req.headers["idempotency-key"]);
      if (key) {
        const prior = await Model.findOne({ idempotencyKey: key });
        if (prior) return res.status(201).json(prior);
      }
      res
        .status(201)
        .json(await Model.create({ ...body.parse(req.body), idempotencyKey: key }));
    }),
  );
  r.put(
    "/:id",
    wrap(async (req, res) =>
      res.json(
        await Model.findByIdAndUpdate(
          req.params.id,
          body.partial().parse(req.body),
          { new: true },
        ),
      ),
    ),
  );
  r.get(
    "/:id/statement",
    wrap(async (req, res) => {
      // documents plus the payments recorded against them
      const docs = await (kind === "supplier" ? Purchase : Sale)
        .find({ [kind]: req.params.id, deleted: { $ne: true } })
        .sort("date")
        .lean();
      const refs = docs.map((d) => d.number || d.invoice);
      const pay = await Ledger.find({ ref: { $in: refs } })
        .sort("date")
        .lean();
      res.json({
        documents: docs,
        payments: pay,
        outstanding: docs
          .filter((d) => d.status !== "cancelled")
          .reduce((a, d) => a + d.total - d.paid, 0),
      });
    }),
  );
  return r;
}
exports.suppliers = crud(Supplier, "supplier");
exports.customers = crud(Customer, "customer");
exports.suppliers.post(
  "/purchases/:id/payments",
  wrap(async (req, res) =>
    res.json(
      await F.payPurchase(req.params.id, {
        ...z
          .object({
            amount: z.number().int().positive(),
            account: id,
            method: z.string().optional(),
          })
          .parse(req.body),
        key: req.headers["idempotency-key"],
      }),
    ),
  ),
);
