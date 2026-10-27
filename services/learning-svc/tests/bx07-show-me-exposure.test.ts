/**
 * BX07 — honest credit after the stuck ladder's show-me rung, through the
 * REAL prepare / event / answer / complete routes against a real Postgres.
 *
 * Show-me models the SAME item's answer ("Watch me — it's …. Now you tap
 * it…"). Before BX07 the event route only recorded the hint level, so the
 * very next correct tap was recorded as independent at half credit. Now:
 *   1. a `hint_requested` that serves `show_me` writes the step id into the
 *      durable adaptive ledger (`state.adaptive.exposedItemIds`); earlier
 *      rungs (hint / another way) do not;
 *   2. the next correct answer on that step is classified guided practice
 *      (`practiceReason: "answer_exposed_by_support"`), carries
 *      `practice: "guided"` on the verdict, earns the ¼ "shown" credit tier
 *      (not ½, not full) and counts under `independent.supported` on the
 *      completion summary — a supported observation, never independent;
 *   3. control: a hint-only correct answer is unchanged — ½ credit, no
 *      practice classification, no exposure;
 *   4. the ¼ "shown" tier follows the exposure LEDGER, not show-me alone: an
 *      item an expanded explanation's worked example narrated (the other
 *      ledger writer a learner reaches without an adult) earns it too, even
 *      with no hints — intended, so it is pinned here.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
// The pre-lesson explainer's worked example is a different guided-practice
// source; keep it off so the only exposure under test is show-me (the last
// test turns it on for itself to pin the narrated-item credit).
const EXPLAINER_FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

let app: any;
let db: any;
let closeDb: any;
let savedFlag: string | undefined;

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
  const [t] = await db.insert(tenants).values({ name: `bx07-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Shown Parent", email: `bx07-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Sam Shown", email: `bx07-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Sam Shown", gradeLevel: "3" } as any)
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

interface StoredState {
  stepIndex: number;
  hintLevel: number;
  adaptive?: { exposedItemIds: string[] };
  outcomes: Array<Record<string, unknown>>;
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: StoredState }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, state: shell.state as StoredState };
}

const exposedIds = (s: StoredState) => s.adaptive?.exposedItemIds ?? [];

/** A keyed choice step whose ladder ends in show-me (hints, then the modelled answer). */
const showMeChoiceStep = (s: Step) =>
  (s.kind === "mcq" || s.kind === "guided") && Boolean(s.choices?.some((c) => c.correct)) && s.hints.length >= 1;

/** From the stored cursor, answer every step before the first match correctly; returns that step. */
async function advanceTo(fam: Family, sessionId: string, tag: string, until: (s: Step) => boolean): Promise<Step> {
  const { lesson, state } = await storedShell(sessionId);
  for (const step of lesson.steps.slice(state.stepIndex)) {
    if (until(step)) return step;
    const r = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, `${tag}-${step.id}`);
    assert.equal(r.status, 200, `advance ${step.id} -> ${JSON.stringify(r.body)}`);
    assert.equal(r.body.advance, true, `advance ${step.id} must advance`);
  }
  assert.fail("no stored step matched from the cursor");
}

async function preparedSession(): Promise<{ fam: Family; sessionId: string }> {
  const fam = await seedFamily();
  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  return { fam, sessionId: prep.body.sessionId as string };
}

