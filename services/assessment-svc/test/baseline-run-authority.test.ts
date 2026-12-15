/**
 * Authority is not performance: who may drive a learner's discovery run, how
 * each answer is attributed, and effective guardian consent on EVERY discovery
 * write — end to end through the real routes against Postgres.
 *
 * Before this the run writes were decided by a READ-shaped rule
 * (`canAccessLearner`): a teacher with a live roster link, or a caregiver /
 * therapist holding a progress read, could open a run and submit scored
 * answers for the learner, nothing recorded who had sent them, consent was
 * checked only at start, and a withdrawal mid-run changed nothing.
 *
 * Pinned guarantees:
 *   - a LEARNER session is recorded as `learner_self` (the only verified
 *     learner performance); a guardian is `guardian_facilitator` and what they
 *     send is adult-mediated; the session records who opened it and each
 *     served item records who answered it;
 *   - the learner's own assent is recorded when sent, as its own fact;
 *   - a current guardian seat facilitates; a revoked seat does not;
 *   - a teacher with a LIVE link and a caregiver with a progress grant are
 *     INPUT-ONLY CONTRIBUTORS: start / respond / finalize answer the typed
 *     `assessment_capability_denied` and write nothing; a caller with no
 *     relationship gets the plain 403;
 *   - school staff may PROCTOR only where the learner's ACTIVE policy permits
 *     it, only a district/school caller can set that, and it is read on every
 *     request — withdrawing it stops the proctor's next write;
 *   - consent is rechecked on every answer, resume, pause and finalize. After
 *     a withdrawal the run is PARKED: the refused answer is not scored, every
 *     earlier response is intact, a stale client cannot score another, and
 *     nothing is derived at finalize. Recording consent again resumes the
 *     SAME run at the SAME pending item;
 *   - the check is SERIALIZED against the withdrawal: an answer racing an
 *     in-flight withdrawal waits for it and is refused, and a withdrawal
 *     racing an in-flight discovery write waits for that write.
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
import { withReconciliationSweepLock } from "./helpers/reconciliation-sweep-lock.js";
import {
  createBaselineRunFixture,
  holdUncommitted,
  waitUntilBlockedBy,
  type BaselineRunFixture,
  type RespondBody,
  type StartBody,
} from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "Run-authority Tenant");
});

after(async () => {
  if (SKIP) return;
  await fx.cleanup();
});

const CAPABILITY_DENIED = (reason: string) => ({
  error: "assessment_capability_denied",
  code: "assessment_capability_denied",
  reason,
  permitted: ["adult_instrument"],
  retryable: false,
});
const CONSENT_PARKED = (sessionId: string) => ({
  error: "guardian_consent_required",
  code: "guardian_consent_required",
  action: "record_consent",
  retryable: false,
  state: "parked",
  sessionId,
  responsesPreserved: true,
});

const answeredBy = (sessionId: string) =>
  fx.rows<{ sequence: number; status: string; answered_capability: string | null; answered_by_actor_id: string | null }>(
    sql`SELECT sequence, status, answered_capability, answered_by_actor_id
          FROM baseline_generated_items WHERE session_id = ${sessionId} ORDER BY sequence`,
  );
const revisionCount = async (learnerId: string) =>
  (await fx.rows(sql`SELECT 1 FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`)).length;

/** An ACCEPTED legacy teacher link (what a parent invite or a roster sync leaves). */
async function linkTeacher(learnerId: string, teacher: { id: string; email: string }) {
  await fx.db.execute(sql`
    INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
    VALUES (${fx.tenantId}, ${learnerId}, ${teacher.email}, ${teacher.id}, ${fx.parentId}, 'ACCEPTED', now())`);
}
/** A canonical caregiver grant carrying the progress read. */
async function grantCaregiverProgress(learnerId: string, caregiverId: string) {
  const [grant] = await fx.rows<{ id: string }>(sql`
    INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, user_id, relationship, invitation_source, status)
    VALUES (${fx.tenantId}, ${learnerId}, ${fx.parentId}, ${caregiverId}, 'caregiver', 'parent_invited', 'ACCEPTED')
    RETURNING id`);
  await fx.db.execute(sql`
    INSERT INTO access_grant_permissions (grant_id, permission_key, granted_by)
    VALUES (${grant.id}, 'caregiver.progress.view', ${fx.parentId})`);
  return grant.id;
}
async function seatCoParent(learnerId: string, user: { id: string; email: string }, status: string) {
  await fx.db.execute(sql`
    INSERT INTO learner_parents (tenant_id, learner_id, user_id, parent_email, is_primary, source, status, invited_by, accepted_at)
    VALUES (${fx.tenantId}, ${learnerId}, ${user.id}, ${user.email}, false, 'family_invitation', ${status}, ${fx.parentId}, now())`);
}

