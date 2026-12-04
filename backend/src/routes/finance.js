const r = require("express").Router();
const { z } = require("zod");
const {
  Account,
  Ledger,
  Expense,
  Sale,
  Settings,
  Loan,
} = require("../models/Trade");
const Product = require("../models/Product");
const F = require("../services/financeService");
const { accountBalance } = require("../lib/accounting");
const { netByAccount } = require("../lib/ledgerQueries");
const path = require("path"),
  fs = require("fs"),
  crypto = require("crypto");
const { sniff, MIME, upload } = require("../lib/files");
const PRIV = path.join(__dirname, "../../private-uploads");
const { adminOnly } = require("../middleware/auth");
const { inTx } = require("../services/tx");
const wrap = (f) => (q, s, n) => f(q, s, n).catch(n);
const id = z.string().length(24);
const amt = z.number().int().positive();
const key = (q) =>
  z.string().uuid().optional().parse(q.headers["idempotency-key"]);
r.get(
  "/accounts",
  wrap(async (req, res) => {
    const [accounts, net] = await Promise.all([
      Account.find(
        req.query.include === "archived" ? {} : { archived: { $ne: true } },
      ).lean(),
      netByAccount(),
    ]);
    res.json(
      accounts.map((a) => ({
        ...a,
        balance: (a.opening || 0) + (net.get(String(a._id)) || 0),
      })),
    );
  }),
);
r.post(
  "/accounts",
  wrap(async (req, res) => {
    const operationKey = key(req);
    if (operationKey) {
      const prior = await Account.findOne({
        idempotencyKey: operationKey,
      });
      if (prior) return res.status(201).json(prior);
    }
    return res.status(201).json(
      await Account.create({
        ...z
          .object({
            name: z.string().min(1),
            type: z.enum(["cash", "bank", "mobile", "other"]),
            opening: z.number().int().default(0),
          })
          .parse(req.body),
        idempotencyKey: operationKey,
      }),
    );
  }),
);
r.delete(
  "/accounts/:id([0-9a-f]{24})",
  adminOnly,
  wrap(async (req, res) => {
    // no history: removed. With history: archived once its balance is zero, so records and past reports stay correct
    const a = await Account.findById(req.params.id);
    if (!a) throw new Error("Account not found");
    const tx = await Ledger.find({ account: a._id }).lean();
    if (!tx.length) {
      await a.deleteOne();
      return res.json({ deleted: true });
    }
    const bal = accountBalance(a.opening, tx);
    if (bal !== 0)
      throw new Error(
        `This account still holds Rs. ${(bal / 100).toLocaleString("en-LK", { minimumFractionDigits: 2 })}. Move it to another account (Transfer) or record an owner withdrawal first, then delete it.`,
      );
    a.archived = true;
    await a.save();
    res.json({ archived: true });
  }),
);
r.get(
  "/accounts/:id/transactions",
  wrap(async (req, res) =>
    res.json(
      await Ledger.find({ account: req.params.id })
        .sort("-date")
        .limit(500)
        .lean(),
    ),
  ),
);
r.post(
  "/accounts/transfer",
  wrap(async (req, res) =>
    res.json(
      await F.transfer({
        ...z.object({ from: id, to: id, amount: amt }).parse(req.body),
        key: key(req),
      }),
    ),
  ),
);
r.get(
  "/loans",
  wrap(async (req, res) =>
    res.json(
      (await Loan.find().sort("-date").lean()).map((loan) => ({
        ...loan,
        outstanding: loan.principal - loan.paid,
      })),
    ),
  ),
);
r.post(
  "/loans",
  wrap(async (req, res) => {
    const body = z
      .object({
        direction: z.enum(["borrowed", "lent"]),
        party: z.string().trim().min(1).max(120),
        principal: amt,
        account: id,
        date: z.coerce.date().optional(),
        notes: z.string().max(500).optional(),
      })
      .parse(req.body);
    const operationKey = key(req);
    return res.status(201).json(
      await inTx(async (s) => {
        if (operationKey) {
          const prior = await Loan.findOne({
            idempotencyKey: operationKey,
          }).session(s);
          if (prior) return prior;
        }
        const [loan] = await Loan.create(
          [{ ...body, idempotencyKey: operationKey }],
          { session: s },
        );
        await Ledger.create(
          [
            {
              account: body.account,
              type:
                body.direction === "borrowed" ? "loan_received" : "loan_given",
              amount: body.principal,
              ref: String(loan._id),
              date: body.date,
            },
          ],
          { session: s },
        );
        return loan;
      }),
    );
  }),
);
r.post(
  "/loans/:id/payments",
  wrap(async (req, res) => {
    const { amount, account, date } = z
      .object({
        amount: amt,
        account: id,
        date: z.coerce.date().optional(),
      })
      .parse(req.body);
    return res.json(
      await inTx(async (s) => {
        const operationKey = key(req);
        if (operationKey) {
          const prior = await Ledger.findOne({
            key: `loanpay:${operationKey}`,
          }).session(s);
          if (prior) return Loan.findById(req.params.id).session(s);
        }
        const loan = await Loan.findById(req.params.id).session(s);
        if (!loan || loan.status === "settled")
          throw new Error("Loan is already settled or not found");
        if (loan.paid + amount > loan.principal)
          throw new Error("Payment exceeds the outstanding loan balance");
        await Ledger.create(
          [
            {
              account,
              type:
                loan.direction === "borrowed"
                  ? "loan_repayment"
                  : "loan_collection",
              amount,
              ref: String(loan._id),
              date,
              key: operationKey && `loanpay:${operationKey}`,
            },
          ],
          { session: s },
        );
        loan.paid += amount;
        loan.status = loan.paid === loan.principal ? "settled" : "open";
        await loan.save({ session: s });
        return loan;
      }),
    );
  }),
);
r.post(
  "/accounts/entry",
  wrap(async (req, res) => {
    const b = z
      .object({
        account: id,
        amount: amt,
        type: z.enum([
          "owner_contribution",
          "owner_withdrawal",
          "other_income",
          "supplier_refund",
        ]),
        date: z.coerce.date().optional(),
      })
      .parse(req.body);
    res.status(201).json(
      await Ledger.create({
        ...b,
        ref: "manual",
        key: key(req) && `ent:${key(req)}`,
      }),
    );
  }),
);
r.get(
  "/expenses",
  wrap(async (req, res) =>
    res.json(await Expense.find().sort("-date").limit(500).lean()),
  ),
);
r.post(
  "/expenses",
  wrap(async (req, res) =>
    res.status(201).json(
      await F.createExpense(
        z
          .object({
            date: z.coerce.date().optional(),
            category: z.string(),
            description: z.string().optional(),
            related: z.string().max(60).optional(),
            amount: amt,
            account: id,
          })
          .parse(req.body),
        key(req),
      ),
    ),
  ),
);
r.post(
  "/sales/:id/returns",
  wrap(async (req, res) => {
    const result = await F.processReturn(
      req.params.id,
      {
        ...z
          .object({
            lines: z
              .array(
                z.object({ product: id, qty: z.number().int().positive() }),
              )
              .min(1),
            restock: z.boolean().default(true),
            account: id.optional(),
            reason: z.string().optional(),
          })
          .parse(req.body),
        key: key(req),
      },
    );
    res.status(201).json(result);
  }),
);
r.put(
  "/expenses/:id",
  wrap(async (req, res) =>
    res.json(
      await F.updateExpense(
        req.params.id,
        z
          .object({
            date: z.coerce.date(),
            category: z.string(),
            description: z.string(),
            related: z.string().max(60),
            amount: amt,
            account: id,
          })
          .partial()
          .parse(req.body),
      ),
    ),
  ),
);
r.put(
  "/accounts/:id",
  wrap(async (req, res) =>
    res.json(
      await Account.findByIdAndUpdate(
        req.params.id,
        z
          .object({
            name: z.string().min(1),
            type: z.enum(["cash", "bank", "mobile", "other"]),
            opening: z.number().int(),
          })
          .partial()
          .parse(req.body),
        { new: true },
      ),
    ),
  ),
);
r.post(
  "/expenses/:id([0-9a-f]{24})/receipt",
  upload(3).single("receipt"),
  wrap(async (req, res) => {
    // images or PDF, checked by content, stored outside the public folder
    if (!req.file) throw new Error("No file");
    const ext = sniff(req.file.buffer);
    if (!ext) throw new Error("Only JPG, PNG, WebP or PDF files are allowed");
    const e = await Expense.findById(req.params.id);
    if (!e) throw new Error("Expense not found");
    fs.mkdirSync(PRIV, { recursive: true });
    const name = `${crypto.randomBytes(16).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(PRIV, name), req.file.buffer);
    if (e.receipt) fs.rm(path.join(PRIV, path.basename(e.receipt)), () => {});
    e.receipt = name;
    await e.save();
    res.json(e);
  }),
);
r.get(
  "/expenses/:id([0-9a-f]{24})/receipt",
  wrap(async (req, res) => {
    const e = await Expense.findById(req.params.id);
    if (!e?.receipt) return res.status(404).json({ error: "No receipt" });
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Content-Type": MIME[path.extname(e.receipt).slice(1)],
      "Content-Disposition": "inline",
    });
    res.sendFile(path.join(PRIV, path.basename(e.receipt)));
  }),
);
r.get(
  "/settings",
  wrap(async (req, res) =>
    res.json(
      await Settings.findByIdAndUpdate(
        "main",
        {},
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ),
    ),
  ),
);
r.put(
  "/settings/logo",
  adminOnly,
  upload(2).single("logo"),
  wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Logo file required" });
    const ext = sniff(req.file.buffer);
    if (!["jpg", "png", "webp"].includes(ext))
      return res.status(400).json({ error: "Logo must be JPG, PNG or WebP" });
    const filename = `business-logo-${crypto.randomBytes(16).toString("hex")}.${ext}`;
    const logoUrl = `/uploads/${filename}`;
    const uploadsDir = path.join(__dirname, "../../uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const previousLogoUrl = (await Settings.findById("main").select("logoUrl").lean())
      ?.logoUrl;
    fs.writeFileSync(path.join(uploadsDir, filename), req.file.buffer);
    const settings = await Settings.findByIdAndUpdate(
      "main",
      { logoUrl },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (
      typeof previousLogoUrl === "string" &&
      /^\/uploads\/business-logo-[a-f0-9]{32}\.(jpg|png|webp)$/.test(previousLogoUrl)
    )
      fs.rm(path.join(uploadsDir, path.basename(previousLogoUrl)), () => {});
    res.json(settings);
  }),
);
r.delete(
  "/settings/logo",
  adminOnly,
  wrap(async (_, res) => {
    const previousLogoUrl = (await Settings.findById("main").select("logoUrl").lean())
      ?.logoUrl;
    const settings = await Settings.findByIdAndUpdate(
      "main",
      { logoUrl: "" },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (
      typeof previousLogoUrl === "string" &&
      /^\/uploads\/business-logo-[a-f0-9]{32}\.(jpg|png|webp)$/.test(previousLogoUrl)
    )
      fs.rm(
        path.join(__dirname, "../../uploads", path.basename(previousLogoUrl)),
        () => {},
      );
    res.json(settings);
  }),
);
r.put(
  "/settings/favicon",
  adminOnly,
  upload(1).single("favicon"),
  wrap(async (req, res) => {
    if (!req.file)
      return res.status(400).json({ error: "Browser icon file required" });
    const ext = sniff(req.file.buffer);
    if (!["jpg", "png", "webp"].includes(ext))
      return res
        .status(400)
        .json({ error: "Browser icon must be JPG, PNG or WebP" });
    const filename = `business-icon-${crypto.randomBytes(16).toString("hex")}.${ext}`;
    const faviconUrl = `/uploads/${filename}`;
    const uploadsDir = path.join(__dirname, "../../uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const previousUrl = (
      await Settings.findById("main").select("faviconUrl").lean()
    )?.faviconUrl;
    fs.writeFileSync(path.join(uploadsDir, filename), req.file.buffer);
    const settings = await Settings.findByIdAndUpdate(
      "main",
      { faviconUrl },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (
      typeof previousUrl === "string" &&
      /^\/uploads\/business-icon-[a-f0-9]{32}\.(jpg|png|webp)$/.test(previousUrl)
    )
      fs.rm(
        path.join(uploadsDir, path.basename(previousUrl)),
        () => {},
      );
    res.json(settings);
  }),
);
r.delete(
  "/settings/favicon",
  adminOnly,
  wrap(async (_, res) => {
    const previousUrl = (
      await Settings.findById("main").select("faviconUrl").lean()
    )?.faviconUrl;
    const settings = await Settings.findByIdAndUpdate(
      "main",
      { faviconUrl: "" },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (
      typeof previousUrl === "string" &&
      /^\/uploads\/business-icon-[a-f0-9]{32}\.(jpg|png|webp)$/.test(previousUrl)
    )
      fs.rm(
        path.join(__dirname, "../../uploads", path.basename(previousUrl)),
        () => {},
      );
    res.json(settings);
  }),
);
const list = z
  .array(z.string().trim().min(1).max(60))
  .max(50)
  .transform((a) => [...new Set(a)]);
r.put(
  "/settings",
  wrap(async (req, res) => {
    const body = z
      .object({
        businessName: z.string().trim().min(1).max(100),
        address: z.string(),
        phone: z.string(),
        whatsapp: z.string(),
        lowStockDefault: z.number().int().min(0),
        sessionTimeoutHours: z.number().int().min(1).max(168),
        expenseCategories: list,
        productCategories: list,
        paymentMethods: list,
        salesChannels: list,
      })
      .partial()
      .parse(req.body);
    if (body.sessionTimeoutHours !== undefined && req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin only" });
    }
    const previous = await Settings.findById("main").lean();
    const settings = await Settings.findByIdAndUpdate("main", body, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
    if (body.lowStockDefault !== undefined) {
      const previousDefault = previous?.lowStockDefault ?? 5;
      await Product.updateMany(
        { minStock: previousDefault },
        { $set: { minStock: body.lowStockDefault } },
      );
    }
    res.json(settings);
  }),
);
module.exports = r;
