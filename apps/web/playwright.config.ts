import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry"
  },
  webServer: [
    {
      command: "npx tsx src/index.ts",
      cwd: "../game-server",
      url: "http://localhost:2568/health",
      env: {
        PORT: "2568",
        CLIENT_ORIGIN: "http://localhost:3100",
        LOG_LEVEL: "warn"
      },
      reuseExistingServer: false,
      timeout: 30000
    },
    {
      command: "npx next dev -p 3100",
      cwd: ".",
      url: "http://localhost:3100",
      env: {
        NEXT_PUBLIC_GAME_SERVER_URL: "http://localhost:2568",
        NEXT_PUBLIC_GAME_WS_URL: "ws://localhost:2568"
      },
      reuseExistingServer: false,
      timeout: 60000
    }
  ],
  projects: [
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } }
    }
  ]
});
