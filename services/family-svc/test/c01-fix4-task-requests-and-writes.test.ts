/**
 * Audit A01 / slice C01 (fix round 4) — the surfaces verify-1 (this run)
 * refuted, driven with the shared matrix principals
 * (test/helpers/learner-read-matrix.ts). The verifier's own probe
 * (test/c01-verify4-probe-task-inbox-and-clues.test.ts) stays the regression
 * for the inbox / feed reads, the session-id clue and the two write refusals;
 * this suite pins what that probe does not:
 *
 *   1. POST /api/family/task-requests/:id/complete follows the canonical
 *      receiving decision: an ended canonical therapist relationship (stale
 *      ACCEPTED legacy link) cannot complete a request addressed to it
 *      (uniform denial with the reason, row unchanged); the canonical-grant-
 *      only caregiver and the district caseload clinician — who used to LOSE
 *      their cards — complete theirs with real evidence.
 *   2. Lookup failure fails CLOSED: with an authorization store that throws,
 *      GET /api/family/task-requests answers `403 authorization_unavailable`
 *      (never `{ requests: [] }`) and GET /api/family/tasks reports the
 *      request kinds `unavailable` (never an empty `available` feed).
 *   3. POST /api/family/suggestions decides on the explicit
 *      SUGGESTION_CONTRIBUTE policy: the canonical-grant-only caregiver, the
 *      live parent-invited therapist and the live teacher can propose (was:
 *      legacy learner_caregivers rows only); a revoked caregiver, a revoked
 *      teacher and a stranger are refused with the reason and nothing is
 *      persisted.
 *   4. POST /api/family/therapist/session-notes (lib/session-notes.ts) moves
 *      with the note READ: a revoked / expired / zero-permission canonical
 *      therapist grant beside a stale legacy link cannot file a note
 *      (`not_authorized`, nothing written); the live parent-invited clinician
 *      files with the legacy link as attribution and the district caseload
 *      clinician files with no legacy link at all.
 *   5. POST /api/family/collaboration/invite-parent (invited-teacher track)
 *      and the parent's teacher pick on POST /api/learners/:id/curriculum-
 *      requests are the canonical teacher decision: a tombstoned teacher
 *      relationship is refused with its reason; the live invited teacher
 *      keeps both.
 *
 * Skipped without DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, assertDenied, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; sessionId: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerSuggestionRoutes } = await import("../src/routes/suggestions.js");
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import("../src/routes/collaboration.js");
  const { registerCurriculumRequestRoutes } = await import("../src/routes/curriculum-requests.js");
  resetInviteRateLimitsForTest();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTaskRequestRoutes(app);
  await registerTherapistRoutes(app);
  await registerSuggestionRoutes(app);
  await registerCollaborationRoutes(app);
  await registerCurriculumRequestRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, therapySessions } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);
  const [session] = await db
    .insert(therapySessions)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
      sessionDate: new Date(Date.now() - 3_600_000),
      notes: "",
    } as any)
    .returning({ id: therapySessions.id });
  const app = await mountApp(db);
  _teardown = async () => {
    // The shared test database is not reset between suites: remove the rows
    // this suite creates in tables other suites count unfiltered
    // (test/teacher-parent-invite.test.ts asserts on teacher_parent_invites).
    try {
      const { teacherParentInvites, curriculumRequests, roleTaskRequests, brainRecommendations, therapySessionNoteEntries } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      await db.delete(teacherParentInvites).where(eq(teacherParentInvites.learnerId, fx.learnerId));
      await db.delete(curriculumRequests).where(eq(curriculumRequests.learnerId, fx.learnerId));
      await db.delete(roleTaskRequests).where(eq(roleTaskRequests.learnerId, fx.learnerId));
      await db.delete(brainRecommendations).where(eq(brainRecommendations.learnerId, fx.learnerId));
      await db.delete(therapySessionNoteEntries).where(eq(therapySessionNoteEntries.learnerId, fx.learnerId));
    } catch {
      // Best-effort hygiene; the assertions above have already run.
    }
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, sessionId: String(session.id) };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function subOf(token: string): Promise<string> {
  const { verifyJWT } = await import("@aivo/security");
  return String(((await verifyJWT(token)) as any).sub);
}

async function post(app: any, path: string, token: string, payload: unknown) {
  return app.inject({ method: "POST", url: path, headers: { authorization: `Bearer ${token}` }, payload });
}

/** Seed one REQUESTED task request addressed to `recipientSub`. */
async function seedRequestTo(db: any, fx: MatrixFixture, kind: string, recipientSub: string) {
  const { roleTaskRequests } = await import("@aivo/db");
  const [row] = await db
    .insert(roleTaskRequests)
    .values({
      tenantId: fx.tenantA,
      kind,
      requesterUserId: fx.parentId,
      recipientUserId: recipientSub,
      learnerId: fx.learnerId,
      note: "private requester note about Policy Kid",
      status: "REQUESTED",
    } as any)
    .returning({ id: roleTaskRequests.id });
  return String(row.id);
}

