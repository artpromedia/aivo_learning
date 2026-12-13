/**
 * Audit B12 (surface part) — math surface task / attempt / artifact API.
 *
 * Real migrated Postgres, the real routes (JWT auth, relationship
 * authorization), real constraints. On the audit baseline the canonical
 * surface served ONE fixed fraction task to every grade, returned its key
 * as `answerLabel`, had no attempt binding, no durable ink artifact and no
 * assignment allowlist. Each case below pins the B12 contract
 * (docs/backend-prek12-adaptive-2026-11-08/contracts-b12-math-surface.md).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let db: any, closeDb: any, app: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerSurfaceRoutes } = await import("../src/routes/surfaces.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerSurfaceRoutes(app, db);
  await app.ready();
});
after(async () => {
  if (SKIP) return;
  if (app) await app.close();
  if (db && closeDb) await closeDb(db);
});

interface World {
  tenantId: string;
  parentId: string;
  learnerId: string;
  learnerJwt: string;
  parentJwt: string;
  teacherId: string;
  teacherJwt: string;
  strangerJwt: string;
  otherLearnerId: string;
}

/** A tenant with a parent, a teacher (ACCEPTED link), a stranger teacher and one learner at `gradeLevel`. */
async function seedWorld(opts: { gradeLevel: string | null; placement?: { grade: string; sufficiency: "sufficient" | "provisional" | "insufficient" } | null; brain?: boolean }): Promise<World> {
  const { tenants, users, learners, learnerTeachers, brainStates, learnerAdaptiveProfiles } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const tenantId = randomUUID();
  const stamp = tenantId.slice(0, 8);
  await db.insert(tenants).values({ id: tenantId, name: `b12-${stamp}`, slug: `b12-${stamp}` });
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "P", role: "PARENT", email: `p-${stamp}@t.test` }).returning({ id: users.id });
  const [child] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "L", role: "LEARNER", email: `l-${stamp}@t.test` }).returning({ id: users.id });
  const [learner] = await db
    .insert(learners)
    .values({ id: randomUUID(), tenantId, userId: child.id, parentId: parent.id, name: "Kid", dateOfBirth: "2012-01-01", gradeLevel: opts.gradeLevel } as any)
    .returning({ id: learners.id });
  const [other] = await db
    .insert(learners)
    .values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Other", dateOfBirth: "2014-01-01", gradeLevel: "3" } as any)
    .returning({ id: learners.id });
  const [teacher] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "T", role: "TEACHER", email: `t-${stamp}@t.test` }).returning({ id: users.id });
  const [stranger] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "S", role: "TEACHER", email: `s-${stamp}@t.test` }).returning({ id: users.id });
  await db.insert(learnerTeachers).values({ learnerId: learner.id, teacherUserId: teacher.id, teacherEmail: `t-${stamp}@t.test`, invitedBy: parent.id, tenantId, status: "ACCEPTED" });

  if (opts.brain !== false) {
    await db.insert(brainStates).values({
      tenantId,
      learnerId: learner.id,
      masteryLevels: { math: 0.5 },
      functioningLevelProfile: { level: "STANDARD" },
      activeAccommodations: [],
      curriculumAlignment: opts.gradeLevel ? { grade_band: opts.gradeLevel } : {},
      approvalStatus: "approved",
      version: 1,
    } as any);
  }
  if (opts.placement) {
    const g = opts.placement.grade;
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: opts.gradeLevel ?? g,
      targetCurriculumGrade: opts.gradeLevel ?? g,
      academicPlacements: {
        math: { targetGrade: opts.gradeLevel ?? g, currentInstructionalLevel: g, currentIndependentLevel: g, currentSupportedLevel: g, confidence: null, evidenceSources: ["baseline"], lastUpdatedAt: "2026-10-01T00:00:00.000Z" },
      },
      synthesisProfile: { evidenceSufficiency: [{ domain: "math", level: opts.placement.sufficiency, itemCount: 12 }] },
      reviewStatus: "approved",
    } as any);
  }

  const learnerJwt = await signJWT({ sub: child.id, tenantId, role: "LEARNER", learnerId: learner.id } as never);
  const parentJwt = await signJWT({ sub: parent.id, tenantId, role: "PARENT" } as never);
  const teacherJwt = await signJWT({ sub: teacher.id, tenantId, role: "TEACHER" } as never);
  const strangerJwt = await signJWT({ sub: stranger.id, tenantId, role: "TEACHER" } as never);
  return { tenantId, parentId: parent.id, learnerId: learner.id, learnerJwt, parentJwt, teacherId: teacher.id, teacherJwt, strangerJwt, otherLearnerId: other.id };
}

