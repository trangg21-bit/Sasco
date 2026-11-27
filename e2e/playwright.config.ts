import { defineConfig, devices } from "@playwright/test";

export const TestOrigin = {
  Frontend: process.env.E2E_BASE_URL ?? "http://localhost:5173",
  Backend: process.env.E2E_API_URL ?? "http://localhost:3001/api",
} as const;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  globalSetup: "./support/preflight.ts",
  reporter: [["list"], ["html", { open: "never" }]],
  outputDir: "./test-results",
  use: {
    baseURL: TestOrigin.Frontend,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 1000 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Intentionally no webServer: these tests use the user's running F5 session.
});
