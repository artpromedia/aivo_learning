/**
 * LJ WS2, finding B-13 (P1): parent insights are filtered by role.
 *
 * Route: GET /api/assessments/parent/:learnerId/insights (assessment-svc),
 * reached from the web app through /api/bff/assessment/... .
 *
 * Before the fix any ACCEPTED caregiver received the same profile as the
 * parent, including the learner's reported diagnoses and what a teacher or
 * therapist wrote. This suite drives the real route against Postgres with
 * synthetic people only:
 *   - the primary parent and an accepted co-parent get the full profile;
 *   - an accepted caregiver gets the profile with no documented condition and
 *     nothing derived from a teacher's or therapist's submission, and the
 *     response says so (`access.scope = "caregiver_limited"`);
 *   - a pending caregiver and an unrelated adult are refused.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type SeededLearner } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/** Synthetic marker strings: unique, so a leak is found by a plain search. */
const DIAGNOSIS = "Synthetic condition ZQ-41 (fixture)";
const THERAPIST_STRENGTH = "fixture therapist strength marker KP-77";
// Names reading, so the engine sets it against the parent's "confident".
const THERAPIST_CHALLENGE = "reading fluency (fixture therapist challenge marker KP-78)";
const THERAPIST_NOTE = "fixture therapist note marker KP-79";
const TEACHER_STRENGTH = "fixture teacher strength marker TR-11";
const TEACHER_NOTE = "fixture teacher observation marker TR-12";
const PROFESSIONAL_MARKERS = [THERAPIST_STRENGTH, THERAPIST_CHALLENGE, THERAPIST_NOTE, TEACHER_STRENGTH, TEACHER_NOTE];

let fx: BaselineRunFixture;
let learner: SeededLearner;
let caregiverToken = "";
let pendingCaregiverToken = "";
let coParentToken = "";
let strangerToken = "";

