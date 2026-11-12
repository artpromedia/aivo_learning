/**
 * The three canonical reads the web and native clients asked for
 * (docs/onboarding-discovery/OD-2-backend-contract-request.md §1, §4, §5).
 * Real routes, real PostgreSQL, the reviewed v2 bank.
 *
 *   §4  GET /api/baseline/:learnerId/state: the run as one state. The
 *       runners derived it from whichever start / respond / finalize response
 *       they had seen; a resumed client had nothing to derive it from.
 *   §5  profile revisions carry `sourceSessionId`, so profile review shows the
 *       revision the session it just finalized produced.
 *   §1  POST /api/assessments/onboarding/stages: the roster's setup stage in
 *       one call, for the learners the caller may fully read.
 *
 * Pinned guarantees:
 *   - the state follows the run: startable, in_progress, ready_to_finalize
 *     (never startable again while answers await their finalize), finalized
 *     with THIS session's revision;
 *   - a session that is no longer the learner's run answers `superseded` and
 *     names the current run; another learner's session id is not found;
 *   - a learner session gets the neutral view: no reason, no blocker code, no
 *     backend run state; an adult gets the typed reason;
 *   - a contributor cannot read the state (typed 403);
 *   - the stage batch answers only for learners the caller fully reads, and
 *     says nothing about why another is unavailable;
 *   - every mapping from the backend's run state is total (pure, no DB).
 *
 * Skips the DB cases without a database URL (fails instead under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); needs the reviewed v2 bank imported.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type StartBody } from "./helpers/baseline-run.js";
import { evaluateDiscoveryState, type DiscoveryState } from "../src/services/discovery-state.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Discovery-state Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

type Json = Record<string, any>;

const stateOf = async (learnerId: string, token: string, sessionId?: string) => {
  const res = await fx.get(`/api/baseline/${learnerId}/state${sessionId ? `?sessionId=${sessionId}` : ""}`, token);
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as Json;
};

test("every backend run state maps to exactly one client state, for an adult and for a learner", () => {
  const cases: Array<[string, DiscoveryState, DiscoveryState, string | null]> = [
    // backend run state, adult state, learner state, adult blockedReason
    ["consent_required", "waiting", "waiting", "guardian_consent_required"],
    ["evidence_syncing", "waiting", "waiting", "evidence_syncing"],
    ["blocked", "waiting", "waiting", "required_inputs_incomplete"],
    ["startable", "startable", "startable", null],
    ["running", "in_progress", "in_progress", null],
    ["paused", "paused", "paused", null],
    ["responses_complete", "ready_to_finalize", "ready_to_finalize", null],
    ["finalize_blocked", "finalize_blocked", "waiting", "finalize_prerequisites_incomplete"],
    ["saved", "finalized", "finalized", null],
    ["stale_review", "finalized", "finalized", null],
    ["acknowledged", "reviewed", "finalized", null],
  ];
  const projectionWith = (state: string, blockerCodes: string[] = []) =>
    ({
      learnerId: "learner-1",
      baselineRun: {
        state,
        resolution: { action: "start_baseline", blockerCodes },
        run: { sessionId: "session-1", revision: { id: "rev-1", profileVersion: 3, guardianReviewStatus: null } },
      },
    }) as any;

  for (const [runState, adultState, learnerState, reason] of cases) {
    const adult = evaluateDiscoveryState({ projection: projectionWith(runState), audience: "adult" });
    assert.equal(adult.state, adultState, runState);
    assert.equal(adult.blockedReason, reason, runState);
    assert.equal(adult.runState, runState);

    const learner = evaluateDiscoveryState({ projection: projectionWith(runState, ["required_parent_assessment"]), audience: "learner" });
    assert.equal(learner.state, learnerState, `${runState} (learner)`);
    // Nothing that explains a wait reaches the learner.
    assert.equal(learner.blockedReason, null, runState);
    assert.deepEqual(learner.blockerCodes, [], runState);
    assert.equal(learner.runState, null, runState);

    // A revision is reported only once this run has one.
    const finished = ["saved", "stale_review", "acknowledged"].includes(runState);
    assert.equal(adult.profileVersion, finished ? 3 : null, runState);
    assert.equal(adult.profileRevisionId, finished ? "rev-1" : null, runState);
  }

  // The typed finalize reasons.
  for (const [code, reason] of [
    ["baseline_grade_unresolvable", "grade_unresolvable"],
    ["baseline_bank_integrity", "bank_integrity"],
  ] as const) {
    const s = evaluateDiscoveryState({ projection: projectionWith("finalize_blocked", [code]), audience: "adult" });
    assert.equal(s.blockedReason, reason);
    assert.deepEqual(s.blockerCodes, [code]);
  }
});

test("the state follows the run, and a session that is no longer the learner's run is superseded", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const id = learner.learnerId;
  const learnerToken = await fx.learnerToken(learner);

  // Before any run.
  let s = await stateOf(id, fx.parentToken);
  assert.equal(s.projectionVersion, "discovery-state-1.0");
  assert.equal(s.state, "startable");
  assert.equal(s.sessionId, null);
  assert.equal(s.profileVersion, null);

  // Collecting answers.
  const started = (await fx.start(id, fx.parentToken)).json() as StartBody;
  s = await stateOf(id, fx.parentToken);
  assert.equal(s.state, "in_progress");
  assert.equal(s.sessionId, started.sessionId);
  assert.equal((await stateOf(id, learnerToken)).state, "in_progress");

  // Every answer saved, finalize not committed: never "startable" again.
  await fx.answer(id, fx.parentToken, started);
  s = await stateOf(id, fx.parentToken);
  assert.equal(s.state, "ready_to_finalize");
  assert.equal(s.sessionId, started.sessionId);
  assert.equal(s.profileVersion, null, "no revision exists for this run yet");
  assert.equal(s.runState, "responses_complete");

  // Finalized: THIS session's revision.
  const receipt = (await fx.finalize(id, fx.parentToken, started.sessionId)).json() as Json;
  s = await stateOf(id, fx.parentToken);
  assert.equal(s.state, "finalized");
  assert.equal(s.sessionId, started.sessionId);
  assert.equal(s.profileVersion, receipt.adaptiveProfileVersion);
  assert.equal(s.profileRevisionId, receipt.adaptiveProfileId);
  assert.equal(s.blockedReason, null);

  // §5: the revision list names the session each revision came from.
  const revisions = await fx.get(`/api/assessments/learner/${id}/profile/revisions`, fx.parentToken);
  assert.equal(revisions.statusCode, 200, revisions.body);
  const [latest] = (revisions.json() as { revisions: Json[] }).revisions;
  assert.equal(latest.id, receipt.adaptiveProfileId);
  assert.equal(latest.sourceSessionId, started.sessionId);

  // A rebaseline opens a new run: the first session is no longer the run.
  const again = (await fx.start(id, fx.parentToken)).json() as StartBody;
  assert.notEqual(again.sessionId, started.sessionId);
  const old = await stateOf(id, fx.parentToken, started.sessionId);
  assert.equal(old.state, "superseded");
  assert.equal(old.sessionId, started.sessionId);
  assert.equal(old.currentSessionId, again.sessionId);
  // Its own revision is still reported as its own.
  assert.equal(old.profileVersion, receipt.adaptiveProfileVersion);
  // Asking about the current run by id is the same as asking with none.
  const current = await stateOf(id, fx.parentToken, again.sessionId);
  assert.equal(current.state, "in_progress");
  assert.equal(current.sessionId, again.sessionId);
  assert.equal(current.profileVersion, null, "the earlier revision is not the new run's");

  // Another learner's session id is not found for this learner.
  const sibling = await fx.seedLearner();
  const siblingRun = (await fx.start(sibling.learnerId, fx.parentToken)).json() as StartBody;
  const foreign = await fx.get(`/api/baseline/${id}/state?sessionId=${siblingRun.sessionId}`, fx.parentToken);
  assert.equal(foreign.statusCode, 404, foreign.body);
  assert.deepEqual(foreign.json(), { error: "no_baseline_session", code: "no_baseline_session" });
});

test("an adult is told why the run waits; a learner session is not; a contributor cannot read the state", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const id = learner.learnerId;
  const learnerToken = await fx.learnerToken(learner);
  const started = (await fx.start(id, fx.parentToken)).json() as StartBody;
  await fx.answer(id, fx.parentToken, started, { count: 2 });

  await fx.setConsent(id, false);
  const adult = await stateOf(id, fx.parentToken);
  assert.equal(adult.state, "waiting");
  assert.equal(adult.blockedReason, "guardian_consent_required");
  assert.deepEqual(adult.blockerCodes, ["required_guardian_consent"]);
  assert.equal(adult.runState, "consent_required");
  assert.equal(adult.sessionId, started.sessionId, "the parked run is still the run");

  const child = await stateOf(id, learnerToken);
  assert.equal(child.state, "waiting");
  assert.equal(child.blockedReason, null);
  assert.deepEqual(child.blockerCodes, []);
  assert.equal(child.runState, null);

  await fx.setConsent(id, true);
  assert.equal((await stateOf(id, fx.parentToken)).state, "in_progress");

  // A teacher with a live link contributes an instrument; the run is not theirs to read.
  const teacher = await fx.addUser("TEACHER");
  await fx.db.execute(
    sql`INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
        VALUES (${fx.tenantId}, ${id}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`,
  );
  const denied = await fx.get(`/api/baseline/${id}/state`, await fx.token({ sub: teacher.id, role: "TEACHER" }));
  assert.equal(denied.statusCode, 403, denied.body);
  assert.equal((denied.json() as Json).code, "assessment_capability_denied");
  const stranger = await fx.get(`/api/baseline/${id}/state`, await fx.token({ role: "PARENT" }));
  assert.equal(stranger.statusCode, 403, stranger.body);
  assert.deepEqual(stranger.json(), { error: "Access denied" });
});

test("the roster stage batch answers for the caller's own learners and says nothing about any other", { skip: SKIP }, async () => {
  const waitingOnParent = await fx.seedLearner({ parentAssessment: false });
  const ready = await fx.seedLearner();
  const stagesFor = async (token: string, learnerIds: string[]) =>
    fx.app.inject({
      method: "POST",
      url: "/api/assessments/onboarding/stages",
      headers: { authorization: `Bearer ${token}` },
      payload: { learnerIds },
    });

  // A learner of another family, and an id that does not exist.
  const otherTenant = randomUUID();
  const notMine = randomUUID();
  const res = await stagesFor(fx.parentToken, [waitingOnParent.learnerId, ready.learnerId, notMine]);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as { projectionVersion: string; stages: Json[]; unavailable: string[] };
  assert.equal(body.projectionVersion, "adaptive-onboarding-1.1");
  assert.deepEqual(body.unavailable, [notMine]);
  const byId = new Map(body.stages.map((st) => [st.learnerId, st]));
  assert.deepEqual(
    { ...byId.get(waitingOnParent.learnerId) },
    {
      learnerId: waitingOnParent.learnerId,
      onboardingStage: "parent_assessment",
      setupComplete: false,
      nextAction: "complete_parent_assessment",
      baselineRunState: "blocked",
    },
  );
  assert.equal(byId.get(ready.learnerId)!.onboardingStage, "baseline");
  assert.equal(byId.get(ready.learnerId)!.nextAction, "start_baseline");
  assert.equal(byId.get(ready.learnerId)!.setupComplete, false);

  // The stage is the projection's own current stage, evaluated the same way.
  const projection = (await fx.get(`/api/assessments/onboarding/${ready.learnerId}/projection`, fx.parentToken)).json() as Json;
  assert.equal(byId.get(ready.learnerId)!.onboardingStage, projection.currentStage);

  // Someone else's parent, a learner session and a contributor get no stage.
  const teacher = await fx.addUser("TEACHER");
  await fx.db.execute(
    sql`INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
        VALUES (${fx.tenantId}, ${ready.learnerId}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`,
  );
  for (const [label, token] of [
    ["a parent of another family", await fx.token({ role: "PARENT", tenantId: otherTenant })],
    ["the learner's own session", await fx.learnerToken(ready)],
    ["a teacher with a live link", await fx.token({ sub: teacher.id, role: "TEACHER" })],
  ] as const) {
    const other = await stagesFor(token, [ready.learnerId]);
    assert.equal(other.statusCode, 200, `${label}: ${other.body}`);
    assert.deepEqual(other.json(), { projectionVersion: "adaptive-onboarding-1.1", stages: [], unavailable: [ready.learnerId] }, label);
  }

  // The batch is bounded and typed.
  assert.equal((await stagesFor(fx.parentToken, [])).statusCode, 400);
  assert.equal((await stagesFor(fx.parentToken, ["not-a-uuid"])).statusCode, 400);
  assert.equal((await stagesFor(fx.parentToken, Array.from({ length: 21 }, () => randomUUID()))).statusCode, 400);
});

test("a requirement any accepted teacher may satisfy is each accepted teacher's own task while it is open", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const id = learner.learnerId;
  const put = await fx.app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${id}/requirements`,
    headers: { authorization: `Bearer ${fx.parentToken}` },
    payload: { requirements: [{ evidenceType: "teacher_assessment", requirementScope: "role_any", required: true }] },
  });
  assert.equal(put.statusCode, 200, put.body);

  const link = async () => {
    const teacher = await fx.addUser("TEACHER");
    await fx.db.execute(
      sql`INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
          VALUES (${fx.tenantId}, ${id}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`,
    );
    return fx.token({ sub: teacher.id, role: "TEACHER" });
  };
  const nextAction = async (token: string) => {
    const res = await fx.get(`/api/assessments/onboarding/${id}/next-action`, token);
    assert.equal(res.statusCode, 200, res.body);
    return res.json() as Json;
  };

  // Two accepted teachers: the open requirement is the task of each of them.
  // Before this an accepted teacher was told there was nothing to do while
  // readiness waited on a teacher's input.
  for (const token of [await link(), await link()]) {
    const mine = await nextAction(token);
    assert.equal(mine.audience, "teacher");
    const required = (mine.obligations as Json[]).filter((o) => o.evidenceType === "teacher_assessment" && o.required === true);
    assert.equal(required.length, 1, JSON.stringify(mine.obligations));
    assert.equal(required[0].scope, "role_any");
    assert.equal(required[0].counted, false);
    assert.equal(mine.action.kind, "complete_own_assessment");
    assert.equal(mine.action.evidenceType, "teacher_assessment");
    assert.equal(mine.action.requirementId, required[0].requirementId);
  }

  // It is not the parent's own obligation: the parent's action is about the contributors.
  const parent = await nextAction(fx.parentToken);
  assert.equal(
    (parent.obligations as Json[]).some((o) => o.evidenceType === "teacher_assessment"),
    false,
    "a teacher's requirement is never listed as the parent's own obligation",
  );
  // A teacher with no relationship to the learner still reads nothing.
  const stranger = await fx.get(`/api/assessments/onboarding/${id}/next-action`, await fx.token({ role: "TEACHER" }));
  assert.equal(stranger.statusCode, 403, stranger.body);
});
