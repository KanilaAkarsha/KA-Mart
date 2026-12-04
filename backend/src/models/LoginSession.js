require("../middleware/businessScope");
const { Schema, model } = require("mongoose");
// One record per login. logoutAt is set on "Log out"; a session that was
// never logged out ends when it expires (shown as "Session expired").
const S = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: String,
    email: String,
    role: String,
    loginAt: { type: Date, default: Date.now },
    expiresAt: Date,
    lastSeenAt: Date,
    logoutAt: Date,
    ip: String,
    userAgent: String,
  },
  { versionKey: false },
);
S.index({ loginAt: -1 });
S.index({ user: 1, loginAt: -1 });
module.exports = model("LoginSession", S);
