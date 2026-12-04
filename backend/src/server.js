require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app"); // loads every model
const migrateBusinesses = require("./scripts/migrateBusinesses");
if (!process.env.JWT_SECRET || !process.env.MONGODB_URI)
  throw new Error("Set MONGODB_URI and JWT_SECRET in .env");
if (
  process.env.NO_TRANSACTIONS === "1" &&
  process.env.NODE_ENV === "production"
)
  throw new Error("NO_TRANSACTIONS must never be used in production");

mongoose.set("strictQuery", true);
mongoose.connection.on("disconnected", () =>
  console.warn("MongoDB disconnected; the driver will retry"),
);
mongoose.connection.on("reconnected", () => console.log("MongoDB reconnected"));
mongoose.connection.on("error", (e) => console.error("MongoDB error:", e.message));

let server;
const shutdown = (signal, code = 0) => {
  console.log(`${signal} received, shutting down`);
  const force = setTimeout(() => process.exit(code || 1), 10000);
  force.unref();
  (server ? new Promise((r) => server.close(r)) : Promise.resolve())
    .then(() => mongoose.connection.close(false))
    .finally(() => process.exit(code));
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (e) => console.error("Unhandled rejection:", e));
process.on("uncaughtException", (e) => {
  console.error("Uncaught exception:", e);
  shutdown("uncaughtException", 1);
});

mongoose
  .connect(process.env.MONGODB_URI, {
    maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 20,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  })
  .then(migrateBusinesses)
  .then(() => Promise.all(Object.values(mongoose.models).map((m) => m.init()))) // unique indexes must exist before serving traffic
  .then(() => {
    server = app.listen(process.env.PORT || 5000, () =>
      console.log("KA Mart API running"),
    );
    server.on("error", (e) => {
      console.error(
        e.code === "EADDRINUSE"
          ? `Port ${e.port} is already in use (on macOS, AirPlay uses 5000). Set PORT in .env.`
          : `Server error: ${e.message}`,
      );
      process.exit(1);
    });
    server.keepAliveTimeout = 65000; // longer than typical proxy idle timeouts
    server.headersTimeout = 66000;
    server.requestTimeout = 120000; // bill scanning can be slow
  })
  .catch((e) => {
    console.error("Startup failed:", e.message);
    process.exit(1);
  });