const bearer = (jwt: string) => ({ authorization: `Bearer ${jwt}` });
const resolveTask = (w: World, jwt = w.learnerJwt, learnerId = w.learnerId) =>
  app.inject({ method: "GET", url: `/api/learning/surfaces/math/task?learnerId=${learnerId}&subject=math`, headers: bearer(jwt) });
const answer = (attemptId: string, jwt: string, payload: Record<string, unknown>, key?: string) =>
  app.inject({ method: "POST", url: `/api/learning/surfaces/math/attempts/${attemptId}/answer`, headers: { ...bearer(jwt), ...(key ? { "idempotency-key": key } : {}) }, payload });

/** Scan a learner payload for any key-like field. */
function keyLeak(obj: unknown, path = "$"): string | null {
  if (!obj || typeof obj !== "object") return null;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (/^(key|answer|answerlabel|answerkey|correctanswer|expected|value)$/i.test(k)) return `${path}.${k}`;
    const nested = keyLeak(v, `${path}.${k}`);
    if (nested) return nested;
  }
  return null;
}

test("an older learner MEASURED at grade 3 gets the 3-5 fraction task with a secondary presentation register and no key", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "9", placement: { grade: "3", sufficiency: "sufficient" } });
  const res = await resolveTask(w);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.task.taskId, "math.35.fraction-line");
  assert.equal(body.task.band, "3-5");
  assert.equal(body.taskVersion, 1);
  assert.equal(body.instructionalLevel.band, "3");
  assert.equal(body.instructionalLevel.source, "measured_subject_placement");
  assert.equal(body.instructionalLevel.presentationGrade, "9");
  assert.equal(body.presentation.register, "secondary", "age-appropriate presentation follows the enrolled grade, not the task band");
  assert.equal(body.presentation.instructionalBand, "3-5");
  assert.equal(body.instructionalLevel.governance, "governed");
  assert.ok(typeof body.attemptId === "string" && body.attemptId.length === 36);
  assert.equal(keyLeak(body), null, `key-like field in learner payload: ${keyLeak(body)}`);
  assert.equal(JSON.stringify(body).includes('"1/2"') && body.task.problem.includes("1/2"), false, "the keyed answer is not spelled anywhere but as a tick label");
  const { mathSurfaceAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, body.attemptId));
  assert.equal(row.taskId, "math.35.fraction-line");
  assert.equal(row.instructionalBand, "3");
  assert.equal(row.instructionalSource, "measured_subject_placement");
  assert.equal(row.presentationGrade, "9");
  assert.equal(row.status, "open");
});

test("per-band resolution: K-2, 6-8 and 9-12 learners get their band's task (enrolled grade when unmeasured); a provisional placement is labelled", { skip: SKIP }, async () => {
  const k2 = await seedWorld({ gradeLevel: "1" });
  const r1 = (await resolveTask(k2)).json();
  assert.equal(r1.task.taskId, "math.k2.add-within-10");
  assert.equal(r1.task.band, "K-2");
  assert.equal(r1.instructionalLevel.source, "enrolled_grade");
  assert.equal(r1.presentation.register, "early");

  const ms = await seedWorld({ gradeLevel: "7" });
  const r2 = (await resolveTask(ms)).json();
  assert.equal(r2.task.taskId, "math.68.integer-line");
  assert.equal(r2.task.band, "6-8");

  const hs = await seedWorld({ gradeLevel: "11" });
  const r3 = (await resolveTask(hs)).json();
  assert.equal(r3.task.taskId, "math.912.linear-equation");
  assert.equal(r3.task.band, "9-12");

  const prov = await seedWorld({ gradeLevel: "6", placement: { grade: "4", sufficiency: "provisional" } });
  const r4 = (await resolveTask(prov)).json();
  assert.equal(r4.task.taskId, "math.35.fraction-line");
  assert.equal(r4.instructionalLevel.source, "provisional_subject_placement");
  assert.equal(r4.instructionalLevel.band, "4");

  for (const b of [r1, r2, r3, r4]) assert.equal(keyLeak(b), null);
  // Different bands → different problems (the baseline served one problem to all).
  assert.equal(new Set([r1.task.problem, r2.task.problem, r3.task.problem]).size, 3);
});

