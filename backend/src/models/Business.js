require("../middleware/businessScope");
const { Schema, model } = require("mongoose");

const schema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "businesses", globalBusiness: true },
);
module.exports = model("Business", schema);
