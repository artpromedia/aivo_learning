/**
 * Studio delivery under the production lesson mode — real Postgres, real
 * prepare route, synthetic learners.
 *
 * Production pins AIVO_LESSON_SCRIPT_MODE=authored_only. This suite runs
 * the prepare route in that mode with runtime lesson generation made
 * unavailable (every outbound call fails), for each of the fourteen tutors,
 * and reads delivery from what the route actually persisted: the
 * teaching-attachment/v1 outcome stored with the session, and the lesson
 * the learner wire carries. A registered renderer or a topic-map row is not
 * counted here; only a studio that composed and was served.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { signJWT } from "@aivo/security";
import {
  SERVED_CONTENT_PIN_VERSION,
  TEACHING_TUTORS,
  teachingSegmentOwner,
  verifyServedContentPin,
  withStoredTeachingSegmentText,
  type ServedContentPin,
  type TeachingAttachmentOutcome,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;
/** Every outbound call the service attempted while generation was unavailable. */
const outbound: string[] = [];

interface Family { tenantId: string; learnerId: string; parentToken: string }

async function seedFamily(grade: string): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `studio-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `studio-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `studio-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: grade } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: grade, delivery_level: grade }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  await db.insert(learnerAdaptiveProfiles).values({
    tenantId: t.id, learnerId: learner.id, profileVersion: 1, enrolledGrade: grade, targetCurriculumGrade: grade,
    accessProfile: {}, cognitiveProfile: {}, reviewStatus: "approved", accommodations: [],
  } as any);
  return { tenantId: t.id, learnerId: learner.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function prepare(fam: Family, tutorSlug: string, extra: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug, ...extra },
  });
  return { status: res.statusCode, body: res.json() };
}

async function sessionRow(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return row;
}

before(async () => {
  if (SKIP) return;
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  // This suite measures what the AUTHORED catalogue serves, including the
  // grades where it has nothing. Studio practice lessons (on by default) fill
  // those grades and are measured in studio-practice-prepare.integration.test.ts.
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  globalThis.fetch = (async (input: any) => {
    outbound.push(String(typeof input === "string" ? input : input?.url ?? input));
    throw new Error("outbound calls are unavailable in the authored_only delivery suite");
  }) as typeof fetch;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

/** Every (tutor, studio kind) the route served in this run, for the shared checklist. */
const routeServed = new Set<string>();

/** What one prepare served, read back from the stored session and the learner wire. */
async function served(fam: Family, tutor: string) {
  const res = await prepare(fam, tutor);
  const row = res.body.sessionId ? await sessionRow(res.body.sessionId) : null;
  const gate = (row?.qualityGateResult ?? null) as { teachingAttachment?: TeachingAttachmentOutcome; servedContentPin?: ServedContentPin } | null;
  return { res, row, attachment: gate?.teachingAttachment ?? null, pin: gate?.servedContentPin ?? null };
}

function assertDelivered(tutor: string, grade: string, out: Awaited<ReturnType<typeof served>>) {
  const { res, row, attachment, pin } = out;
  const where = `${tutor} grade ${grade}`;
  assert.equal(res.body.status, "ready", `${where}: ${JSON.stringify(res.body).slice(0, 300)}`);
  // The production source of content, on the response and on the stored row.
  assert.equal(res.body.contentSource, "authored", where);
  assert.equal(res.body.generationMode, "authored_only", where);
  assert.equal(row.contentSource, "authored", where);
  assert.match(String(row.contentHash), /^sha256:/, where);

  // The persisted outcome: a studio attached, with a stable reason and a kind.
  assert.ok(attachment, `${where}: no teaching-attachment/v1 stored with the session`);
  assert.equal(attachment!.version, "teaching-attachment/v1", where);
  assert.equal(attachment!.status, "attached", `${where}: ${attachment!.reason}`);
  assert.equal(attachment!.tutorSlug, tutor, where);
  assert.ok(attachment!.kind, `${where}: attached without a studio kind`);

  // The lesson the learner wire carries mounts that studio, owned by this tutor.
  const wire = res.body.lesson as { steps: { id: string; teaching?: unknown; teachingModel?: unknown }[]; teaching?: unknown };
  if (attachment!.path === "segment") {
    const step = wire.steps.find((candidate) => candidate.id === attachment!.stepId);
    assert.ok(step?.teaching, `${where}: the wire lesson has no studio on ${attachment!.stepId}`);
    const owner = teachingSegmentOwner(step!.teaching);
    assert.ok(owner, `${where}: the wire segment is not a valid, owned teaching-segment/v1`);
    assert.equal(owner!.tutor, tutor, where);
    assert.equal(owner!.kind, attachment!.kind, where);
    assert.equal(owner!.domain, attachment!.domain, where);
    routeServed.add(`${tutor}:${attachment!.kind}`);
  } else {
    assert.equal(attachment!.path, "program", where);
    assert.ok(wire.steps.some((candidate) => candidate.teachingModel), `${where}: the program's worked model is not on the wire`);
  }
  // No answer key rides the wire.
  assert.doesNotMatch(JSON.stringify(wire), /"correct":\s*true/, `${where}: a keyed choice is on the learner wire`);

  // The pin: stored with the provenance and with the session, and it
  // verifies against the lesson that was stored.
  assert.ok(pin, `${where}: no served-content-pin/v1 stored`);
  assert.equal(pin!.version, SERVED_CONTENT_PIN_VERSION, where);
  assert.equal(pin!.teaching.kind, attachment!.kind, where);
  assert.equal(pin!.templateId, attachment!.templateId, where);
  const shell = (row.sessionData as { lessonShell: { lesson: unknown; servedContentPin?: ServedContentPin; teachingSegmentText?: Record<string, string>; templateId: string; lessonVersion: number } }).lessonShell;
  assert.deepEqual(shell.servedContentPin, pin, where);
  assert.equal(shell.templateId, pin!.templateId, where);
  assert.equal(shell.lessonVersion, pin!.lessonVersion, where);
  // Read back from JSONB: the studio is restored to its composed form first.
  if (attachment!.path === "segment") assert.ok(shell.teachingSegmentText?.[attachment!.stepId!], `${where}: the composed studio text is not stored`);
  assert.deepEqual(verifyServedContentPin(withStoredTeachingSegmentText(shell.lesson as never, shell.teachingSegmentText), shell.servedContentPin), { ok: true, reason: "verified" }, where);
  return attachment!;
}

