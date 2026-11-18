/**
 * GL-A3-1/2 — machine-enforced purposes + effective periods on the
 * canonical consent ledger.
 *
 * Pins:
 *  * the purpose vocabulary is exactly the charter's six (twin-literal
 *    parity against the FROZEN PurposeGrant JSON Schema artifact);
 *  * an unknown purpose is refused at record time, never stored;
 *  * an inverted effective period is refused;
 *  * expiry gates activity: an expired grant answers false from current()
 *    even though revoked_at is NULL (expiry is not revocation — both gates
 *    apply) — proven on the in-memory AND Postgres stores.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
import { randomUUID } from "node:crypto";

import {
  CONSENT_PURPOSES,
  CONSENT_TYPE_PURPOSES,
  DATA_PURPOSES,
  InMemoryConsentStore,
  PostgresConsentStore,
  WHOLE_LEARNER_CONSENT_TYPE_PREFIX,
  isEffectiveAt,
  purposesForConsentType,
} from "../src/services/consent-store.js";

test("purpose vocabulary parity with the frozen contract artifact and speech_capture mapping", () => {
  const artifact = JSON.parse(
    readFileSync(
      join(
        __dirname,
        "..", "..", "..",
        "packages", "aivo-intelligence-contracts", "schemas", "PurposeGrant.schema.json",
      ),
      "utf8",
    ),
  );
  const frozen = artifact.definitions.PurposeGrant.properties.purpose.enum;
  assert.deepEqual([...DATA_PURPOSES], frozen);
  assert.deepEqual(purposesForConsentType("speech_capture"), ["speech-evaluation"]);
  for (const [consentType, purposes] of Object.entries(CONSENT_TYPE_PURPOSES)) {
    for (const p of purposes) {
      assert.ok((CONSENT_PURPOSES as readonly string[]).includes(p));
      if (consentType !== "speech_capture") {
        assert.ok(frozen.includes(p));
      }
    }
  }
});

test("unknown purpose and inverted period are refused at record time", async () => {
  const store = new InMemoryConsentStore();
  await assert.rejects(
    store.record({
      subjectId: randomUUID(),
      consentType: "ai_personalization",
      granted: true,
      purpose: "surveillance",
    }),
    /unknown consent purpose/,
  );
  await assert.rejects(
    store.record({
      subjectId: randomUUID(),
      consentType: "ai_personalization",
      granted: true,
      purpose: "runtime-personalization",
      effectiveFrom: "2026-08-01T00:00:00Z",
      effectiveUntil: "2026-07-01T00:00:00Z",
    }),
    /effectiveUntil/,
  );
});

test("expiry gates activity without revocation (in-memory)", async () => {
  const store = new InMemoryConsentStore();
  const subjectId = randomUUID();
  await store.record({
    subjectId,
    consentType: "ai_personalization",
    granted: true,
    purpose: "runtime-personalization",
    effectiveFrom: "2020-01-01T00:00:00Z",
    effectiveUntil: "2021-01-01T00:00:00Z",
  });
  const current = await store.current(subjectId);
  assert.equal(current.ai_personalization, false, "expired grant authorizes nothing");
  const records = await store.search({ subjectId });
  assert.equal(records[0].revokedAt, null, "expiry is not revocation");
});

test("whole_learner.<topic> consent types resolve to runtime-personalization by prefix (fail closed otherwise)", () => {
  for (const type of ["whole_learner.feelings_checkin", "whole_learner.substance_use", "whole_learner.nutrition_general"]) {
    assert.deepEqual(purposesForConsentType(type), ["runtime-personalization"]);
  }
  // Exact types keep their map entry; the bare prefix, a look-alike without
  // the dot and an unknown type authorize nothing.
  assert.deepEqual(purposesForConsentType("ai_personalization"), ["runtime-personalization"]);
  assert.deepEqual(purposesForConsentType("model_training"), ["cross-tenant-model-training"]);
  assert.deepEqual(purposesForConsentType("whole_learner."), []);
  assert.deepEqual(purposesForConsentType("whole_learner"), []);
  assert.deepEqual(purposesForConsentType("whole_learner_share"), []);
  assert.deepEqual(purposesForConsentType("marketing_blast"), []);
  assert.equal(WHOLE_LEARNER_CONSENT_TYPE_PREFIX, "whole_learner.");
});

test("a whole-learner grant keeps its purpose, policy version and topic row through the store so current() reports it", async () => {
  const store = new InMemoryConsentStore();
  const subjectId = randomUUID();
  const policyVersion = randomUUID();
  const rec = await store.record({
    subjectId,
    consentType: "whole_learner.substance_use",
    granted: true,
    actorRole: "parent",
    method: "parent_app",
    policyVersion,
    purpose: purposesForConsentType("whole_learner.substance_use")[0],
  });
  assert.equal(rec.purpose, "runtime-personalization");
  assert.equal(rec.policyVersion, policyVersion);
  const current = await store.current(subjectId);
  assert.equal(current["whole_learner.substance_use"], true);
  await store.revoke({ subjectId, consentType: "whole_learner.substance_use" });
  assert.equal((await store.current(subjectId))["whole_learner.substance_use"], false);
});

test("isEffectiveAt honors both bounds", () => {
  const rec = { effectiveFrom: "2026-01-01T00:00:00Z", effectiveUntil: "2027-01-01T00:00:00Z" };
  assert.equal(isEffectiveAt(rec, new Date("2026-06-01T00:00:00Z")), true);
  assert.equal(isEffectiveAt(rec, new Date("2025-12-31T23:59:59Z")), false);
  assert.equal(isEffectiveAt(rec, new Date("2027-01-01T00:00:00Z")), false);
  assert.equal(isEffectiveAt({ effectiveFrom: null, effectiveUntil: null }, new Date()), true);
});

test("expiry gates activity without revocation (Postgres)", { skip: !process.env.DATABASE_URL }, async () => {
  const { createDb, consents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const store = new PostgresConsentStore(db);
  const subjectId = randomUUID();
  await store.record({
    subjectId,
    consentType: "ai_personalization",
    granted: true,
    purpose: "runtime-personalization",
    effectiveFrom: "2020-01-01T00:00:00Z",
    effectiveUntil: "2021-01-01T00:00:00Z",
  });
  try {
    const current = await store.current(subjectId);
    assert.equal(current.ai_personalization, false, "expired grant authorizes nothing");
    const rows = await db.select().from(consents).where(eq(consents.subjectId, subjectId));
    assert.equal(rows[0].purpose, "runtime-personalization");
    assert.equal(rows[0].revokedAt, null, "expiry is not revocation");
  } finally {
    await db.delete(consents).where(eq(consents.subjectId, subjectId));
  }
});
