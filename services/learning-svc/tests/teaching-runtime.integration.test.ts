/**
 * teaching-runtime/v1 — the teaching-first frontend's backend requests
 * through the REAL prepare / event / answer routes on real Postgres.
 *
 *   1. prepare returns the starting picture (`teachingVariant`) from the
 *      governed interest decision (the one injected seam), and the learner's
 *      "Change picture" / "Use plain" choice is saved on the session;
 *   2. `teaching_cursor` is durable and comes back on resume;
 *   3. the help-history events are recorded unscored, validated, and an
 *      outbox replay never double-counts;
 *   4. revealing a speak step's example makes its answer modelled practice;
 *   5. an unresumable `resumeSessionId` is refused with a distinct status
 *      for a client that opts in, and never silent for one that does not.
 *
 * Synthetic learners only. Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { type Lesson, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { setTeachingInterestResolverForTests } from "../src/services/teaching-personalization.js";

const SKIP = dbSuiteSkip();
const EXPLAINER_FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

let app: any;
let db: any;
let closeDb: any;
const saved: Record<string, string | undefined> = {};
/** learnerId → interest slug the governed engine would choose. */
const interests = new Map<string, string | null>();

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `tp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Parent", email: `tp-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Synthetic Learner", email: `tp-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function inject(fam: Family, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, ...(payload ? { payload } : {}) });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, step: Pick<Step, "id">, response: Record<string, unknown>, clientEventId: string, hintsUsed = 0) {
  return inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId });
}

async function stuck(fam: Family, sessionId: string, step: Pick<Step, "id">, clientEventId: string) {
  const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/event`, { eventType: "hint_requested", stepId: step.id, clientEventId });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as { accepted: boolean; support: { kind: string; text: string } | null };
}


async function storedRow(sessionId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return row as any;
}
async function stored(sessionId: string): Promise<{ lesson: Lesson; state: any }> {
  const shell = (await storedRow(sessionId)).sessionData.lessonShell;
  return { lesson: shell.lesson as Lesson, state: shell.state };
}
const prepare = (fam: Family, extra: Record<string, unknown> = {}) =>
  inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", ...extra });
const event = (fam: Family, sessionId: string, eventType: string, clientEventId: string, stepId?: string, payload?: Record<string, unknown>) =>
  inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/event`, { eventType, clientEventId, ...(stepId ? { stepId } : {}), ...(payload ? { payload } : {}) });


before(async () => {
  if (SKIP) return;
  saved[EXPLAINER_FLAG] = process.env[EXPLAINER_FLAG];
  delete process.env[EXPLAINER_FLAG];
  setTeachingInterestResolverForTests(async ({ learnerId, candidateSlugs }) => {
    const slug = interests.get(learnerId) ?? null;
    return { slug: slug && candidateSlugs.includes(slug) ? slug : null, source: slug ? "profile" : "none" };
  });
  await boot();
});
after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  setTeachingInterestResolverForTests(null);
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("prepare picks the starting picture from the governed interest; no interest is plain", { skip: SKIP }, async () => {
  const trains = await seedFamily();
  interests.set(trains.learnerId, "trains");
  const none = await seedFamily();
  const [a, b] = await Promise.all([prepare(trains), prepare(none)]);
  assert.equal(a.body.status, "ready", JSON.stringify(a.body).slice(0, 300));
  assert.deepEqual(a.body.teachingVariant, { variantId: "train_cargo", source: "profile_interest", chosenAt: null });
  assert.deepEqual(b.body.teachingVariant, { variantId: "plain", source: "plain", chosenAt: null });
  assert.equal(a.body.teachingCursor, null);
  assert.deepEqual(a.body.teachingAssistance, {});
});

test("picture choice, cursor and help history are durable, validated, replay-safe and come back on resume", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  interests.set(fam.learnerId, "apples");
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready");
  const sid = prep.body.sessionId as string;
  const { lesson } = await stored(sid);
  const step = lesson.steps[0]!;

  // Request 1: the learner's own choice wins and is saved.
  const chose = await event(fam, sid, "teaching_variant_chosen", `tv-${sid}`, undefined, { variantId: "plain" });
  assert.equal(chose.status, 200, JSON.stringify(chose.body));
  assert.equal(chose.body.teachingVariant.source, "learner_choice");

  // Request 2: cursor.
  const cur = await event(fam, sid, "teaching_cursor", `tc-${sid}`, step.id, { segmentId: "seg-1", stage: "model", beat: 3, variant: "plain" });
  assert.equal(cur.status, 200, JSON.stringify(cur.body));

  // Request 3: help history, recorded once even when the outbox replays it.
  const g1 = await event(fam, sid, "teaching_guided_attempt", `tg-${sid}`, step.id, { pickedCount: 1, correct: false, hintIndex: 1 });
  assert.equal(g1.status, 200);
  const replay = await event(fam, sid, "teaching_guided_attempt", `tg-${sid}`, step.id, { pickedCount: 1, correct: false, hintIndex: 1 });
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.teachingAssistance[step.id].guidedAttempts, 1);
  await event(fam, sid, "teaching_reteach_viewed", `tr-${sid}`, step.id, {});

  // Validation.
  const bad = await event(fam, sid, "teaching_cursor", `tbad-${sid}`, step.id, { stage: "model", beat: -2 });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, "invalid_teaching_payload");
  const unknown = await event(fam, sid, "teaching_cursor", `tunk-${sid}`, "no-such-step", { stage: "model", beat: 0 });
  assert.equal(unknown.status, 409);
  assert.equal(unknown.body.code, "unknown_step");
  const notSpeak = lesson.steps.find((s) => s.kind !== "speak")!;
  const ns = await event(fam, sid, "speak_model_revealed", `tns-${sid}`, notSpeak.id, {});
  assert.equal(ns.status, 409);
  assert.equal(ns.body.code, "not_a_speak_step");

  // Nothing here moved mastery.
  const { state } = await stored(sid);
  assert.equal(state.masteryEst, state.masteryStart);

  // The events are durable rows with the sanitized payload.
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db.select().from(lessonShellEvents).where(and(eq(lessonShellEvents.lessonSessionId, sid), eq(lessonShellEvents.eventType, "teaching_guided_attempt")));
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].payload, { pickedCount: 1, correct: false, hintIndex: 1 });

  // Resume (another device): picture, cursor and help come back.
  const back = await prepare(fam, { resumeSessionId: sid });
  assert.equal(back.body.sessionId, sid, JSON.stringify(back.body).slice(0, 300));
  assert.equal(back.body.teachingVariant.variantId, "plain");
  assert.equal(back.body.teachingVariant.source, "learner_choice");
  assert.equal(back.body.teachingCursor.beat, 3);
  assert.equal(back.body.teachingCursor.stage, "model");
  assert.equal(back.body.teachingCursor.stepId, step.id);
  assert.deepEqual(
    { a: back.body.teachingAssistance[step.id].guidedAttempts, r: back.body.teachingAssistance[step.id].reteachViewed, h: back.body.teachingAssistance[step.id].maxGuidedHintIndex },
    { a: 1, r: 1, h: 1 },
  );
});

