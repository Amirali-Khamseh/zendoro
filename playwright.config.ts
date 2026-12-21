import { defineConfig, devices } from "@playwright/test";

// End-to-end tests that drive the real app against the local test backend
// (test-backend/, started with docker compose) on phones, tablets and desktop.
//
//   npm run test:e2e                         every device
//   npm run test:e2e -- --project="iPhone SE"  one device
//   npx playwright show-report               screenshots of every screen, per device
//
// The app is built once and served by `vite preview`, pointed at the local
// backend, so nothing here can reach the production API.

const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001";
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // WebKit is heavy: more workers than this starve the browsers on a laptop
  // and turn waits into timeouts.
  workers: process.env.CI ? 2 : 4,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Same clock for every run, so "due in 3 days" style labels are stable.
    timezoneId: "Europe/Berlin",
    locale: "en-US",
  },
  metadata: { apiUrl: API_URL },

  projects: [
    // Phones: the smallest screen still in use, the common sizes on both
    // platforms, the largest, and one held sideways.
    { name: "iPhone SE", use: { ...devices["iPhone SE"] } }, // 320 × 568
    { name: "iPhone SE 3rd gen", use: { ...devices["iPhone SE (3rd gen)"] } }, // 375 × 667
    { name: "iPhone 15", use: { ...devices["iPhone 15"] } }, // 393 × 659
    { name: "iPhone 15 Pro Max", use: { ...devices["iPhone 15 Pro Max"] } }, // 430 × 739
    { name: "Galaxy S24", use: { ...devices["Galaxy S24"] } }, // 360 × 780
    { name: "Pixel 7", use: { ...devices["Pixel 7"] } }, // 412 × 839
    { name: "iPhone 15 landscape", use: { ...devices["iPhone 15 landscape"] } }, // 734 × 343

    // Tablets: below the 768px breakpoint, right on it, and wide.
    { name: "Galaxy Tab S9", use: { ...devices["Galaxy Tab S9"] } }, // 640 × 1024
    { name: "iPad mini", use: { ...devices["iPad Mini"] } }, // 768 × 1024
    { name: "iPad Pro 11 landscape", use: { ...devices["iPad Pro 11 landscape"] } }, // 1194 × 834

    // Desktop, laptop and large monitor.
    { name: "Desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    { name: "Desktop large", use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } } },
  ],

  webServer: [
    {
      // The local test backend and its database. Reused when already up.
      command: "docker compose up --build",
      url: `${API_URL}/user/me`, // 401 without a token, which counts as up
      reuseExistingServer: true,
      timeout: 240_000,
      stdout: "ignore",
    },
    {
      command: `npx vite build --outDir e2e/.dist --emptyOutDir && npx vite preview --outDir e2e/.dist --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: { VITE_API_URL: API_URL },
    },
  ],
});
