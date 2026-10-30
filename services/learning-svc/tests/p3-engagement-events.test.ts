/**
 * P3 (D03 handoff) — `lesson-engagement-events.v1` against the real route +
 * Postgres:
 *
 *   - a valid batch records its events (one lesson_shell_events row per
 *     event, eventType `engagement.<type>`, run-scoped clientEventId) and a
 *     second batch resending one event reads `duplicate` for it;
 *   - a replay with the SAME Idempotency-Key + body returns the SAME results
 *     verbatim; the same key with a different body is 409
 *     idempotency_conflict;
 *   - per-event validation rejects in-band (unknown field, bad reason
 *     placement, bad type) without failing the batch;
 *   - envelope failures are typed 422s; a non-shell session is 409
 *     not_a_lesson_shell_session; a completed session is 409 session_closed;
 *     a service principal is refused 403.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seed() {
  const { tenants, users, learners, lessonSessions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `p3-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P3 Parent", email: `p3-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "P3 Learner", email: `p3-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "P3 Learner", gradeLevel: "3" } as any)
    .returning();
  // A minimal lesson-shell session: sessionData.lessonShell is the shell
  // marker the route gates on (shellOf).
  const [session] = await db
    .insert(lessonSessions)
    .values({
      tenantId: t.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status: "IN_PROGRESS",
      sessionData: {
        lessonShell: {
          tutorSlug: "nova",
          lesson: { steps: [] },
          state: { stepIndex: 0, hintLevel: 0 },
        },
      },
    } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, sessionId: session.id, parentToken, parentUserId: parent.id };
}

function ev(runId: string, seq: number, type: string, extra: Record<string, unknown> = {}) {
  return { clientEventId: `${runId}:${seq}`, seq, type, occurredAt: new Date().toISOString(), ...extra };
}

const post = (sessionId: string, token: string, key: string, payload: unknown, headers: Record<string, string> = {}) =>
  app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/engagement-events`,
    headers: { authorization: `Bearer ${token}`, "idempotency-key": key, ...headers },
    payload: payload as any,
  });

test("records, de-duplicates, replays and rejects per contract", { skip: SKIP }, async () => {
  const s = await seed();
  const runId = crypto.randomUUID();
  const body = {
    contractVersion: "lesson-engagement-events.v1",
    runId,
    events: [
      ev(runId, 0, "app_backgrounded"),
      ev(runId, 1, "engagement_paused", { reason: "background" }),
      ev(runId, 2, "meaningful_interaction", { interaction: "answer_submitted", stepId: "s2" }),
      // Rejected in-band: a reason on a non-pause event.
      ev(runId, 3, "app_foregrounded", { reason: "background" }),
      // Rejected in-band: unknown field (durations never land server-side).
      ev(runId, 4, "visibility_hidden", { activeMs: 1200 }),
    ],
  };
  const first = await post(s.sessionId, s.parentToken, `batch-${runId}-1`, body);
  assert.equal(first.statusCode, 200, first.body);
  const results = first.json().results;
  assert.equal(first.json().contractVersion, "lesson-engagement-events.v1");
  assert.deepEqual(
    results.map((r: any) => r.status),
    ["recorded", "recorded", "recorded", "rejected", "rejected"],
    JSON.stringify(results),
  );
  assert.equal(results[3].code, "reason_not_allowed");
  assert.equal(results[4].code, "unknown_field");

  // The rows are in the lesson-shell event system under engagement.* types.
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq, like } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, s.sessionId), like(lessonShellEvents.eventType, "engagement.%")));
  const types = rows.map((r: any) => r.eventType).sort();
  assert.deepEqual(types, [
    "engagement.app_backgrounded",
    "engagement.batch_recorded",
    "engagement.engagement_paused",
    "engagement.meaningful_interaction",
  ]);
  const paused = rows.find((r: any) => r.eventType === "engagement.engagement_paused");
  assert.equal(paused.payload.reason, "background");
  assert.equal(paused.payload.runId, runId);
  assert.doesNotMatch(JSON.stringify(rows), /activeMs/, "rejected fields never persist");

  // Exact replay: the SAME results, no new rows.
  const replay = await post(s.sessionId, s.parentToken, `batch-${runId}-1`, body);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.deepEqual(replay.json().results, results, "replay returns the stored results verbatim");

  // Same key, different body → typed conflict.
  const conflict = await post(s.sessionId, s.parentToken, `batch-${runId}-1`, {
    ...body,
    events: [ev(runId, 9, "visibility_visible")],
  });
  assert.equal(conflict.statusCode, 409, conflict.body);
  assert.equal(conflict.json().code, "idempotency_conflict");

  // A NEW batch resending event 0 reads duplicate (per-event idempotency).
  const second = await post(s.sessionId, s.parentToken, `batch-${runId}-2`, {
    contractVersion: "lesson-engagement-events.v1",
    runId,
    events: [ev(runId, 0, "app_backgrounded"), ev(runId, 5, "visibility_visible")],
  });
  assert.equal(second.statusCode, 200, second.body);
  assert.deepEqual(second.json().results.map((r: any) => r.status), ["duplicate", "recorded"]);
});

test("typed envelope, session-state and principal denials", { skip: SKIP }, async () => {
  const s = await seed();
  const runId = crypto.randomUUID();
  const good = { contractVersion: "lesson-engagement-events.v1", runId, events: [ev(runId, 0, "app_backgrounded")] };

  const badVersion = await post(s.sessionId, s.parentToken, "k1", { ...good, contractVersion: "v2" });
  assert.equal(badVersion.statusCode, 422);
  assert.equal(badVersion.json().code, "unsupported_contract_version");

  const badRun = await post(s.sessionId, s.parentToken, "k2", { ...good, runId: "not-a-uuid" });
  assert.equal(badRun.statusCode, 422);
  assert.equal(badRun.json().code, "invalid_run_id");

  const tooMany = await post(s.sessionId, s.parentToken, "k3", {
    ...good,
    events: Array.from({ length: 51 }, (_, i) => ev(runId, i, "app_backgrounded")),
  });
  assert.equal(tooMany.statusCode, 422);
  assert.equal(tooMany.json().code, "invalid_events");

  const noKey = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${s.sessionId}/engagement-events`,
    headers: { authorization: `Bearer ${s.parentToken}` },
    payload: good as any,
  });
  assert.equal(noKey.statusCode, 422);
  assert.equal(noKey.json().code, "missing_idempotency_key");

  // A non-shell session (plain stage session) is a typed 409.
  const { lessonSessions } = await import("@aivo/db");
  const [plain] = await db
    .insert(lessonSessions)
    .values({ tenantId: s.tenantId, learnerId: s.learnerId, tutorSku: "ADDON_TUTOR_MATH", subject: "Math", status: "IN_PROGRESS", sessionData: {} } as any)
    .returning();
  const notShell = await post(plain.id, s.parentToken, "k4", good);
  assert.equal(notShell.statusCode, 409);
  assert.equal(notShell.json().code, "not_a_lesson_shell_session");

  // A batch first accepted while OPEN stays replayable after close (a lost
  // response is not a new write); only a NEW key is refused post-close.
  const preClose = await post(s.sessionId, s.parentToken, "k-preclose", good);
  assert.equal(preClose.statusCode, 200, preClose.body);
  const { eq } = await import("drizzle-orm");
  await db.update(lessonSessions).set({ status: "COMPLETED" }).where(eq(lessonSessions.id, s.sessionId));
  const postCloseReplay = await post(s.sessionId, s.parentToken, "k-preclose", good);
  assert.equal(postCloseReplay.statusCode, 200, postCloseReplay.body);
  assert.deepEqual(postCloseReplay.json().results, preClose.json().results, "post-close replay returns the stored receipt");
  // Same stored key + different body is still the typed conflict, not a
  // session_closed that could mask the earlier accepted batch.
  const postCloseConflict = await post(s.sessionId, s.parentToken, "k-preclose", {
    ...good,
    events: [ev(runId, 8, "visibility_visible")],
  });
  assert.equal(postCloseConflict.statusCode, 409);
  assert.equal(postCloseConflict.json().code, "idempotency_conflict");
  const closed = await post(s.sessionId, s.parentToken, "k5", good);
  assert.equal(closed.statusCode, 409);
  assert.equal(closed.json().code, "session_closed");

  // A service principal is refused: lifecycle writes are learner-scope only.
  await db.update(lessonSessions).set({ status: "IN_PROGRESS" }).where(eq(lessonSessions.id, s.sessionId));
  const svc = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${s.sessionId}/engagement-events`,
    headers: {
      "x-service-token": process.env.INTERNAL_SERVICE_TOKEN ?? "aivo-internal-dev-token",
      "x-internal-service": "web-bff",
      "x-tenant-id": s.tenantId,
      "idempotency-key": "k6",
    },
    payload: good as any,
  });
  assert.equal(svc.statusCode, 403, svc.body);
  assert.equal(svc.json().code, "operator_write_refused");

  // A VALID impersonation token (verifyJWT requires imp_exp/act/imp_sid)
  // naming the guardian is still a typed 403 — support sessions never author
  // lifecycle facts — and nothing is persisted under its key.
  const impToken = await signJWT({
    sub: s.parentUserId,
    tenantId: s.tenantId,
    role: "PARENT",
    imp: true,
    imp_exp: Math.floor(Date.now() / 1000) + 600,
    act: crypto.randomUUID(),
    imp_sid: crypto.randomUUID(),
  } as any);
  const viaImp = await post(s.sessionId, impToken, "k-imp", good);
  assert.equal(viaImp.statusCode, 403, viaImp.body);
  assert.equal(viaImp.json().code, "operator_write_refused");
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq: eq2 } = await import("drizzle-orm");
  const impRows = await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq2(lessonShellEvents.lessonSessionId, s.sessionId),
        eq2(lessonShellEvents.clientEventId, "engagement-batch:k-imp"),
      ),
    );
  assert.equal(impRows.length, 0, "a refused impersonated batch persists nothing");

  const unknown = await post(crypto.randomUUID(), s.parentToken, "k7", good);
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.json().code, "session_not_found", "typed — distinguishable from route-not-deployed");
});
