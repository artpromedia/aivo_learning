import { test, expect, vi } from "vitest";
import Fastify from "fastify";
import { redactForLogging } from "./safe-logger.js";
const { records } = vi.hoisted(() => ({ records: [] as unknown[] }));
vi.mock("./index.js", () => ({
  createLogger: () => ({
    info: (...v: unknown[]) => records.push(v),
    warn: (...v: unknown[]) => records.push(v),
    error: (...v: unknown[]) => records.push(v),
  }),
  createCounter: () => ({ increment: (...v: unknown[]) => records.push(v) }),
  createHistogram: () => ({ record: (...v: unknown[]) => records.push(v) }),
  exportMetrics: () => "",
  REQUEST_ID_HEADER: "x-request-id",
}));
import { registerObservabilityPlugin } from "./fastify-plugin.js";
test("N5 actual Fastify logging hooks use route templates for matched, error and 404 URLs", async () => {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "controlled");
  app.get("/exports/download", async () => "synthetic");
  app.get("/controlled-error", async () => {
    throw new Error("controlled read failure");
  });
  await app.inject("/exports/download?token=synthetic-export-secret");
  await app.inject(
    "/missing/synthetic-export-secret?token=synthetic-export-secret",
  );
  await app.inject("/controlled-error?token=synthetic-export-secret");
  expect(JSON.stringify(records)).not.toContain("synthetic-export-secret");
  await app.close();
});
test("N5 logger also masks bearer query strings nested in an unexpected field", () => {
  expect(
    redactForLogging({ unusual: "/exports/download?token=synthetic" }),
  ).toEqual({ unusual: "[redacted]" });
});