test("a learner session is verified learner performance; a guardian's is adult-mediated; each answer records who sent it", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const learnerToken = await fx.learnerToken(learner);

  // The learner opens their own run and says yes to it.
  const res = await fx.start(learner.learnerId, learnerToken, { learnerAssent: { given: true } });
  assert.equal(res.statusCode, 200, res.body);
  const started = res.json() as StartBody;
  assert.deepEqual(started.authority, { capability: "learner_self", performance: "learner_session" });

  const row = await fx.session(started.sessionId);
  assert.equal(row.started_by_capability, "learner_self");
  assert.equal(row.started_by_actor_id, learner.learnerUserId);
  assert.ok(row.learner_assent_at, "the learner's assent is recorded");
  assert.equal(row.learner_assent_capability, "learner_self");
  assert.equal(row.collection_hold_reason, null, "assent, access choices, collection state and consent are separate facts");

  // The learner answers two items; the parent picks the device up, resumes the
  // SAME run and answers one for them.
  const [a1, a2] = await fx.answer(learner.learnerId, learnerToken, started, { count: 2 });
  const resumed = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
  assert.equal(resumed.sessionId, started.sessionId);
  assert.deepEqual(resumed.authority, { capability: "guardian_facilitator", performance: "adult_mediated" });
  assert.equal(resumed.item?.servedItemId, a2.body.item?.servedItemId, "the same pending item");
  await fx.answer(learner.learnerId, fx.parentToken, resumed, { count: 1 });
  assert.ok(a1.body.sessionId);

  const attribution = await answeredBy(started.sessionId);
  assert.deepEqual(
    attribution.filter((i) => i.status === "answered").map((i) => [i.answered_capability, i.answered_by_actor_id]),
    [
      ["learner_self", learner.learnerUserId],
      ["learner_self", learner.learnerUserId],
      ["guardian_facilitator", fx.parentId],
    ],
    "the adult's answer is never recorded as the learner's own",
  );
  // The still-pending serving has no attribution yet.
  assert.equal(attribution.at(-1)?.status, "served");
  assert.equal(attribution.at(-1)?.answered_capability, null);

  // A run opened without the assent step records none — never an assumed yes.
  const other = await fx.seedLearner();
  const noAssent = (await fx.start(other.learnerId, fx.parentToken)).json() as StartBody;
  const otherRow = await fx.session(noAssent.sessionId);
  assert.equal(otherRow.learner_assent_at, null);
  assert.equal(otherRow.learner_assent_capability, null);
  assert.equal(otherRow.started_by_capability, "guardian_facilitator");
  const status = (await fx.finalization(other.learnerId, fx.parentToken)).json() as { finalization: Record<string, any> };
  assert.deepEqual(status.finalization.learnerAssent, { recorded: false, at: null, capability: null });
});

test("a current guardian seat facilitates the run; a revoked seat is refused on every write", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const coParent = await fx.addUser("PARENT");
  const revoked = await fx.addUser("PARENT");
  await seatCoParent(learner.learnerId, coParent, "ACCEPTED");
  await seatCoParent(learner.learnerId, revoked, "REVOKED");
  const coParentToken = await fx.token({ sub: coParent.id, role: "PARENT" });
  const revokedToken = await fx.token({ sub: revoked.id, role: "PARENT" });

  const started = (await fx.start(learner.learnerId, coParentToken)).json() as StartBody;
  assert.deepEqual(started.authority, { capability: "guardian_facilitator", performance: "adult_mediated" });
  assert.equal((await fx.session(started.sessionId)).started_by_actor_id, coParent.id);

  for (const [label, res] of [
    ["start", await fx.start(learner.learnerId, revokedToken)],
    ["respond", await fx.respond(learner.learnerId, revokedToken, fx.answerPayload(started.sessionId, started.item!))],
    ["finalize", await fx.finalize(learner.learnerId, revokedToken, started.sessionId)],
    ["finalization", await fx.finalization(learner.learnerId, revokedToken)],
  ] as const) {
    assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
    assert.deepEqual(res.json(), { error: "Access denied" }, label);
  }
  const row = await fx.session(started.sessionId);
  assert.equal(row.state_version, 0, "nothing the revoked seat sent was written");
  assert.equal(row.status, "in_progress");
});

