const { Ledger } = require("../models/Trade");
const { IN_TYPES } = require("./accounting");

// Net ledger movement per account, computed in MongoDB instead of loading
// every transaction into memory. Same rules as accounting.accountBalance:
// reversed entries are ignored, IN_TYPES add, everything else subtracts.
async function netByAccount(match = {}) {
  const rows = await Ledger.aggregate([
    { $match: { ...match, reversed: { $ne: true } } },
    {
      $group: {
        _id: "$account",
        net: {
          $sum: {
            $cond: [
              { $in: ["$type", IN_TYPES] },
              "$amount",
              { $multiply: ["$amount", -1] },
            ],
          },
        },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.net]));
}

module.exports = { netByAccount };