test("no measured level and no enrolled grade → 409 instructional_level_unresolved (never a default task)", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: null, brain: false });
  const res = await resolveTask(w);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().code, "instructional_level_unresolved");
  assert.equal(res.json().instructionalLevel.source, "not_assessed");
});

test("authorization: a learner resolves only their own task; a linked adult may; an unlinked teacher gets 404; unauthenticated 401; non-math subject 400", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  assert.equal((await resolveTask(w, w.learnerJwt, w.otherLearnerId)).statusCode, 404);
  assert.equal((await resolveTask(w, w.parentJwt)).statusCode, 200);
  assert.equal((await resolveTask(w, w.teacherJwt)).statusCode, 200);
  assert.equal((await resolveTask(w, w.strangerJwt)).statusCode, 404);
  const anon = await app.inject({ method: "GET", url: `/api/learning/surfaces/math/task?learnerId=${w.learnerId}` });
  assert.equal(anon.statusCode, 401);
  const ela = await app.inject({ method: "GET", url: `/api/learning/surfaces/math/task?learnerId=${w.learnerId}&subject=ela`, headers: bearer(w.learnerJwt) });
  assert.equal(ela.statusCode, 400);
  assert.equal(ela.json().code, "subject_unsupported");
  const missing = await app.inject({ method: "GET", url: `/api/learning/surfaces/math/task`, headers: bearer(w.learnerJwt) });
  assert.equal(missing.statusCode, 400);
  assert.equal(missing.json().code, "learnerId_required");
});

test("equivalent rational forms are accepted (1/2, 2/4, 0.5, .5, 3/6 as a tick); readable wrong answers are incorrect; the key never appears", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const cases: Array<[Record<string, unknown>, "correct" | "incorrect", string]> = [
    [{ expr: "1/2" }, "correct", "fraction"],
    [{ expr: "2/4" }, "correct", "fraction"],
    [{ expr: "0.5" }, "correct", "decimal"],
    [{ expr: ".5" }, "correct", "decimal"],
    [{ expr: " 3 / 6 ".replace(/ /g, "") }, "correct", "fraction"],
    [{ tickLabel: "1/2" }, "correct", "tick"],
    [{ tickLabel: "2/3" }, "incorrect", "tick"],
    [{ expr: "0.6" }, "incorrect", "decimal"],
  ];
  for (const [response, verdict, form] of cases) {
    const opened = (await resolveTask(w)).json();
    assert.equal(opened.task.taskId, "math.35.fraction-line");
    const res = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: opened.taskVersion, response });
    assert.equal(res.statusCode, 201, `${JSON.stringify(response)} → ${res.body}`);
    const body = res.json();
    assert.equal(body.verdict, verdict, JSON.stringify(response));
    assert.equal(body.accepted.form, form, JSON.stringify(response));
    assert.equal(body.deduped, false);
    assert.equal(keyLeak(body), null);
  }
  // Whole-number band: exact key → "7", "7.0" and "14/2" equal 7; "7.4" and "6" do not.
  const k2 = await seedWorld({ gradeLevel: "2" });
  for (const [expr, verdict] of [["7", "correct"], ["7.0", "correct"], ["14/2", "correct"], ["7.4", "incorrect"], ["6", "incorrect"]] as const) {
    const opened = (await resolveTask(k2)).json();
    const res = await answer(opened.attemptId, k2.learnerJwt, { taskId: opened.task.taskId, taskVersion: opened.taskVersion, response: { expr } });
    assert.equal(res.json().verdict, verdict, `K-2 ${expr}`);
  }
});

