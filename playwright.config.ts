import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: ["tests/e2e/.auth/**"],
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60000,
  retries: 1,
  workers: 1,
  use: {
    baseURL: "http://localhost:3000",
    headless: true,
    screenshot: "only-on-failure",
    trace: "on-first-retry",
    storageState: "tests/.auth/user.json",
  },
  webServer: {
    command: "npx next dev",
    port: 3000,
    reuseExistingServer: true,
  timeout: 120000,
  },
});
