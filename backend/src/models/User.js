require("../middleware/businessScope");
const { Schema, model } = require("mongoose");
module.exports = model(
  "User",
  new Schema(
    {
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true, lowercase: true },
      passwordHash: { type: String, required: true },
      googleId: { type: String, unique: true, sparse: true },
      role: { type: String, enum: ["admin", "staff"], default: "staff" },
      cashierAccess: { type: Boolean, default: true },
    },
    { timestamps: true, collection: "users" },
  ),
);
