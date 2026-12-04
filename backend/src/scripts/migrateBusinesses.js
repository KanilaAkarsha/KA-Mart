const mongoose = require("mongoose");
const Business = require("../models/Business");

const LEGACY_BUSINESS_ID = "main";

async function migrateBusinesses() {
  await Business.updateOne(
    { _id: LEGACY_BUSINESS_ID },
    { $setOnInsert: { name: "KA Mart" } },
    { upsert: true },
  );
  for (const model of Object.values(mongoose.models)) {
    if (model.modelName === "Business") continue;
    await model.collection.updateMany(
      { businessId: { $exists: false } },
      { $set: { businessId: LEGACY_BUSINESS_ID } },
    );
    const indexes = await model.collection.indexes().catch((error) => {
      if (error.codeName === "NamespaceNotFound") return [];
      throw error;
    });
    for (const index of indexes) {
      if (
        index.unique &&
        index.name !== "_id_" &&
        !index.key.businessId &&
        model.modelName !== "User"
      )
        await model.collection.dropIndex(index.name);
    }
  }
}

module.exports = migrateBusinesses;
