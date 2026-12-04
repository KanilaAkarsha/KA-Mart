const r = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const mongoose = require("mongoose");
const crypto = require("node:crypto");
const User = require("../models/User");
const Business = require("../models/Business");
const LoginSession = require("../models/LoginSession");
const { Settings, Account } = require("../models/Trade");
const { auth } = require("../middleware/auth");
const { runInBusiness } = require("../middleware/businessScope");
const wrap = (f) => (q, s, n) => f(q, s, n).catch(n);
const createSession = async (req, res, user) => {
  const businessId = String(user.businessId || "main");
  return runInBusiness(businessId, async () => {
    const settings = await Settings.findById("main")
      .select("sessionTimeoutHours")
      .lean();
    const sessionTimeoutHours = settings?.sessionTimeoutHours || 2;
    const now = new Date();
    const session = await LoginSession.create({
      user: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      loginAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + sessionTimeoutHours * 3600 * 1000),
      ip: req.ip,
      userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
    });
    res.json({
      token: jwt.sign(
        {
          id: user._id,
          role: user.role,
          sid: session._id,
          businessId,
        },
        process.env.JWT_SECRET,
        { expiresIn: `${sessionTimeoutHours}h` },
      ),
      user: {
        name: user.name,
        role: user.role,
        cashierAccess: user.cashierAccess !== false,
      },
    });
  });
};
r.get(
  "/config",
  (_, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || "" }),
);
r.get(
  "/branding",
  wrap(async (_, res) => {
    const settings = await Settings.findById("main")
      .select("businessName logoUrl faviconUrl")
      .lean();
    res.json({
      businessName: settings?.businessName || "KA Mart",
      logoUrl: settings?.logoUrl || "",
      faviconUrl: settings?.faviconUrl || "",
    });
  }),
);
r.post(
  "/login",
  wrap(async (req, res) => {
    const { email, password } = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .parse(req.body);
    const u = await User.findOne({ email: email.toLowerCase() });
    if (!u?.passwordHash || !(await bcrypt.compare(password, u.passwordHash)))
      return res.status(401).json({ error: "Invalid credentials" });
    return createSession(req, res, u);
  }),
);
r.post(
  "/google",
  wrap(async (req, res) => {
    const body = z
      .object({ idToken: z.string().min(1).max(8192) })
      .parse(req.body);
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId)
      return res.status(503).json({ error: "Google sign-in is not configured" });
    const verify = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.idToken)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!verify.ok)
      return res.status(401).json({ error: "Google sign-in could not be verified" });
    const identity = await verify.json();
    if (
      identity.aud !== clientId ||
      identity.email_verified !== "true" ||
      !identity.sub ||
      !identity.email
    )
      return res
        .status(401)
        .json({ error: "Google account could not be verified" });

    let user = await User.findOne({ email: identity.email.toLowerCase() });
    if (user) {
      if (user.googleId && user.googleId !== identity.sub)
        return res.status(409).json({ error: "This email is linked to another Google account" });
      user.googleId = identity.sub;
      await user.save();
      return createSession(req, res, user);
    }

    return res.status(202).json({
      businessRequired: true,
      registrationToken: jwt.sign(
        {
          purpose: "business-registration",
          sub: identity.sub,
          email: identity.email.toLowerCase(),
          name: identity.name || "",
        },
        process.env.JWT_SECRET,
        { expiresIn: "10m" },
      ),
    });
  }),
);
r.post(
  "/google/create-business",
  wrap(async (req, res) => {
    const body = z
      .object({
        registrationToken: z.string().min(1).max(4096),
        businessName: z.string().trim().min(1).max(100),
      })
      .parse(req.body);
    let registration;
    try {
      registration = jwt.verify(body.registrationToken, process.env.JWT_SECRET);
    } catch {
      return res
        .status(401)
        .json({ error: "Google verification expired. Start again from sign in." });
    }
    if (
      registration.purpose !== "business-registration" ||
      !registration.sub ||
      !registration.email
    )
      return res.status(401).json({ error: "Invalid business registration" });
    if (await User.findOne({ email: registration.email }))
      return res.status(409).json({
        error: "This Google account already has access to a business. Sign in instead.",
      });

    const businessId = new mongoose.Types.ObjectId().toString();
    await Business.create({ _id: businessId, name: body.businessName });
    let user;
    try {
      user = await runInBusiness(businessId, async () =>
        User.create({
          name: registration.name || body.businessName,
          email: registration.email,
          googleId: registration.sub,
          passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12),
          role: "admin",
        }),
      );
      await runInBusiness(businessId, () =>
        Settings.create({
          _id: businessId,
          businessName: body.businessName,
        }),
      );
      await runInBusiness(businessId, () =>
        Account.create({ name: "Cash", type: "cash", opening: 0 }),
      );
      await Business.updateOne(
        { _id: businessId },
        { $set: { owner: user._id } },
      );
    } catch (error) {
      await Promise.all(
        Object.values(mongoose.models)
          .filter((model) => model.modelName !== "Business")
          .map((model) => model.collection.deleteMany({ businessId })),
      );
      await Business.deleteOne({ _id: businessId });
      throw error;
    }
    return res.status(201).json({
      businessName: body.businessName,
      message: "Business created. Sign in with Google to continue.",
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