test("a teacher with a live link and a caregiver with a progress grant are input-only: no run write, typed refusal, nothing written", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const teacher = await fx.addUser("TEACHER");
  const caregiver = await fx.addUser("CAREGIVER");
  const stranger = await fx.addUser("TEACHER");
  const foreign = await fx.addUser("TEACHER", { tenantId: randomUUID() });
  await linkTeacher(learner.learnerId, teacher);
  await grantCaregiverProgress(learner.learnerId, caregiver.id);
  const teacherToken = await fx.token({ sub: teacher.id, role: "TEACHER" });
  const caregiverToken = await fx.token({ sub: caregiver.id, role: "CAREGIVER" });

  // Neither can OPEN a run.
  for (const [label, token] of [
    ["teacher", teacherToken],
    ["caregiver", caregiverToken],
  ] as const) {
    const res = await fx.start(learner.learnerId, token);
    assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
    assert.deepEqual(res.json(), CAPABILITY_DENIED("input_only_contributor"), label);
  }
  assert.deepEqual(await fx.sessionsOf(learner.learnerId), [], "no run was opened");

  // The parent opens the run and answers it to its last item. A contributor
  // can neither answer it, nor read its finalization status, nor finalize it.
  const started = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
  const before = await fx.session(started.sessionId);
  for (const [label, token] of [
    ["teacher", teacherToken],
    ["caregiver", caregiverToken],
  ] as const) {
    const answer = await fx.respond(learner.learnerId, token, fx.answerPayload(started.sessionId, started.item!));
    assert.equal(answer.statusCode, 403, `${label} respond: ${answer.body}`);
    assert.deepEqual(answer.json(), CAPABILITY_DENIED("input_only_contributor"), `${label} respond`);
    const status = await fx.finalization(learner.learnerId, token);
    assert.equal(status.statusCode, 403, `${label} finalization: ${status.body}`);
  }
  const untouched = await fx.session(started.sessionId);
  assert.equal(untouched.state_version, before.state_version, "no contributor answer was scored");
  assert.deepEqual((await answeredBy(started.sessionId)).map((i) => i.status), ["served"]);

  await fx.answer(learner.learnerId, fx.parentToken, started);
  for (const [label, token] of [
    ["teacher", teacherToken],
    ["caregiver", caregiverToken],
  ] as const) {
    const res = await fx.finalize(learner.learnerId, token, started.sessionId);
    assert.equal(res.statusCode, 403, `${label} finalize: ${res.body}`);
    assert.deepEqual(res.json(), CAPABILITY_DENIED("input_only_contributor"), `${label} finalize`);
  }
  assert.equal(await revisionCount(learner.learnerId), 0, "no profile was derived on a contributor's request");
  assert.equal((await fx.session(started.sessionId)).status, "awaiting_finalization");

  // No relationship, or another tenant: the plain 403 — no relationship oracle.
  for (const [label, token] of [
    ["unrelated teacher", await fx.token({ sub: stranger.id, role: "TEACHER" })],
    ["foreign-tenant teacher", await fx.token({ sub: foreign.id, role: "TEACHER", tenantId: randomUUID() })],
    ["unrelated caregiver", await fx.token({ role: "CAREGIVER" })],
    ["district admin (tenant membership only)", await fx.token({ role: "DISTRICT_ADMIN" })],
    ["another learner", await fx.token({ role: "LEARNER" })],
  ] as const) {
    const res = await fx.start(learner.learnerId, token);
    assert.equal(res.statusCode, 403, `${label}: ${res.body}`);
    assert.deepEqual(res.json(), { error: "Access denied" }, label);
  }
});

