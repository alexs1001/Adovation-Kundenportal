import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running app + local Supabase (see README, "E2E-Tests").
 * Expects the app on E2E_BASE_URL (default http://localhost:3000) and the
 * Supabase Mailpit inbox on MAILPIT_URL (default http://127.0.0.1:54324).
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
});