test("unreadable math input stays open without incorrect evidence and permits a readable retry", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const opened = (await resolveTask(w)).json();
  const { mathSurfaceAttempts, surfaceSubmissions } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");

  for (const expr of ["one half", "1/0"]) {
    const unreadable = await answer(opened.attemptId, w.learnerJwt, {
      taskId: opened.task.taskId,
      taskVersion: opened.taskVersion,
      response: { expr },
    });
    assert.equal(unreadable.statusCode, 200, unreadable.body);
    assert.equal(unreadable.json().verdict, "unreadable");
    assert.equal(unreadable.json().retryable, true);
  }

  const [openRow] = await db
    .select()
    .from(mathSurfaceAttempts)
    .where(eq(mathSurfaceAttempts.id, opened.attemptId));
  assert.equal(openRow.status, "open");
  assert.equal(openRow.response, null);
  assert.equal(openRow.verdict, null);
  assert.equal(openRow.evidence, null);

  const beforeRetry = await db
    .select()
    .from(surfaceSubmissions)
    .where(and(eq(surfaceSubmissions.learnerId, w.learnerId), eq(surfaceSubmissions.surface, "math")));
  assert.equal(
    beforeRetry.filter((row: any) => row.payload?.attemptId === opened.attemptId).length,
    0,
  );

  const retry = await answer(opened.attemptId, w.learnerJwt, {
    taskId: opened.task.taskId,
    taskVersion: opened.taskVersion,
    response: { expr: "0.5" },
  });
  assert.equal(retry.statusCode, 201, retry.body);
  assert.equal(retry.json().verdict, "correct");
  const [answeredRow] = await db
    .select()
    .from(mathSurfaceAttempts)
    .where(eq(mathSurfaceAttempts.id, opened.attemptId));
  assert.equal(answeredRow.status, "answered");
  assert.equal(answeredRow.verdict, "correct");

  const afterRetry = await db
    .select()
    .from(surfaceSubmissions)
    .where(and(eq(surfaceSubmissions.learnerId, w.learnerId), eq(surfaceSubmissions.surface, "math")));
  const attemptEvidence = afterRetry.filter((row: any) => row.payload?.attemptId === opened.attemptId);
  assert.equal(attemptEvidence.length, 1);
  assert.equal(attemptEvidence[0].correct, 1);
});

test("the answer is bound to the attempt: wrong task id 409 task_mismatch, stale version 409 stale_task_version, malformed 400, other learner's attempt 404, second answer 409", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const opened = (await resolveTask(w)).json();
  const mismatch = await answer(opened.attemptId, w.learnerJwt, { taskId: "math.k2.add-within-10", taskVersion: 1, response: { expr: "7" } });
  assert.equal(mismatch.statusCode, 409);
  assert.equal(mismatch.json().code, "task_mismatch");
  const stale = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: 99, response: { expr: "1/2" } });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().code, "stale_task_version");
  assert.equal(stale.json().currentVersion, 1);
  const malformed = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: 1, response: {} });
  assert.equal(malformed.statusCode, 400);
  assert.equal(malformed.json().code, "response_malformed");
  const badKey = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: 1, response: { expr: "1/2" } }, "bad key with spaces");
  assert.equal(badKey.statusCode, 400);
  assert.equal(badKey.json().code, "idempotency_key_invalid");
  // The stranger (no relationship) and an unknown attempt both read as 404.
  assert.equal((await answer(opened.attemptId, w.strangerJwt, { response: { expr: "1/2" } })).statusCode, 404);
  assert.equal((await answer(randomUUID(), w.learnerJwt, { response: { expr: "1/2" } })).statusCode, 404);

  // A row whose pinned version is older than the catalogue's current version is stale.
  const { mathSurfaceAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(mathSurfaceAttempts).set({ taskVersion: 0 }).where(eq(mathSurfaceAttempts.id, opened.attemptId));
  const staleRow = await answer(opened.attemptId, w.learnerJwt, { response: { expr: "1/2" } });
  assert.equal(staleRow.statusCode, 409);
  assert.equal(staleRow.json().code, "stale_task_version");
  assert.equal(staleRow.json().attemptTaskVersion, 0);
  await db.update(mathSurfaceAttempts).set({ taskVersion: 1 }).where(eq(mathSurfaceAttempts.id, opened.attemptId));

  const first = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: 1, response: { expr: "1/3" } });
  assert.equal(first.statusCode, 201);
  const second = await answer(opened.attemptId, w.learnerJwt, { taskId: opened.task.taskId, taskVersion: 1, response: { expr: "1/2" } });
  assert.equal(second.statusCode, 409);
  assert.equal(second.json().code, "attempt_already_answered");
  const [row] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, opened.attemptId));
  assert.equal(row.verdict, "incorrect", "the first scored answer stands");
  assert.deepEqual(row.response, { expr: "1/3" });
  assert.equal(row.evidence.form, "fraction");
  assert.equal(row.evidence.parsedValue, 1 / 3);
  assert.equal(JSON.stringify(row.evidence).includes("0.5"), false, "evidence carries the learner's value, never the key");
});

