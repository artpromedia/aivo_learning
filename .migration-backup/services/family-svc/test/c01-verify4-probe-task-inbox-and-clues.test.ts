/**
 * Audit A01 / slice C01 — verification round 4 probe. Drives the shared matrix
 * principals (test/helpers/learner-read-matrix.ts) against the mounted
 * surfaces the fix rounds did NOT inventory:
 *
 *   1. GET /api/family/task-requests (received box) and the role task feed
 *      GET /api/family/tasks — the request card (learner id + the requester's
 *      private note) must NOT surface for a recipient whose canonical
 *      relationship is REVOKED / EXPIRED / zero-permission beside a stale
 *      ACCEPTED legacy link (lib/task-request-eligibility.ts reads the legacy
 *      tables only). Live relationships keep their cards (control).
 *   2. GET /api/family/therapist/session-notes?sessionId= — a clinician OFF the
 *      learner's caseload must not be able to tell a real therapy-session id
 *      from a fake one (the /history sibling was closed in fix round 3).
 *   3. Write side: POST /api/family/task-requests by an ended requester and
 *      POST /api/family/suggestions by a revoked caregiver must be refused
 *      (mutation authority is explicit; an ended relationship cannot write
 *      what it can no longer read).
 *
 * Skipped without DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; sessionId: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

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
      notes: "Articulation drill — /r/ in initial position",
    } as any)
    .returning({ id: therapySessions.id });

  const Fastify = (await import("fastify")).default;
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerSuggestionRoutes } = await import("../src/routes/suggestions.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTaskRequestRoutes(app);
  await registerTherapistRoutes(app);
  await registerSuggestionRoutes(app);
  await app.ready();
  _teardown = async () => {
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

/** Seed one REQUESTED task request addressed to `recipient` (bypassing the create route so the READ is probed alone). */
async function seedRequestTo(db: any, fx: MatrixFixture, kind: string, recipientSub: string, note: string) {
  const { roleTaskRequests } = await import("@aivo/db");
  const [row] = await db
    .insert(roleTaskRequests)
    .values({
      tenantId: fx.tenantA,
      kind,
      requesterUserId: fx.parentId,
      recipientUserId: recipientSub,
      learnerId: fx.learnerId,
      note,
      status: "REQUESTED",
    } as any)
    .returning({ id: roleTaskRequests.id });
  return String(row.id);
}

test("task-request inbox + task feed: an ended / empty relationship never receives the learner's request card (private note included)", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const p = fx.principals;
  const NOTE = "private requester note about Policy Kid";
  const closed: Array<[Principal, string, string]> = [
    [p.therapistRevoked, "iep_input_requested", "therapist"],
    [p.therapistExpired, "iep_input_requested", "therapist"],
    [p.therapistZeroGrant, "iep_input_requested", "therapist"],
    [p.teacherRevoked, "iep_input_requested", "teacher"],
    [p.teacherExpired, "iep_input_requested", "teacher"],
    [p.revokedWithLegacy, "observation_requested", "caregiver"],
  ];
  const failures: string[] = [];
  for (const [principal, kind, role] of closed) {
    const id = await seedRequestTo(db, fx, kind, await subOf(principal.token), NOTE);
    const inbox = await get(app, "/api/family/task-requests", principal.token);
    assert.equal(inbox.statusCode, 200, `${principal.label}: inbox ${inbox.body}`);
    const mine = (inbox.json().requests as any[]).filter((r) => r.id === id);
    if (mine.length) failures.push(`${principal.label}: GET /api/family/task-requests still lists the request for the learner (note: ${JSON.stringify(mine[0].note)})`);
    const feed = await get(app, `/api/family/tasks?role=${role}`, principal.token);
    assert.equal(feed.statusCode, 200, `${principal.label}: feed ${feed.body}`);
    const cards = (feed.json().tasks as any[]).filter((t) => t.subjectId === id);
    if (cards.length) failures.push(`${principal.label}: GET /api/family/tasks still carries the request card (learnerName: ${JSON.stringify(cards[0].learnerName)})`);
  }
  // Control: the LIVE relationships keep their cards — the legacy-link
  // therapist AND the canonical-grant-only caregiver (no legacy row at all).
  for (const [principal, kind, role] of [
    [p.parentInvitedTherapist, "iep_input_requested", "therapist"],
    [p.fullSupport, "observation_requested", "caregiver"],
    [p.caseloadTherapist, "iep_input_requested", "therapist"],
  ] as Array<[Principal, string, string]>) {
    const id = await seedRequestTo(db, fx, kind, await subOf(principal.token), NOTE);
    const inbox = await get(app, "/api/family/task-requests", principal.token);
    assert.equal(inbox.statusCode, 200, inbox.body);
    if (!(inbox.json().requests as any[]).some((r) => r.id === id)) failures.push(`${principal.label}: LIVE relationship LOSES its request card on GET /api/family/task-requests (${inbox.body})`);
    const feed = await get(app, `/api/family/tasks?role=${role}`, principal.token);
    assert.equal(feed.statusCode, 200, feed.body);
    if (!(feed.json().tasks as any[]).some((t) => t.subjectId === id)) failures.push(`${principal.label}: LIVE relationship LOSES its card on GET /api/family/tasks (${JSON.stringify(feed.json().coverage ?? feed.json()).slice(0, 200)})`);
  }
  assert.deepEqual(failures, [], `task-request reads do not follow the canonical decision:\n${failures.join("\n")}`);
});

