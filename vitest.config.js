import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    testTimeout: 15000,
    hookTimeout: 20000,
    reporters: ["default"]
  }
});