test("revealing a speak step's example makes its answer modelled, never independent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  const sid = prep.body.sessionId as string;
  const { lesson } = await stored(sid);
  const idx = lesson.steps.findIndex((s) => s.kind === "speak");
  assert.ok(idx >= 0, "the Nova lesson carries a speak check");
  const speak = lesson.steps[idx]!;
  const rev = await event(fam, sid, "speak_model_revealed", `sp-${sid}`, speak.id, { via: "show_example" });
  assert.equal(rev.status, 200, JSON.stringify(rev.body));
  assert.equal(rev.body.teachingAssistance[speak.id].speakModelRevealed, true);
  const { state } = await stored(sid);
  assert.ok(state.adaptive.exposedItemIds.includes(speak.id), "on the exposure ledger");

  // Move the cursor to the speak step and answer it with an "I said it" tap.
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const row = await storedRow(sid);
  const data = row.sessionData;
  data.lessonShell.state = { ...data.lessonShell.state, stepIndex: idx, attempts: 0, hintLevel: 0 };
  await db.update(lessonSessions).set({ sessionData: data }).where(eq(lessonSessions.id, sid));
  const ans = await answer(fam, sid, speak, { saidAloud: true }, `spa-${sid}`);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  const after = await stored(sid);
  const outcome = (after.state.outcomes ?? []).find((o: any) => o.stepId === speak.id);
  assert.ok(outcome, "the attempt is recorded");
  assert.equal(outcome.practice, "guided");
  assert.equal(outcome.practiceReason, "answer_exposed_by_support");
  assert.equal(outcome.masteryDelta, 0);
  assert.equal(outcome.responseInterpretation.capture, "tap_attestation", "a tap is the learner's word, not observed speech");
  assert.equal(outcome.responseInterpretation.modelRevealed, true);
  assert.equal(after.state.masteryEst, after.state.masteryStart, "no independent credit");
});

test("an unresumable resumeSessionId: refused for a client that opts in, labelled for one that does not", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const other = await seedFamily();
  const theirs = await prepare(other);
  const missing = randomUUID();

  const refused = await prepare(fam, { resumeSessionId: missing, acceptsStatuses: ["resume_unavailable"] });
  assert.equal(refused.status, 409, JSON.stringify(refused.body).slice(0, 300));
  assert.equal(refused.body.code, "resume_unavailable");
  assert.deepEqual(refused.body.resumeUnavailable, { requestedSessionId: missing, reason: "not_found", recovery: { action: "start_fresh" } });
  assert.equal(refused.body.sessionId, undefined, "nothing prepared");
  const { lessonSessions: ls } = await import("@aivo/db");
  const { eq: eqq } = await import("drizzle-orm");
  assert.equal((await db.select().from(ls).where(eqq(ls.learnerId, fam.learnerId))).length, 0, "no session row created");

  // Another learner's session reads exactly like an unknown id.
  const cross = await prepare(fam, { resumeSessionId: theirs.body.sessionId, acceptsStatuses: ["resume_unavailable"] });
  assert.equal(cross.body.resumeUnavailable.reason, "not_found");
  const junk = await prepare(fam, { resumeSessionId: "not-a-uuid", acceptsStatuses: ["resume_unavailable"] });
  assert.equal(junk.body.resumeUnavailable.reason, "not_found");

  // A finished session of this learner.
  const mine = await prepare(fam);
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(lessonSessions).set({ status: "COMPLETED" }).where(eq(lessonSessions.id, mine.body.sessionId));
  const done = await prepare(fam, { resumeSessionId: mine.body.sessionId, acceptsStatuses: ["resume_unavailable"] });
  assert.equal(done.body.resumeUnavailable.reason, "completed");

  // Legacy client: still a fresh lesson, but never silent.
  const legacy = await prepare(fam, { resumeSessionId: missing });
  assert.equal(legacy.body.status, "ready");
  assert.deepEqual(legacy.body.resumeOutcome, { requestedSessionId: missing, status: "not_resumed", reason: "not_found" });
  assert.notEqual(legacy.body.sessionId, missing);
});