test("school staff proctor only where the learner's active policy permits it; only the organisation can permit it; it is read on every request", { skip: SKIP }, async () => {
  // Enrolled at a campus of the district: the district admin's policy edit
  // rests on that, not on tenant membership.
  const learner = await fx.seedLearner({ schoolId: await fx.addSchool() });
  const teacher = await fx.addUser("TEACHER");
  await linkTeacher(learner.learnerId, teacher);
  const teacherToken = await fx.token({ sub: teacher.id, role: "TEACHER" });
  const districtToken = await fx.token({ role: "DISTRICT_ADMIN" });
  const putPolicy = (token: string, schoolProctoring: string) =>
    fx.app.inject({
      method: "PUT",
      url: `/api/assessments/baseline/${learner.learnerId}/requirements`,
      headers: { authorization: `Bearer ${token}` },
      payload: { requirements: [], schoolProctoring },
    });

  // Default: a roster link confers nothing.
  assert.deepEqual((await fx.start(learner.learnerId, teacherToken)).json(), CAPABILITY_DENIED("input_only_contributor"));

  // A parent cannot grant the school run authority over their child's
  // measurement by editing the family slice: it is an organisation decision.
  const byParent = await putPolicy(fx.parentToken, "permitted");
  assert.equal(byParent.statusCode, 403, byParent.body);
  assert.match(byParent.body, /school_proctoring_owned_by_org_policy/);

  const permitted = await putPolicy(districtToken, "permitted");
  assert.equal(permitted.statusCode, 200, permitted.body);
  const set = (permitted.json() as { requirementSet: Record<string, any> }).requirementSet;
  assert.equal(set.schoolProctoring, "permitted");

  const res = await fx.start(learner.learnerId, teacherToken);
  assert.equal(res.statusCode, 200, res.body);
  const started = res.json() as StartBody;
  assert.deepEqual(started.authority, { capability: "school_proctor", performance: "adult_mediated" });
  const [first] = await fx.answer(learner.learnerId, teacherToken, started, { count: 1 });
  assert.deepEqual(
    (await answeredBy(started.sessionId)).filter((i) => i.status === "answered").map((i) => i.answered_capability),
    ["school_proctor"],
    "a proctored answer is attributed to the proctor's capability, not to the learner",
  );
  assert.equal((await fx.session(started.sessionId)).started_by_capability, "school_proctor");

  // The organisation withdraws proctoring mid-run. Authority is CURRENT, not
  // what it was at start: the proctor's next answer is refused and unscored.
  const withdrawn = await putPolicy(districtToken, "not_permitted");
  assert.equal(withdrawn.statusCode, 200, withdrawn.body);
  const versionBefore = (await fx.session(started.sessionId)).state_version;
  const refused = await fx.respond(
    learner.learnerId,
    teacherToken,
    fx.answerPayload(started.sessionId, first.body.item!),
  );
  assert.equal(refused.statusCode, 403, refused.body);
  assert.deepEqual(refused.json(), CAPABILITY_DENIED("input_only_contributor"));
  assert.equal((await fx.session(started.sessionId)).state_version, versionBefore);
  // The run itself is intact: the guardian resumes it at the same item.
  const resumed = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
  assert.equal(resumed.sessionId, started.sessionId);
  assert.equal(resumed.item?.servedItemId, first.body.item?.servedItemId);
});

