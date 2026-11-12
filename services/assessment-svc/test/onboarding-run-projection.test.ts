/**
 * Next actions that describe the ACTUAL requirement (onboarding projection
 * 1.1, the scoped adult next action, the learner's neutral waiting view),
 * through the real routes against Postgres.
 *
 * Pinned guarantees:
 *   - the run's EXACT state follows a real journey, one typed value with one
 *     permitted resolution: startable → consent_required → running →
 *     responses_complete → finalize_blocked → saved, each correlated with the
 *     exact session, policy pin and revision; a finished-but-unfinalized run
 *     is never projected as "start a baseline";
 *   - AN OLDER GOVERNING REVISION NEVER MARKS A NEW RUN COMPLETE: during a
 *     rebaseline the baseline stage is not complete, the new run's revision
 *     is null and the old profile is reported apart as the prior one;
 *   - ONE REVIEWED DOCUMENT NEVER SATISFIES A DIFFERENT REQUIRED DOCUMENT: a
 *     learner whose policy requires an IEP/504 record AND a support plan needs
 *     two documents on file; the official-record stage completes only when
 *     every required document is met;
 *   - the SCOPED next action is the caller's own: a primary parent's
 *     outstanding instrument, a contributor's own requirement and nothing of
 *     the family's flow, a co-parent told they are waiting on another adult.
 *     A teacher's counted submission never discharges the primary parent's
 *     requirement, and a counted obligation carries the exact canonical
 *     receipt;
 *   - the LEARNER's view is neutral: one state, whether they can carry on, and
 *     no reason, blocker, requirement or adult;
 *   - school and district staff read and manage readiness only with a current
 *     scope to the learner's campus — tenant membership alone is refused —
 *     and a contributor whose canonical grant was revoked is refused despite
 *     a stale accepted legacy link.
 *
 * Skips without a database on ordinary runs (FAILS under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); needs the reviewed v2 bank imported
 * (pnpm assessment:bank:import:v2), like the other baseline suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type StartBody } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Run-projection Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

type Json = Record<string, any>;
const projection = async (learnerId: string, token: string) => {
  const res = await fx.get(`/api/assessments/onboarding/${learnerId}/projection`, token);
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as Json;
};
const nextAction = async (learnerId: string, token: string) => {
  const res = await fx.get(`/api/assessments/onboarding/${learnerId}/next-action`, token);
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as Json;
};
const waiting = async (learnerId: string, token: string) => {
  const res = await fx.get(`/api/baseline/${learnerId}/waiting`, token);
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as Json;
};
const stage = (body: Json, id: string) => body.stages.find((s: Json) => s.id === id);
const putRequirements = (learnerId: string, token: string, payload: Json) =>
  fx.app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });

/** One reviewed official document on file: an uploaded document's evidence row. */
async function reviewedDocument(learnerId: string): Promise<string> {
  const documentId = randomUUID();
  await fx.db.execute(sql`
    INSERT INTO assessment_evidence
      (tenant_id, learner_id, contributor_role, construct_id, domain, evidence_kind, value,
       source_document_id, verification_status, reviewed_at)
    VALUES
      (${fx.tenantId}, ${learnerId}, 'official', 'IEP-ACCOMMODATIONS', 'official_record', 'official_iep_504',
       '{"kind":"accommodation","text":"extended time"}'::jsonb, ${documentId}, 'verified_official', now())`);
  return documentId;
}

