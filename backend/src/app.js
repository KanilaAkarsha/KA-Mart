const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { auth } = require("./middleware/auth");
const { notFound, errorHandler } = require("./middleware/error");
const app = express();
app.disable("x-powered-by");
const allowedOrigins = new Set(
  [process.env.CLIENT_ORIGIN, "http://localhost:5173", "http://localhost:5174"].filter(Boolean),
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new Error("Origin not allowed"));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(
  "/uploads",
  (req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    next();
  },
  express.static(require("path").join(__dirname, "../uploads"), {
    index: false,
    dotfiles: "deny",
  }),
);
app.use(
  "/api/auth",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }),
  require("./routes/auth"),
);
app.get("/api/health", (_, res) => {
  const db = require("mongoose").connection.readyState === 1;
  res.status(db ? 200 : 503).json({ ok: db, db: db ? "up" : "down" });
});
app.use("/api/products", auth, require("./routes/products"));
app.use("/api/users", auth, require("./routes/users"));
const adminOnly = (req, res, next) =>
  req.user.role === "admin"
    ? next()
    : res.status(403).json({ error: "Admin only" });
const staffDashboardOnly = (req, res, next) =>
  req.user.role === "admin" ||
  (req.method === "GET" &&
    ["/dashboard", "/transactions"].includes(req.path))
    ? next()
    : res.status(403).json({ error: "Admin only" });
const staffFinanceAccess = (req, res, next) =>
  req.user.role === "admin" ||
  (req.method === "GET" && ["/accounts", "/settings"].includes(req.path))
    ? next()
    : res.status(403).json({ error: "Admin only" });
const customerAccess = (req, res, next) =>
  req.user.role === "admin" || req.method === "GET"
    ? next()
    : res.status(403).json({ error: "Admin only" });
app.use("/api/purchases", auth, adminOnly, require("./routes/purchases"));
app.use("/api/sales", auth, require("./routes/sales"));
app.use("/api/reports", auth, staffDashboardOnly, require("./routes/insights"));
app.use("/api/reports", auth, adminOnly, require("./routes/reportsExtra"));
app.use(
  "/api/suppliers",
  auth,
  adminOnly,
  require("./routes/parties").suppliers,
);
app.use(
  "/api/customers",
  auth,
  customerAccess,
  require("./routes/parties").customers,
);
app.use("/api", auth, staffFinanceAccess, require("./routes/finance"));
app.use(notFound, errorHandler);
module.exports = app;
