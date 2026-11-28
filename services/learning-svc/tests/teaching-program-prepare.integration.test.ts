/**
 * teaching-program/v1 — the Nova unit-fractions slice through the REAL
 * prepare / answer routes on real Postgres (I3/I6/I7, B5/B7/B8).
 *
 * Synthetic learners only. The tutor-svc interest constraint engine is the
 * one injected seam (`setTeachingInterestResolverForTests`): it stands in for
 * the governed profile decision, exactly what production asks tutor-svc for.
 * No theme query exists on the route; the body never chooses the theme.
 *
 *   - gate ON: a grade-3 Nova learner bound to 3.NF.A.1 is served the
 *     teaching program, realized as trains or oranges per the decision,
 *     concurrently and in swapped order, with no keys on the wire and a
 *     safe receipt persisted with the serve;
 *   - walk: check-in and Got-it earn nothing; guided work is guided practice
 *     with zero mastery; the unequal-parts miss inserts a DIFFERENT model and
 *     a FRESH item (keyless on the wire); the fresh independent check, first
 *     try, is independent evidence;
 *   - resume: a re-prepare restores the exact realization even when the
 *     decision would now differ;
 *   - gate OFF: the authored rotation serves unchanged.
 *
 * Skipped without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { setTeachingInterestResolverForTests } from "../src/services/teaching-personalization.js";

const SKIP = dbSuiteSkip();
const GATE = "AIVO_FEATURE_TEACHING_PROGRAMS";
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
const prepare = (fam: Family) =>
  inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });

async function answerCurrent(fam: Family, sessionId: string, tag: string, pick: (s: Step) => Record<string, unknown>) {
  const { lesson, state } = await stored(sessionId);
  const step = lesson.steps[state.stepIndex]!;
  const r = await answer(fam, sessionId, step, pick(step), `${tag}-${step.id}-${state.attempts}`);
  assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
  return { step, body: r.body };
}
const right = (s: Step) => (correctAnswerFor(s) ?? { acknowledged: true }) as Record<string, unknown>;
const wrong = (s: Step) => ({ choiceIndex: s.choices!.findIndex((c) => !c.correct) });

before(async () => {
  if (SKIP) return;
  for (const k of [GATE, EXPLAINER_FLAG]) saved[k] = process.env[k];
  process.env[GATE] = "true";
  delete process.env[EXPLAINER_FLAG];
  setTeachingInterestResolverForTests(async ({ learnerId }) => {
    const slug = interests.get(learnerId) ?? null;
    return { slug, source: slug ? "profile" : "none" };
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

test("two matched learners (trains vs oranges), concurrently and swapped: same objective, different realized teaching, keyless wire, safe receipt", { skip: SKIP }, async () => {
  const pairs = [];
  for (const order of [["trains", "oranges"], ["oranges", "trains"]]) {
    const fams = await Promise.all(order.map(() => seedFamily()));
    fams.forEach((f, i) => interests.set(f.learnerId, order[i]!));
    const preps = await Promise.all(fams.map((f) => prepare(f)));
    pairs.push(...preps.map((p, i) => ({ slug: order[i]!, prep: p, fam: fams[i]! })));
  }
  const lessons: Record<string, unknown[]> = { trains: [], oranges: [] };
  for (const { slug, prep, fam } of pairs) {
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body).slice(0, 400));
    const wire = prep.body.lesson as Lesson;
    const expected = slug === "trains" ? "trains.cargo-panel" : "oranges.sectors";
    assert.equal(wire.teaching?.realization.contextId, expected);
    assert.equal(wire.teaching?.targetSkillId, "ccss-math.3.NF.A.1");
    const json = JSON.stringify(prep.body);
    assert.ok(!json.includes('"correct":true'), "no keys on the wire");
    assert.ok(!json.includes("misconceptionReteach"), "the reteach branch is server-held");
    assert.ok(!json.includes(fam.learnerId) || json.split(fam.learnerId).length <= 3, "learner id only where the API already carries it");
    const row = await storedRow(prep.body.sessionId);
    const receipt = row.qualityGateResult?.teachingRealization;
    assert.equal(receipt?.contextId, expected, JSON.stringify(row.qualityGateResult));
    assert.equal(receipt?.reason, "interest_match");
    assert.ok(!JSON.stringify(receipt).includes(fam.learnerId), "the receipt carries no learner identity");
    lessons[slug]!.push(wire.steps.map((s) => ({ id: s.id, prompt: s.prompt })));
  }
  // Swapped order reproduces each realization exactly (no cross-learner cache contamination).
  assert.deepEqual(lessons.trains![0], lessons.trains![1]);
  assert.deepEqual(lessons.oranges![0], lessons.oranges![1]);
  assert.notDeepEqual(lessons.trains![0], lessons.oranges![0]);
});

test("walk: exposure earns nothing, guided is guided, the misconception reteaches with a fresh item, the fresh check is independent; resume restores the exact variant", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  interests.set(fam.learnerId, "trains");
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body).slice(0, 400));
  const sessionId = prep.body.sessionId as string;

  // welcome, check-in (I'm new — no penalty), explain, say it back, worked model.
  for (const id of ["welcome", "uf-check", "uf-explain", "uf-explain~say", "uf-model"]) {
    const { step, body } = await answerCurrent(fam, sessionId, "w", (s) => (s.id === "uf-check" ? { choiceIndex: 2 } : right(s)));
    assert.ok(step.id === id || (id === "welcome" && step.kind === "welcome"), `expected ${id}, at ${step.id}`);
    assert.equal(body.masteryDelta ?? 0, 0, `${step.id} earns no mastery`);
  }

  // Resume mid-lesson with a decision that would now differ: the served variant is pinned.
  interests.set(fam.learnerId, "oranges");
  // Exact resume (the MissionCard ?resume handoff): the id binds the session.
  const again = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(again.body.sessionId, sessionId, `the same session resumes: ${JSON.stringify(again.body).slice(0, 300)}`);
  assert.equal((again.body.lesson as Lesson).teaching?.realization.contextId, "trains.cargo-panel");

  const g1 = await answerCurrent(fam, sessionId, "w", right);
  assert.equal(g1.step.id, "uf-guided-1");
  assert.equal(g1.body.result, "correct");
  assert.equal(g1.body.practice, "guided");
  assert.equal(g1.body.masteryDelta, 0);

  const miss = await answerCurrent(fam, sessionId, "w", wrong);
  assert.equal(miss.step.id, "uf-guided-2");
  assert.equal(miss.body.result, "incorrect");
  const fix = await answerCurrent(fam, sessionId, "w", right);
  assert.equal(fix.step.id, "uf-guided-2");
  const inserted = (fix.body.replacementSteps ?? []) as Step[];
  assert.deepEqual(inserted.slice(0, 2).map((s) => s.id), ["uf-guided-2~reteach-model", "uf-guided-2~reteach-followup"]);
  assert.equal(inserted[0]!.teachingModel?.representation, "overlay_recut");
  assert.ok(!JSON.stringify(inserted).includes('"correct":true'), "inserted steps are keyless on the wire");
  const afterFix = await stored(sessionId);
  assert.equal(afterFix.state.reteach?.entries?.[0]?.diagnosis, "misconception");
  assert.equal(afterFix.state.outcomes.find((o: any) => o.stepId === "uf-guided-2")?.attempts, 2, "the first error is retained");

  // Reteach model, follow-up (guided), build 3/4, say-it rehearsal.
  for (const id of ["uf-guided-2~reteach-model", "uf-guided-2~reteach-followup", "uf-build", "uf-say"]) {
    const { step, body } = await answerCurrent(fam, sessionId, "w", (s) => (s.kind === "speak" ? { saidAloud: true } : right(s)));
    assert.equal(step.id, id);
    if (id === "uf-guided-2~reteach-followup") assert.equal(body.practice, "guided");
    if (id === "uf-say") {
      assert.equal(body.result, "accepted", "rehearsal is participation");
      assert.equal(body.masteryDelta, 0);
    }
  }

  const show = await answerCurrent(fam, sessionId, "w", right);
  assert.equal(show.step.id, "uf-show");
  assert.equal(show.body.result, "correct");
  assert.equal(show.body.masteryDelta, 12);
  assert.equal(show.body.practice ?? null, null, "first-try fresh check is independent evidence");
  const final = await stored(sessionId);
  const outcome = final.state.outcomes.find((o: any) => o.stepId === "uf-show");
  assert.equal(outcome.practice ?? null, null);
  assert.equal(outcome.skillCode, final.lesson.skillCode);
});

test("gate OFF: the authored rotation serves unchanged", { skip: SKIP }, async () => {
  process.env[GATE] = "false";
  try {
    const fam = await seedFamily();
    interests.set(fam.learnerId, "trains");
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready");
    assert.equal((prep.body.lesson as Lesson).teaching, undefined);
    const row = await storedRow(prep.body.sessionId);
    assert.notEqual(row.sessionData.lessonShell.templateId, "nova.unit-fractions.v1");
  } finally {
    process.env[GATE] = "true";
  }
});
