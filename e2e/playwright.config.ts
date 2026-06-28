import { defineConfig } from "@playwright/test";
import path from "node:path";

/**
 * Black-box API E2E config. These specs hit the running BFF over HTTP and assert the deny-by-default
 * RBAC envelope (401/403) and real response shapes — no browser is used, so no browser binaries are
 * required (the `request` fixture is enough).
 *
 * `webServer` boots apps/web from the repo root. The default is `next dev`; override with
 * E2E_WEB_CMD (e.g. a prebuilt `next start`). A dedicated PGLITE_DATA_DIR keeps the E2E database
 * isolated from a developer's local `.aivo-data`; the server auto-migrates + seeds the demo tenant
 * on first request, so the seeded roster (liam, maya, …) is available.
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://127.0.0.1:${PORT}`;
const repoRoot = path.join(__dirname, "..");

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    extraHTTPHeaders: { "content-type": "application/json" },
    trace: "retain-on-failure",
  },
  // Single non-browser project: specs use the APIRequestContext only.
  projects: [{ name: "api" }],
  webServer: {
    command: process.env.E2E_WEB_CMD ?? "pnpm --filter @aivo/web dev",
    cwd: repoRoot,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      // Pass the runner's env through so the real-infra job can hand the web
      // server NATS_URL + NATS_JETSTREAM=on (see e2e/tests/realinfra). The two
      // pins below always win for test isolation.
      ...(process.env as Record<string, string>),
      PORT: String(PORT),
      PGLITE_DATA_DIR: path.join(__dirname, ".aivo-e2e-data"),
    },
  },
});
