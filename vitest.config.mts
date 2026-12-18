import { randomBytes } from "node:crypto";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}", "tests/server/**/*.test.ts"],
    // A new key each time. Health, papers and planning can't be kept without one.
    // Every file starts its own database, which is slow when they all start at once.
    hookTimeout: 60_000,
    testTimeout: 30_000,
    env: { DATA_KEY: randomBytes(32).toString("base64") },
  },
});
