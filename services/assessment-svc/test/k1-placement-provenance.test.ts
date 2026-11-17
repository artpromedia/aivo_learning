/**
 * K1 — placement provenance on GET /api/baseline/:learnerId/placements
 * (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md, K1).
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL; the IX01
 * shape pin stays in ix01-contract-placements.test.ts). Seeds learners the
 * way ix01 does and asserts the ADDITIVE fields:
 *   - a PreK-interim learner answers measuredBand "PRE_K", placementSource
 *     "prek_observational_interim", transitionedFromPreK null, and the
 *     status map as stored;
 *   - after `buildBaselineAlignmentPatch` replaced the interim (a school-
 *     grade finalize), the same learner answers measuredBand "K",
 *     transitionedFromPreK { at, prekObservationStatuses }, placementSource
 *     "baseline_theta" — and `learnerIsPrek` reads false, so a PreK
 *     observation recorded afterwards no longer writes the alignment;
 *   - a learner with no placement at all answers measuredBand = gradeBand,
 *     placementSource null, an empty status map.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  buildBaselineAlignmentPatch,
  buildPrekObservationalAlignmentPatch,
} from "../src/services/curriculum-alignment.js";
import { learnerIsPrek } from "../src/services/prek-observation-evidence.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let parentToken = "";
const tenantId = randomUUID();
const parentId = randomUUID();
const prekLearnerId = randomUUID();
const prekUserId = randomUUID();
const bareLearnerId = randomUUID();
const bareUserId = randomUUID();
const env: Record<string, string | undefined> = {};
const PREK_SUBITIZE = "aivo.math.prek.subitize-to-three";

function setEnv(name: string, value: string | undefined): void {
  if (!(name in env)) env[name] = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

async function seedLearner(learnerId: string, userId: string, gradeLevel: string, alignment: Record<string, unknown>) {
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'K1 Learner User', 'LEARNER')`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, curriculum_alignment)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'K1 Learner', ${gradeLevel}, ${JSON.stringify(alignment)}::jsonb)
  `);
  await db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${tenantId}, ${learnerId}, 'learner', 'child_data_collection', true, ${parentId}, 'parent', 'in_app_attestation')
  `);
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, ${parentId}, 'parent',
       true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())
  `);
}

before(async () => {
  if (SKIP) return;
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();

  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'K1 Provenance Tenant', 'B2C_FAMILY')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'K1 Parent User', 'PARENT')`);
  const interim = buildPrekObservationalAlignmentPatch({
    currentAlignment: { grade_band: "K" },
    now: new Date("2026-09-01T12:00:00.000Z"),
    prekObservation: { statuses: { math: "observed_independent", reading: "emerging" }, evidenceCount: 4 },
  }).alignment;
  await seedLearner(prekLearnerId, prekUserId, "K", interim);
  await seedLearner(bareLearnerId, bareUserId, "2", {});
  parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const cleanups = [
    sql`DELETE FROM prek_observation_evidence WHERE learner_id IN (${prekLearnerId}, ${bareLearnerId})`,
    sql`DELETE FROM parent_assessments WHERE learner_id IN (${prekLearnerId}, ${bareLearnerId})`,
    sql`DELETE FROM consents WHERE subject_id IN (${prekLearnerId}, ${bareLearnerId})`,
    sql`DELETE FROM learners WHERE id IN (${prekLearnerId}, ${bareLearnerId})`,
    sql`DELETE FROM users WHERE id IN (${prekUserId}, ${bareUserId}, ${parentId})`,
    sql`DELETE FROM tenants WHERE id = ${tenantId}`,
  ];
  for (const q of cleanups) {
    try {
      await db.execute(q);
    } catch {
      // Best-effort cleanup of a disposable test database.
    }
  }
  await app?.close?.();
});

const placements = (learnerId: string) =>
  app.inject({
    method: "GET",
    url: `/api/baseline/${learnerId}/placements`,
    headers: { authorization: `Bearer ${parentToken}` },
  });

test("K1: the PreK interim answers measuredBand PRE_K with its source and no transition", { skip: SKIP }, async () => {
  const res = await placements(prekLearnerId);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.gradeBand, "K");
  assert.equal(body.measuredBand, "PRE_K");
  assert.equal(body.placementSource, "prek_observational_interim");
  assert.equal(body.transitionedFromPreK, null);
  assert.equal(body.deliveryLevelsStatus.math, "not_measured");
  assert.ok(Object.keys(body.deliveryLevelsStatus).length >= 7, "every tutor subject's stored status");
  assert.ok(Object.values(body.deliveryLevelsStatus).every((s) => s === "not_measured"), "the interim measures nothing");
  assert.ok(Array.isArray(body.placements) && body.placements.length >= 7);
});

test("K1: after a school-grade finalize the same learner answers measuredBand K with the transition record; later PreK observations leave the alignment alone", { skip: SKIP }, async () => {
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [before] = await db.select().from(learners).where(eq(learners.id, prekLearnerId));
  assert.equal(learnerIsPrek(before), true);

  // What the finalize writer applies (applyBaselineDeliveryLevel → buildBaselineAlignmentPatch).
  const finalizedAt = new Date("2026-11-08T12:00:00.000Z");
  const patch = buildBaselineAlignmentPatch({
    currentAlignment: before.curriculumAlignment,
    gradeLevel: before.gradeLevel,
    theta: 0.3,
    subjectThetas: { math: 0.4, ela: 0.1 },
    now: finalizedAt,
    placement: { bankSubjectItemCounts: { math: 40, reading: 40 }, placementFloor: 8 },
  });
  assert.equal(patch.ok, true);
  if (!patch.ok) return;
  await db.update(learners).set({ curriculumAlignment: patch.patch.alignment }).where(eq(learners.id, prekLearnerId));

  const res = await placements(prekLearnerId);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.gradeBand, "K");
  assert.equal(body.measuredBand, "K", "the measured band is the grade band after the transition");
  assert.equal(body.placementSource, "baseline_theta");
  assert.deepEqual(body.transitionedFromPreK, {
    at: finalizedAt.toISOString(),
    prekObservationStatuses: { math: "observed_independent", reading: "emerging" },
  });
  assert.equal(body.deliveryLevelsStatus.math, "sufficient");
  assert.equal(body.deliveryLevelsStatus.reading, "sufficient");
  assert.equal(body.deliveryLevelsStatus.coding, "not_measured");
  const byKey = Object.fromEntries(body.placements.map((p: any) => [p.subjectKey, p]));
  assert.equal(byKey.math.status, "sufficient");
  assert.equal(byKey.math.deliveryBand, "K");

  // learnerIsPrek reads false → a PreK observation recorded now does not write the alignment.
  const [after] = await db.select().from(learners).where(eq(learners.id, prekLearnerId));
  assert.equal(learnerIsPrek(after), false);
  const obs = await app.inject({
    method: "POST",
    url: "/api/assessment/prek/observations",
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": "k1-after-transition" },
    payload: { learnerId: prekLearnerId, observations: [{ skillId: PREK_SUBITIZE, level: "independent" }] },
  });
  assert.equal(obs.statusCode, 201, obs.body);
  assert.equal(obs.json().alignmentUpdated, false);
  const [unchanged] = await db.select().from(learners).where(eq(learners.id, prekLearnerId));
  assert.deepEqual(unchanged.curriculumAlignment, after.curriculumAlignment, "the alignment is byte-identical");
});

test("K1: a learner with no placement answers measuredBand = gradeBand, no source, an empty status map", { skip: SKIP }, async () => {
  const res = await placements(bareLearnerId);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.gradeBand, "2");
  assert.equal(body.measuredBand, "2");
  assert.equal(body.placementSource, null);
  assert.equal(body.transitionedFromPreK, null);
  assert.deepEqual(body.deliveryLevelsStatus, {});
});
