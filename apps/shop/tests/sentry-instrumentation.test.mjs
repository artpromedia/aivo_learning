// SEC-3 error tracking for the shop: Sentry is off unless a DSN is set, and the
// options it would start with carry the shared scrubber and no default PII.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSentryOptionsFromEnv } from "@aivo/observability/sentry-options";
import { scrubSentryBreadcrumb, scrubSentryEvent } from "@aivo/observability/sentry-scrub";
import { initServerSentry } from "../src/sentry.server.config.ts";

const read = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

test("server Sentry is off without SENTRY_DSN (the SDK is never imported)", async () => {
  const previous = process.env.SENTRY_DSN;
  delete process.env.SENTRY_DSN;
  try {
    assert.equal(await initServerSentry(), false);
  } finally {
    if (previous !== undefined) process.env.SENTRY_DSN = previous;
  }
});

test("with a DSN the shop's options run the scrubber and send no default PII", () => {
  const options = buildSentryOptionsFromEnv("shop", { SENTRY_DSN: "https://k@o1.ingest.example.io/1" });
  assert.equal(options.beforeSend, scrubSentryEvent);
  assert.equal(options.beforeSendTransaction, scrubSentryEvent);
  assert.equal(options.beforeBreadcrumb, scrubSentryBreadcrumb);
  assert.equal(options.sendDefaultPii, false);
  assert.match(read("sentry.server.config.ts"), /buildSentryOptionsFromEnv\(SERVICE, process\.env\)/);
  assert.match(read("sentry.server.config.ts"), /const SERVICE = "shop";/);
});

test("instrumentation hooks are wired and guarded", () => {
  const instrumentation = read("instrumentation.ts");
  assert.match(instrumentation, /process\.env\.NEXT_RUNTIME === "nodejs"/);
  assert.match(instrumentation, /initServerSentry\(\)/);
  assert.match(instrumentation, /export async function onRequestError/);
  const client = read("instrumentation-client.ts");
  assert.match(client, /if \(process\.env\.NEXT_PUBLIC_SENTRY_DSN\)/);
  assert.match(client, /initSentryWith\(Sentry, options\)/);
});