test("idempotent answer replay: same Idempotency-Key + same body → the same verdict (deduped, 200, one row); same key + different body → 409 idempotency_key_conflict", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const opened = (await resolveTask(w)).json();
  const key = `b12-${randomUUID()}`;
  const payload = { taskId: opened.task.taskId, taskVersion: 1, response: { expr: "2/4" } };
  const first = await answer(opened.attemptId, w.learnerJwt, payload, key);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(first.json().verdict, "correct");
  const replay = await answer(opened.attemptId, w.learnerJwt, payload, key);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().deduped, true);
  assert.equal(replay.json().verdict, "correct");
  const conflict = await answer(opened.attemptId, w.learnerJwt, { ...payload, response: { expr: "1/3" } }, key);
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.json().code, "idempotency_key_conflict");
  const { surfaceSubmissions } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db.select().from(surfaceSubmissions).where(and(eq(surfaceSubmissions.learnerId, w.learnerId), eq(surfaceSubmissions.surface, "math")));
  assert.equal(rows.length, 1, "exactly one evidence row for the replayed answer");
});

test("artifact round-trip: PUT then GET reloads strokes/ruler/drawing with state incomplete → complete; version advances; stale version 409 with currentVersion", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const opened = (await resolveTask(w)).json();
  const artifact = {
    schemaVersion: "math-surface-artifact/1",
    complete: false,
    strokes: [
      { tool: "pen", points: [{ x: 10, y: 20 }, { x: 14.5, y: 22.25, p: 0.6 }], width: 4, color: "#0f766e" },
      { tool: "highlighter", points: [{ x: 100, y: 100 }], width: 12 },
    ],
    ruler: { x1: 0, y1: 50, x2: 300, y2: 50, visible: true },
    drawing: { selectedTick: 3, expression: "1/2", marks: [{ kind: "arc", x: 50, y: 40 }, { kind: "label", x: 120, text: "½" }] },
    canvas: { width: 600, height: 300 },
  };
  const url = `/api/learning/surfaces/artifacts/${opened.attemptId}`;
  const none = await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) });
  assert.equal(none.statusCode, 404);
  assert.equal(none.json().code, "artifact_not_found");
  assert.equal(none.json().currentVersion, 0);

  const put1 = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 0, artifact } });
  assert.equal(put1.statusCode, 200, put1.body);
  assert.equal(put1.json().artifactVersion, 1);
  assert.equal(put1.json().state, "incomplete");
  assert.equal(put1.headers.etag, '"1"');

  const get1 = await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) });
  assert.equal(get1.statusCode, 200);
  assert.equal(get1.json().state, "incomplete");
  assert.equal(get1.json().artifactVersion, 1);
  assert.deepEqual(get1.json().artifact, artifact, "the reload is byte-for-byte what was saved");

  // A linked adult may read the artifact too (same relationship rule).
  assert.equal((await app.inject({ method: "GET", url, headers: bearer(w.teacherJwt) })).statusCode, 200);
  assert.equal((await app.inject({ method: "GET", url, headers: bearer(w.strangerJwt) })).statusCode, 404);

  // Stale: a client still holding version 0 (or an unconditional write) is refused with the current version.
  const stale = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 0, artifact } });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().code, "stale_version");
  assert.equal(stale.json().currentVersion, 1);
  const unconditional = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { artifact } });
  assert.equal(unconditional.statusCode, 409);
  assert.equal(unconditional.json().code, "stale_version");

  // If-Match carries the version too; completing the drawing flips the state.
  const done = { ...artifact, complete: true, strokes: [...artifact.strokes, { tool: "eraser", points: [{ x: 1, y: 1 }] }] };
  const put2 = await app.inject({ method: "PUT", url, headers: { ...bearer(w.learnerJwt), "if-match": '"1"' }, payload: { artifact: done } });
  assert.equal(put2.statusCode, 200, put2.body);
  assert.equal(put2.json().artifactVersion, 2);
  assert.equal(put2.json().state, "complete");
  const get2 = await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) });
  assert.equal(get2.json().state, "complete");
  assert.equal(get2.json().artifact.strokes.length, 3);
  const disagree = await app.inject({ method: "PUT", url, headers: { ...bearer(w.learnerJwt), "if-match": '"1"' }, payload: { expectedVersion: 2, artifact: done } });
  assert.equal(disagree.statusCode, 400);
  assert.equal(disagree.json().code, "expected_version_invalid");

  // Bounded: an invalid shape is 400 artifact_invalid; too many strokes is 413 artifact_too_large.
  const bad = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 2, artifact: { ...artifact, strokes: [{ tool: "crayon", points: [] }] } } });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().code, "artifact_invalid");
  const huge = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 2, artifact: { ...artifact, strokes: Array.from({ length: 2001 }, () => ({ tool: "pen", points: [] })) } } });
  assert.equal(huge.statusCode, 413);
  assert.equal(huge.json().code, "artifact_too_large");
  const after = await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) });
  assert.equal(after.json().artifactVersion, 2, "refused writes never touch the stored artifact");
});

