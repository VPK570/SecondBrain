import { defineConfig, devices } from "@playwright/test";
import { TIME_ZONE } from "./tests/e2e/fake/sample";
import { SUPABASE_KEY, SUPABASE_URL } from "./tests/e2e/fake/server";

// The tests use a pretend database (tests/e2e/fake) and never touch a real one.
// Their own port, so a server you already have running isn't used by mistake.
const PORT = 3123;
const site = `http://localhost:${PORT}`;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: CI ? 45_000 : 90_000,
  expect: { timeout: CI ? 10_000 : 30_000 },
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 1,
  forbidOnly: CI,
  reporter: CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: site,
    viewport: { width: 412, height: 892 },
    locale: "en-GB",
    timezoneId: TIME_ZONE,
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    // On GitHub the real build is tested. At home, starting in development mode is much lighter.
    command: CI ? `npm run start -- -p ${PORT}` : `npm run dev -- -p ${PORT}`,
    url: `${site}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: SUPABASE_KEY },
  },
});