test("the run's exact state follows the journey; a finished-but-unfinalized run is never 'start a baseline'", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const learnerToken = await fx.learnerToken(learner);
  const id = learner.learnerId;

  // STARTABLE.
  let p = await projection(id, fx.parentToken);
  assert.equal(p.projectionVersion, "adaptive-onboarding-1.1");
  assert.equal(p.baselineRun.state, "startable");
  assert.deepEqual(p.baselineRun.resolution, { action: "start_baseline", blockerCodes: [] });
  assert.equal(p.baselineRun.run, null);
  assert.equal(p.nextAction, "start_baseline");
  const ready = await waiting(id, learnerToken);
  assert.deepEqual(ready, {
    projectionVersion: "learner-waiting-1.0",
    learnerId: id,
    state: "ready_to_start",
    canContinue: true,
    sessionId: null,
    itemsAnswered: null,
    evaluatedAt: ready.evaluatedAt,
  });

  // CONSENT REQUIRED before a run exists: the specific permitted resolution.
  await fx.setConsent(id, false);
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "consent_required");
  assert.deepEqual(p.baselineRun.resolution, { action: "record_consent", blockerCodes: ["required_guardian_consent"] });
  const w = await waiting(id, learnerToken);
  assert.equal(w.state, "waiting_for_adult");
  assert.equal(w.canContinue, false);
  assert.deepEqual(
    Object.keys(w).sort(),
    ["canContinue", "evaluatedAt", "itemsAnswered", "learnerId", "projectionVersion", "sessionId", "state"],
    "the learner's view carries no reason, blocker, requirement or adult",
  );
  assert.doesNotMatch(JSON.stringify(w), /consent|guardian|blocker|parent/i);
  await fx.setConsent(id, true);

  // RUNNING.
  const started = (await fx.start(id, fx.parentToken)).json() as StartBody;
  await fx.answer(id, fx.parentToken, started, { count: 2 });
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "running");
  assert.equal(p.baselineRun.resolution.action, "resume_baseline");
  assert.equal(p.baselineRun.run.sessionId, started.sessionId);
  assert.equal(p.baselineRun.run.phase, "collecting");
  assert.equal(p.baselineRun.run.revision, null);
  assert.equal(p.baselineRun.expectedProfileRevisionId, null, "no revision exists for an unfinished run");
  assert.equal(p.baselineRun.run.policyPin.policyHash, p.readiness.policyHash, "the policy the run started under");
  assert.equal(p.activeBaselineSession.sessionId, started.sessionId);
  assert.equal(p.nextAction, "resume_baseline");
  let lw = await waiting(id, learnerToken);
  assert.equal(lw.state, "in_progress");
  assert.equal(lw.sessionId, started.sessionId);
  assert.equal(lw.itemsAnswered, 2);

  // A parked run names consent, not "resume".
  await fx.setConsent(id, false);
  assert.equal((await fx.start(id, fx.parentToken)).statusCode, 409);
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "consent_required");
  assert.equal(p.baselineRun.run.collectionHold.reason, "guardian_consent_not_effective");
  lw = await waiting(id, learnerToken);
  assert.equal(lw.state, "waiting_for_adult");
  assert.equal(lw.sessionId, null, "a run the learner cannot act on is not named");
  await fx.setConsent(id, true);

  // RESPONSES COMPLETE: the run awaits its finalize and is never offered as new.
  const resumed = (await fx.start(id, fx.parentToken)).json() as StartBody;
  await fx.answer(id, fx.parentToken, resumed);
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "responses_complete");
  assert.deepEqual(p.baselineRun.resolution, { action: "finalize_baseline", blockerCodes: [] });
  assert.equal(p.activeBaselineSession.status, "awaiting_finalization");
  assert.equal(p.nextAction, "resume_baseline", "never start_baseline while a finished run is unfinalized");
  assert.notEqual(stage(p, "baseline").status, "complete");
  assert.equal(p.currentProfileRevisionId, null);
  lw = await waiting(id, learnerToken);
  assert.equal(lw.state, "finishing");
  assert.equal(lw.sessionId, started.sessionId);

  // FINALIZE BLOCKED: the pinned policy is no longer satisfied.
  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = NULL WHERE learner_id = ${id}`);
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "finalize_blocked");
  assert.equal(p.baselineRun.resolution.action, "resolve_finalize_blockers");
  assert.ok(p.baselineRun.resolution.blockerCodes.length > 0, "the specific blockers are named");
  assert.equal((await waiting(id, learnerToken)).state, "waiting_for_adult");
  await fx.db.execute(sql`UPDATE parent_assessments SET completed_at = now() WHERE learner_id = ${id}`);

  // SAVED: the exact revision, gated against by the next steps.
  const receipt = (await fx.finalize(id, fx.parentToken, started.sessionId)).json() as Json;
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "saved");
  assert.equal(p.baselineRun.resolution.action, "review_profile");
  assert.equal(p.baselineRun.expectedProfileRevisionId, receipt.adaptiveProfileId);
  assert.equal(p.baselineRun.run.sessionId, started.sessionId);
  assert.equal(p.baselineRun.run.revision.id, receipt.adaptiveProfileId);
  assert.equal(p.currentProfileRevisionId, receipt.adaptiveProfileId);
  assert.equal(p.activeBaselineSession, null);
  assert.equal(stage(p, "baseline").status, "complete");
  assert.equal(p.currentStage, "profile_review");
  assert.equal((await waiting(id, learnerToken)).state, "all_set");

  // REBASELINE: the old governing revision does not mark the new run complete.
  const again = (await fx.start(id, fx.parentToken)).json() as StartBody;
  assert.notEqual(again.sessionId, started.sessionId);
  p = await projection(id, fx.parentToken);
  assert.equal(p.baselineRun.state, "running");
  assert.equal(p.baselineRun.rebaselinePending, true);
  assert.equal(p.baselineRun.run.sessionId, again.sessionId);
  assert.equal(p.baselineRun.run.revision, null, "the old revision is not the new run's");
  assert.equal(p.baselineRun.run.priorGoverningRevision.id, receipt.adaptiveProfileId);
  assert.equal(p.baselineRun.expectedProfileRevisionId, null);
  assert.notEqual(stage(p, "baseline").status, "complete", "an older governing revision never marks a new run complete");
  assert.equal(p.currentStage, "baseline");
  assert.equal(p.currentProfileRevisionId, receipt.adaptiveProfileId, "the prior profile still governs existing learning");
  // No brain is approved on it in this fixture, so learning is not asserted as permitted.
  assert.equal(p.baselineRun.activeLearningPermitted, false);
});

test("existing learning stays permitted on the prior profile during a rebaseline exactly when the teach gate is open", { skip: SKIP }, async () => {
  const { evaluateBaselineRun } = await import("../src/services/onboarding-projection.js");
  const readiness = { canStart: true, canFinalize: true, blockers: [], required: [] } as any;
  const session = { sessionId: randomUUID(), status: "in_progress", itemsAnswered: 4, phase: "independent", paused: false } as any;
  const revision = { id: randomUUID(), profileVersion: 1 } as any;
  const base = { readiness, session, run: null, revision, guardianReviewStatus: "acknowledged" as const };

  const open = evaluateBaselineRun({ ...base, brainGate: "approved_current" });
  assert.equal(open.rebaselinePending, true);
  assert.equal(open.activeLearningPermitted, true);
  assert.equal(open.state, "running");
  assert.equal(open.expectedProfileRevisionId, null);
  for (const brainGate of ["no_brain", "pending_review", "approved_stale", "changes_requested"] as const) {
    assert.equal(evaluateBaselineRun({ ...base, brainGate }).activeLearningPermitted, false, brainGate);
  }
  // A first run has no profile to keep learning on.
  assert.equal(evaluateBaselineRun({ ...base, revision: null, brainGate: "approved_current" }).activeLearningPermitted, false);
  // A paused bundle, and the stale-review states of a finalized run.
  assert.equal(evaluateBaselineRun({ ...base, session: { ...session, paused: true }, brainGate: "no_brain" }).state, "paused");
  const finalized = { ...base, session: null };
  assert.equal(evaluateBaselineRun({ ...finalized, brainGate: "approved_current" }).resolution.action, "start_first_lesson");
  assert.equal(evaluateBaselineRun({ ...finalized, brainGate: "approved_stale" }).state, "stale_review");
  assert.equal(
    evaluateBaselineRun({ ...finalized, guardianReviewStatus: "changes_requested", brainGate: "no_brain" }).state,
    "stale_review",
  );
  // Every outstanding required input was submitted and its canonical sync
  // has not landed: wait, do not re-collect. One input not yet submitted
  // keeps the state `blocked`.
  const pendingSync = { completionStatus: "pending", syncStatus: "canonical_pending" };
  const notSubmitted = { completionStatus: "pending", syncStatus: "none" };
  const blockedReadiness = (required: unknown[]) =>
    ({ canStart: false, canFinalize: false, blockers: [{ code: "required_assessment_incomplete" }], required }) as any;
  const syncing = evaluateBaselineRun({
    ...finalized,
    revision: null,
    readiness: blockedReadiness([pendingSync]),
    brainGate: "no_brain",
  });
  assert.deepEqual([syncing.state, syncing.resolution.action], ["evidence_syncing", "wait_for_evidence_sync"]);
  const blocked = evaluateBaselineRun({
    ...finalized,
    revision: null,
    readiness: blockedReadiness([pendingSync, notSubmitted]),
    brainGate: "no_brain",
  });
  assert.deepEqual([blocked.state, blocked.resolution.action], ["blocked", "resolve_required_inputs"]);
});

test("one reviewed document never satisfies a different required document", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner({ schoolId: await fx.addSchool() });
  const id = learner.learnerId;
  const district = await fx.token({ role: "DISTRICT_ADMIN" });
  const put = await putRequirements(id, district, {
    requirements: [
      { evidenceType: "iep_document", requirementScope: "role_any", required: true },
      { evidenceType: "support_plan", requirementScope: "role_any", required: true },
    ],
  });
  assert.equal(put.statusCode, 200, put.body);

  const entry = (p: Json, type: string) => p.readiness.required.find((e: Json) => e.evidenceType === type);
  let p = await projection(id, fx.parentToken);
  assert.equal(entry(p, "iep_document").completionStatus, "pending");
  assert.equal(entry(p, "support_plan").completionStatus, "pending");
  assert.notEqual(stage(p, "official_record").status, "complete");

  // ONE reviewed document on file. It is the IEP/504 record; it is not also
  // the support plan (before this it discharged both, and the stage read
  // complete on reviewed evidence alone).
  const first = await reviewedDocument(id);
  p = await projection(id, fx.parentToken);
  assert.equal(entry(p, "iep_document").completionStatus, "completed");
  assert.equal(entry(p, "support_plan").completionStatus, "pending", "the same document is not on file twice");
  assert.equal(p.importedOfficialRecord.status, "reviewed");
  assert.notEqual(stage(p, "official_record").status, "complete", "a required document is still outstanding");
  assert.equal(p.canStartBaseline, false);
  const guardianAction = await nextAction(id, fx.parentToken);
  assert.equal(guardianAction.action.kind, "review_official_record");
  assert.equal(guardianAction.action.evidenceType, "support_plan");
  assert.equal(guardianAction.action.requirementId, entry(p, "support_plan").requirementId, "the exact outstanding requirement");

  // A second row from the SAME document changes nothing.
  await fx.db.execute(sql`
    INSERT INTO assessment_evidence
      (tenant_id, learner_id, contributor_role, construct_id, domain, evidence_kind, value,
       source_document_id, verification_status, reviewed_at)
    VALUES (${fx.tenantId}, ${id}, 'official', 'IEP-PRESENT-LEVELS', 'official_record', 'official_iep_504',
            '{"kind":"present_level","text":"reads at grade level"}'::jsonb, ${first}, 'verified_official', now())`);
  p = await projection(id, fx.parentToken);
  assert.equal(entry(p, "support_plan").completionStatus, "pending");

  // A SECOND document discharges the second requirement.
  await reviewedDocument(id);
  p = await projection(id, fx.parentToken);
  assert.equal(entry(p, "iep_document").completionStatus, "completed");
  assert.equal(entry(p, "support_plan").completionStatus, "completed");
  assert.equal(stage(p, "official_record").status, "complete");
  assert.equal(p.canStartBaseline, true);
  // Each requirement rests on its own document.
  const links = await fx.rows<{ canonical_source_id: string }>(sql`
    SELECT DISTINCT e.source_document_id AS canonical_source_id
      FROM assessment_evidence e WHERE e.learner_id = ${id}`);
  assert.equal(links.length, 2);
});

test("the scoped next action is the caller's own: a teacher's counted submission never discharges the primary parent's requirement", { skip: SKIP }, async () => {
  // The primary parent has NOT completed their assessment.
  const learner = await fx.seedLearner({ parentAssessment: false });
  const id = learner.learnerId;
  const teacher = await fx.addUser("TEACHER");
  const coParent = await fx.addUser("PARENT");
  await fx.db.execute(sql`
    INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
    VALUES (${fx.tenantId}, ${id}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`);
  await fx.db.execute(sql`
    INSERT INTO learner_parents (tenant_id, learner_id, user_id, parent_email, is_primary, source, status, invited_by, accepted_at)
    VALUES (${fx.tenantId}, ${id}, ${coParent.id}, ${coParent.email}, false, 'family_invitation', 'ACCEPTED', ${fx.parentId}, now())`);
  const teacherToken = await fx.token({ sub: teacher.id, role: "TEACHER" });
  const coParentToken = await fx.token({ sub: coParent.id, role: "PARENT" });

  // The parent requires THIS teacher's assessment (member-specific).
  const put = await putRequirements(id, fx.parentToken, {
    requirements: [
      { evidenceType: "teacher_assessment", requirementScope: "member_specific", assessorUserId: teacher.id, required: true },
    ],
  });
  assert.equal(put.statusCode, 200, put.body);
  const teacherRequirement = (put.json() as Json).requirements.find((r: Json) => r.evidenceType === "teacher_assessment");

  // PRIMARY PARENT: their own outstanding instrument, named by requirement.
  let parent = await nextAction(id, fx.parentToken);
  assert.equal(parent.audience, "primary_parent");
  assert.equal(parent.action.kind, "complete_own_assessment");
  assert.equal(parent.action.evidenceType, "parent_assessment");
  assert.ok(parent.action.requirementId);
  assert.deepEqual(
    parent.obligations.map((o: Json) => [o.evidenceType, o.counted, o.receipt]),
    [["parent_assessment", false, null]],
    "only the parent's own requirement — not the teacher's",
  );

  // TEACHER: their own requirement and nothing of the family's flow.
  let t = await nextAction(id, teacherToken);
  assert.equal(t.audience, "teacher");
  assert.equal(t.action.kind, "complete_own_assessment");
  assert.equal(t.action.requirementId, teacherRequirement.id);
  assert.equal(t.action.sessionId, null);
  assert.equal(t.action.profileRevisionId, null);
  assert.deepEqual(t.obligations.map((o: Json) => o.requirementId), [teacherRequirement.id]);
  assert.equal(t.obligations[0].counted, false);

  // CO-PARENT: equal read standing, but the primary's instrument is not
  // theirs to complete — they are told they are waiting on another adult.
  // Their only obligation is their OWN optional contribution; the primary
  // parent's requirement is never listed as theirs.
  const co = await nextAction(id, coParentToken);
  assert.equal(co.audience, "guardian");
  assert.equal(co.action.kind, "waiting_on_other_adult");
  assert.equal(co.action.requirementId, parent.action.requirementId);
  assert.deepEqual(
    co.obligations.map((o: Json) => [o.evidenceType, o.required, o.requirementId, o.counted]),
    [["parent_assessment", false, null, false]],
  );
  assert.ok(!co.obligations.some((o: Json) => o.requirementId === parent.action.requirementId));

  // The teacher submits a requirement-grade instrument.
  const [submission] = await fx.rows<{ id: string }>(sql`
    INSERT INTO teacher_assessments (tenant_id, learner_id, submitted_by, instrument_version, observations, strengths, completed_at)
    VALUES (${fx.tenantId}, ${id}, ${teacher.id}, 'teacher-v2', 'Learns best with visual anchors.', '["patterns"]'::jsonb, now())
    RETURNING id`);

  // It COUNTS for the teacher's requirement, with the exact canonical receipt…
  t = await nextAction(id, teacherToken);
  assert.equal(t.action.kind, "none");
  assert.equal(t.obligations[0].counted, true);
  assert.equal(t.obligations[0].completionStatus, "completed");
  assert.equal(t.obligations[0].receipt.canonicalSourceType, "teacher_assessments");
  assert.equal(t.obligations[0].receipt.canonicalSourceId, submission.id);
  assert.equal(t.obligations[0].receipt.sourceInstrumentVersion, "teacher-v2");
  assert.match(t.obligations[0].receipt.contentHash, /^sha256:[0-9a-f]{64}$/);

  // …and leaves the primary parent's requirement OUTSTANDING.
  parent = await nextAction(id, fx.parentToken);
  assert.equal(parent.action.kind, "complete_own_assessment");
  assert.equal(parent.action.evidenceType, "parent_assessment");
  assert.equal(parent.obligations[0].counted, false);
  const p = await projection(id, fx.parentToken);
  assert.equal(p.canStartBaseline, false);
  assert.equal(p.currentStage, "parent_assessment");

  // The contributor's projection is role-minimized: no session, pool or revision.
  const tp = await projection(id, teacherToken);
  assert.equal(tp.activeBaselineSession, null);
  assert.equal(tp.currentProfileRevisionId, null);
  assert.equal(tp.baselineRun.run, null);
  assert.equal(tp.baselineRun.expectedProfileRevisionId, null);
  assert.deepEqual(tp.baselineRun.resolution.blockerCodes, []);
  assert.deepEqual(tp.requiredInputs.map((e: Json) => e.requirementId), [teacherRequirement.id]);

  // A learner is refused the adult projections outright.
  const learnerToken = await fx.learnerToken(learner);
  for (const path of ["projection", "next-action"]) {
    const res = await fx.get(`/api/assessments/onboarding/${id}/${path}`, learnerToken);
    assert.equal(res.statusCode, 403, `${path}: ${res.body}`);
  }
});

test("school and district staff reach readiness only with a current scope to the learner's campus; a revoked contributor is refused", { skip: SKIP }, async () => {
  // A multi-campus tenant: tenant membership is not an assignment.
  const campusA = await fx.addSchool("Campus A");
  const campusB = await fx.addSchool("Campus B");
  const learner = await fx.seedLearner({ schoolId: campusA });
  const homeLearner = await fx.seedLearner(); // family-origin: no campus
  const id = learner.learnerId;

  const assigned = await fx.addUser("SCHOOL_ADMIN");
  const elsewhere = await fx.addUser("SCHOOL_ADMIN");
  const unassigned = await fx.addUser("SCHOOL_ADMIN");
  for (const [user, school] of [
    [assigned, campusA],
    [elsewhere, campusB],
  ] as const) {
    await fx.db.execute(sql`
      INSERT INTO school_admin_assignments (tenant_id, user_id, school_id, role)
      VALUES (${fx.tenantId}, ${user.id}, ${school}, 'SCHOOL_ADMIN')`);
  }
  const tokenOf = (u: { id: string }, role: string) => fx.token({ sub: u.id, role });
  const paths = [
    `/api/assessments/baseline/${id}/readiness`,
    `/api/assessments/baseline/${id}/requirements`,
    `/api/assessments/onboarding/${id}/projection`,
    `/api/assessments/onboarding/${id}/next-action`,
  ];

  for (const path of paths) {
    const ok = await fx.get(path, await tokenOf(assigned, "SCHOOL_ADMIN"));
    assert.equal(ok.statusCode, 200, `assigned school admin ${path}: ${ok.body}`);
    for (const [label, user] of [
      ["another campus's admin", elsewhere],
      ["an unassigned admin of the same tenant", unassigned],
    ] as const) {
      const res = await fx.get(path, await tokenOf(user, "SCHOOL_ADMIN"));
      assert.equal(res.statusCode, 403, `${label} ${path}: ${res.body}`);
    }
  }
  // Tenant membership alone no longer lets a school admin REPLACE requirements.
  const refused = await putRequirements(id, await tokenOf(unassigned, "SCHOOL_ADMIN"), { requirements: [] });
  assert.equal(refused.statusCode, 403, refused.body);
  const before = await fx.rows(sql`SELECT version FROM baseline_requirement_sets WHERE learner_id = ${id} AND status = 'active'`);
  const allowed = await putRequirements(id, await tokenOf(assigned, "SCHOOL_ADMIN"), {
    requirements: [{ evidenceType: "teacher_assessment", requirementScope: "role_any", required: false }],
  });
  assert.equal(allowed.statusCode, 200, allowed.body);
  assert.equal((allowed.json() as Json).requirementSet.source, "school");
  assert.equal((allowed.json() as Json).requirementSet.version, Number(before[0].version) + 1);

  // A district admin: a campus of their district, yes; a family-origin
  // learner with no campus in a multi-campus tenant, no.
  const district = await fx.token({ role: "DISTRICT_ADMIN" });
  assert.equal((await fx.get(paths[0], district)).statusCode, 200);
  const home = await fx.get(`/api/assessments/baseline/${homeLearner.learnerId}/readiness`, district);
  assert.equal(home.statusCode, 403, home.body);
  const foreign = await fx.get(paths[0], await fx.token({ role: "DISTRICT_ADMIN", tenantId: randomUUID() }));
  assert.equal(foreign.statusCode, 403, foreign.body);

  // A contributor whose canonical grant the parent REVOKED is refused, though
  // the accepted legacy link is still there.
  const teacher = await fx.addUser("TEACHER");
  const teacherToken = await fx.token({ sub: teacher.id, role: "TEACHER" });
  await fx.db.execute(sql`
    INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
    VALUES (${fx.tenantId}, ${id}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`);
  assert.equal((await fx.get(paths[2], teacherToken)).statusCode, 200, "a live link reads the narrowed projection");
  await fx.db.execute(sql`
    INSERT INTO learner_access_grants
      (tenant_id, learner_id, granted_by, user_id, relationship, invitation_source, status, revoked_at, revoked_by)
    VALUES (${fx.tenantId}, ${id}, ${fx.parentId}, ${teacher.id}, 'parent_invited_teacher', 'parent_invited', 'REVOKED', now(), ${fx.parentId})`);
  for (const path of paths) {
    const res = await fx.get(path, teacherToken);
    assert.equal(res.statusCode, 403, `revoked teacher ${path}: ${res.body}`);
  }
});