test("consent withdrawn mid-run parks the run: no further scoring from a stale client, responses preserved, nothing derived; consent again resumes the same run", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const started = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
  const answers = await fx.answer(learner.learnerId, fx.parentToken, started, { count: 3 });
  const pendingItem = answers.at(-1)!.body.item!;
  const before = await fx.session(started.sessionId);

  await fx.setConsent(learner.learnerId, false);

  // The next answer — from a client that knows nothing of the withdrawal — is
  // refused, and nothing of it is kept.
  const payload = fx.answerPayload(started.sessionId, pendingItem);
  const refused = await fx.respond(learner.learnerId, fx.parentToken, payload);
  assert.equal(refused.statusCode, 409, refused.body);
  assert.deepEqual(refused.json(), CONSENT_PARKED(started.sessionId));

  const parked = await fx.session(started.sessionId);
  assert.equal(parked.status, "in_progress", "collection state is unchanged: the run is parked, not ended");
  assert.equal(parked.collection_hold_reason, "guardian_consent_not_effective");
  assert.ok(parked.collection_hold_at);
  assert.equal(parked.state_version, before.state_version, "the refused answer did not move the run");
  assert.deepEqual(parked.state.run.administered, before.state.run.administered, "every earlier response is intact");
  assert.deepEqual(
    (await answeredBy(started.sessionId)).map((i) => i.status),
    ["answered", "answered", "answered", "served"],
    "the refused serving is still pending, unanswered",
  );

  // The same stale client retries, with the same and with a new operation id.
  for (const retry of [payload, { ...payload, operationId: `op-${randomUUID()}` }]) {
    const again = await fx.respond(learner.learnerId, fx.parentToken, retry);
    assert.equal(again.statusCode, 409, again.body);
    assert.equal((again.json() as { code: string }).code, "guardian_consent_required");
  }
  // The learner's own session is refused the same way: consent is the
  // guardian's, and it is not effective.
  const learnerAnswer = await fx.respond(learner.learnerId, await fx.learnerToken(learner), {
    ...payload,
    operationId: `op-${randomUUID()}`,
  });
  assert.equal(learnerAnswer.statusCode, 409, learnerAnswer.body);
  // Resuming is refused too, with the neutral parked state — never a new run.
  const resume = await fx.start(learner.learnerId, fx.parentToken);
  assert.equal(resume.statusCode, 409, resume.body);
  assert.deepEqual(resume.json(), CONSENT_PARKED(started.sessionId));
  assert.equal((await fx.sessionsOf(learner.learnerId)).length, 1);
  assert.equal((await fx.session(started.sessionId)).state_version, before.state_version);
  const status = (await fx.finalization(learner.learnerId, fx.parentToken)).json() as { finalization: Record<string, any> };
  assert.equal(status.finalization.phase, "parked");
  assert.equal(status.finalization.collectionHold.reason, "guardian_consent_not_effective");

  // A finalize is a discovery write: nothing is derived while parked.
  const finalize = await fx.finalize(learner.learnerId, fx.parentToken, started.sessionId);
  assert.equal(finalize.statusCode, 409, finalize.body);
  assert.deepEqual(finalize.json(), CONSENT_PARKED(started.sessionId));
  assert.equal(await revisionCount(learner.learnerId), 0);
  assert.equal((await fx.session(started.sessionId)).last_finalize_outcome, "consent_required");

  // Every refusal is audited as a parked collection — which write was
  // refused — and none of them as progress.
  const audits = await fx.rows<{ event_type: string; on: string | null }>(sql`
    SELECT event_type, details->>'on' AS "on" FROM audit_events
     WHERE resource_id = ${started.sessionId}
       AND event_type IN ('BASELINE_COLLECTION_PARKED', 'BASELINE_ASSESSMENT_PROGRESS')
     ORDER BY created_at`);
  assert.equal(
    audits.filter((a) => a.event_type === "BASELINE_ASSESSMENT_PROGRESS").length,
    3,
    "progress was audited for the three permitted answers only",
  );
  assert.deepEqual(
    audits.filter((a) => a.event_type === "BASELINE_COLLECTION_PARKED").map((a) => a.on),
    ["respond", "respond", "respond", "respond", "resume", "finalize"],
  );

  // The guardian records consent again: the SAME run resumes at the SAME item.
  await fx.setConsent(learner.learnerId, true);
  const back = await fx.start(learner.learnerId, fx.parentToken);
  assert.equal(back.statusCode, 200, back.body);
  const resumed = back.json() as StartBody;
  assert.equal(resumed.sessionId, started.sessionId);
  assert.equal(resumed.item?.servedItemId, pendingItem.servedItemId);
  assert.equal(resumed.itemsAnswered, answers.at(-1)!.body.itemsAnswered);
  const lifted = await fx.session(started.sessionId);
  assert.equal(lifted.collection_hold_reason, null, "a permitted resume lifts the hold");
  assert.equal(lifted.collection_hold_at, null);

  await fx.answer(learner.learnerId, fx.parentToken, resumed);
  const done = await fx.finalize(learner.learnerId, fx.parentToken, started.sessionId);
  assert.equal(done.statusCode, 200, done.body);
  assert.equal((done.json() as Record<string, any>).revisionMatchesSession, true);
  assert.equal(await revisionCount(learner.learnerId), 1);
});