async function requestStatus(db: any, id: string): Promise<string> {
  const { roleTaskRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select({ status: roleTaskRequests.status }).from(roleTaskRequests).where(eq(roleTaskRequests.id, id));
  return String(row.status);
}

/**
 * A db handle on which the request rows themselves still read (so the
 * surface reaches its authorization step) but EVERY relationship lookup —
 * any select from another table, any transaction — fails: the authorization
 * store is unreachable while the request store is not.
 */
async function authorizationStoreDown(real: any): Promise<any> {
  const { roleTaskRequests } = await import("@aivo/db");
  const fail = () => { throw new Error("authorization store unreachable"); };
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "transaction") return async () => fail();
      if (prop === "select") {
        return (...args: unknown[]) => {
          const builder = target.select(...args);
          return new Proxy(builder, {
            get(b, bp) {
              if (bp === "from") return (table: unknown) => (table === roleTaskRequests ? b.from(table) : fail());
              return Reflect.get(b, bp);
            },
          });
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

test("task-request completion: an ended relationship cannot complete; the canonical-only caregiver and the caseload clinician can", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const p = fx.principals;
  const { caregiverObservations, iepGoals } = await import("@aivo/db");

  // Ended / empty canonical therapist relationships beside a stale legacy link.
  for (const [principal, code] of [
    [p.therapistRevoked, "policy.denied_status_revoked"],
    [p.therapistExpired, "policy.denied_status_expired"],
    [p.therapistZeroGrant, "policy.denied_no_grant"],
  ] as Array<[Principal, string]>) {
    const id = await seedRequestTo(db, fx, "iep_input_requested", await subOf(principal.token));
    const [goal] = await db
      .insert(iepGoals)
      .values({ learnerId: fx.learnerId, goalText: `evidence for ${principal.label}`, domain: "Reading" } as any)
      .returning({ id: iepGoals.id });
    const res = await post(app, `/api/family/task-requests/${id}/complete`, principal.token, {
      evidence: { kind: "iep_goal", id: String(goal.id) },
    });
    assertDenied(res, code, `${principal.label} completing an IEP-input request`);
    assert.equal(await requestStatus(db, id), "REQUESTED", `${principal.label}: the request row is unchanged`);
  }

  // The canonical-grant-only caregiver (no legacy row) completes an observation request.
  {
    const sub = await subOf(p.fullSupport.token);
    const id = await seedRequestTo(db, fx, "observation_requested", sub);
    const [obs] = await db
      .insert(caregiverObservations)
      .values({ tenantId: fx.tenantA, learnerId: fx.learnerId, submittedBy: sub, category: "General", notes: "Focused well." } as any)
      .returning({ id: caregiverObservations.id });
    const res = await post(app, `/api/family/task-requests/${id}/complete`, p.fullSupport.token, {
      evidence: { kind: "observation", id: String(obs.id) },
    });
    assert.equal(res.statusCode, 200, `${p.fullSupport.label}: ${res.body}`);
    assert.equal(res.json().request.status, "COMPLETED");
  }

  // The district caseload clinician (no legacy row) completes an IEP-input request.
  {
    const sub = await subOf(p.caseloadTherapist.token);
    const id = await seedRequestTo(db, fx, "iep_input_requested", sub);
    const [goal] = await db
      .insert(iepGoals)
      .values({ learnerId: fx.learnerId, goalText: "caseload contribution", domain: "Speech" } as any)
      .returning({ id: iepGoals.id });
    const res = await post(app, `/api/family/task-requests/${id}/complete`, p.caseloadTherapist.token, {
      evidence: { kind: "iep_goal", id: String(goal.id) },
    });
    assert.equal(res.statusCode, 200, `${p.caseloadTherapist.label}: ${res.body}`);
    assert.equal(res.json().request.status, "COMPLETED");
  }
});

test("cutover requires the canonical submission to complete an IEP input task", { skip: SKIP }, async () => {
  const { db, fx, app } = await bootstrap();
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  const { iepGoals, roleTaskRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const therapist = fx.principals.caseloadTherapist;
  const id = await seedRequestTo(db, fx, "iep_input_requested", await subOf(therapist.token));
  const [goal] = await db.insert(iepGoals).values({
    learnerId: fx.learnerId, goalText: "Legacy task input", domain: "Speech",
  }).returning();
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
  try {
    const response = await post(app, `/api/family/task-requests/${id}/complete`, therapist.token, {
      evidence: { kind: "iep_goal", id: goal.id },
    });
    assert.equal(response.statusCode, 409, response.body);
    assert.equal(response.json().error, "canonical_contribution_required");
    assert.equal(response.json().taskRequestId, id);
    const [task] = await db.select().from(roleTaskRequests).where(eq(roleTaskRequests.id, id));
    assert.equal(task.status, "REQUESTED");
  } finally {
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  }
});

test("lookup failure fails CLOSED on the task-request inbox and the task feed", { skip: SKIP }, async () => {
  const { db, fx } = await bootstrap();
  // A request addressed to each viewer, so the surface has a card to decide.
  await seedRequestTo(db, fx, "observation_requested", await subOf(fx.principals.fullSupport.token));
  await seedRequestTo(db, fx, "iep_input_requested", await subOf(fx.principals.parentInvitedTherapist.token));
  const app = await mountApp(await authorizationStoreDown(db));
  try {
    for (const principal of [fx.principals.fullSupport, fx.principals.parentInvitedTherapist]) {
      const inbox = await get(app, "/api/family/task-requests", principal.token);
      assertDenied(inbox, "authorization_unavailable", `${principal.label} inbox with an unreachable authorization store`);
    }
    // The feed's producer maps the closed decision to `unavailable` for its
    // kind — the home must not render "all caught up" over a failed read.
    for (const [principal, role, kind] of [
      [fx.principals.fullSupport, "caregiver", "observation_requested"],
      [fx.principals.parentInvitedTherapist, "therapist", "iep_input_requested"],
    ] as Array<[Principal, string, string]>) {
      const feed = await get(app, `/api/family/tasks?role=${role}`, principal.token);
      assert.equal(feed.statusCode, 200, `${principal.label}: ${feed.body}`);
      const coverage = (feed.json().coverage as any[]).find((c) => c.kind === kind);
      assert.equal(coverage?.verdict, "unavailable", `${principal.label}: ${kind} must be reported unavailable (${feed.body})`);
      assert.equal((feed.json().tasks as any[]).length, 0);
    }
  } finally {
    await app.close();
  }
});

test("suggestions (write side): the explicit contributor policy — canonical-only caregiver, live therapist and live teacher propose; ended relationships and strangers write nothing", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const p = fx.principals;
  const { brainRecommendations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const count = async () =>
    (await db.select({ id: brainRecommendations.id }).from(brainRecommendations).where(eq(brainRecommendations.learnerId, fx.learnerId))).length;
  const body = (who: string) => ({ learnerId: fx.learnerId, suggestionType: "accommodation", title: `from ${who}`, rationale: "care-team input" });

  let expected = await count();
  for (const principal of [p.fullSupport, p.parentInvitedTherapist, p.teacher, p.caseloadTherapist, p.coParentGrant]) {
    const res = await post(app, "/api/family/suggestions", principal.token, body(principal.label));
    assert.equal(res.statusCode, 201, `${principal.label}: ${res.body}`);
    expected += 1;
    assert.equal(await count(), expected, `${principal.label}: one PENDING recommendation persisted`);
  }
  for (const [principal, code] of [
    [p.revokedWithLegacy, "policy.denied_status_revoked"],
    [p.expiredGrant, "policy.denied_status_expired"],
    [p.zeroGrant, "policy.denied_no_grant"],
    [p.teacherRevoked, "policy.denied_status_revoked"],
    [p.therapistRevoked, "policy.denied_status_revoked"],
    [p.scheduleGrant, "policy.denied_no_grant"],
    [p.stranger, "policy.denied_no_grant"],
  ] as Array<[Principal, string]>) {
    const res = await post(app, "/api/family/suggestions", principal.token, body(principal.label));
    assertDenied(res, code, `${principal.label} proposing a suggestion`);
    assert.equal(await count(), expected, `${principal.label}: nothing persisted`);
  }
});

test("session-note write moves with the note read: ended / empty therapist grants cannot file; the live clinician (legacy attribution) and the caseload clinician (no legacy link) can", { skip: SKIP }, async () => {
  const { app, db, fx, sessionId } = await bootstrap();
  const p = fx.principals;
  const { therapySessionNoteEntries } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const notes = async () =>
    db.select().from(therapySessionNoteEntries).where(eq(therapySessionNoteEntries.sessionId, sessionId));
  const payload = (who: string) => ({ sessionId, learnerId: fx.learnerId, body: `note by ${who}`, state: "final" });

  assert.equal((await notes()).length, 0);
  for (const principal of [p.therapistRevoked, p.therapistExpired, p.therapistZeroGrant]) {
    const res = await post(app, "/api/family/therapist/session-notes", principal.token, payload(principal.label));
    assert.equal(res.statusCode, 403, `${principal.label}: ${res.body}`);
    assert.deepEqual(res.json(), { error: "not_authorized", code: "not_authorized" });
    assert.equal((await notes()).length, 0, `${principal.label}: nothing filed`);
  }

  const live = await post(app, "/api/family/therapist/session-notes", p.parentInvitedTherapist.token, payload("live therapist"));
  assert.equal(live.statusCode, 201, `${p.parentInvitedTherapist.label}: ${live.body}`);
  assert.ok(live.json().note.authorLinkId, "the legacy link is recorded as attribution");

  const caseload = await post(app, "/api/family/therapist/session-notes", p.caseloadTherapist.token, {
    ...payload("caseload clinician"),
    baseVersion: 1,
  });
  assert.equal(caseload.statusCode, 201, `${p.caseloadTherapist.label}: ${caseload.body}`);
  assert.equal(caseload.json().note.authorLinkId, null, "no legacy link: the caseload is the authority");
  assert.equal((await notes()).length, 2);
});

test("invite-parent and the parent's teacher pick are the canonical teacher decision: a tombstoned teacher is refused with its reason; the live invited teacher keeps both", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;

  // Invited-teacher track of POST /api/family/collaboration/invite-parent
  // (no classroom enrolment for the matrix learner).
  for (const [principal, code] of [
    [p.teacherRevoked, "policy.denied_status_revoked"],
    [p.teacherExpired, "policy.denied_status_expired"],
    [p.teacherSuspended, "policy.denied_status_suspended"],
  ] as Array<[Principal, string]>) {
    const res = await post(app, "/api/family/collaboration/invite-parent", principal.token, {
      learnerId: fx.learnerId,
      parentEmail: `other-parent-${code.replace(/\W/g, "")}@test.local`,
    });
    assert.equal(res.statusCode, 403, `${principal.label}: ${res.body}`);
    assert.equal(res.json().code, code, `${principal.label}: the ended relationship names its reason`);
    assert.ok(!res.body.includes("Policy Kid"), `${principal.label}: no learner data on the refusal`);
  }
  const invited = await post(app, "/api/family/collaboration/invite-parent", p.teacher.token, {
    learnerId: fx.learnerId,
    parentEmail: "second-guardian@test.local",
  });
  assert.equal(invited.statusCode, 201, `${p.teacher.label}: ${invited.body}`);

  // The parent routes a curriculum request to a named teacher.
  for (const [principal, subject, code] of [
    [p.teacherRevoked, "math", "policy.denied_status_revoked"],
    [p.teacherExpired, "reading", "policy.denied_status_expired"],
  ] as Array<[Principal, string, string]>) {
    const res = await post(app, `/api/learners/${fx.learnerId}/curriculum-requests`, p.parent.token, {
      subject,
      teacherUserId: await subOf(principal.token),
    });
    assert.equal(res.statusCode, 409, `${principal.label}: ${res.body}`);
    assert.equal(res.json().code, code);
  }
  const routed = await post(app, `/api/learners/${fx.learnerId}/curriculum-requests`, p.parent.token, {
    subject: "science",
    teacherUserId: await subOf(p.teacher.token),
  });
  assert.equal(routed.statusCode, 201, `${p.teacher.label}: ${routed.body}`);
  assert.ok(routed.json().request.inviteId, "the live legacy link is kept as the request's attribution");
});