before(async () => {
  if (SKIP) return;
  savedFlag = process.env[EXPLAINER_FLAG];
  delete process.env[EXPLAINER_FLAG];
  await boot();
});
after(async () => {
  if (SKIP) return;
  if (savedFlag === undefined) delete process.env[EXPLAINER_FLAG];
  else process.env[EXPLAINER_FLAG] = savedFlag;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("BX07: hint_requested that serves show-me writes the step into adaptive.exposedItemIds; earlier rungs do not", { skip: SKIP }, async () => {
  const { fam, sessionId } = await preparedSession();
  const step = await advanceTo(fam, sessionId, "bx07e", showMeChoiceStep);
  assert.deepEqual(exposedIds((await storedShell(sessionId)).state), [], "nothing exposed before the ladder");

  const kinds: string[] = [];
  for (let i = 0; i < 8; i++) {
    const r = await stuck(fam, sessionId, step, `bx07e-stuck-${i}`);
    assert.ok(r.support, `rung ${i} served support`);
    kinds.push(r.support!.kind);
    const { state } = await storedShell(sessionId);
    if (r.support!.kind === "show_me") {
      assert.ok(exposedIds(state).includes(step.id), `show-me exposes ${step.id}: ${JSON.stringify(state.adaptive)}`);
      // The modelled answer is the stored key's own choice text.
      const keyText = step.choices!.filter((c) => c.correct).map((c) => c.t);
      assert.ok(keyText.every((t) => r.support!.text.includes(t)), "show-me models this item's answer");
      break;
    }
    assert.deepEqual(exposedIds(state), [], `a ${r.support!.kind} rung exposes nothing`);
  }
  assert.equal(kinds.at(-1), "show_me", `the ladder reached show-me: ${kinds.join(" → ")}`);

  // Asking again after show-me only encourages; the exposure stays recorded once.
  const again = await stuck(fam, sessionId, step, "bx07e-stuck-again");
  assert.equal(again.support?.kind, "encourage");
  assert.deepEqual(exposedIds((await storedShell(sessionId)).state).filter((id) => id === step.id), [step.id]);
});

test("BX07: after show-me the next correct tap is guided (answer_exposed_by_support) at the shown credit tier — a supported observation", { skip: SKIP }, async () => {
  const { fam, sessionId } = await preparedSession();
  const step = await advanceTo(fam, sessionId, "bx07s", showMeChoiceStep);
  for (let i = 0; i < 8; i++) {
    const r = await stuck(fam, sessionId, step, `bx07s-stuck-${i}`);
    if (r.support?.kind === "show_me") break;
  }
  assert.ok(exposedIds((await storedShell(sessionId)).state).includes(step.id), "show-me exposed the step");

  const full = step.masteryDelta ?? (step.isCheck ? 12 : 8);
  // The client claims hintsUsed 0: the server's own ledger decides, not the client.
  const right = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, "bx07s-right", 0);
  assert.equal(right.status, 200, JSON.stringify(right.body));
  assert.equal(right.body.result, "correct", "the result literal is unchanged");
  assert.equal(right.body.practice, "guided", "the verdict carries the guided classification");
  assert.equal(right.body.masteryDelta, Math.round(full * 0.25), `shown tier (¼ of ${full}), not ½ or full`);
  assert.ok(right.body.masteryDelta < Math.round(full * 0.5), "below the plain hint-assisted credit");

  const { state } = await storedShell(sessionId);
  const outcome = state.outcomes.find((o) => o.stepId === step.id);
  assert.ok(outcome, "outcome recorded");
  assert.equal(outcome!.practice, "guided");
  assert.equal(outcome!.practiceReason, "answer_exposed_by_support");
  for (const o of state.outcomes) if (o.stepId !== step.id) assert.equal(o.practice, undefined, `${o.stepId} stays independent`);

  // A replay of the same attempt is verbatim — never re-derived.
  const replay = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, "bx07s-right", 0);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.masteryDelta, right.body.masteryDelta);
  assert.equal(replay.body.practice, "guided");

  // Finish the lesson: the adult summary counts the shown item as supported, never solo.
  const { lesson, state: after } = await storedShell(sessionId);
  for (const s of lesson.steps.slice(after.stepIndex)) {
    const r = await answer(fam, sessionId, s, correctAnswerFor(s) as Record<string, unknown>, `bx07s-rest-${s.id}`);
    assert.equal(r.status, 200, `${s.id}: ${JSON.stringify(r.body)}`);
  }
  const done = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});
  assert.equal(done.status, 200, JSON.stringify(done.body));
  const summary = done.body.summary as Record<string, any>;
  assert.ok(summary.independent.supported >= 1, `the shown item is a supported observation: ${JSON.stringify(summary.independent)}`);
});

test("BX07 control: a hint-only correct answer keeps today's half credit and stays independent", { skip: SKIP }, async () => {
  const { fam, sessionId } = await preparedSession();
  const step = await advanceTo(fam, sessionId, "bx07h", showMeChoiceStep);
  const hint = await stuck(fam, sessionId, step, "bx07h-stuck-0");
  assert.equal(hint.support?.kind, "hint");
  assert.deepEqual(exposedIds((await storedShell(sessionId)).state), []);

  const full = step.masteryDelta ?? (step.isCheck ? 12 : 8);
  const right = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, "bx07h-right", 0);
  assert.equal(right.status, 200, JSON.stringify(right.body));
  assert.equal(right.body.result, "correct");
  const forgiven = Boolean(step.noHintPenalty);
  assert.equal(right.body.masteryDelta, forgiven ? full : Math.round(full * 0.5), "hint-assisted credit unchanged");
  assert.equal(right.body.practice, null, "no guided classification for a plain hint");
  const outcome = (await storedShell(sessionId)).state.outcomes.find((o) => o.stepId === step.id);
  assert.equal(outcome?.practice, undefined);
});

test("BX07: an item an expanded explanation's worked example narrated is credited at the shown tier too, even with no hints", { skip: SKIP }, async () => {
  // Every writer of the exposure ledger counts — on purpose: a correct tap on
  // an item whose answer was already worked for the learner is supported
  // practice, never independent work. Before BX07 this item was already
  // classified guided yet earned FULL credit with no hints.
  process.env[EXPLAINER_FLAG] = "true";
  try {
    const { fam, sessionId } = await preparedSession();
    const x = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/explainer/expanded`, { purpose: "preview" });
    assert.equal(x.status, 200, JSON.stringify(x.body).slice(0, 400));
    const ex = x.body.expanded as { status: string; narratedStepIds?: string[] };
    assert.equal(ex.status, "ready", JSON.stringify(ex).slice(0, 400));
    const narratedId = ex.narratedStepIds?.[0];
    assert.ok(narratedId, "the preview narrates a keyed guided item");
    assert.ok(exposedIds((await storedShell(sessionId)).state).includes(narratedId!), "narration wrote the exposure ledger");

    const step = await advanceTo(fam, sessionId, "bx07n", (s) => s.id === narratedId);
    const full = step.masteryDelta ?? (step.isCheck ? 12 : 8);
    const right = await answer(fam, sessionId, step, correctAnswerFor(step) as Record<string, unknown>, "bx07n-right", 0);
    assert.equal(right.status, 200, JSON.stringify(right.body));
    assert.equal(right.body.result, "correct");
    assert.equal(right.body.practice, "guided");
    assert.equal(right.body.masteryDelta, Math.round(full * 0.25), `narrated item: shown tier (¼ of ${full}), not full`);
    const outcome = (await storedShell(sessionId)).state.outcomes.find((o) => o.stepId === step.id);
    assert.equal(outcome?.practice, "guided");
  } finally {
    delete process.env[EXPLAINER_FLAG];
  }
});
