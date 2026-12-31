import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: "only-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [
    { name: "unit", testMatch: "unit/*.spec.ts" },
    { name: "phone", testMatch: "e2e/*.spec.ts", use: { ...devices["Pixel 7"] } },
    { name: "desktop", testMatch: "e2e/*.spec.ts", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    port: PORT,
    timeout: 180_000,
    // Tests answer requests to this address themselves, so they never touch real data.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://cloud.test",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
      NEXT_PUBLIC_APP_PASSWORD: "test-password",
      GEMINI_API_KEY: "",
      NEXT_PUBLIC_GEMINI_API_KEY: "",
      FASTROUTER_API_KEY: "",
    },
  },
});
