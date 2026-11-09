/**
 * Every onboarding grade band can START a baseline once a full-coverage
 * approved bank serves (the K-12 v2 bank, review-approved 2026-08-14).
 *
 * The web Add-Learner step stores exactly five gradeLevel values
 * (apps/web GRADE_FROM_BAND): PreK, Grade 1, Grade 4, Grade 7, Grade 10.
 * Under v1-only serving, "Grade 7" and "Grade 10" hit the AIVO-P0-06
 * adequacy gate (503 bank_insufficient) at the LAST onboarding step — the
 * dead-end this branch's typed "unsupported" state made honest. This test
 * pins the other half of the resolution: with the approved v2 bank winning,
 * POST /start serves an item for EVERY band the onboarding UI can produce.
 *
 * DB-backed under prod-like NODE_ENV for the request (the adequacy gate
 * fails closed); skips without AIVO_TEST_DATABASE_URL/DATABASE_URL, and on
 * an ordinary run skips loudly when the database's winning approved bank
 * does not cover all five bands (v1-only databases). Under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 both are FAILURES: the certification leg
 * migrates its database and imports the reviewed v2 bank, so a missing or
 * inadequate bank is a broken run, never a green skip. The refusal side is
 * pinned by baseline-bank-insufficient.test.ts on its own database, so the
 * two complementary tests run together in one leg.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { dbSuiteDatabaseUrl, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/** The five gradeLevel values the web BFF's GRADE_FROM_BAND can write. */
const ONBOARDING_GRADES = ["PreK", "Grade 1", "Grade 4", "Grade 7", "Grade 10"];

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let clearBankCache: (() => void) | null = null;
let flagBefore: string | undefined;
const tenantId = randomUUID();
let parentToken = "";
let parentId = "";
let allBandsCovered = false;

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { loadFrozenBank, clearBankCacheForTest } = await import(
    "../src/services/assessment-bank-db.js"
  );
  const { assessBankCoverage } = await import("../src/services/baseline-bank-readiness.js");
  clearBankCache = clearBankCacheForTest;
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  // Can the winning approved bank measure every onboarding band?
  clearBankCacheForTest();
  const winning = await loadFrozenBank(db);
  allBandsCovered =
    !!winning &&
    ONBOARDING_GRADES.every((g) => assessBankCoverage(winning.items, g).adequate);
  clearBankCacheForTest();

  await db.insert(tenants).values({ id: tenantId, name: "GradeCov Tenant", type: "B2C_FAMILY" } as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "GradeCov Parent", role: "PARENT", email: `gradecov-${randomUUID()}@test.local` } as any)
    .returning();
  parentId = parent.id;
  parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  clearBankCache?.();
  await app?.close();
  await teardown?.();
});

test("every Add-Learner grade band starts a baseline under prod-like serving", { skip: SKIP }, async (t) => {
  // Ordinary runs skip loudly; the certification run FAILS here instead.
  const missing = prerequisiteSkipOrFail(
    allBandsCovered
      ? null
      : "the winning approved bank does not cover all onboarding bands (v1-only DB) — the refusal side is pinned by baseline-bank-insufficient.test.ts; import the approved v2 bank (pnpm assessment:bank:import:v2) to exercise this test",
  );
  if (missing) {
    t.skip(missing);
    return;
  }
  const { users, learners, parentAssessments } = await import("@aivo/db");
  const envBefore = process.env.NODE_ENV;
  clearBankCache?.();
  process.env.NODE_ENV = "staging"; // prod-like: adequacy gate fails closed
  try {
    for (const gradeLevel of ONBOARDING_GRADES) {
      const [lu] = await db
        .insert(users)
        .values({ tenantId, name: `GradeCov ${gradeLevel}`, role: "LEARNER", email: `gradecov-kid-${randomUUID()}@test.local` } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId, userId: lu.id, parentId, name: `GradeCov ${gradeLevel}`, gradeLevel } as any)
        .returning();
      // Guardian consent — readiness fails closed without it (BD-1 item 2).
      const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
      await grantGuardianConsent(db, { learnerId: learner.id, tenantId, parentId });
      await db.insert(parentAssessments).values({
        tenantId,
        learnerId: learner.id,
        submittedBy: parentId,
        submitterRelationship: "parent",
        verifiedEducationDecisionAuthority: true,
        communicationMode: "verbal",
        deviceInteraction: "independent",
        responseMethod: "touch_select",
        responses: { a: 1 },
        completedAt: new Date(),
      } as any);

      const res = await app.inject({
        method: "POST",
        url: `/api/baseline/${learner.id}/start`,
        headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
        payload: { accessPreferences: { readAloud: "onRequest" } },
      });
      assert.equal(
        res.statusCode,
        200,
        `${gradeLevel} must start (got ${res.statusCode}: ${res.body.slice(0, 160)})`,
      );
      const body = res.json();
      assert.ok(body.sessionId, `${gradeLevel}: a session opens`);
      if (gradeLevel === "PreK") {
        // BD-3 item 5 / owner decision H-4: a PreK learner NEVER draws scored
        // K-12 bank items — the start completes immediately as the interim
        // observational session (the full play-based PreK discovery is BD-5).
        assert.equal(body.done, true, `${gradeLevel}: observational completion`);
        assert.equal(body.mode, "prek_observational_interim_v1");
        assert.equal(body.item, undefined, `${gradeLevel}: no scored bank item is served`);
        assert.equal(body.placement?.measuredBand, "PRE_K");
      } else {
        assert.ok(body.item?.prompt, `${gradeLevel}: a first item is served`);
        assert.equal(body.done, false, `${gradeLevel}: the run is live, not instantly done`);
      }
    }
  } finally {
    process.env.NODE_ENV = envBefore;
    clearBankCache?.();
  }
});
