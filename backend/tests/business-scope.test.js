const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { runInBusiness } = require("../src/middleware/businessScope");
const { Settings } = require("../src/models/Trade");

const ScopedRecord = mongoose.model(
  "BusinessScopeTestRecord",
  new mongoose.Schema({
    reference: { type: String, unique: true },
    value: String,
  }),
);

test("scopes reads and aggregation pipelines to the active business", async () => {
  const originalFind = ScopedRecord.collection.find;
  const originalAggregate = ScopedRecord.collection.aggregate;
  let filter;
  let pipeline;
  ScopedRecord.collection.find = (query) => {
    filter = query;
    return { toArray: async () => [] };
  };
  ScopedRecord.collection.aggregate = (stages) => {
    pipeline = stages;
    return { toArray: async () => [] };
  };
  try {
    await runInBusiness("tenant-a", () =>
      ScopedRecord.find({ value: "private" }).exec(),
    );
    await runInBusiness("tenant-b", () =>
      ScopedRecord.aggregate([{ $count: "total" }]).exec(),
    );
    assert.deepEqual(filter, {
      $and: [{ value: "private" }, { businessId: "tenant-a" }],
    });
    assert.deepEqual(pipeline[0], { $match: { businessId: "tenant-b" } });
  } finally {
    ScopedRecord.collection.find = originalFind;
    ScopedRecord.collection.aggregate = originalAggregate;
  }
});

test("scopes upserts and rejects saves explicitly targeting another business", async () => {
  const originalUpdateOne = ScopedRecord.collection.updateOne;
  let update;
  ScopedRecord.collection.updateOne = async (filter, changes) => {
    update = { filter, changes };
    return {
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
      upsertedCount: 1,
      upsertedId: new mongoose.Types.ObjectId(),
    };
  };
  try {
    await runInBusiness("tenant-a", () =>
      ScopedRecord.updateOne(
        { reference: "ref-1" },
        { $set: { value: "private" } },
        { upsert: true },
      ).exec(),
    );
    assert.deepEqual(update.filter, {
      $and: [{ reference: "ref-1" }, { businessId: "tenant-a" }],
    });
    assert.equal(update.changes.$setOnInsert.businessId, "tenant-a");
    await assert.rejects(
      runInBusiness("tenant-b", () =>
        new ScopedRecord({ businessId: "tenant-a" }).save(),
      ),
      /outside the active business/,
    );
  } finally {
    ScopedRecord.collection.updateOne = originalUpdateOne;
  }
});

test("constrains unique record keys to each business", () => {
  assert.ok(
    ScopedRecord.schema
      .indexes()
      .some(
        ([keys, options]) =>
          options.unique &&
          keys.businessId === 1 &&
          keys.reference === 1,
      ),
  );
  assert.equal(
    ScopedRecord.schema
      .indexes()
      .some(([keys]) => keys.reference === 1 && !keys.businessId),
    false,
  );
});

test("routes the legacy settings key to the active business document", async () => {
  const originalFindOne = Settings.collection.findOne;
  let filter;
  Settings.collection.findOne = async (query) => {
    filter = query;
    return null;
  };
  try {
    await runInBusiness("tenant-settings", () =>
      Settings.findById("main").lean().exec(),
    );
    assert.deepEqual(filter, {
      $and: [
        { _id: "tenant-settings" },
        { businessId: "tenant-settings" },
      ],
    });
  } finally {
    Settings.collection.findOne = originalFindOne;
  }
});