test("authored_only, generation unavailable: every tutor serves an owned studio to a kindergarten learner", { skip: SKIP }, async () => {
  const delivered: string[] = [];
  const kinds = new Set<string>();
  for (const tutor of TEACHING_TUTORS) {
    const attachment = assertDelivered(tutor, "K", await served(await seedFamily("K"), tutor));
    kinds.add(`${tutor}/${attachment.kind}`);
    delivered.push(`${tutor}\t${attachment.templateId}\t${attachment.boundRole}:${attachment.boundSkillId}\t${attachment.reason}\t${attachment.kind}`);
  }
  assert.equal(delivered.length, 14);
  assert.equal(kinds.size, 14, "each tutor mounts its own studio");
  console.log(`authored_only studio delivery, grade K\n${delivered.join("\n")}`);
});

test("authored_only: grade 3 serves a studio where the catalogue has grade-3 content, and says so honestly where it has none", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const withContent: string[] = [];
  const without: string[] = [];
  for (const tutor of TEACHING_TUTORS) {
    const fam = await seedFamily("3");
    const out = await served(fam, tutor);
    if (out.res.body.status === "ready") {
      const attachment = assertDelivered(tutor, "3", out);
      withContent.push(`${tutor}\t${attachment.templateId}\t${attachment.reason}\t${attachment.kind}`);
      continue;
    }
    // No authored lesson for this grade: the typed unavailable state, no
    // session, and nothing generated in its place.
    assert.equal(out.res.body.status, "empty_curriculum", `${tutor}: ${JSON.stringify(out.res.body).slice(0, 200)}`);
    assert.equal(out.res.body.stateContext?.reason, "no_lesson_for_grade", tutor);
    assert.equal(out.res.body.sessionId ?? null, null, tutor);
    assert.equal((await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId))).length, 0, tutor);
    without.push(tutor);
  }
  assert.deepEqual(without.sort(), ["cadence", "echo", "muse"], "tutors with no grade-3 authored lesson at this revision");
  assert.equal(withContent.length, 11);
  console.log(`authored_only studio delivery, grade 3\n${withContent.join("\n")}\nno grade-3 lesson: ${without.join(", ")}`);
});

