require("../middleware/businessScope");
const { Schema, model } = require("mongoose");
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r });
// Attach secondary indexes for the date-range / lookup queries used by reports.
const indexed = (schema, ...indexes) => {
  indexes.forEach((i) => schema.index(i));
  return schema;
};
exports.Counter = model(
  "Counter",
  new Schema({ _id: String, seq: { type: Number, default: 0 } }),
);
exports.Purchase = model(
  "Purchase",
  indexed(
    new Schema(
    {
      number: { type: String, unique: true },
      idempotencyKey: { type: String, unique: true, sparse: true, select: false },
      supplier: { ...ref("Supplier"), required: true },
      date: { type: Date, default: Date.now },
      lines: [
        {
          product: ref("Product"),
          qty: Number,
          unitPrice: Number,
          landedTotal: Number,
        },
      ],
      subtotal: Number,
      discount: { type: Number, default: 0 },
      extraCosts: { type: Number, default: 0 },
      total: Number,
      paid: { type: Number, default: 0 },
      status: String,
      dueDate: Date,
      notes: String,
      deleted: { type: Boolean, default: false },
      deletedAt: Date,
      deleteReason: String,
      billNumber: String,
      billFile: String,
    },
    { timestamps: true },
  ),
    { date: -1 },
    { supplier: 1 },
  ),
);
exports.Sale = model(
  "Sale",
  indexed(
    new Schema(
    {
      invoice: { type: String, unique: true },
      idempotencyKey: { type: String, unique: true, sparse: true, select: false },
      date: { type: Date, default: Date.now },
      customer: ref("Customer"),
      customerName: String,
      customerPhone: String,
      channel: String,
      lines: [
        {
          product: ref("Product"),
          qty: Number,
          unitPrice: Number,
          cogs: Number,
        },
      ],
      subtotal: Number,
      discount: { type: Number, default: 0 },
      charges: { type: Number, default: 0 },
      total: Number,
      cogs: Number,
      paid: { type: Number, default: 0 },
      status: { type: String, default: "confirmed" },
      paymentStatus: String,
      notes: String,
    },
    { timestamps: true },
  ),
    { date: -1 },
    { customer: 1 },
    { status: 1, date: -1 },
  ),
);
exports.Account = model(
  "Account",
  new Schema({
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      select: false,
    },
    name: { type: String, unique: true },
    type: String,
    opening: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
  }),
);
exports.Ledger = model(
  "FinancialTransaction",
  indexed(
    new Schema(
    {
      account: { ...ref("Account"), required: true },
      type: { type: String, required: true },
      amount: { type: Number, required: true, min: 1 },
      date: { type: Date, default: Date.now },
      method: String,
      ref: String,
      reversed: { type: Boolean, default: false },
      return: ref("Return"),
      key: { type: String, unique: true, sparse: true },
    },
    { timestamps: true },
  ),
    { account: 1, date: -1 },
    { date: -1 },
    { ref: 1 },
  ),
); // key = idempotency, blocks duplicate payments
exports.Loan = model(
  "Loan",
  indexed(
    new Schema(
    {
      idempotencyKey: {
        type: String,
        unique: true,
        sparse: true,
        select: false,
      },
      direction: { type: String, enum: ["borrowed", "lent"], required: true },
      party: { type: String, required: true, trim: true },
      principal: { type: Number, required: true, min: 1 },
      paid: { type: Number, default: 0, min: 0 },
      account: { ...ref("Account"), required: true },
      date: { type: Date, default: Date.now },
      notes: String,
      status: { type: String, enum: ["open", "settled"], default: "open" },
    },
    { timestamps: true },
  ),
    { date: -1 },
  ),
);
exports.StockMovement = model(
  "StockMovement",
  indexed(
    new Schema({
    product: ref("Product"),
    type: String,
    qty: Number,
    unitCost: Number,
    reason: String,
    ref: String,
    date: { type: Date, default: Date.now },
  }),
    { product: 1, date: -1 },
    { date: -1 },
  ),
);
exports.Expense = model(
  "Expense",
  indexed(
    new Schema(
    {
      date: { type: Date, default: Date.now },
      category: String,
      description: String,
      amount: Number,
      type: { type: String, default: "operating" },
      account: ref("Account"),
      related: String,
      receipt: String,
    },
    { timestamps: true },
  ),
    { date: -1 },
  ),
);
exports.Return = model(
  "Return",
  indexed(
    new Schema(
    {
      idempotencyKey: {
        type: String,
        unique: true,
        sparse: true,
        select: false,
      },
      sale: ref("Sale"),
      invoice: String,
      lines: [
        { product: ref("Product"), qty: Number, value: Number, cogs: Number },
      ],
      refundValue: Number,
      restockedCogs: { type: Number, default: 0 },
      restock: Boolean,
      reason: String,
      date: { type: Date, default: Date.now },
    },
    { timestamps: true },
  ),
    { date: -1 },
    { sale: 1 },
  ),
);
exports.DailyClosing = model(
  "DailyClosing",
  new Schema(
    {
      date: { type: String, unique: true },
      expected: Number,
      actual: Number,
      difference: Number,
      explanation: String,
      breakdown: Object,
    },
    { timestamps: true },
  ),
);
exports.Settings = model(
  "BusinessSettings",
  new Schema({
    _id: { type: String, default: "main" },
    businessName: { type: String, default: "KA Mart" },
    logoUrl: { type: String, default: "" },
    faviconUrl: { type: String, default: "" },
    address: String,
    phone: String,
    whatsapp: String,
    currency: { type: String, default: "LKR" },
    timezone: { type: String, default: "Asia/Colombo" },
    lowStockDefault: { type: Number, default: 5 },
    invoicePrefix: { type: String, default: "INV" },
    sessionTimeoutHours: { type: Number, default: 2, min: 1, max: 168 },
    expenseCategories: {
      type: [String],
      default: [
        "Transport",
        "Delivery",
        "Packaging",
        "Advertising",
        "Internet and telephone",
        "Platform fees",
        "Supplier travel",
        "Bank charges",
        "Equipment",
        "Rent",
        "Other",
      ],
    },
    productCategories: {
      type: [String],
      default: [
        "Phone covers",
        "Chargers & cables",
        "Earphones",
        "Gadgets",
        "Other accessories",
      ],
    },
    paymentMethods: {
      type: [String],
      default: ["Cash", "Bank transfer", "Card", "Mobile payment"],
    },
    salesChannels: {
      type: [String],
      default: ["Facebook Marketplace", "WhatsApp", "Direct", "Other"],
    },
  }),
);