test("a stored artifact that no longer validates reloads as state unreadable (with its version), never silently dropped; a versioned overwrite recovers it", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "4" });
  const opened = (await resolveTask(w)).json();
  const url = `/api/learning/surfaces/artifacts/${opened.attemptId}`;
  const artifact = { schemaVersion: "math-surface-artifact/1", complete: false, strokes: [{ tool: "pen", points: [{ x: 1, y: 2 }] }] };
  assert.equal((await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 0, artifact } })).statusCode, 200);
  const { mathSurfaceArtifacts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // Corrupt the stored payload the way a schema drift or a bad writer would.
  await db.update(mathSurfaceArtifacts).set({ payload: { schemaVersion: "math-surface-artifact/0", strokes: "not-an-array" } }).where(eq(mathSurfaceArtifacts.attemptId, opened.attemptId));
  const res = await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.state, "unreadable");
  assert.equal(body.artifact, null);
  assert.equal(body.artifactVersion, 1);
  assert.match(body.unreadableReason, /schemaVersion/);
  // The client can overwrite deliberately with the version it was told.
  const fix = await app.inject({ method: "PUT", url, headers: bearer(w.learnerJwt), payload: { expectedVersion: 1, artifact } });
  assert.equal(fix.statusCode, 200);
  assert.equal(fix.json().artifactVersion, 2);
  assert.equal((await app.inject({ method: "GET", url, headers: bearer(w.learnerJwt) })).json().state, "incomplete");
});

async function seedAssignment(w: World, surfaceTask: { taskId: string; taskVersion: number } | null, over: Record<string, unknown> = {}) {
  const { teacherLessonAssignments } = await import("@aivo/db");
  const [row] = await db
    .insert(teacherLessonAssignments)
    .values({
      tenantId: w.tenantId,
      teacherId: w.teacherId,
      title: "Fractions on the line",
      subject: "math",
      status: "active",
      version: 1,
      learnerIds: [w.learnerId],
      objectiveSnapshot: surfaceTask ? { objectiveText: "Place 2/3 − 1/6 on the line", surfaceTask } : { objectiveText: "unbound" },
      ...over,
    })
    .returning();
  return row;
}
const launch = (w: World, jwt: string, payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: "/api/learning/surfaces/math/launch", headers: bearer(jwt), payload });