test("the shared studio checklist marks as route-tested exactly the studios this run served", { skip: SKIP }, async () => {
  // docs/teaching-studios/studio-kind-checklist.json is asserted by the
  // clients (renderer dispatch) and by the backend (authored_prepare). Its
  // 'prepare-route-tested' rows are the ones the two tests above served.
  const checklist = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as {
    rows: { tutor: string; model_kind: string; authored_prepare: string }[];
  };
  const marked = checklist.rows.filter((row) => row.authored_prepare === "prepare-route-tested").map((row) => `${row.tutor}:${row.model_kind}`).sort();
  assert.deepEqual(marked, [...routeServed].sort());
  assert.equal(marked.length, 22);
});

test("authored_only never reaches a generation endpoint", { skip: SKIP }, async () => {
  const hosts = [...new Set(outbound.map((url) => url.split("?")[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id")))];
  assert.ok(hosts.length > 0, "the service attempted its usual downstream reads, and they failed");
  for (const url of hosts) assert.doesNotMatch(url, /generat|lesson-script|completion|\/llm|\/chat|ai-svc/i, `generation was attempted: ${url}`);
});

test("a resumed session serves the stored studio; a stored payload that is no longer valid falls back to the authored copy", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily("3");
  const first = await served(fam, "spark");
  const attachment = assertDelivered("spark", "3", first);
  const sessionId = first.res.body.sessionId as string;
  const studioOf = (body: any) => body.lesson.steps.find((step: any) => step.id === attachment.stepId);

  // Resume: the same session and the same studio, byte for byte.
  const resumed = await prepare(fam, "spark", { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body).slice(0, 300));
  assert.equal(resumed.body.sessionId, sessionId);
  assert.deepEqual(studioOf(resumed.body).teaching, studioOf(first.res.body).teaching);
  assert.equal((await db.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, fam.learnerId))).length, 1, "resume starts no second session");

  // A studio cursor saved without a segment id (an older client) is kept
  // against the served segment, and comes back on resume carrying that
  // segment's public id, which is the id on the wire studio itself.
  const cursorEvent = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/event`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { eventType: "teaching_cursor", stepId: attachment.stepId, payload: { stage: "guided", beat: 1 }, clientEventId: `cursor-${Date.now()}` },
  });
  assert.ok(cursorEvent.statusCode < 300, cursorEvent.body);
  const withCursor = await prepare(fam, "spark", { resumeSessionId: sessionId });
  assert.equal(withCursor.body.teachingCursor?.stepId, attachment.stepId);
  assert.equal(withCursor.body.teachingCursor?.stage, "guided");
  assert.equal(withCursor.body.teachingCursor?.segmentId, studioOf(withCursor.body).teaching.segmentId);
  // The queued-outbox contract the clients rely on: the same clientEventId replays as one row.
  const replayBody = { eventType: "teaching_cursor", stepId: attachment.stepId, payload: { stage: "guided", beat: 2 }, clientEventId: "cursor-replay-fixed" };
  const send = () => app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/event`, headers: { authorization: `Bearer ${fam.parentToken}` }, payload: replayBody });
  assert.ok((await send()).statusCode < 300);
  const replayed = await send();
  assert.ok(replayed.statusCode < 300, replayed.body);
  assert.equal(replayed.json().replayed, true);

  // An old session with no pin (prepared before pins existed) resumes as stored.
  const row = await sessionRow(sessionId);
  const data = structuredClone(row.sessionData) as { lessonShell: { lesson: { steps: any[] }; servedContentPin?: unknown } };
  delete data.lessonShell.servedContentPin;
  await db.update(lessonSessions).set({ sessionData: data }).where(eq(lessonSessions.id, sessionId));
  const legacy = await prepare(fam, "spark", { resumeSessionId: sessionId });
  assert.equal(legacy.body.sessionId, sessionId);
  assert.deepEqual(studioOf(legacy.body).teaching, studioOf(first.res.body).teaching);

  // A stored segment whose domain no longer owns its model (a superseded or
  // invalid payload): the session still resumes, the step is served with
  // its authored copy and without the studio, and every other step is intact.
  const stale = structuredClone(row.sessionData) as { lessonShell: { lesson: { steps: any[] } } };
  const staleStep = stale.lessonShell.lesson.steps.find((step) => step.id === attachment.stepId);
  staleStep.teaching.domain = "music";
  await db.update(lessonSessions).set({ sessionData: stale }).where(eq(lessonSessions.id, sessionId));
  const safe = await prepare(fam, "spark", { resumeSessionId: sessionId });
  assert.equal(safe.body.status, "ready", JSON.stringify(safe.body).slice(0, 300));
  assert.equal(safe.body.sessionId, sessionId);
  assert.equal(studioOf(safe.body).teaching, undefined, "an invalid stored segment is not served");
  assert.equal(safe.body.teachingCursor ?? null, null, "a cursor into a studio that is no longer served is not returned");
  assert.equal(studioOf(safe.body).prompt, studioOf(first.res.body).prompt, "the step keeps its authored copy");
  assert.deepEqual(safe.body.lesson.steps.map((step: any) => step.id), first.res.body.lesson.steps.map((step: any) => step.id));
});

