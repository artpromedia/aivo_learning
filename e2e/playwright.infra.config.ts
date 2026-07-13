import { defineConfig } from "@playwright/test";

/**
 * Real-broker integration config (no web server). Runs ONLY the specs under
 * tests/infra, which import the actual service adapters (integration-svc's
 * BullMQ queue, family-svc / comms-svc realtime bus, apps/web JetStream
 * transport) and exercise them against a REAL Redis + REAL JetStream-enabled
 * NATS provided by the environment:
 *
 *   REDIS_URL=redis://127.0.0.1:6379 \
 *   NATS_URL=nats://127.0.0.1:14222 \
 *   E2E_INFRA=1 npx playwright test --config playwright.infra.config.ts
 *
 * Unlike playwright.config.ts there is deliberately NO webServer block — these
 * specs talk to the brokers directly, so booting apps/web here would only slow
 * the gate down. The `infra-integration` job in .github/workflows/ci.yml runs
 * this config as a BLOCKING check on every push/PR.
 */
export default defineConfig({
  testDir: "./tests/infra",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // No browser, no baseURL: specs use the brokers' client libraries directly.
  projects: [{ name: "infra" }],
});
