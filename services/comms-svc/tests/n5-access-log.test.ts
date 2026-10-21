import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import {
  registerObservabilityPlugin,
  redactForLogging,
} from "@aivo/observability";

test("N5 actual Fastify hooks and metrics use registered templates for matched/error/404 token URLs", async () => {
  const records: unknown[] = [];
  const record = (...values: unknown[]) => {
    records.push(values);
  };
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "controlled", {
    logger: { info: record, warn: record, error: record, debug: record } as any,
  });
  app.get("/exports/download", async () => "synthetic");
  app.get("/controlled-error", async () => {
    throw new Error("controlled read failure");
  });
  await app.inject("/exports/download?token=synthetic-export-secret");
  await app.inject(
    "/missing/synthetic-export-secret?token=synthetic-export-secret",
  );
  await app.inject("/controlled-error?token=synthetic-export-secret");
  assert.ok(!JSON.stringify(records).includes("synthetic-export-secret"));
  const metrics = await app.inject("/metrics");
  assert.ok(!metrics.body.includes("synthetic-export-secret"));
  await app.close();
});
test("N5 bearer query strings redact even in an unexpected log field", () => {
  assert.deepEqual(
    redactForLogging({ unusual: "/exports/download?token=synthetic" }),
    { unusual: "[redacted]" },
  );
});
