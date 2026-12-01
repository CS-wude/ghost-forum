import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "forum.spec.ts",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5174", trace: "retain-on-failure" },
  projects: [{ name: "real-local", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npm run db:local && npm run seed:local && npm run dev:api",
      url: "http://127.0.0.1:8787/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
    {
      command:
        "npx vite --host 127.0.0.1 --port 5174 --strictPort --bypass-lock",
      env: { VITE_API_URL: "http://127.0.0.1:8787" },
      url: "http://127.0.0.1:5174",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
