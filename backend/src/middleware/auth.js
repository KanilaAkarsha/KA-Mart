const jwt = require("jsonwebtoken");
const LoginSession = require("../models/LoginSession");
const { runInBusiness } = require("./businessScope");
// "Last active" is written at most once a minute per session, off the request path.
const seen = new Map();
const touch = (sid) => {
  const now = Date.now();
  if (now - (seen.get(sid) || 0) < 60000) return;
  seen.set(sid, now);
  if (seen.size > 5000) seen.clear();
  LoginSession.updateOne(
    { _id: sid, logoutAt: null },
    { $set: { lastSeenAt: new Date(now) } },
  ).catch(() => {});
};
exports.auth = (req, res, next) => {
  const t = (req.headers.authorization || "").replace("Bearer ", "");
  try {
    req.user = jwt.verify(t, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.user.businessId = String(req.user.businessId || "main");
  return runInBusiness(req.user.businessId, () => {
    if (req.user.sid) touch(String(req.user.sid));
    next();
  });
};
exports.adminOnly = (req, res, next) =>
  req.user.role === "admin"
    ? next()
    : res.status(403).json({ error: "Admin only" });
exports.staffOrAdmin = (req, res, next) =>
  ["admin", "staff"].includes(req.user.role)
    ? next()
    : res.status(403).json({ error: "Invalid user role" });
