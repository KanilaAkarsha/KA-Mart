const { AsyncLocalStorage } = require("node:async_hooks");
const mongoose = require("mongoose");

const storage = new AsyncLocalStorage();
let installed = false;

const currentBusinessId = () => storage.getStore()?.businessId;
const runInBusiness = (businessId, callback) =>
  storage.run({ businessId: String(businessId) }, callback);

function install() {
  if (installed) return;
  installed = true;
  mongoose.set("applyPluginsToChildSchemas", false);
  mongoose.plugin((schema) => {
    if (schema.options.globalBusiness) return;
    schema.add({ businessId: { type: String, index: true } });
    if (schema.options.collection !== "users") {
      for (const [path, definition] of Object.entries(schema.paths)) {
        if (!definition.options.unique) continue;
        const options = {
          unique: definition.options.unique,
          ...(definition.options.sparse && {
            partialFilterExpression: { [path]: { $exists: true } },
          }),
        };
        definition.options.unique = false;
        definition._index = null;
        schema.index({ businessId: 1, [path]: 1 }, options);
      }
    }
    schema._indexes = schema._indexes.map(([fields, options]) => {
      if (
        options.unique &&
        schema.options.collection !== "users" &&
        !fields.businessId &&
        !fields._id
      )
        return [{ businessId: 1, ...fields }, options];
      return [fields, options];
    });

    schema.pre("save", function (next) {
      const businessId = currentBusinessId();
      if (!businessId) return next();
      if (this.businessId && this.businessId !== businessId)
        return next(new Error("Cannot write data outside the active business"));
      this.businessId = businessId;
      const modelName = this.constructor.modelName;
      if (modelName === "Counter" && this._id && businessId !== "main") {
        const key = String(this._id);
        if (!key.startsWith(`${businessId}:`))
          this._id = `${businessId}:${key}`;
      }
      if (modelName === "BusinessSettings") this._id = businessId;
      next();
    });

    schema.pre("insertMany", function (next, documents) {
      const businessId = currentBusinessId();
      if (!businessId) return next();
      const modelName = this.modelName;
      for (const document of documents) {
        if (document.businessId && document.businessId !== businessId)
          return next(new Error("Cannot write data outside the active business"));
        document.businessId = businessId;
        if (modelName === "BusinessSettings") document._id = businessId;
        if (modelName === "Counter" && businessId !== "main" && document._id) {
          const key = String(document._id);
          if (!key.startsWith(`${businessId}:`))
            document._id = `${businessId}:${key}`;
        }
      }
      next();
    });

    schema.pre(
      [
        "find",
        "findOne",
        "count",
        "countDocuments",
        "distinct",
        "update",
        "updateOne",
        "updateMany",
        "replaceOne",
        "findOneAndUpdate",
        "findOneAndReplace",
        "findOneAndDelete",
        "findOneAndRemove",
        "deleteOne",
        "deleteMany",
      ],
      function () {
        const businessId = currentBusinessId();
        if (!businessId) return;
        const modelName = this.model.modelName;
        const query = this.getQuery();
        if (modelName === "BusinessSettings" && query._id === "main")
          query._id = businessId;
        if (modelName === "Counter" && businessId !== "main") {
          const prefix = `${businessId}:`;
          const rewrite = (value) =>
            typeof value === "string" && !value.startsWith(prefix)
              ? `${prefix}${value}`
              : value;
          if (typeof query._id === "string") query._id = rewrite(query._id);
          else if (query._id?.$in)
            query._id.$in = query._id.$in.map(rewrite);
        }
        this.setQuery({ $and: [query, { businessId }] });
        if (this.getOptions().upsert) {
          const update = this.getUpdate() || {};
          const operators = Object.keys(update).some((key) => key.startsWith("$"));
          if (operators)
            update.$setOnInsert = {
              ...(update.$setOnInsert || {}),
              businessId,
            };
          else update.businessId = businessId;
          this.setUpdate(update);
        }
      },
    );

    schema.pre("aggregate", function () {
      const businessId = currentBusinessId();
      if (!businessId || this._model.modelName === "Business") return;
      const match = { $match: { businessId } };
      const pipeline = this.pipeline();
      if (pipeline[0]?.$geoNear) {
        pipeline[0].$geoNear.query = {
          ...(pipeline[0].$geoNear.query || {}),
          businessId,
        };
      } else {
        pipeline.unshift(match);
      }
    });
  });
}

install();
module.exports = { currentBusinessId, runInBusiness, install };
