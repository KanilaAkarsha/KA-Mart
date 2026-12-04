import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.js"],
    environmentOptions: { jsdom: { url: "http://localhost:5173" } },
    testTimeout: 20000,
  },
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunk: app deploys don't force re-downloading React.
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom", "axios"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5001",
      "/uploads": "http://localhost:5001",
    },
  },
});