test("a run awaiting finalization whose consent is withdrawn is parked at finalize and by the worker; consent again finalizes the same run", { skip: SKIP }, async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const learner = await fx.seedLearner();
  const { sessionId } = await fx.runToLastAnswer(learner.learnerId, fx.parentToken);
  await fx.setConsent(learner.learnerId, false);

  const refused = await fx.finalize(learner.learnerId, fx.parentToken, sessionId);
  assert.equal(refused.statusCode, 409, refused.body);
  assert.deepEqual(refused.json(), CONSENT_PARKED(sessionId));
  // Other files of the suite sweep the same database, so from the back-dating
  // to the last assertion this test takes one turn at the sweep.
  await withReconciliationSweepLock(fx.db, async () => {
    // The worker must not derive a profile from it either.
    await fx.db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '1 hour' WHERE id = ${sessionId}`);
    const log = { info() {}, warn() {}, error() {} };
    await reconcileUnfinalizedBaselinesOnce(fx.db, log, { estimator: "sgd", limit: 50 });
    const parked = await fx.session(sessionId);
    assert.equal(parked.status, "awaiting_finalization");
    assert.equal(parked.finalized_at, null);
    assert.equal(parked.collection_hold_reason, "guardian_consent_not_effective");
    assert.equal(parked.last_finalize_outcome, "consent_required");
    assert.equal(await revisionCount(learner.learnerId), 0);
    // /start still returns this run, parked — never a new one.
    const start = await fx.start(learner.learnerId, fx.parentToken);
    assert.equal(start.statusCode, 409, start.body);
    assert.deepEqual(start.json(), CONSENT_PARKED(sessionId));

    await fx.setConsent(learner.learnerId, true);
    const ok = await fx.finalize(learner.learnerId, fx.parentToken, sessionId);
    assert.equal(ok.statusCode, 200, ok.body);
    const done = await fx.session(sessionId);
    assert.equal(done.status, "completed");
    assert.equal(done.collection_hold_reason, null);
    assert.equal(done.last_finalize_outcome, "finalized");
    assert.equal(await revisionCount(learner.learnerId), 1);
  });
});

test("the consent check is serialized against the withdrawal, in both orders", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner();
  const started = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
  const before = await fx.session(started.sessionId);

  // ORDER 1 — a withdrawal is in flight (written, not yet committed). The
  // answer must not slip through on the consent it can still see: it waits on
  // the consent gate, then reads the withdrawal and is refused.
  const withdrawal = await holdUncommitted(
    fx.db,
    sql`UPDATE consents SET granted = false, revoked_at = now()
         WHERE subject_id = ${learner.learnerId} AND consent_type = 'child_data_collection' AND revoked_at IS NULL`,
  );
  const pending = fx.respond(learner.learnerId, fx.parentToken, fx.answerPayload(started.sessionId, started.item!));
  await waitUntilBlockedBy(fx.db, withdrawal.pid);
  await withdrawal.commit();
  const res = await pending;
  assert.equal(res.statusCode, 409, res.body);
  assert.deepEqual(res.json(), CONSENT_PARKED(started.sessionId));
  const after = await fx.session(started.sessionId);
  assert.equal(after.state_version, before.state_version, "nothing was scored after the withdrawal committed");
  assert.deepEqual((await answeredBy(started.sessionId)).map((i) => i.status), ["served"]);

  // ORDER 2 — a discovery write is in flight (it holds the learner's consent
  // gate). A withdrawal waits for it: the write commits before the withdrawal
  // does, so it was collected under effective consent.
  await fx.setConsent(learner.learnerId, true);
  const inFlightWrite = await holdUncommitted(
    fx.db,
    sql`SELECT pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'), hashtext(${learner.learnerId}::text))`,
  );
  let withdrawn = false;
  const revoke = fx.db
    .execute(
      sql`UPDATE consents SET granted = false, revoked_at = now()
           WHERE subject_id = ${learner.learnerId} AND consent_type = 'child_data_collection' AND revoked_at IS NULL`,
    )
    .then(() => {
      withdrawn = true;
    });
  await waitUntilBlockedBy(fx.db, inFlightWrite.pid);
  assert.equal(withdrawn, false, "the withdrawal is waiting on the in-flight discovery write");
  await inFlightWrite.commit();
  await revoke;
  assert.equal(withdrawn, true);

  // A consent row of another purpose never takes the gate.
  const other = await holdUncommitted(
    fx.db,
    sql`SELECT pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'), hashtext(${learner.learnerId}::text))`,
  );
  await fx.db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${fx.tenantId}, ${learner.learnerId}, 'learner', 'ai_personalization', true, ${fx.parentId}, 'parent', 'in_app_attestation')`);
  await other.commit();
});

test("a pause is a discovery write too: refused and unrecorded while consent is not effective; a deferral that closes the last section awaits finalization", { skip: SKIP }, async () => {
  const before = process.env.AIVO_BASELINE_DISCOVERY_SECTIONS;
  process.env.AIVO_BASELINE_DISCOVERY_SECTIONS = "1";
  try {
    const learner = await fx.seedLearner();
    const res = await fx.start(learner.learnerId, fx.parentToken);
    assert.equal(res.statusCode, 200, res.body);
    const started = res.json() as StartBody & { discovery?: unknown };
    assert.ok(started.discovery, "a four-area Discovery bundle");
    const pause = (payload: Record<string, unknown>) =>
      fx.app.inject({
        method: "POST",
        url: `/api/baseline/${learner.learnerId}/pause`,
        headers: { authorization: `Bearer ${fx.parentToken}` },
        payload: { sessionId: started.sessionId, ...payload },
      });

    await fx.setConsent(learner.learnerId, false);
    const refused = await pause({ reason: "break" });
    assert.equal(refused.statusCode, 409, refused.body);
    assert.deepEqual(refused.json(), CONSENT_PARKED(started.sessionId));
    const parked = await fx.session(started.sessionId);
    assert.equal(parked.breaks_taken, 0, "no break was counted");
    assert.equal(parked.paused_at, null);
    assert.equal(parked.state_version, 0);
    assert.equal(parked.collection_hold_reason, "guardian_consent_not_effective");

    await fx.setConsent(learner.learnerId, true);
    const ok = await pause({ reason: "break" });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((ok.json() as { paused: boolean; stateVersion: number }).paused, true);
    const paused = await fx.session(started.sessionId);
    assert.equal(paused.breaks_taken, 1);
    assert.equal(paused.state_version, 1, "the pause bumped the state version");
    assert.equal(paused.collection_hold_reason, null);

    // "Finish later, skip this" on every remaining section: once the last
    // open section is deferred nothing is left to serve, and the run awaits
    // its finalize instead of sitting in progress for /start to abandon.
    let last: Record<string, any> = {};
    for (let i = 0; i < 8; i += 1) {
      const current = (await fx.session(started.sessionId)).state.discovery.current as string | null;
      if (current === null) break;
      const deferred = await pause({ reason: "finish_later", deferSection: current });
      assert.equal(deferred.statusCode, 200, deferred.body);
      last = deferred.json() as Record<string, any>;
    }
    assert.equal(last.awaitingFinalization, true);
    const closed = await fx.session(started.sessionId);
    assert.equal(closed.status, "awaiting_finalization");
    assert.ok(closed.completed_at);
    const back = (await fx.start(learner.learnerId, fx.parentToken)).json() as StartBody;
    assert.equal(back.sessionId, started.sessionId, "the same run, awaiting its finalize — not a new one");
    assert.equal(back.awaitingFinalization, true);
    assert.equal((await fx.sessionsOf(learner.learnerId)).length, 1);
  } finally {
    if (before === undefined) delete process.env.AIVO_BASELINE_DISCOVERY_SECTIONS;
    else process.env.AIVO_BASELINE_DISCOVERY_SECTIONS = before;
  }
});
