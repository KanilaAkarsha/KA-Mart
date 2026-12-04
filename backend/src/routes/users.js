const r = require("express").Router();
const { z } = require("zod");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const LoginSession = require("../models/LoginSession");
const { adminOnly } = require("../middleware/auth");

r.post("/", adminOnly, async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(1).max(100),
        email: z.string().email(),
        password: z.string().min(10),
        role: z.enum(["admin", "staff"]).default("staff"),
      })
      .parse(req.body);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash: await bcrypt.hash(data.password, 12),
      role: data.role,
      cashierAccess: data.role === "staff",
    });
    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      cashierAccess: user.cashierAccess,
    });
  } catch (e) {
    next(e);
  }
});

r.get("/", adminOnly, async (_, res, next) => {
  try {
    res.json(
      await User.find({}, "name email role cashierAccess")
        .sort("name")
        .lean(),
    );
  } catch (e) {
    next(e);
  }
});

// Login / logout history (newest first). Sessions never logged out end at expiry.
r.get("/sessions", adminOnly, async (req, res, next) => {
  try {
    const q = z
      .object({
        user: z.string().regex(/^[0-9a-f]{24}$/).optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(req.query);
    const f = {};
    if (q.user) f.user = q.user;
    if (q.from || q.to)
      f.loginAt = {
        ...(q.from && { $gte: new Date(`${q.from}T00:00:00+05:30`) }),
        ...(q.to && { $lte: new Date(`${q.to}T23:59:59.999+05:30`) }),
      };
    const now = new Date();
    const rows = await LoginSession.find(f, "-userAgent")
      .sort("-loginAt")
      .limit(300)
      .lean();
    res.json(
      rows.map((s) => {
        const status = s.logoutAt
          ? "logged_out"
          : s.expiresAt && s.expiresAt <= now
            ? "expired"
            : "active";
        const endedAt =
          s.logoutAt || (status === "expired" ? s.expiresAt : null);
        return {
          ...s,
          status,
          endedAt,
          durationMinutes: endedAt
            ? Math.max(0, Math.round((endedAt - s.loginAt) / 60000))
            : null,
        };
      }),
    );
  } catch (e) {
    next(e);
  }
});

r.put(
  "/:id([0-9a-f]{24})",
  adminOnly,
  async (req, res, next) => {
    try {
      const data = z.object({ cashierAccess: z.boolean() }).parse(req.body);
      const user = await User.findOneAndUpdate(
        { _id: req.params.id, role: "staff" },
        data,
        { new: true, projection: "name email role cashierAccess" },
      ).lean();
      if (!user) return res.status(404).json({ error: "Staff user not found" });
      res.json(user);
    } catch (e) {
      next(e);
    }
  },
);

r.delete("/:id([0-9a-f]{24})", adminOnly, async (req, res, next) => {
  try {
    const user = await User.findOneAndDelete({
      _id: req.params.id,
      role: "staff",
    });
    if (!user) return res.status(404).json({ error: "Cashier not found" });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = r;
