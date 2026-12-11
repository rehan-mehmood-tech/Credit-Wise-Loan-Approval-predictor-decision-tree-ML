import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 2,
  use: {
    actionTimeout: 12_000,
    baseURL: process.env.CREDITWISE_URL ?? "http://localhost:8501",
    channel: process.env.CREDITWISE_BROWSER || undefined,
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