test("assignment launch: the assignment must bind exactly this task version for this learner — drift is 409 assignment_task_mismatch; a bound launch opens the attempt", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "9", placement: { grade: "3", sufficiency: "sufficient" } });
  const bound = await seedAssignment(w, { taskId: "math.35.fraction-line", taskVersion: 1 });

  const ok = await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: bound.id, taskId: "math.35.fraction-line", taskVersion: 1 });
  assert.equal(ok.statusCode, 201, ok.body);
  const body = ok.json();
  assert.equal(body.task.taskId, "math.35.fraction-line");
  assert.equal(body.launchSource, "assignment");
  assert.equal(body.instructionalLevel.source, "assignment_binding");
  assert.equal(body.assignment.id, bound.id);
  assert.equal(body.assignment.version, 1);
  assert.equal(body.learnerLevel.source, "measured_subject_placement");
  assert.equal(body.presentation.register, "secondary");
  assert.equal(keyLeak(body), null);
  const { mathSurfaceAttempts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(mathSurfaceAttempts).where(eq(mathSurfaceAttempts.id, body.attemptId));
  assert.equal(row.launchSource, "assignment");
  assert.equal(row.assignmentId, bound.id);
  assert.equal(row.assignmentVersion, 1);
  // The launched attempt scores like any other.
  const scored = await answer(body.attemptId, w.learnerJwt, { taskId: "math.35.fraction-line", taskVersion: 1, response: { expr: "0.5" } });
  assert.equal(scored.json().verdict, "correct");

  // Drift: a different task id, or a different version, than the assignment binds.
  const wrongTask = await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: bound.id, taskId: "math.k2.add-within-10", taskVersion: 1 });
  assert.equal(wrongTask.statusCode, 409, wrongTask.body);
  assert.equal(wrongTask.json().code, "assignment_task_mismatch");
  assert.deepEqual(wrongTask.json().bound, { taskId: "math.35.fraction-line", taskVersion: 1 });
  const rebound = await seedAssignment(w, { taskId: "math.35.fraction-line", taskVersion: 2 }, { version: 2 });
  const wrongVersion = await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: rebound.id, taskId: "math.35.fraction-line", taskVersion: 1 });
  assert.equal(wrongVersion.statusCode, 409);
  assert.equal(wrongVersion.json().code, "assignment_task_mismatch");
  assert.equal(wrongVersion.json().assignmentVersion, 2);

  // Not allowlisted (unknown task/version) is refused before any lookup.
  const unknown = await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: bound.id, taskId: "math.35.fraction-line", taskVersion: 7 });
  assert.equal(unknown.statusCode, 400);
  assert.equal(unknown.json().code, "task_not_allowlisted");

  // Unbound assignment, withdrawn assignment, learner not in the cohort, stranger caller.
  const unbound = await seedAssignment(w, null);
  const ub = await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: unbound.id, taskId: "math.35.fraction-line", taskVersion: 1 });
  assert.equal(ub.statusCode, 409);
  assert.equal(ub.json().code, "assignment_task_unbound");
  const withdrawn = await seedAssignment(w, { taskId: "math.35.fraction-line", taskVersion: 1 }, { status: "withdrawn" });
  assert.equal((await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: withdrawn.id, taskId: "math.35.fraction-line", taskVersion: 1 })).json().code, "assignment_withdrawn");
  const notMine = await seedAssignment(w, { taskId: "math.35.fraction-line", taskVersion: 1 }, { learnerIds: [w.otherLearnerId] });
  assert.equal((await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: notMine.id, taskId: "math.35.fraction-line", taskVersion: 1 })).statusCode, 404);
  assert.equal((await launch(w, w.strangerJwt, { learnerId: w.learnerId, assignmentId: bound.id, taskId: "math.35.fraction-line", taskVersion: 1 })).statusCode, 404);
  assert.equal((await launch(w, w.learnerJwt, { learnerId: w.learnerId, assignmentId: randomUUID(), taskId: "math.35.fraction-line", taskVersion: 1 })).json().code, "assignment_not_found");
});

test("legacy learner-keyed routes: GET resolves through the same resolver with no answerLabel; POST refuses to score math (one scoring path)", { skip: SKIP }, async () => {
  const w = await seedWorld({ gradeLevel: "2" });
  const res = await app.inject({ method: "GET", url: `/api/learning/surfaces/${w.learnerId}`, headers: bearer(w.learnerJwt) });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.task.taskId, "math.k2.add-within-10");
  assert.equal(body.problem, "What is 3 + 4?");
  assert.equal(body.inputMethods.length, 5);
  assert.equal("answerLabel" in body, false);
  assert.equal(keyLeak(body), null);
  const post = await app.inject({ method: "POST", url: `/api/learning/surfaces/${w.learnerId}`, headers: bearer(w.learnerJwt), payload: { surface: "math", payload: { tickLabel: "7" } } });
  assert.equal(post.statusCode, 409);
  assert.equal(post.json().code, "math_requires_attempt");
  const ink = await app.inject({ method: "POST", url: `/api/learning/surfaces/${w.learnerId}`, headers: bearer(w.learnerJwt), payload: { surface: "ink", payload: { strokes: 3 } } });
  assert.equal(ink.statusCode, 200);
  assert.equal(ink.json().correct, -1);
});
