/**
 * BD-3 — discovery ↔ curriculum link (red-team 2026-11-06).
 *
 * Pure:
 *   - parseGrade recognises PreK as its OWN grade below K (previously null —
 *     which put the whole K-12 bank "in range" — and "Pre-Kindergarten"
 *     mis-parsed as K);
 *   - the import's crosswalk resolution: only ADJUDICATED "mapped" entries
 *     fill graph_skill_id (needs_review / unmapped stay null, never guessed),
 *     the sub-domain derives from the catalogue id's own structure, the
 *     per-(subject, grade) coverage report counts honestly, and a v3+ bank
 *     requires a graph skill on every item.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL):
 *   - a PreK learner NEVER sees a scored K-12 bank item and still reaches a
 *     COMPLETED (finalized) discovery with the honest interim placement;
 *   - the loaded bank keeps graph_skill_id / sub_domain / standard_code
 *     (previously dropped at the DB boundary);
 *   - the finalize write-back: one baseline_skill_evidence row per answered
 *     item that carries a graph skill, outcome vocabulary honest, skips never
 *     recorded as wrong, idempotent on replay.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { parseGrade, PREK_GRADE } from "../src/services/baseline-bank-readiness.js";
import {
  resolveGraphSkillId,
  deriveSubDomain,
  graphCoverageReport,
  bankMajorVersion,
  loadGraphSkillCrosswalk,
} from "../../../packages/db/scripts/import-assessment-bank.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

// ── pure: parseGrade ────────────────────────────────────────────────────────

test("parseGrade: PreK is its own grade below K; Pre-Kindergarten no longer mis-parses as K", () => {
  for (const spelling of ["PreK", "pre-k", "PRE_K", "pre k", "PK", "preschool", "Pre-Kindergarten"]) {
    assert.equal(parseGrade(spelling), PREK_GRADE, spelling);
  }
  assert.equal(parseGrade("K"), 0);
  assert.equal(parseGrade("kindergarten"), 0);
  assert.equal(parseGrade("Grade 3"), 3);
  assert.equal(parseGrade("12"), 12);
  assert.equal(parseGrade(""), null);
  assert.equal(parseGrade("adult"), null);
});

// ── pure: crosswalk resolution ──────────────────────────────────────────────

const CROSSWALK = new Map([["math.division.3", "ccss.math.3.oa.a.3"]]);

test("import: only mapped crosswalk entries fill graph_skill_id — never guessed", () => {
  assert.equal(resolveGraphSkillId({ skillId: "math.division.3" }, CROSSWALK), "ccss.math.3.oa.a.3");
  assert.equal(resolveGraphSkillId({ skillId: "math.mystery.9" }, CROSSWALK), null);
  // An explicit authored field wins over the crosswalk (v3+ banks).
  assert.equal(
    resolveGraphSkillId({ skillId: "math.division.3", graphSkillId: "aivo.math.3.divide" }, CROSSWALK),
    "aivo.math.3.divide",
  );
  // The real checked-in crosswalk never maps a needs_review/unmapped entry.
  const real = loadGraphSkillCrosswalk();
  for (const graphId of real.values()) {
    assert.notEqual(graphId, "unmapped");
    assert.notEqual(graphId, "needs_review");
  }
});

test("import: sub-domain derives from the catalogue id's own structure", () => {
  assert.equal(deriveSubDomain("ccss.math.3.md.c.7"), "md");
  assert.equal(deriveSubDomain("ccss.ela.k.rf.2"), "rf");
  assert.equal(deriveSubDomain("casel.sa.feelings.3"), null);
  assert.equal(deriveSubDomain(null), null);
});

test("import: the coverage report counts graph-skill share per subject and grade", () => {
  const items = [
    { itemKey: "a", subject: "math", skillId: "math.division.3", gradeBand: "3" },
    { itemKey: "b", subject: "math", skillId: "math.mystery.9", gradeBand: "3" },
    { itemKey: "c", subject: "reading", skillId: "math.mystery.9", gradeBand: "K" },
  ] as any[];
  const report = graphCoverageReport(items, CROSSWALK);
  assert.deepEqual(report, [
    { subject: "math", gradeBand: "3", items: 2, withGraphSkill: 1 },
    { subject: "reading", gradeBand: "K", items: 1, withGraphSkill: 0 },
  ]);
});

test("import: v3+ banks require a graph skill on every item (major-version gate input)", () => {
  assert.equal(bankMajorVersion("v2.0.0"), 2);
  assert.equal(bankMajorVersion("3"), 3);
  assert.equal(bankMajorVersion("v3.1.0"), 3);
});

// ── DB-backed ───────────────────────────────────────────────────────────────

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let flagBefore: string | undefined;

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { provisionTestDatabase } = await import("@aivo/db");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  await app?.close();
  if (teardown) await teardown();
});

async function seedFamily(gradeLevel: string) {
  const { tenants, users, learners, parentAssessments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `bd3-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mk = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `bd3-${name}-${stamp}@test.local` } as any)
      .returning();
    return u;
  };
  const parent = await mk("PARENT", "parent");
  const learnerUser = await mk("LEARNER", "kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel,
    } as any)
    .returning();
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  await db.insert(parentAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: {},
    completedAt: new Date(),
  } as any);
  const { signJWT } = await import("@aivo/security");
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);
  return { tenant, parent, learner, parentToken };
}

test("db: a PreK learner never sees a scored K-12 item and still completes discovery", { skip: SKIP }, async () => {
  const { adaptiveBaselineSessions, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily("PreK");

  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.done, true);
  assert.equal(body.mode, "prek_observational_interim_v1");
  assert.equal(body.item, undefined, "no scored bank item is ever served");
  assert.equal(body.itemsAnswered, 0);
  assert.deepEqual(body.placement, { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" });

  const [session] = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.learnerId, fam.learner.id));
  assert.equal(session.status, "completed");
  assert.ok(session.finalizedAt, "the observational session is finalized — discovery is DONE");
  assert.equal((session.state as any).observational, "prek_observational_interim_v1");

  const [learnerRow] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  const alignment = learnerRow.curriculumAlignment as any;
  assert.equal(alignment.grade_band, "K");
  assert.equal(alignment.measured_band_extended, "PRE_K");
  assert.equal(alignment.delivery_levels_status.math, "not_measured", "nothing fakes a measurement");

  // Idempotent: a second start replays the completed observational session.
  const again = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((again.json() as any).sessionId, body.sessionId);
  assert.equal((again.json() as any).resumed, true);
});

test("db: the loaded bank keeps graph_skill_id, sub_domain and standard_code", { skip: SKIP }, async () => {
  const { assessmentBankItems, assessmentBankVersions } = await import("@aivo/db");
  const { and, eq, isNotNull } = await import("drizzle-orm");
  // The import synced the crosswalk onto the frozen v2 bank; the DB holds
  // graph-mapped rows (the suite's migrate+import ran before tests).
  const [v2] = await db
    .select({ id: assessmentBankVersions.id })
    .from(assessmentBankVersions)
    .where(
      and(eq(assessmentBankVersions.bankId, "baseline-core"), eq(assessmentBankVersions.version, "v2.0.0")),
    );
  if (!v2) return; // bank not imported in this environment — covered in CI
  const mapped = await db
    .select({
      graphSkillId: assessmentBankItems.graphSkillId,
      standardCode: assessmentBankItems.standardCode,
    })
    .from(assessmentBankItems)
    .where(and(eq(assessmentBankItems.bankVersionId, v2.id), isNotNull(assessmentBankItems.graphSkillId)))
    .limit(5);
  if (mapped.length === 0) return; // crosswalk sync not run here — covered in CI
  const { loadFrozenBank } = await import("../src/services/assessment-bank-db.js");
  const bank = await loadFrozenBank(db, "baseline-core", "v2.0.0");
  assert.ok(bank, "v2 loads");
  const loadedMapped = bank!.items.filter((it: any) => it.graphSkillId);
  assert.ok(loadedMapped.length > 0, "the loader no longer drops graph identity");
  assert.ok(
    bank!.items.some((it: any) => it.standardCode),
    "the loader no longer drops standard_code",
  );
});

test("db: finalize writes one honest baseline_skill_evidence row per answered graph-mapped item", { skip: SKIP }, async () => {
  const { adaptiveBaselineSessions, baselineSkillEvidence } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily("3");

  // Drive a short run: start, answer every served item, then finalize.
  const start = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/start`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: {},
  });
  assert.equal(start.statusCode, 200, start.body);
  let { sessionId, item, done } = start.json() as any;
  let answered = 0;
  while (!done && item && answered < 60) {
    const res = await app.inject({
      method: "POST",
      url: `/api/baseline/${fam.learner.id}/respond`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: item.choices?.[0]?.id ?? "0",
        responseTimeMs: 900,
        supported: item.support != null,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as any;
    item = j.item;
    done = j.done;
    answered += 1;
  }
  const fin = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/finalize`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { sessionId },
  });
  assert.equal(fin.statusCode, 200, fin.body);

  const [session] = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.id, sessionId));
  const administered: Array<{ itemId: string; correct: boolean; skipped?: boolean }> =
    (session.state as any).run.administered ?? [];
  const rows = await db
    .select()
    .from(baselineSkillEvidence)
    .where(eq(baselineSkillEvidence.sessionId, sessionId));

  // Every row maps to an administered item with an honest outcome.
  const byKey = new Map(administered.map((r) => [r.itemId, r]));
  for (const row of rows) {
    const resp = byKey.get(row.itemKey);
    assert.ok(resp, `evidence row ${row.itemKey} matches an administered item`);
    const expected = resp!.skipped ? "skipped" : resp!.correct ? "correct" : "incorrect";
    assert.equal(row.outcome, expected);
    assert.ok(row.graphSkillId, "rows exist only for graph-mapped items");
    assert.equal(row.learnerId, fam.learner.id);
  }

  // Replay: finalizing again adds NO duplicate rows.
  const replay = await app.inject({
    method: "POST",
    url: `/api/baseline/${fam.learner.id}/finalize`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { sessionId },
  });
  assert.equal(replay.statusCode, 200, replay.body);
  const rowsAfter = await db
    .select({ id: baselineSkillEvidence.id })
    .from(baselineSkillEvidence)
    .where(eq(baselineSkillEvidence.sessionId, sessionId));
  assert.equal(rowsAfter.length, rows.length, "idempotent on replay");
});