test("session-notes list ?sessionId=: a clinician off the caseload cannot tell a real session id from a fake one", { skip: SKIP }, async () => {
  const { app, fx, sessionId } = await bootstrap();
  const ghost = "00000000-0000-4000-8000-00000000c004";
  const failures: string[] = [];
  for (const principal of [fx.principals.therapistRevoked, fx.principals.therapistExpired, fx.principals.therapistZeroGrant]) {
    const real = await get(app, `/api/family/therapist/session-notes?sessionId=${sessionId}`, principal.token);
    const fake = await get(app, `/api/family/therapist/session-notes?sessionId=${ghost}`, principal.token);
    assert.ok(!String(real.body).includes("Articulation"), `${principal.label}: note body leaked`);
    if (real.statusCode !== fake.statusCode || real.body !== fake.body) {
      failures.push(`${principal.label}: real session → ${real.statusCode} ${real.body} | unknown session → ${fake.statusCode} ${fake.body}`);
    }
  }
  assert.deepEqual(failures, [], `session-id existence clue:\n${failures.join("\n")}`);
});

test("write side: an ended relationship cannot create task requests or suggestions about the learner", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const p = fx.principals;
  const { roleTaskRequests, brainRecommendations } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const failures: string[] = [];

  // A REVOKED / EXPIRED teacher asks the live therapist for IEP input.
  const recipient = await subOf(p.parentInvitedTherapist.token);
  for (const principal of [p.teacherRevoked, p.teacherExpired, p.therapistRevoked]) {
    const res = await post(app, "/api/family/task-requests", principal.token, {
      kind: "iep_input_requested",
      learnerId: fx.learnerId,
      recipientUserId: recipient,
      note: "should not land",
    });
    if (res.statusCode < 400) failures.push(`${principal.label}: POST /api/family/task-requests → ${res.statusCode} ${res.body.slice(0, 120)}`);
  }
  const requester = await subOf(p.teacherRevoked.token);
  const written = await db
    .select({ id: roleTaskRequests.id })
    .from(roleTaskRequests)
    .where(and(eq(roleTaskRequests.requesterUserId, requester), eq(roleTaskRequests.learnerId, fx.learnerId)));
  if (written.length) failures.push(`teacherRevoked wrote ${written.length} task request row(s)`);

  // A REVOKED caregiver (stale legacy link) proposes a suggestion.
  const before = (await db.select({ id: brainRecommendations.id }).from(brainRecommendations).where(eq(brainRecommendations.learnerId, fx.learnerId))).length;
  const sugg = await post(app, "/api/family/suggestions", p.revokedWithLegacy.token, {
    learnerId: fx.learnerId,
    suggestionType: "accommodation",
    title: "should not land",
    rationale: "revoked caregiver",
  });
  if (sugg.statusCode < 400) failures.push(`${p.revokedWithLegacy.label}: POST /api/family/suggestions → ${sugg.statusCode}`);
  const after = (await db.select({ id: brainRecommendations.id }).from(brainRecommendations).where(eq(brainRecommendations.learnerId, fx.learnerId))).length;
  if (after !== before) failures.push(`revoked caregiver's suggestion was persisted (${before} → ${after})`);

  // Control: the live parent-invited therapist may ask the teacher for input.
  const ok = await post(app, "/api/family/task-requests", p.parentInvitedTherapist.token, {
    kind: "iep_input_requested",
    learnerId: fx.learnerId,
    recipientUserId: await subOf(p.teacher.token),
    note: "live",
  });
  assert.equal(ok.statusCode, 201, `live therapist keeps the request: ${ok.body}`);

  assert.deepEqual(failures, [], `ended relationships still write:\n${failures.join("\n")}`);
});
