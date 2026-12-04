const r = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const LoginSession = require("../models/LoginSession");
const { Settings } = require("../models/Trade");
const { auth } = require("../middleware/auth");
const wrap = (f) => (q, s, n) => f(q, s, n).catch(n);
r.get(
  "/branding",
  wrap(async (_, res) => {
    const settings = await Settings.findById("main")
      .select("businessName logoUrl")
      .lean();
    res.json({
      businessName: settings?.businessName || "KA Mart",
      logoUrl: settings?.logoUrl || "",
    });
  }),
);
r.post(
  "/login",
  wrap(async (req, res) => {
    const { email, password } = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .parse(req.body);
    const [u, settings] = await Promise.all([
      User.findOne({ email }).select("name email role cashierAccess passwordHash"),
      Settings.findById("main").select("sessionTimeoutHours").lean(),
    ]);
    if (!u || !(await bcrypt.compare(password, u.passwordHash)))
      return res.status(401).json({ error: "Invalid credentials" });
    const sessionTimeoutHours = settings?.sessionTimeoutHours || 2;
    const now = new Date();
    const session = await LoginSession.create({
      user: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      loginAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + sessionTimeoutHours * 3600 * 1000),
      ip: req.ip,
      userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
    });
    res.json({
      token: jwt.sign(
        { id: u._id, role: u.role, sid: session._id },
        process.env.JWT_SECRET,
        { expiresIn: `${sessionTimeoutHours}h` },
      ),
      user: { name: u.name, role: u.role, cashierAccess: u.cashierAccess !== false },
    });
  }),
);
r.post(
  "/logout",
  auth,
  wrap(async (req, res) => {
    if (req.user.sid)
      await LoginSession.updateOne(
        { _id: req.user.sid, user: req.user.id, logoutAt: null },
        { $set: { logoutAt: new Date(), lastSeenAt: new Date() } },
      );
    res.json({ ok: true });
  }),
);
r.post(
  "/change-password",
  auth,
  wrap(async (req, res) => {
    const { current, next } = z
      .object({ current: z.string(), next: z.string().min(10) })
      .parse(req.body);
    const u = await User.findById(req.user.id);
    if (!(await bcrypt.compare(current, u.passwordHash)))
      return res.status(400).json({ error: "Wrong current password" });
    u.passwordHash = await bcrypt.hash(next, 12);
    await u.save();
    res.json({ ok: true });
  }),
);
module.exports = r;