const insights = (token: string) => fx.get(`/api/assessments/parent/${learner.learnerId}/insights`, token);

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "LJ WS2 B-13 (synthetic)");
  learner = await fx.seedLearner({ gradeLevel: "4", parentAssessment: false });

  // The parent's intake, through the real route, with a reported diagnosis.
  const intake = await fx.app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fx.parentToken}` },
    payload: {
      learnerId: learner.learnerId,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      diagnoses: [DIAGNOSIS],
      sections: { reading: { comfort: "confident" } },
    },
  });
  assert.equal(intake.statusCode, 200, intake.body);

  const therapist = await fx.addUser("THERAPIST");
  const teacher = await fx.addUser("TEACHER");
  await fx.db.execute(sql`
    INSERT INTO therapist_assessments
      (tenant_id, learner_id, submitted_by, therapy_discipline, strengths, challenges, communication_notes, observations, completed_at)
    VALUES
      (${fx.tenantId}, ${learner.learnerId}, ${therapist.id}, 'speech',
       ${JSON.stringify([THERAPIST_STRENGTH])}::jsonb, ${JSON.stringify([THERAPIST_CHALLENGE])}::jsonb,
       ${THERAPIST_NOTE}, ${THERAPIST_NOTE}, now())`);
  await fx.db.execute(sql`
    INSERT INTO teacher_assessments
      (tenant_id, learner_id, submitted_by, strengths, challenges, observations, completed_at)
    VALUES
      (${fx.tenantId}, ${learner.learnerId}, ${teacher.id},
       ${JSON.stringify([TEACHER_STRENGTH])}::jsonb, '[]'::jsonb, ${TEACHER_NOTE}, now())`);

  const caregiver = await fx.addUser("CAREGIVER");
  const pending = await fx.addUser("CAREGIVER");
  const coParent = await fx.addUser("PARENT");
  const stranger = await fx.addUser("PARENT");
  await fx.db.execute(sql`
    INSERT INTO learner_caregivers (tenant_id, learner_id, caregiver_email, caregiver_user_id, invited_by, relationship, status)
    VALUES (${fx.tenantId}, ${learner.learnerId}, ${caregiver.email}, ${caregiver.id}, ${fx.parentId}, 'grandparent', 'ACCEPTED'),
           (${fx.tenantId}, ${learner.learnerId}, ${pending.email}, ${pending.id}, ${fx.parentId}, 'aunt', 'PENDING')`);
  await fx.db.execute(sql`
    INSERT INTO learner_parents (tenant_id, learner_id, user_id, parent_email, status, invited_by)
    VALUES (${fx.tenantId}, ${learner.learnerId}, ${coParent.id}, ${coParent.email}, 'ACCEPTED', ${fx.parentId})`);
  caregiverToken = await fx.token({ sub: caregiver.id, role: "CAREGIVER" });
  pendingCaregiverToken = await fx.token({ sub: pending.id, role: "CAREGIVER" });
  coParentToken = await fx.token({ sub: coParent.id, role: "PARENT" });
  strangerToken = await fx.token({ sub: stranger.id, role: "PARENT" });
});

after(async () => {
  if (SKIP) return;
  await fx.db.execute(sql`DELETE FROM therapist_assessments WHERE learner_id = ${learner.learnerId}`);
  await fx.db.execute(sql`DELETE FROM learner_functioning_levels WHERE learner_id = ${learner.learnerId}`);
  await fx.cleanup();
});

test("B-13: the primary parent reads the documented condition and the professionals' input", { skip: SKIP }, async () => {
  const res = await insights(fx.parentToken);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as { profile: { documentedConditions: Array<{ label: string }> }; access: { scope: string; viewer: string } };
  assert.deepEqual(body.profile.documentedConditions.map((d) => d.label), [DIAGNOSIS]);
  assert.equal(body.access.scope, "full");
  assert.equal(body.access.viewer, "parent");
  // The control for the caregiver test below: the parent's profile quotes the
  // therapist's challenge (a parent-versus-therapist disagreement on reading),
  // so its absence there is the filter and not an empty row.
  assert.ok(res.body.includes(THERAPIST_CHALLENGE), "the parent's profile quotes the therapist's challenge");
});

test("B-13: an accepted co-parent has the parent's standing", { skip: SKIP }, async () => {
  const res = await insights(coParentToken);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as { profile: { documentedConditions: unknown[] }; access: { scope: string } };
  assert.equal(body.profile.documentedConditions.length, 1);
  assert.equal(body.access.scope, "full");
});

test("B-13: an accepted caregiver gets no diagnosis and no professional note", { skip: SKIP }, async () => {
  const res = await insights(caregiverToken);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as {
    profile: { documentedConditions: unknown[]; contradictions: unknown[]; boundary: { isDiagnostic: boolean } };
    access: { scope: string; viewer: string; withheld: string[] };
  };
  assert.deepEqual(body.profile.documentedConditions, []);
  assert.ok(!res.body.includes(DIAGNOSIS), "the reported diagnosis is nowhere in the response");
  for (const marker of PROFESSIONAL_MARKERS) {
    assert.ok(!res.body.includes(marker), `"${marker}" is nowhere in the caregiver's response`);
  }
  assert.equal(body.access.viewer, "caregiver");
  assert.equal(body.access.scope, "caregiver_limited");
  assert.deepEqual(body.access.withheld, ["documented_conditions", "professional_notes"]);
  assert.deepEqual(
    body.profile.contradictions,
    [],
    "no parent-versus-professional disagreement is shown, because no professional input was read",
  );
  assert.equal(body.profile.boundary.isDiagnostic, false, "the rest of the profile is still served");

  // The sensitive read is audited with the role it was served to.
  const audits = await fx.rows<{ details: Record<string, unknown> }>(sql`
    SELECT details FROM audit_events
     WHERE tenant_id = ${fx.tenantId} AND event_type = 'PARENT_INSIGHT_GENERATED'
       AND details->>'viewer' = 'caregiver'`);
  assert.equal(audits.length, 1, "one audited caregiver read");
  assert.equal(audits[0].details.limitedView, true);
  assert.equal(audits[0].details.informantCount, 0);
  assert.equal(audits[0].details.documentedConditions, 0);
});

test("B-13: a pending caregiver and an unrelated adult are refused", { skip: SKIP }, async () => {
  assert.equal((await insights(pendingCaregiverToken)).statusCode, 403);
  assert.equal((await insights(strangerToken)).statusCode, 403);
});
