/**
 * bank_insufficient start refusal — route-level envelope contract.
 *
 * The onboarding web/mobile clients render this refusal as a typed,
 * NON-RETRYABLE "not available for this grade yet" state (the failure is an
 * operator/bank-content condition; the caller retrying can never clear it).
 * That client branch keys on the body's `code`/`error` + `retryable:false`,
 * so this test pins the envelope the way baseline-readiness-gates pins the
 * 409 prerequisite envelope:
 *
 *   503 { error: "bank_insufficient", code: "bank_insufficient",
 *         retryable: false, gradeBand, blockers: [...] }
 *
 * DB-backed (shared test database, cleans up after itself; skips without
 * AIVO_TEST_DATABASE_URL/DATABASE_URL — same pattern as assessment-bank-db).
 * A low-sorting frozen+approved baseline-core version is inserted so the
 * refusal triggers even on a DB with no imported bank; when the real
 * imported v1 bank is present it outranks this fixture (desc(version)) and
 * refuses "Grade 10" identically, so the assertion holds in both topologies.
 * On a DB whose winning approved bank CAN measure Grade 10 (the K-12 v2
 * bank, review-approved 2026-08-14), the refusal is honestly unreachable at
 * this grade — the test detects that and skips itself rather than assert a
 * state the serving layer no longer produces.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let sqlTag: any;
let clearBankCache: (() => void) | null = null;
let flagBefore: string | undefined;
const tenantId = randomUUID();
let learnerId = "";
let parentToken = "";
let fixtureVersionId = "";
// False when the DB's winning approved bank can measure Grade 10 (approved
// v2 present) — the refusal is then unreachable at this grade and the route
// test skips itself.
let refusalReachable = true;

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase, tenants, users, learners, parentAssessments } =
    await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  sqlTag = sql;
  clearBankCache = clearBankCacheForTest;
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  // Frozen + APPROVED narrow bank: plenty of K-3 coverage, nothing near
  // grade 10. The version sorts BELOW any imported real bank (v0.…), so on a
  // provisioned DB the real bank serves — and refuses "Grade 10" the same way.
  fixtureVersionId = randomUUID();
  await db.execute(sqlTag`
    INSERT INTO assessment_bank_versions
      (id, bank_id, version, content_hash, reviewed_by, reviewed_at, review_state, frozen, frozen_at)
    VALUES
      (${fixtureVersionId}, 'baseline-core', 'v0.0.1-bank-insufficient-test',
       ${"sha256:" + fixtureVersionId.replaceAll("-", "")},
       'bank-insufficient-envelope-test', NOW(), 'approved', true, NOW())
  `);
  const subjects = ["math", "reading"];
  for (let i = 0; i < 10; i += 1) {
    const grade = String(i % 4); // grades 0-3 only — nothing within +/-3 of 10
    await db.execute(sqlTag`
      INSERT INTO assessment_bank_items
        (id, bank_version_id, item_key, subject, skill_id, grade_band, prompt, choices,
         answer_key, irt_a, irt_b, irt_c, calibration_method)
      VALUES
        (${randomUUID()}, ${fixtureVersionId}, ${"bi-test-" + i}, ${subjects[i % 2]},
         ${"bi.skill." + i}, ${grade}, ${"Prompt " + i},
         ${JSON.stringify([{ id: "a", label: "A" }, { id: "b", label: "B" }])}::jsonb,
         'a', 1, 0, 0, 'authored_provisional')
    `);
  }

  // Which approved bank actually wins for this DB, and can it measure
  // Grade 10? With the review-approved K-12 v2 bank imported, the refusal
  // this test pins is (correctly) no longer reachable at this grade.
  const { loadFrozenBank } = await import("../src/services/assessment-bank-db.js");
  const { assessBankCoverage } = await import("../src/services/baseline-bank-readiness.js");
  clearBankCacheForTest();
  const winning = await loadFrozenBank(db);
  if (winning) {
    refusalReachable = !assessBankCoverage(winning.items, "Grade 10").adequate;
  }
  clearBankCacheForTest();

  await db.insert(tenants).values({ id: tenantId, name: "BankGap Tenant", type: "B2C_FAMILY" } as any);
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "BankGap Parent", role: "PARENT", email: `bankgap-${randomUUID()}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId, name: "BankGap Kid", role: "LEARNER", email: `bankgap-kid-${randomUUID()}@test.local` } as any)
    .returning();
  // "Grade 10" is exactly what the web BFF's GRADE_FROM_BAND writes for the
  // Add-Learner "Grades 9-12" band choice.
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: "BankGap Kid", gradeLevel: "Grade 10" } as any)
    .returning();
  learnerId = learner.id;
  await db.insert(parentAssessments).values({
    tenantId,
    learnerId,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: { a: 1 },
    completedAt: new Date(),
  } as any);
  parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  if (fixtureVersionId) {
    await db.execute(sqlTag`DELETE FROM assessment_bank_items WHERE bank_version_id = ${fixtureVersionId}`);
    await db.execute(sqlTag`DELETE FROM assessment_bank_versions WHERE id = ${fixtureVersionId}`);
  }
  clearBankCache?.();
  await app?.close();
  await teardown?.();
});

test("start for a grade the bank cannot measure answers the TYPED, non-retryable 503", { skip: SKIP }, async (t) => {
  if (!refusalReachable) {
    t.skip(
      "the winning approved bank measures Grade 10 (K-12 v2 imported) — the refusal is not reachable at this grade here; it stays covered on fresh/v1-only databases",
    );
    return;
  }
  const envBefore = process.env.NODE_ENV;
  clearBankCache?.();
  process.env.NODE_ENV = "staging"; // prod-like: the adequacy gate fails closed
  let res;
  try {
    res = await app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/start`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: { accessPreferences: { readAloud: "onRequest" } },
    });
  } finally {
    process.env.NODE_ENV = envBefore;
    clearBankCache?.();
  }
  assert.equal(res.statusCode, 503);
  const body = res.json();
  // The envelope the web/mobile "not available for this grade yet" branch
  // keys on — `code` beside `error` (transport surfaces details.code), and
  // an explicit retryable:false so it can never be mistaken for a transient
  // outage or funneled into retry-forever UX.
  assert.equal(body.error, "bank_insufficient");
  assert.equal(body.code, "bank_insufficient");
  assert.equal(body.retryable, false);
  assert.equal(body.gradeBand, "Grade 10");
  assert.ok(Array.isArray(body.blockers) && body.blockers.length > 0, "blockers name the coverage gap");
  // No session row may exist after a refusal (nothing to resume, nothing leaked).
  const { adaptiveBaselineSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.learnerId, learnerId));
  assert.equal(rows.length, 0);
});
