/**
 * POST /api/family/internal/speech-buddy/consent/verify — the
 * SPEECH_BUDDY_DEV_CONSENTS env allow-list is a dev/test fallback only.
 *
 * With NODE_ENV=production the allow-list must never answer "granted": not
 * when the consent table has no row for the learner, and not when the table
 * read fails (the old path fell through to the allow-list on a DB error).
 * Outside production the fallback keeps working for offline tests.
 *
 * No database: the consent table read is a stub, so this runs everywhere.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerSpeechBuddyConsentRoutes } from "../src/routes/speech-buddy-consent.js";

const KEY = "speech-buddy-dev-allowlist-test-key";
const ROUTE = "/api/family/internal/speech-buddy/consent/verify";
const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_KEY", "SPEECH_BUDDY_DEV_CONSENTS"] as const;

/** Consent-table stub: no active row, or a failed read. */
function stubDb(mode: "empty" | "throws") {
  const rows = () => (mode === "throws" ? Promise.reject(new Error("db down")) : Promise.resolve([]));
  const chain: any = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => rows(),
  };
  return { select: () => chain };
}

async function buildApp(mode: "empty" | "throws") {
  const app = Fastify({ logger: false });
  (app as any).db = stubDb(mode);
  await registerSpeechBuddyConsentRoutes(app);
  await app.ready();
  return app;
}

let envSnapshot: Record<string, string | undefined>;
beforeEach(() => {
  envSnapshot = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env.INTERNAL_SERVICE_KEY = KEY;
  process.env.SPEECH_BUDDY_DEV_CONSENTS = "tenant-dev:learner-dev:dev-consent";
});
afterEach(() => {
  for (const [k, v] of Object.entries(envSnapshot)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const verify = (app: any) =>
  app.inject({
    method: "POST",
    url: ROUTE,
    headers: { "x-internal-key": KEY },
    payload: { tenantId: "tenant-dev", learnerId: "learner-dev", ageBand: "6-9" },
  });

for (const mode of ["empty", "throws"] as const) {
  test(`speech-buddy verify ignores SPEECH_BUDDY_DEV_CONSENTS under NODE_ENV=production (table ${mode})`, async () => {
    const app = await buildApp(mode);
    try {
      process.env.NODE_ENV = "production";
      const res = await verify(app);
      assert.equal(res.statusCode, 404, res.payload);
      assert.notEqual(res.json().granted, true);
      assert.equal(res.json().consentRecordId, undefined);
    } finally {
      await app.close();
    }
  });
}

test("speech-buddy verify still honours SPEECH_BUDDY_DEV_CONSENTS outside production", async () => {
  const app = await buildApp("empty");
  try {
    process.env.NODE_ENV = "test";
    const res = await verify(app);
    assert.equal(res.statusCode, 200, res.payload);
    assert.equal(res.json().granted, true);
    assert.equal(res.json().consentRecordId, "dev-consent");
  } finally {
    await app.close();
  }
});