test("a resumed studio is still a valid, owned segment after storage, for every tutor", { skip: SKIP }, async () => {
  // JSONB does not keep key order, and some studios (Spark's fair test at
  // kindergarten among them) validate their derived facts by serialized
  // form. Before the composed text was stored, such a studio came back from
  // a resume invalid and the client dropped it without an error.
  for (const tutor of TEACHING_TUTORS) {
    const fam = await seedFamily("K");
    const first = await served(fam, tutor);
    const attachment = first.attachment!;
    if (attachment.path !== "segment") continue;
    const resumed = await prepare(fam, tutor, { resumeSessionId: first.res.body.sessionId });
    assert.equal(resumed.body.sessionId, first.res.body.sessionId, tutor);
    const step = resumed.body.lesson.steps.find((candidate: any) => candidate.id === attachment.stepId);
    assert.ok(step?.teaching, `${tutor}: the resumed lesson lost its studio`);
    const owner = teachingSegmentOwner(step.teaching);
    assert.ok(owner, `${tutor}: the resumed ${attachment.kind} studio is not a valid segment`);
    assert.equal(owner!.kind, attachment.kind, tutor);
    assert.equal(owner!.tutor, tutor);
  }
});

test("mid-task flag rollback and outstanding-receipt rollback preserve in-flight sessions, settle bound Today occurrences, and keep committed records readable", { skip: SKIP }, async () => {
  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  const { adaptiveEventOutbox, learnerPlanTaskOccurrences } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const fam = await seedFamily("3");
  const [occ] = await db
    .insert(learnerPlanTaskOccurrences)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      planId: `plan-rollback-${Date.now()}`,
      civilDay: "2026-11-18",
      slotKey: "slot-rollback-1",
      category: "required",
      targetKind: "lesson",
      tutorSlug: "spark",
      objectiveId: "3-LS1-1",
      evidenceMode: "scored",
      state: "ready",
    })
    .returning();

  const savedEnv = {
    AIVO_FEATURE_TEACHING_PROGRAMS: process.env.AIVO_FEATURE_TEACHING_PROGRAMS,
    AIVO_FEATURE_LEARNER_STAGE_V1: process.env.AIVO_FEATURE_LEARNER_STAGE_V1,
    AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES: process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES,
    AIVO_FEATURE_STUDIO_PRACTICE_LESSONS: process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS,
    AIVO_KILL_TEACHING_PROGRAMS: process.env.AIVO_KILL_TEACHING_PROGRAMS,
    AIVO_KILL_LEARNER_STAGE_V1: process.env.AIVO_KILL_LEARNER_STAGE_V1,
    AIVO_KILL_OFFLINE_LEARNING_PACKAGES: process.env.AIVO_KILL_OFFLINE_LEARNING_PACKAGES,
  };

  try {
    // 1. Start task while cohort flags are enabled.
    process.env.AIVO_FEATURE_TEACHING_PROGRAMS = "true";
    process.env.AIVO_FEATURE_LEARNER_STAGE_V1 = "true";
    process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "true";
    process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "true";

    const prep = await prepare(fam, "spark", { taskOccurrenceId: occ.id, startFresh: true });
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body).slice(0, 300));
    const sessionId = prep.body.sessionId as string;

    // Answer the first two steps in order so the session is genuinely mid-task before rollback.
    for (let k = 0; k < 2; k += 1) {
      const shell = ((await sessionRow(sessionId)).sessionData as any).lessonShell;
      const cur = shell.lesson.steps[shell.state.stepIndex];
      if (!cur || shell.state.completedAt) break;
      const ans = await app.inject({
        method: "POST",
        url: `/api/learning/lesson-shell/${sessionId}/answer`,
        headers: { authorization: `Bearer ${fam.parentToken}` },
        payload: {
          stepId: cur.id,
          response: correctAnswerFor(cur),
          hintsUsed: 0,
          inputMode: "tap",
          clientEventId: `rb-pre-${k}-${Date.now()}`,
        },
      });
      assert.equal(ans.statusCode, 200, ans.body);
    }

    // 2. Engage incident kill-switches and baseline rollback MID-TASK!
    process.env.AIVO_FEATURE_TEACHING_PROGRAMS = "false";
    process.env.AIVO_FEATURE_LEARNER_STAGE_V1 = "false";
    process.env.AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES = "false";
    process.env.AIVO_KILL_TEACHING_PROGRAMS = "1";
    process.env.AIVO_KILL_LEARNER_STAGE_V1 = "1";
    process.env.AIVO_KILL_OFFLINE_LEARNING_PACKAGES = "1";

    // Resume mid-task after rollback: session resumes cleanly with no data loss or leaked keys.
    const resumed = await prepare(fam, "spark", { resumeSessionId: sessionId });
    assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body).slice(0, 300));
    assert.equal(resumed.body.sessionId, sessionId);
    assert.doesNotMatch(JSON.stringify(resumed.body), /"correct":\s*true/);

    // Complete remaining steps in order under rolled-back flags.
    for (let guard = 0; guard < 60; guard += 1) {
      const shell = ((await sessionRow(sessionId)).sessionData as any).lessonShell;
      const cur = shell.lesson.steps[shell.state.stepIndex];
      if (!cur || shell.state.completedAt) break;
      const ans = await app.inject({
        method: "POST",
        url: `/api/learning/lesson-shell/${sessionId}/answer`,
        headers: { authorization: `Bearer ${fam.parentToken}` },
        payload: {
          stepId: cur.id,
          response: correctAnswerFor(cur),
          hintsUsed: 0,
          inputMode: "tap",
          clientEventId: `rb-post-${guard}-${Date.now()}`,
        },
      });
      assert.equal(ans.statusCode, 200, ans.body);
      if (ans.json().completed) break;
    }

    const {
      LearnerRecognitionProjectionSchema,
      LearnerRecognitionProjectionV2Schema,
    } = await import("@aivo/tutor-surface-protocol");

    const done = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/complete`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { taskOccurrenceId: occ.id },
    });
    assert.equal(done.statusCode, 200, done.body);
    const doneBody = done.json();
    // Old-client V1 fields and new V2 recognition fields coexist cleanly.
    LearnerRecognitionProjectionSchema.parse(doneBody.learnerRecognition);
    const v2Done = LearnerRecognitionProjectionV2Schema.parse(doneBody.learnerRecognitionV2);
    assert.equal(v2Done.schemaVersion, 2);

    // Bound Today occurrence settled atomically despite mid-task rollback.
    const [settledOcc] = await db
      .select()
      .from(learnerPlanTaskOccurrences)
      .where(eq(learnerPlanTaskOccurrences.id, occ.id));
    assert.equal(settledOcc.state, "completed");
    assert.equal(settledOcc.launchedSessionId, sessionId);
    assert.ok(settledOcc.completionId);

    // 3. Outstanding outbox receipts remain readable and honest while downstream fetch is unavailable.
    const outboxRows = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.aggregateId, sessionId));
    assert.ok(outboxRows.length > 0, "academic outbox rows persisted");

    const recV1Res = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-shell/${sessionId}/recognition`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
    });
    assert.equal(recV1Res.statusCode, 200, recV1Res.body);
    LearnerRecognitionProjectionSchema.parse(recV1Res.json());

    const recV2Res = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-shell/${sessionId}/recognition?schemaVersion=2`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
    });
    assert.equal(recV2Res.statusCode, 200, recV2Res.body);
    assert.deepEqual(recV2Res.json(), v2Done);

    const receiptRes = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-shell/${sessionId}/completion-receipt`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
    });
    assert.equal(receiptRes.statusCode, 200, receiptRes.body);
    assert.equal(receiptRes.json().sessionId, sessionId);
    assert.equal(receiptRes.json().delivery.state, "pending");

    // Committed session read endpoints remain readable without leaking keys.
    const sessionRead = await app.inject({
      method: "GET",
      url: `/api/learning/sessions/${sessionId}`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
    });
    assert.equal(sessionRead.statusCode, 200, sessionRead.body);
    assert.doesNotMatch(sessionRead.body, /"correct":\s*true/);

    // Subsequent new prepare under authored_only + studioPracticeLessons=true continues serving cleanly.
    const grade3NoAuthored = await seedFamily("3");
    const practiceServed = await prepare(grade3NoAuthored, "muse", { startFresh: true });
    assert.equal(practiceServed.body.status, "ready", JSON.stringify(practiceServed.body).slice(0, 300));
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
