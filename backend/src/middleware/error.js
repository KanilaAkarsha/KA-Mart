exports.notFound = (req, res) => res.status(404).json({ error: "Not found" });
exports.errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.name === "ZodError")
    return res
      .status(400)
      .json({ error: "Validation failed", details: err.issues });
  if (err.code === 11000)
    return res.status(409).json({
      error: "Duplicate record (invoice, SKU or payment already processed)",
    });
  if (err.name === "CastError")
    return res.status(400).json({ error: `Invalid ${err.path || "id"}` });
  if (err.name === "ValidationError" || err.name === "MulterError")
    return res.status(400).json({ error: err.message });
  if (err.type === "entity.parse.failed" || err.type === "entity.too.large")
    return res.status(err.status || 400).json({ error: err.message });
  // Database / network failures are server faults, not bad requests.
  const infra = /^Mongo|^MongooseServerSelection/.test(err.name || "");
  const status = err.status || err.statusCode || (infra ? 503 : 400);
  if (status >= 500) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
    return res.status(status).json({
      error: infra
        ? "Database temporarily unavailable. Please try again."
        : "Internal server error",
    });
  }
  res.status(status).json({ error: err.message });
};
