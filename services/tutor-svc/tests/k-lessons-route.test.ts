/**
 * K2 / K5 — kindergarten lesson sessions against REAL Postgres through the
 * mounted routes (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
 * Synthetic learners only. Skipped without DATABASE_URL.
 *
 *   - open refuses a learner whose planning band is not K (409 not_k_band,
 *     nothing created) and opens a `k_lesson` session + plan for a K learner
 *     on the real planner / real resolver (the hand-authored K pack leads);
 *   - the step projection carries no key (`correct`, `value`,
 *     `expectedAnswer` never serialised); variants resolve per level;
 *   - answers are server-scored: correct / incorrect / support, a practice
 *     miss routes to the skill's reteach step once (when the pack has one),
 *     then back to the step that missed for one more try (recorded as
 *     supported), then the sequence resumes after it; a stale taskVersion
 *     is 409 SURFACE_TASK_CHANGED; skip records "skipped";
 *   - a summative answer enqueues exactly one `tutor.k_summative_review`
 *     outbox row with the K3 intake payload and idempotency key;
 *   - complete writes the outcome record through the shared PF06 boundary,
 *     closes the session and returns outcomes + delivery; the receipt reads back;
 *   - the drain routes `learning-svc` with service auth (fail-closed in
 *     production without LEARNING_SVC_URL);
 *   - K5 lists the try-at-home task once the transfer step was reached, the
 *     ack is idempotent, a LEARNER is refused;
 *   - the internal progress feed counts independent vs supported answers.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { SEEDED_PACKS, getSeededPack, type Activity, type ContentPack } from "@aivo/content-pack";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { levelHasServableContent } from "./helpers/honest-levels.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import {
  binsOf,
  containsPhonemeNotation,
  isPrintTargetLabel,
  nextStepAfter,
  projectKStep,
  projectKSteps,
  readAloudSuppressedFor,
  scoreKAnswer,
  titleSettingPart,
} from "../src/lib/k-lesson-steps.js";
import { K_SUMMATIVE_REVIEW_INTAKE_PATH, kSummativeIdempotencyKey } from "../src/lib/k-summative-intake.js";
import { deliverTutorOutboxRow, learningSvcBaseUrl } from "../src/lib/outbox-drain.js";
import { readKLessonShellGate } from "../src/lib/k-lesson-shell-gates.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const K_LESSONS_PACK = "math-k-lessons-fall-2026";
const KEY_RE = /"correct"|"value"|expectedAnswer/;
const NOW = () => new Date("2026-11-08T00:00:00Z");

interface Harness {
  app: FastifyInstance;
  db: any;
  t: any;
  tenantId: string;
  kLearnerId: string;
  kChildUserId: string;
  g3LearnerId: string;
  g3ChildUserId: string;
  parentId: string;
  auth: Record<string, unknown>;
  /** Per-learner brain fetch state override (default: a usable profile). */
  brainStates: Record<string, string>;
  /**
   * O3: what learning-svc's lesson-shell readiness check answers for a
   * learner: the readinessV2 reasons for every tutor (default: none, the
   * gate is clear), or "down" when it cannot be read.
   */
  shellReadiness: Record<string, string[] | "down">;
  readinessCalls: string[];
  teardown: () => Promise<void>;
}

let h: Harness;

async function bootstrap(): Promise<Harness> {
  const t = await import("@aivo/db");
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  const { db, teardown } = await t.provisionTestDatabase();
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `k2-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "K2 Parent", role: "PARENT", email: `k2-p-${stamp}@test.local` } as any).returning();
  const [kChild] = await db.insert(t.users).values({ tenantId: tenant.id, name: "K2 Kinder", role: "LEARNER", email: `k2-k-${stamp}@test.local` } as any).returning();
  const [kLearner] = await db
    .insert(t.learners)
    .values({ tenantId: tenant.id, userId: kChild.id, parentId: parent.id, name: "K2 Kinder", gradeLevel: "K" } as any)
    .returning();
  const [g3Child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "K2 Third", role: "LEARNER", email: `k2-3-${stamp}@test.local` } as any).returning();
  const [g3Learner] = await db
    .insert(t.learners)
    .values({ tenantId: tenant.id, userId: g3Child.id, parentId: parent.id, name: "K2 Third", gradeLevel: "3" } as any)
    .returning();
  const harness: Harness = {
    app: Fastify({ logger: false }),
    db,
    t,
    tenantId: tenant.id,
    kLearnerId: kLearner.id,
    kChildUserId: kChild.id,
    g3LearnerId: g3Learner.id,
    g3ChildUserId: g3Child.id,
    parentId: parent.id,
    auth: {},
    brainStates: {},
    shellReadiness: {},
    readinessCalls: [],
    teardown,
  };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = harness.auth;
  });
  registerKLessonRoutes(harness.app, db, {
    // The brain profile the agent open would fetch: the learner's enrolled
    // band and a STANDARD functioning level; the grade-3 learner reads as 3.
    async fetchBrainContext(learnerId: string) {
      const override = harness.brainStates[learnerId];
      if (override) return { state: override, context: {} } as never;
      const band = learnerId === harness.g3LearnerId ? "3" : "K";
      return { state: "usable", context: { grade_band: band, functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    // O3: the REAL gate (baseline row read on this database, then the lesson
    // shell's readiness check) with learning-svc stubbed at the fetch boundary.
    lessonShellGate: (input) =>
      readKLessonShellGate(db, input, {
        env: { LEARNING_SVC_URL: "http://learning-svc.k2.test", NODE_ENV: "test" },
        fetchImpl: (async (url: unknown) => {
          harness.readinessCalls.push(String(url));
          const answer = harness.shellReadiness[input.learnerId] ?? [];
          if (answer === "down") throw new Error("ECONNREFUSED");
          const reasons = answer;
          return new Response(
            JSON.stringify({ learnerId: input.learnerId, readiness: { [input.tutorKey]: { readinessV2: { state: "ready", reasons } } } }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }) as unknown as typeof fetch,
      }),
  });
  await harness.app.ready();
  return harness;
}

before(async () => {
  if (SKIP) return;
  h = await bootstrap();
});
after(async () => {
  if (SKIP) return;
  await h.app.close();
  await h.teardown();
});

const asKLearner = () => {
  h.auth = { sub: h.kChildUserId, role: "LEARNER", tenantId: h.tenantId };
};
const asG3Learner = () => {
  h.auth = { sub: h.g3ChildUserId, role: "LEARNER", tenantId: h.tenantId };
};
const asParent = () => {
  h.auth = { sub: h.parentId, role: "PARENT", tenantId: h.tenantId };
};
const asService = (serviceName = "learning-svc") => {
  h.auth = { sub: "service", role: "service", tenantId: h.tenantId, serviceName };
};

async function call(method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await h.app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any, raw: res.body };
}

type Step = {
  stepId: string; taskId: string; taskVersion: number; phase: string; interaction: string; prompt: string;
  choices: Array<{ id: string; label: string }>; bins?: Array<{ id: string; label: string }>; countTargets?: unknown[];
};

function activityOf(pack: ContentPack, step: Step): Activity {
  const a = pack.activities.find((x) => x.id === step.taskId);
  assert.ok(a, `activity ${step.taskId} is in the pinned pack`);
  return a!;
}
function correctChoice(pack: ContentPack, step: Step): string {
  return activityOf(pack, step).choices!.find((c) => c.correct)!.id;
}
function wrongChoice(pack: ContentPack, step: Step): string {
  return activityOf(pack, step).choices!.find((c) => !c.correct)!.id;
}
function submission(step: Step, extra: Record<string, unknown>) {
  return { stepId: step.stepId, taskId: step.taskId, taskVersion: step.taskVersion, ...extra };
}
/** The learner's correct work for a step, built from the pack (the test holds the key; the client never does). */
function correctWork(pack: ContentPack, step: Step): Record<string, unknown> {
  if (step.interaction === "narration") return {};
  if (step.interaction === "drag_drop") {
    const activity = activityOf(pack, step);
    return { placements: Object.fromEntries(activity.choices!.map((c) => [c.id, step.bins!.find((b) => b.label === c.value)!.id])) };
  }
  return { choiceId: correctChoice(pack, step) };
}
const answerUrl = (sessionId: string, stepId: string) => `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(stepId)}/answer`;
const skipUrl = (sessionId: string, stepId: string) => `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(stepId)}/skip`;

describe("K2 kindergarten lesson sessions (real Postgres)", { skip: SKIP }, () => {
  let sessionId = "";
  let steps: Step[] = [];
  let sequence: Step[] = [];
  let reteach: Step | undefined;
  let pack: ContentPack;
  let skillId = "";
  const answered = new Set<string>();

  it("refuses to open for a learner whose planning band is not K and creates nothing", async () => {
    asG3Learner();
    const before = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.g3LearnerId));
    const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.g3LearnerId, tutorKey: "nova" });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.error, "not_k_band");
    assert.equal(r.body.planningBand, "3");
    assert.ok(typeof r.body.planningBandSource === "string");
    const after = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.g3LearnerId));
    assert.equal(after.length, before.length, "no session row");
    const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.g3LearnerId}&tutorKey=nova`);
    assert.equal(elig.status, 200);
    assert.equal(elig.body.eligible, false);
    // A foreign learner's token cannot even ask.
    const foreign = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
    assert.equal(foreign.status, 403);
  });

  it("opens a k_lesson session with a real plan for a K learner; the steps carry no key", async () => {
    asKLearner();
    const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
    assert.equal(elig.status, 200, JSON.stringify(elig.body));
    assert.deepEqual({ eligible: elig.body.eligible, band: elig.body.planningBand }, { eligible: true, band: "K" });
    const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.contract, "k-lesson/1");
    assert.equal(r.body.planningBand, "K");
    assert.equal(r.body.tutorKey, "nova");
    assert.equal(r.body.tutorName, "Nova");
    assert.equal(r.body.functioningLevel, "STANDARD");
    assert.ok(typeof r.body.planId === "string" && r.body.planVersion === 1);
    assert.ok(typeof r.body.skill?.skillId === "string" && r.body.skill.skillId.length > 0);
    assert.ok(Array.isArray(r.body.steps) && r.body.steps.length >= 5, `${r.body.steps.length} steps`);
    assert.equal(r.body.firstStepId, r.body.steps[0].stepId);
    assert.deepEqual(r.body.supportProfile, { required: [], unavailableRequiredCount: 0 });
    // No key, ever.
    assert.doesNotMatch(JSON.stringify(r.body.steps), KEY_RE);
    for (const s of r.body.steps) {
      assert.equal(s.taskVersion, 1);
      assert.ok(s.stepId.endsWith(`:${s.taskId}`), `${s.stepId} names its activity`);
      for (const c of s.choices) assert.deepEqual(Object.keys(c).sort(), ["id", "label"]);
      for (const b of s.bins ?? []) assert.deepEqual(Object.keys(b).sort(), ["id", "label"]);
    }
    sessionId = r.body.sessionId;
    steps = r.body.steps;
    skillId = r.body.skill.skillId;
    sequence = steps.filter((s) => !s.stepId.startsWith("reteach:"));
    reteach = steps.find((s) => s.stepId.startsWith("reteach:"));
    // Each activity is served once even when two segments cite it.
    assert.equal(new Set(steps.map((s) => s.taskId)).size, steps.length, "no activity is asked twice");
    const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, sessionId));
    assert.equal(session.sessionType, "k_lesson");
    assert.equal(session.functioningLevel, "STANDARD");
    assert.equal(session.completedAt, null);
    assert.equal(session.agentState?.lessonRunId ?? null, null);
    const [planRow] = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
    const ref = planRow.document.provenance.contentPackRefs[0];
    assert.equal(ref.packId, "math-k-fall-2026", "the hand-authored K pack leads for Nova at K");
    const { resolvePinnedContentPackWithCms } = await import("../src/routes/learningPlan.js");
    pack = (await resolvePinnedContentPackWithCms(h.db, "nova", ref))!;
    assert.ok(pack, "the pinned pack (with its draft supplement) resolves");
    // Every served activity teaches the lesson's skill; phases are the pack's.
    for (const s of steps) {
      const a = activityOf(pack, s);
      assert.equal(a.skillId, skillId);
      assert.equal(s.phase, a.phase);
      assert.equal(s.prompt, a.prompt, "STANDARD serves the base prompt");
    }
    for (const phase of ["instruction", "guided_practice", "independent_practice", "transfer", "summative"]) {
      assert.ok(sequence.some((s) => s.phase === phase), `a ${phase} step is served`);
    }
    // Resume returns the same projection.
    const again = await call("GET", `/api/tutor/k-lessons/${sessionId}/steps`);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body.steps, steps);
    // A session id that is not a K lesson is 404; another learner's token is 403.
    const missing = await call("GET", `/api/tutor/k-lessons/00000000-0000-4000-8000-000000000000/steps`);
    assert.equal(missing.status, 404);
    asG3Learner();
    const foreign = await call("GET", `/api/tutor/k-lessons/${sessionId}/steps`);
    assert.equal(foreign.status, 403);
  });

  it("persists client-declared support evidence for the served step only", async () => {
    asKLearner();
    const opened = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
    assert.equal(opened.status, 200, opened.raw);
    const { sessionId, steps: [step] } = opened.body;
    const path = `/api/tutor/k-lessons/${sessionId}/steps/${step.stepId}/support-evidence`;
    const report = { taskVersion: step.taskVersion, requested: ["large_text", "aac"],
      applied: ["large_text"], used: [], unavailable: ["aac"], unresolvedCount: 1 };
    assert.equal((await call("POST", path, { ...report, used: ["aac"] })).status, 400);
    assert.equal((await call("POST", path, { ...report, taskVersion: step.taskVersion + 1 })).status, 409);
    asG3Learner();
    assert.equal((await call("POST", path, report)).status, 403);
    asKLearner();
    const recorded = await call("POST", path, report);
    assert.equal(recorded.status, 200, recorded.raw);
    assert.deepEqual(recorded.body, { status: "recorded" });
    const rows = await h.db.select().from(h.t.auditEvents).where(and(
      eq(h.t.auditEvents.resourceId, sessionId), eq(h.t.auditEvents.eventType, "TUTOR_K_SUPPORT_REPORTED"),
    ));
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].details, {
      callerRole: "LEARNER", learnerId: h.kLearnerId, stepId: step.stepId, verification: "client_declared", ...report,
    });
  });

  it("resolves the authored variant per functioning level (pure projection over the K lessons pack)", () => {
    const def = getTutorDefinition("nova")!;
    const pedagogyPack = getPedagogyPack("nova")!;
    const kPack = getSeededPack(K_LESSONS_PACK)!;
    const lessonSkill = kPack.activities[0]!.skillId;
    for (const level of ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const) {
      const adaptiveState = buildAdaptiveStateV2({
        brainContext: { grade_band: "K", functioning_level_profile: { level } },
        functioningLevel: level,
        def,
        aiPersonalizationConsent: false,
        now: NOW,
      });
      const compose = () => composeLearningPlan({
        tutorKey: "nova", def, pedagogyPack, contentPack: kPack, adaptiveState,
        tenantId: "00000000-0000-4000-8000-000000000001", learnerId: "00000000-0000-4000-8000-000000000002",
        tutorProfileVersion: "test", objectiveSkillIds: [lessonSkill], allowScaffold: true, priorExposedActivityIds: [], now: NOW,
      });
      if (!levelHasServableContent([kPack], lessonSkill, level)) {
        // D4: template variants are not served; the planner refuses and names the gap.
        assert.throws(compose, { code: "no_usable_content" });
        continue;
      }
      const plan = compose();
      const projection = projectKSteps(plan, kPack, level);
      assert.ok(projection.sequence.length >= 5, `${level}: ${projection.sequence.length} steps`);
      assert.doesNotMatch(JSON.stringify(projection.steps.map((s) => s.step)), KEY_RE);
      assert.ok(projection.reteachBySkill.get(lessonSkill), `${level}: the skill's reteach step is projected`);
      assert.equal(projection.reteachBySkill.get(lessonSkill)!.order, null, "routed-only, never in the main sequence");
      for (const served of projection.steps) {
        const variant = served.activity.adaptations?.variants?.[level];
        assert.equal(served.step.functioningLevel, level);
        if (level === "STANDARD") {
          assert.equal(served.step.prompt, served.activity.prompt);
          assert.deepEqual(served.step.supports, kPack.levelAdaptations!.STANDARD!.supports);
        } else {
          assert.ok(variant, `${served.activity.id} authored a ${level} variant`);
          assert.equal(served.step.prompt, variant!.prompt);
          assert.deepEqual(served.step.supports, variant!.supports);
          // A narration, video or audio step asks for no response, so it is
          // served without a response mode whatever its variant authors.
          const presentational = ["narration", "video", "audio"].includes(served.activity.type);
          assert.equal(served.responseMode, presentational ? null : variant!.responseMode);
        }
        if (level === "PRE_SYMBOLIC") assert.match(served.step.prompt, /^Facilitator: /);
        if (served.activity.type === "tap" && (level === "NON_VERBAL" || level === "LOW_VERBAL")) {
          assert.deepEqual(served.step.countTargets, served.step.choices, "touch-to-count overlay");
        } else {
          assert.equal(served.step.countTargets, undefined);
        }
        if (served.activity.type === "match") {
          assert.equal(served.step.interaction, "drag_drop");
          const expectedBins = binsOf(served.activity).map((b) => b.label);
          assert.deepEqual(served.step.bins!.map((b) => b.label), expectedBins);
        }
        // Inline SVG assets are served only with a verified checksum.
        for (const asset of served.step.assets) {
          const authored = kPack.assets.find((a) => a.id === asset.id)!;
          assert.equal(authored.kind, "inline_svg");
          assert.equal(asset.svg, authored.src);
        }
        assert.equal(served.step.assets.length, (served.activity.assetRefs ?? []).length, "every authored inline asset verifies");
      }
      assert.equal(projection.droppedAssets.length, 0);
      // A tampered asset is dropped, never served.
      const tampered = { ...kPack, assets: kPack.assets.map((a, i) => (i === 0 ? { ...a, src: `${a.src}<!-- x -->` } : a)) };
      const dropped = projectKSteps(plan, tampered, level);
      assert.ok(dropped.droppedAssets.some((d) => d.assetId === kPack.assets[0]!.id && d.reason === "checksum_mismatch"));
      assert.ok(dropped.steps.every((s) => !s.step.assets.some((a) => a.id === kPack.assets[0]!.id)));
    }
    // A match answer scores only when every item sits in the bin equal to its value.
    const match = kPack.activities.find((a) => a.type === "match")!;
    const fake = { step: { interaction: "drag_drop" } as never, activity: match } as never;
    const sortedBins = binsOf(match);
    const binByValue = new Map(sortedBins.map((b) => [b.label, b.id]));
    const right: Record<string, string> = {};
    for (const c of match.choices!) right[c.id] = binByValue.get(c.value!)!;
    assert.deepEqual(scoreKAnswer(fake, { placements: right }), { ok: true, isCorrect: true });
    const wrongBinId = sortedBins.find((b) => b.id !== right[match.choices![0]!.id])!.id;
    const wrong = { ...right, [match.choices![0]!.id]: wrongBinId };
    assert.deepEqual(scoreKAnswer(fake, { placements: wrong }), { ok: true, isCorrect: false });
    // Voice is never pretended; draw is rubric-only support.
    assert.equal(scoreKAnswer({ step: { interaction: "voice" } as never, activity: match } as never, { choiceId: "x" }).ok, false);
    assert.deepEqual(scoreKAnswer({ step: { interaction: "draw" } as never, activity: match } as never, {}), { ok: true, isCorrect: false });
    assert.equal(titleSettingPart("Count to 100 by ones and tens: on the gym floor"), "on the gym floor");
    assert.equal(titleSettingPart("Pack the toy-store bag"), "Pack the toy-store bag");
  });

  it("scores server-side: a stale taskVersion is 409 SURFACE_TASK_CHANGED; a guided miss is support; a check can be skipped; routing follows the plan", async () => {
    asKLearner();
    const guided = sequence.find((s) => s.phase === "guided_practice")!;
    assert.ok(guided, "the plan carries a guided step");
    // Stale version.
    const stale = await call("POST", answerUrl(sessionId, guided.stepId), { ...submission(guided, { choiceId: wrongChoice(pack, guided) }), taskVersion: 99 });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error, "SURFACE_TASK_CHANGED");
    assert.deepEqual(stale.body.current, { taskId: guided.taskId, taskVersion: 1 });
    // Wrong task id for the step is the same refusal.
    const wrongTask = await call("POST", answerUrl(sessionId, guided.stepId), { ...submission(guided, { choiceId: wrongChoice(pack, guided) }), taskId: "not-this-activity" });
    assert.equal(wrongTask.status, 409);
    assert.equal(wrongTask.body.error, "SURFACE_TASK_CHANGED");
    // Unknown step → 404.
    const unknown = await call("POST", skipUrl(sessionId, "nope"));
    assert.equal(unknown.status, 404);
    // Walk the sequence up to the guided step in plan order: formative
    // checks are SKIPPED (unanswered, never incorrect), everything else answered correctly.
    for (const s of sequence) {
      if (s.stepId === guided.stepId) break;
      const expectedNext = sequence[sequence.indexOf(s) + 1]!.stepId;
      if (s.phase === "formative_check") {
        const r = await call("POST", skipUrl(sessionId, s.stepId));
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.deepEqual(r.body, { nextStepId: expectedNext });
        const [row] = await h.db.select().from(h.t.tutorKStepAnswers).where(and(eq(h.t.tutorKStepAnswers.sessionId, sessionId), eq(h.t.tutorKStepAnswers.stepId, s.stepId)));
        assert.equal(row.result, "skipped");
        assert.equal(row.supported, false);
        continue;
      }
      const r = await call("POST", answerUrl(sessionId, s.stepId), submission(s, correctWork(pack, s)));
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.result, "correct");
      assert.equal(r.body.nextStepId, expectedNext, "plan order");
      answered.add(s.stepId);
    }
    // A guided miss: "support" (never "incorrect"); routed to the reteach
    // step when the pack has one for the skill, else the next in order.
    const miss = await call("POST", answerUrl(sessionId, guided.stepId), submission(guided, { choiceId: wrongChoice(pack, guided), touchTrace: [{ targetId: "c-1", at: 120 }] }));
    assert.equal(miss.status, 200, JSON.stringify(miss.body));
    assert.equal(miss.body.result, "support");
    answered.add(guided.stepId);
    const afterGuided = sequence[sequence.indexOf(guided) + 1]!.stepId;
    if (reteach) {
      assert.equal(miss.body.nextStepId, reteach.stepId, "routed to reteach");
      const re = await call("POST", answerUrl(sessionId, reteach.stepId), submission(reteach, correctWork(pack, reteach)));
      assert.equal(re.status, 200);
      assert.equal(re.body.result, "correct");
      assert.equal(re.body.nextStepId, guided.stepId, "C-B4: back to the step that missed for one more try");
      answered.add(reteach.stepId);
      const retry = await call("POST", answerUrl(sessionId, guided.stepId), submission(guided, correctWork(pack, guided)));
      assert.equal(retry.status, 200, JSON.stringify(retry.body));
      assert.equal(retry.body.result, "correct");
      assert.equal(retry.body.nextStepId, afterGuided, "after the retry the sequence resumes after the step that missed");
    } else {
      assert.equal(miss.body.nextStepId, afterGuided, "no reteach in this pack: plan order");
    }
    // Rows: one per attempt, server facts only.
    const rows = (await h.db.select().from(h.t.tutorKStepAnswers).where(and(eq(h.t.tutorKStepAnswers.sessionId, sessionId), eq(h.t.tutorKStepAnswers.stepId, guided.stepId))))
      .sort((a: any, b: any) => a.attemptNo - b.attemptNo);
    assert.equal(rows.length, reteach ? 2 : 1);
    if (reteach) {
      assert.deepEqual([rows[1].attemptNo, rows[1].result, rows[1].supported], [2, "correct", true], "the retry is attempt 2, recorded as supported");
    }
    assert.equal(rows[0].result, "support");
    assert.equal(rows[0].supported, true, "guided phase is supported");
    assert.equal(rows[0].attemptNo, 1);
    assert.equal(rows[0].planVersion, 1);
    assert.equal(rows[0].response.choiceId, wrongChoice(pack, guided));
    assert.deepEqual(rows[0].response.touchTrace, [{ targetId: "c-1", at: 120 }]);
    assert.match(rows[0].responseDigest, /^[0-9a-f]{64}$/);
    assert.equal(rows[0].contentPackId, pack.id);
    assert.equal(rows[0].contentPackVersion, pack.version);
    assert.equal(rows[0].skillId, skillId);
    assert.equal(rows[0].phase, "guided_practice");
    assert.equal(rows[0].interaction, guided.interaction);
  });

  it("an incorrect practice answer is 'incorrect' (supported only once a reteach was served); a correct retry is attempt 2; a missing choice is 400", async () => {
    asKLearner();
    const guidedIdx = sequence.findIndex((s) => s.phase === "guided_practice");
    const rest = sequence.slice(guidedIdx + 1);
    const independent = rest.find((s) => s.phase === "independent_practice" && (s.interaction === "multiple_choice" || s.interaction === "tap"))!;
    assert.ok(independent, "an independent multiple-choice step follows");
    for (const s of rest) {
      if (s.stepId === independent.stepId) break;
      const r = await call("POST", answerUrl(sessionId, s.stepId), submission(s, correctWork(pack, s)));
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.result, "correct");
      answered.add(s.stepId);
    }
    const miss = await call("POST", answerUrl(sessionId, independent.stepId), submission(independent, { choiceId: wrongChoice(pack, independent) }));
    assert.equal(miss.status, 200);
    assert.equal(miss.body.result, "incorrect");
    assert.equal(miss.body.nextStepId, sequence[sequence.indexOf(independent) + 1]!.stepId, reteach ? "reteach already served → plan order" : "plan order");
    const fix = await call("POST", answerUrl(sessionId, independent.stepId), submission(independent, { choiceId: correctChoice(pack, independent) }));
    assert.equal(fix.status, 200);
    assert.equal(fix.body.result, "correct");
    answered.add(independent.stepId);
    const supportedExpected = Boolean(reteach);
    const rows = await h.db.select().from(h.t.tutorKStepAnswers).where(and(eq(h.t.tutorKStepAnswers.sessionId, sessionId), eq(h.t.tutorKStepAnswers.stepId, independent.stepId)));
    assert.deepEqual(
      rows.map((r: any) => [r.attemptNo, r.result, r.supported]).sort((a: any, b: any) => a[0] - b[0]),
      [[1, "incorrect", supportedExpected], [2, "correct", supportedExpected]],
    );
    const empty = await call("POST", answerUrl(sessionId, independent.stepId), submission(independent, {}));
    assert.equal(empty.status, 400);
    const tooLong = await call("POST", answerUrl(sessionId, independent.stepId), submission(independent, { choiceId: correctChoice(pack, independent), touchTrace: Array.from({ length: 201 }, (_, i) => ({ targetId: "t", at: i })) }));
    assert.equal(tooLong.status, 400);
  });

  it("a summative answer enqueues exactly one tutor.k_summative_review row with the K3 intake payload", async () => {
    asKLearner();
    const transfer = sequence.find((s) => s.phase === "transfer")!;
    const summative = sequence.find((s) => s.phase === "summative")!;
    assert.ok(transfer && summative);
    // Everything not yet served except the summative, the transfer included
    // (K5 needs it reached; the planner places transfer after application).
    for (const s of sequence) {
      if (s.stepId === summative.stepId) continue;
      if (answered.has(s.stepId) || s.phase === "formative_check") continue;
      const r = await call("POST", answerUrl(sessionId, s.stepId), submission(s, correctWork(pack, s)));
      assert.equal(r.status, 200, `${s.stepId}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.result, "correct");
      answered.add(s.stepId);
    }
    assert.ok(answered.has(transfer.stepId), "the transfer step was answered");
    const outboxBefore = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, sessionId));
    assert.equal(outboxBefore.length, 0, "nothing enqueued before the summative");
    const chosen = wrongChoice(pack, summative);
    const r = await call("POST", answerUrl(sessionId, summative.stepId), submission(summative, { choiceId: chosen, touchTrace: [{ targetId: "a", at: 10 }, { targetId: "b", at: 40 }] }));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    // The verdict is stored; the K screens render "teacher will check".
    assert.equal(r.body.result, "incorrect");
    assert.equal(r.body.nextStepId, sequence[sequence.indexOf(summative) + 1]?.stepId ?? null);
    const rows = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, sessionId));
    assert.equal(rows.length, 1, "exactly one intake row");
    const row = rows[0];
    assert.equal(row.eventType, "tutor.k_summative_review");
    assert.equal(row.aggregateType, "tutor_session");
    assert.equal(row.audience, "learning-svc");
    assert.equal(row.sourceService, "tutor-svc");
    assert.equal(row.targetPath, K_SUMMATIVE_REVIEW_INTAKE_PATH);
    assert.equal(row.idempotencyKey, kSummativeIdempotencyKey(sessionId, summative.stepId, 1));
    assert.equal(row.status, "pending");
    assert.equal(row.tenantId, h.tenantId);
    assert.equal(row.learnerId, h.kLearnerId);
    const p = row.payload;
    const activity = activityOf(pack, summative);
    assert.equal(p.tenantId, h.tenantId);
    assert.equal(p.learnerId, h.kLearnerId);
    assert.equal(p.sessionId, sessionId);
    assert.equal(p.stepId, summative.stepId);
    assert.equal(p.taskId, activity.id);
    assert.equal(p.taskVersion, 1);
    assert.equal(p.contentPackId, pack.id);
    assert.equal(p.contentPackVersion, pack.version);
    assert.equal(p.skillId, activity.skillId);
    assert.equal(p.subject, "math");
    assert.equal(p.title, activity.title);
    assert.equal(p.prompt, summative.prompt);
    assert.deepEqual(p.response, { choiceId: chosen, choiceLabel: activity.choices!.find((c) => c.id === chosen)!.label, touchTrace: [{ targetId: "a", at: 10 }, { targetId: "b", at: 40 }] });
    assert.equal(p.serverVerdict, "incorrect");
    assert.equal(p.rubric.version, `${pack.id}@${pack.version}:${activity.id}`);
    assert.ok(activity.rubric && activity.rubric.criteria.length >= 1, "a summative carries a rubric");
    assert.deepEqual(p.rubric.criteria, activity.rubric!.criteria.map((c) => ({ id: c.id, description: c.description, levels: c.levels.map((l) => ({ score: l.score, label: l.label, descriptor: l.descriptor })) })));
    assert.equal(p.answeredAt, new Date(p.answeredAt).toISOString());
    assert.equal(p.idempotencyKey, row.idempotencyKey);
    assert.deepEqual(Object.keys(p).sort(), ["answeredAt", "contentPackId", "contentPackVersion", "idempotencyKey", "learnerId", "prompt", "response", "rubric", "serverVerdict", "sessionId", "skillId", "stepId", "subject", "taskId", "taskVersion", "tenantId", "title"]);
    // The payload never carries the key either.
    assert.doesNotMatch(JSON.stringify(p), /"correct":\s*(true|false)/);
    // A second attempt is its own intake row (attempt 2); a redelivery of the
    // first is deduped by learning-svc on the key.
    const again = await call("POST", answerUrl(sessionId, summative.stepId), submission(summative, { choiceId: correctChoice(pack, summative) }));
    assert.equal(again.status, 200);
    assert.equal(again.body.result, "correct");
    answered.add(summative.stepId);
    const rows2 = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, sessionId));
    assert.equal(rows2.length, 2);
    assert.ok(rows2.some((x: any) => x.idempotencyKey === kSummativeIdempotencyKey(sessionId, summative.stepId, 2) && x.payload.serverVerdict === "correct"));
  });

  it("complete writes the outcome record through the shared boundary, closes the session and returns outcomes + delivery; the receipt reads back", async () => {
    asKLearner();
    const r = await call("POST", `/api/tutor/k-lessons/${sessionId}/complete`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, "completed");
    const scoredRows = (await h.db.select().from(h.t.tutorKStepAnswers).where(eq(h.t.tutorKStepAnswers.sessionId, sessionId))).filter(
      (x: any) => x.result !== "skipped" && x.interaction !== "draw" && x.interaction !== "narration",
    );
    assert.equal(r.body.outcomes.length, scoredRows.length, "one outcome per scored attempt, skipped steps excluded");
    for (const o of r.body.outcomes) {
      assert.deepEqual(Object.keys(o).sort(), ["phase", "result", "stepId", "supported"]);
      assert.notEqual(o.result, "skipped");
    }
    assert.ok(r.body.outcomes.some((o: any) => o.phase === "guided_practice" && o.result === "support" && o.supported === true));
    assert.ok(r.body.outcomes.some((o: any) => o.phase === "transfer" && o.result === "correct" && o.supported === false));
    assert.equal(r.body.delivery.state, "pending", "two intake rows await the drain");
    assert.equal(r.body.delivery.rows, 2);
    assert.equal(r.body.delivery.pending, 2);
    assert.deepEqual(Object.keys(r.body.delivery).sort(), ["deadLetter", "delivered", "pending", "retrying", "rows", "state"]);
    // The outcome record exists, is final, and cites the answer rows as receipts.
    const [record] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.ok(record, "outcome record written");
    assert.equal(record.completeness, "final");
    assert.equal(record.id, r.body.outcomeRecordId);
    assert.equal(record.tutorKey, "nova");
    const doc = record.document;
    assert.equal(doc.completeness, "final");
    assert.ok(doc.masteryEvidence.length >= 3, `mastery evidence rows: ${doc.masteryEvidence.length}`);
    assert.ok(doc.transferEvidence.length >= 1, "the transfer answer is transfer evidence");
    for (const e of [...doc.masteryEvidence, ...doc.transferEvidence]) {
      assert.equal(e.linkage.linkStatus, "verified");
      assert.deepEqual(e.linkage.unverifiedReasons, []);
      assert.equal(e.linkage.supportRecord, "server_recorded");
      assert.equal(e.linkage.answerExposed, false);
      assert.match(e.linkage.receiptKey, /^k_step:[0-9a-f-]{36}$/);
      assert.equal(e.linkage.contentPackRef.packId, pack.id);
      assert.ok(pack.activities.some((a) => a.id === e.linkage.activityRef));
    }
    assert.ok(doc.masteryEvidence.some((e: any) => e.signalSources.includes("deterministic_scorer")));
    // The guided miss lands in the SUPPORTED channel (matched by the scored
    // activity: the planner may cite the guided item from a worked-example segment).
    const guidedActivityId = sequence.find((s) => s.phase === "guided_practice")!.taskId;
    const guidedEvidence = doc.masteryEvidence.filter((e: any) => e.linkage.activityRef === guidedActivityId);
    assert.ok(guidedEvidence.length >= 1 && guidedEvidence.every((e: any) => e.evidenceChannel === "supported" && e.result === "not_yet"));
    const claims = await h.db.select().from(h.t.tutorOutcomeReceiptClaims).where(eq(h.t.tutorOutcomeReceiptClaims.outcomeRecordId, record.id));
    assert.equal(claims.length, scoredRows.length, "one receipt claim per scored answer");
    assert.ok(claims.every((c: any) => c.receiptKey.startsWith("k_step:")));
    const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, sessionId));
    assert.ok(session.completedAt, "session closed");
    const [planRow] = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
    assert.equal(planRow.status, "completed");
    // Closed: steps and answers refuse; complete replays idempotently.
    const closed = await call("GET", `/api/tutor/k-lessons/${sessionId}/steps`);
    assert.equal(closed.status, 409);
    assert.equal(closed.body.error, "session_closed");
    const late = await call("POST", answerUrl(sessionId, steps[0]!.stepId), submission(steps[0]!, {}));
    assert.equal(late.status, 409);
    const replay = await call("POST", `/api/tutor/k-lessons/${sessionId}/complete`);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.outcomeRecordId, record.id);
    assert.deepEqual(replay.body.outcomes, r.body.outcomes);
    const records = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    assert.equal(records.length, 1, "still one record");
    // Receipt.
    const receipt = await call("GET", `/api/tutor/k-lessons/${sessionId}/receipt`);
    assert.equal(receipt.status, 200);
    assert.equal(receipt.body.sessionId, sessionId);
    assert.equal(receipt.body.status, "completed");
    assert.deepEqual(receipt.body.outcomes, r.body.outcomes);
    assert.equal(receipt.body.delivery.state, "pending");
    // Another learner's token cannot read it.
    asG3Learner();
    const foreign = await call("GET", `/api/tutor/k-lessons/${sessionId}/receipt`);
    assert.equal(foreign.status, 403);
  });

  // Integration regression: on main every learner stage launch goes through
  // lesson-shell prepare, which enforces the per-learner tutor entitlement.
  // The K stage replaces that launch for a K learner, so the K open must
  // enforce the same gate (this Free-plan family has Sage + Nova only).
  it("refuses a K lesson for a tutor outside the learner's effective plan and creates nothing; eligibility says not entitled", async () => {
    asKLearner();
    const before = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
    const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "spark" });
    assert.equal(r.status, 403, JSON.stringify(r.body));
    assert.equal(r.body.tutorKey, "spark");
    assert.ok(typeof r.body.reason === "string" && r.body.reason.length > 0, JSON.stringify(r.body));
    const after = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
    assert.equal(after.length, before.length, "no session row");
    const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=spark`);
    assert.equal(elig.status, 200, JSON.stringify(elig.body));
    assert.equal(elig.body.eligible, false, "a not-entitled tutor keeps the lesson shell (its own locked state)");
    assert.equal(elig.body.entitled, false);
    // The entitled tutor is unaffected.
    const nova = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
    assert.equal(nova.body.eligible, true, JSON.stringify(nova.body));
  });

  it("offers and opens no K lesson until the learner has an approved learning profile (main's missing_brain gate)", async () => {
    asKLearner();
    for (const state of ["not_assessed", "unavailable"]) {
      h.brainStates[h.kLearnerId] = state;
      try {
        const before = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
        const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
        assert.equal(elig.status, 200, JSON.stringify(elig.body));
        assert.equal(elig.body.eligible, false, `${state}: the stage keeps the lesson shell's setup state`);
        assert.equal(elig.body.profileState, state);
        const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
        assert.equal(r.status, 409, JSON.stringify(r.body));
        assert.equal(r.body.code, "k_setup_required");
        const after = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
        assert.equal(after.length, before.length, `${state}: no session row`);
      } finally {
        delete h.brainStates[h.kLearnerId];
      }
    }
  });

  // O3 (owner accepted the recommended default on 2026-11-15): K lessons
  // inherit the lesson shell's gates. Old code offered and opened a K lesson
  // for a learner the lesson shell refuses with baseline_required.
  it("O3: offers and opens no K lesson while the lesson shell says baseline_required; the stage keeps the lesson shell", async () => {
    asKLearner();
    h.shellReadiness[h.kLearnerId] = ["baseline_required"];
    try {
      const before = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
      const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
      assert.equal(elig.status, 200, JSON.stringify(elig.body));
      assert.equal(elig.body.eligible, false, "the stage keeps the lesson shell, which shows its baseline state");
      assert.equal(elig.body.lessonShellGate, "baseline_required");
      const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
      assert.equal(r.status, 409, JSON.stringify(r.body));
      assert.equal(r.body.code, "baseline_required");
      const after = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
      assert.equal(after.length, before.length, "no session row");

      // A readiness check that cannot be read refuses retryably and offers no K stage.
      h.shellReadiness[h.kLearnerId] = "down";
      const downElig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
      assert.equal(downElig.body.eligible, false);
      assert.equal(downElig.body.lessonShellGate, "unavailable");
      const down = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
      assert.equal(down.status, 503, JSON.stringify(down.body));
      assert.equal(down.body.code, "lesson_readiness_unavailable");

      // The lesson shell would serve with placement deferred: so may the K stage.
      h.shellReadiness[h.kLearnerId] = ["placement_deferred"];
      const deferred = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
      assert.equal(deferred.body.eligible, true, JSON.stringify(deferred.body));
    } finally {
      delete h.shellReadiness[h.kLearnerId];
    }
  });

  it("O3: a completed Discovery baseline clears the gate without asking learning-svc", async () => {
    asKLearner();
    h.shellReadiness[h.kLearnerId] = ["baseline_required"];
    const [profile] = await h.db
      .insert(h.t.learnerProfiles)
      .values({ tenantId: h.tenantId, learnerId: h.kLearnerId, baselineCompletedAt: new Date("2026-11-01T00:00:00Z") } as any)
      .returning();
    try {
      h.readinessCalls.length = 0;
      const elig = await call("GET", `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova`);
      assert.equal(elig.body.eligible, true, JSON.stringify(elig.body));
      assert.equal(elig.body.lessonShellGate, undefined);
      assert.deepEqual(h.readinessCalls, [], "the baseline row answers the gate");
    } finally {
      await h.db.delete(h.t.learnerProfiles).where(eq(h.t.learnerProfiles.id, profile.id));
      delete h.shellReadiness[h.kLearnerId];
    }
  });

  it("K5: adults list the try-at-home task once the transfer step was reached; the ack is idempotent; a LEARNER is refused", async () => {
    asKLearner();
    const denied = await call("GET", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home`);
    assert.equal(denied.status, 403);
    const deniedAck = await call("POST", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home/ack`, { taskId: "x", outcome: "tried" });
    assert.equal(deniedAck.status, 403);
    asParent();
    const list = await call("GET", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home`);
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.equal(list.body.learnerId, h.kLearnerId);
    assert.equal(list.body.tasks.length, 1);
    const task = list.body.tasks[0];
    const transfer = steps.find((s) => s.phase === "transfer")!;
    const activity = activityOf(pack, transfer);
    assert.equal(task.taskId, `${pack.id}@${pack.version}:${activity.id}`);
    assert.equal(task.title, titleSettingPart(activity.title));
    assert.equal(task.body, activity.prompt);
    assert.equal(task.skillId, activity.skillId);
    assert.equal(task.subject, "math");
    assert.equal(task.acknowledged, null);
    const bad = await call("POST", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home/ack`, { taskId: task.taskId, outcome: "maybe" });
    assert.equal(bad.status, 400);
    const first = await call("POST", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home/ack`, { taskId: task.taskId, outcome: "tried" });
    assert.equal(first.status, 200);
    assert.equal(first.body.changed, true);
    assert.equal(first.body.previous, undefined);
    const same = await call("POST", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home/ack`, { taskId: task.taskId, outcome: "tried" });
    assert.equal(same.status, 200);
    assert.equal(same.body.changed, false);
    const flipped = await call("POST", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home/ack`, { taskId: task.taskId, outcome: "not_yet" });
    assert.equal(flipped.status, 200);
    assert.deepEqual({ changed: flipped.body.changed, previous: flipped.body.previous }, { changed: true, previous: "tried" });
    const acks = await h.db.select().from(h.t.tutorKTryAtHomeAcks).where(eq(h.t.tutorKTryAtHomeAcks.learnerId, h.kLearnerId));
    assert.equal(acks.length, 1, "upsert, one row");
    assert.equal(acks[0].outcome, "not_yet");
    assert.equal(acks[0].acknowledgedByRole, "PARENT");
    assert.equal(acks[0].acknowledgedByUserId, h.parentId);
    const listed = await call("GET", `/api/tutor/k-lessons/learners/${h.kLearnerId}/try-at-home`);
    assert.deepEqual({ outcome: listed.body.tasks[0].acknowledged.outcome, byRole: listed.body.tasks[0].acknowledged.byRole }, { outcome: "not_yet", byRole: "PARENT" });
    // No outbox row for an ack; a learner with no transfer has no tasks.
    const outbox = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.learnerId, h.kLearnerId));
    assert.equal(outbox.length, 2, "only the two summative intake rows");
    const none = await call("GET", `/api/tutor/k-lessons/learners/${h.g3LearnerId}/try-at-home`);
    assert.deepEqual(none.body, { learnerId: h.g3LearnerId, tasks: [] });
  });

  it("internal progress feed: service token only; counts independent vs supported correct answers per skill", async () => {
    asParent();
    const human = await call("GET", `/api/tutor/internal/k-lessons/progress?tenantId=${h.tenantId}&learnerId=${h.kLearnerId}`);
    assert.equal(human.status, 403);
    asService();
    const r = await call("GET", `/api/tutor/internal/k-lessons/progress?tenantId=${h.tenantId}&learnerId=${h.kLearnerId}`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.learnerId, h.kLearnerId);
    assert.equal(r.body.skills.length, 1);
    const skill = r.body.skills[0];
    const rows = await h.db.select().from(h.t.tutorKStepAnswers).where(eq(h.t.tutorKStepAnswers.learnerId, h.kLearnerId));
    const scored = rows.filter(
      (x: any) => x.result !== "skipped" && x.interaction !== "draw" && x.interaction !== "narration",
    );
    const independent = scored.filter((x: any) => x.result === "correct" && !x.supported && ["independent_practice", "transfer", "summative"].includes(x.phase)).length;
    const supported = scored.filter((x: any) => x.result === "correct" && (x.supported || x.phase === "guided_practice")).length;
    assert.equal(skill.skillId, skillId);
    assert.equal(skill.subject, "math");
    assert.equal(skill.tutorKey, "nova");
    assert.equal(skill.independentCount, independent);
    assert.equal(skill.supportedCount, supported);
    assert.ok(skill.independentCount >= 1, "the unaided transfer answer counts as independent");
    assert.equal(skill.attempts, scored.length);
    assert.equal(skill.sessions, 1);
    assert.equal(skill.transferServed, true);
    assert.equal(skill.lastAnsweredAt, new Date(Math.max(...scored.map((x: any) => new Date(x.answeredAt).getTime()))).toISOString());
    assert.deepEqual(Object.keys(skill).sort(), ["attempts", "independentCount", "lastAnsweredAt", "sessions", "skillId", "subject", "supportedCount", "transferServed", "tutorKey"]);
    // Wrong tenant → not found; a learner with no K work → empty.
    const other = await call("GET", `/api/tutor/internal/k-lessons/progress?tenantId=00000000-0000-4000-8000-000000000009&learnerId=${h.kLearnerId}`);
    assert.equal(other.status, 404);
    const empty = await call("GET", `/api/tutor/internal/k-lessons/progress?tenantId=${h.tenantId}&learnerId=${h.g3LearnerId}`);
    assert.deepEqual(empty.body, { learnerId: h.g3LearnerId, skills: [] });
  });

  /**
   * C-B4 through the mounted routes. The plain Nova launch plans a skill whose
   * pack has no reteach step, so these lessons are opened the way a school
   * assigns one: a service caller names a K skill whose pack has a reteach.
   */
  const RETEACH_SKILL = "ccss-math.K.CC.B.4";
  async function openWithReteach(): Promise<{ sid: string; seq: Step[]; re: Step; lessonPack: ContentPack }> {
    asService();
    const opened = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova", objectiveSkillIds: [RETEACH_SKILL] });
    assert.equal(opened.status, 200, JSON.stringify(opened.body));
    assert.equal(opened.body.skill.skillId, RETEACH_SKILL);
    const all: Step[] = opened.body.steps;
    const re = all.find((s) => s.stepId.startsWith("reteach:"));
    assert.ok(re, `the pack that closes ${RETEACH_SKILL} projects its reteach step`);
    const [planRow] = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, opened.body.sessionId));
    const { resolvePinnedContentPackWithCms } = await import("../src/routes/learningPlan.js");
    const lessonPack = (await resolvePinnedContentPackWithCms(h.db, "nova", planRow.document.provenance.contentPackRefs[0]))!;
    asKLearner();
    return { sid: opened.body.sessionId, seq: all.filter((s) => !s.stepId.startsWith("reteach:")), re: re!, lessonPack };
  }
  /** Answer every step before `stop` correctly (checks skipped), so no reteach is used up early. */
  async function walkTo(sid: string, seq: Step[], stop: Step, lessonPack: ContentPack) {
    for (const s of seq) {
      if (s.stepId === stop.stepId) return;
      const r = s.phase === "formative_check"
        ? await call("POST", skipUrl(sid, s.stepId))
        : await call("POST", answerUrl(sid, s.stepId), submission(s, correctWork(lessonPack, s)));
      assert.equal(r.status, 200, JSON.stringify(r.body));
    }
  }
  const stepRows = async (sid: string, stepId: string) =>
    (await h.db.select().from(h.t.tutorKStepAnswers).where(and(eq(h.t.tutorKStepAnswers.sessionId, sid), eq(h.t.tutorKStepAnswers.stepId, stepId))))
      .sort((a: any, b: any) => a.attemptNo - b.attemptNo)
      .map((r: any) => [r.attemptNo, r.result, r.supported]);

  it("C-B4: a guided miss goes to the reteach, then back to the same item for one more try; a correct retry is recorded as supported", async () => {
    const { sid, seq, re, lessonPack } = await openWithReteach();
    const guided = seq.find((s) => s.phase === "guided_practice" && (s.interaction === "multiple_choice" || s.interaction === "tap"));
    assert.ok(guided, "a guided multiple-choice step");
    const afterGuided = seq[seq.indexOf(guided!) + 1]?.stepId ?? null;
    await walkTo(sid, seq, guided!, lessonPack);
    const miss = await call("POST", answerUrl(sid, guided!.stepId), submission(guided!, { choiceId: wrongChoice(lessonPack, guided!) }));
    assert.equal(miss.status, 200, JSON.stringify(miss.body));
    assert.equal(miss.body.result, "support", "a guided miss is support, never incorrect");
    assert.equal(miss.body.nextStepId, re.stepId, "the miss routes to the reteach");
    const taught = await call("POST", answerUrl(sid, re.stepId), submission(re, correctWork(lessonPack, re)));
    assert.equal(taught.status, 200, JSON.stringify(taught.body));
    assert.equal(taught.body.nextStepId, guided!.stepId, "after the reteach: one more try at the missed item");
    const resumed = await call("GET", `/api/tutor/k-lessons/${sid}/steps`);
    assert.equal(resumed.body.work.resumeStepId, guided!.stepId, "a resumed lesson lands on the same retry");
    const retry = await call("POST", answerUrl(sid, guided!.stepId), submission(guided!, { choiceId: correctChoice(lessonPack, guided!) }));
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.result, "correct");
    assert.equal(retry.body.nextStepId, afterGuided, "after the retry the lesson resumes after the missed item");
    assert.deepEqual(await stepRows(sid, guided!.stepId), [[1, "support", true], [2, "correct", true]]);
    const done = await call("POST", `/api/tutor/k-lessons/${sid}/complete`);
    assert.equal(done.status, 200, JSON.stringify(done.body));
  });

  it("C-B4: an independent miss gets one retry after the reteach (supported); a missed retry moves on with no second reteach or retry", async () => {
    const { sid, seq, re, lessonPack } = await openWithReteach();
    const independent = seq.find((s) => s.phase === "independent_practice" && (s.interaction === "multiple_choice" || s.interaction === "tap"));
    assert.ok(independent, "an independent multiple-choice step");
    const afterIndependent = seq[seq.indexOf(independent!) + 1]?.stepId ?? null;
    await walkTo(sid, seq, independent!, lessonPack);
    const miss = await call("POST", answerUrl(sid, independent!.stepId), submission(independent!, { choiceId: wrongChoice(lessonPack, independent!) }));
    assert.equal(miss.body.result, "incorrect");
    assert.equal(miss.body.nextStepId, re.stepId, "the miss routes to the reteach");
    // A scored reteach is answered wrongly here (a narrated one has no wrong answer): the learner still gets the retry.
    const reWork = re.choices.length > 0 && activityOf(lessonPack, re).choices?.some((c) => !c.correct)
      ? { choiceId: wrongChoice(lessonPack, re) }
      : correctWork(lessonPack, re);
    const taught = await call("POST", answerUrl(sid, re.stepId), submission(re, reWork));
    assert.equal(taught.status, 200, JSON.stringify(taught.body));
    assert.equal(taught.body.nextStepId, independent!.stepId, "back to the missed item whatever the reteach result");
    const retry = await call("POST", answerUrl(sid, independent!.stepId), submission(independent!, { choiceId: wrongChoice(lessonPack, independent!) }));
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.result, "incorrect", "the result vocabulary is unchanged");
    assert.equal(retry.body.nextStepId, afterIndependent, "capped at one extra try");
    const resumed = await call("GET", `/api/tutor/k-lessons/${sid}/steps`);
    assert.equal(resumed.body.work.resumeStepId, afterIndependent);
    assert.deepEqual(
      await stepRows(sid, independent!.stepId),
      [[1, "incorrect", false], [2, "incorrect", true]],
      "the first try is independent; the retry after the reteach is supported",
    );
  });
});

describe("K3 intake delivery and routing (no database)", () => {
  it("the drain routes learning-svc with service auth and fails closed in production without LEARNING_SVC_URL", async () => {
    const prior = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      delete process.env.LEARNING_SVC_URL;
      assert.equal(learningSvcBaseUrl(), null);
      const row = {
        id: "row-1", tenantId: "00000000-0000-4000-8000-000000000001", learnerId: "l", eventType: "tutor.k_summative_review",
        audience: "learning-svc", targetPath: K_SUMMATIVE_REVIEW_INTAKE_PATH, payload: { serverVerdict: "incorrect" },
        idempotencyKey: "k-summative:s:step:1", correlationId: null, causationId: null, attempts: 0, maxAttempts: 8,
      } as never;
      const closed = await deliverTutorOutboxRow(row, { fetchImpl: (async () => { throw new Error("must not be called"); }) as never });
      assert.deepEqual(closed, { ok: false, error: "unroutable_audience:learning-svc", retryable: false });
      process.env.LEARNING_SVC_URL = "https://learning.internal.test/";
      process.env.INTERNAL_SERVICE_TOKEN = "test-internal-service-token";
      assert.equal(learningSvcBaseUrl(), "https://learning.internal.test");
      const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
      const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: String(init?.body ?? "") });
        return new Response(JSON.stringify({ responseId: "r", reviewId: "v", deduped: false }), { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch;
      const delivered = await deliverTutorOutboxRow(row, { fetchImpl });
      assert.deepEqual(delivered, { ok: true });
      assert.equal(calls.length, 1);
      assert.equal(calls[0]!.url, `https://learning.internal.test${K_SUMMATIVE_REVIEW_INTAKE_PATH}`);
      assert.equal(calls[0]!.headers["x-aivo-audience"], "learning-svc");
      assert.equal(calls[0]!.headers["x-tenant-id"], "00000000-0000-4000-8000-000000000001");
      assert.equal(calls[0]!.headers["x-service-token"], "test-internal-service-token", "service auth is attached");
      assert.equal(calls[0]!.headers["x-internal-service"], "tutor-svc");
      assert.equal(calls[0]!.headers["x-idempotency-key"], "k-summative:s:step:1");
      assert.deepEqual(JSON.parse(calls[0]!.body), { serverVerdict: "incorrect" });
      // Dev default when unconfigured outside production.
      process.env.NODE_ENV = "test";
      delete process.env.LEARNING_SVC_URL;
      assert.equal(learningSvcBaseUrl(), "http://localhost:3005");
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in prior)) delete process.env[k];
      Object.assign(process.env, prior);
    }
  });

  it("routing is pure: the last step → null; an unserved reteach is reached once from a practice miss, the missed step gets one more try, then the sequence resumes", () => {
    const kPack = getSeededPack(K_LESSONS_PACK)!;
    const def = getTutorDefinition("nova")!;
    const plan = composeLearningPlan({
      tutorKey: "nova", def, pedagogyPack: getPedagogyPack("nova")!, contentPack: kPack,
      adaptiveState: buildAdaptiveStateV2({ brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } }, functioningLevel: "STANDARD", def, aiPersonalizationConsent: false, now: NOW }),
      tenantId: "00000000-0000-4000-8000-000000000001", learnerId: "00000000-0000-4000-8000-000000000002",
      tutorProfileVersion: "test", objectiveSkillIds: [kPack.activities[0]!.skillId], allowScaffold: true, priorExposedActivityIds: [], now: NOW,
    });
    const projection = projectKSteps(plan, kPack, "STANDARD");
    const last = projection.sequence[projection.sequence.length - 1]!;
    const none = { servedStepIds: new Set<string>(), lastMainStepId: null };
    assert.equal(nextStepAfter(projection, last, "correct", none), null);
    const guided = projection.sequence.find((s) => s.step.phase === "guided_practice")!;
    const reteach = projection.reteachBySkill.get(guided.skillId)!;
    assert.ok(reteach && reteach.step.stepId.startsWith("reteach:"));
    assert.equal(nextStepAfter(projection, guided, "support", none), reteach.step.stepId);
    assert.equal(nextStepAfter(projection, guided, "correct", none), projection.sequence[guided.order! + 1]!.step.stepId);
    const served = { servedStepIds: new Set([reteach.step.stepId]), lastMainStepId: guided.step.stepId };
    assert.equal(nextStepAfter(projection, guided, "incorrect", served), projection.sequence[guided.order! + 1]!.step.stepId, "reteach served once");
    // C-B4: after the reteach, one more try at the step that missed, whatever the reteach result.
    assert.equal(nextStepAfter(projection, reteach, "correct", served), guided.step.stepId, "back to the missed step");
    assert.equal(nextStepAfter(projection, reteach, "incorrect", served), guided.step.stepId, "a reteach miss still returns to the item");
    const oneMiss = { ...served, missesByStepId: new Map([[guided.step.stepId, 1]]) };
    assert.equal(nextStepAfter(projection, reteach, "correct", oneMiss), guided.step.stepId);
    // Capped at one extra try: a missed retry moves on (the reteach is served), and a step already missed twice is not retried again.
    assert.equal(nextStepAfter(projection, guided, "support", oneMiss), projection.sequence[guided.order! + 1]!.step.stepId, "a missed retry moves on");
    const twoMisses = { ...served, missesByStepId: new Map([[guided.step.stepId, 2]]) };
    assert.equal(nextStepAfter(projection, reteach, "correct", twoMisses), projection.sequence[guided.order! + 1]!.step.stepId, "no second retry");
    const independent = projection.sequence.find((s) => s.step.phase === "independent_practice")!;
    assert.equal(nextStepAfter(projection, independent, "incorrect", none), reteach.step.stepId, "an independent miss also routes to an unserved reteach");
    const summative = projection.sequence.find((s) => s.step.phase === "summative")!;
    assert.equal(nextStepAfter(projection, summative, "incorrect", none), projection.sequence[summative.order! + 1]?.step.stepId ?? null, "a summative never routes to reteach");
    assert.equal(nextStepAfter(projection, guided, "skipped", none), projection.sequence[guided.order! + 1]!.step.stepId, "a skip never routes");
    // C3 / C7a: draw and narration never route to reteach even on support/incorrect.
    const fakeDraw = { ...guided, step: { ...guided.step, interaction: "draw" as const }, activity: { ...guided.activity, type: "draw" as const } };
    const fakeNarration = { ...guided, step: { ...guided.step, interaction: "narration" as const }, activity: { ...guided.activity, type: "narration" as const } };
    assert.equal(nextStepAfter(projection, fakeDraw, "support", none), projection.sequence[guided.order! + 1]!.step.stepId);
    assert.equal(nextStepAfter(projection, fakeNarration, "incorrect", none), projection.sequence[guided.order! + 1]!.step.stepId);
  });
});

describe("C2 / C7 / C7a K projection, shuffle, natural bins, and read-aloud rules (no database)", () => {
  it("C2: shuffles choices per (sessionId, stepId), preserves fixedOrder, sorts bins naturally, and scores by id across every K and K12-7 pack", () => {
    const targetPacks = Object.values(SEEDED_PACKS).filter(
      (p) =>
        p.gradeBand === "K" ||
        [
          "coding-1-depth-fall-2026",
          "coding-2-depth-fall-2026",
          "social-studies-1-fall-2026",
          "social-studies-2-fall-2026",
          "ela-1-foundations-fall-2026",
          "ela-2-foundations-fall-2026",
          "writing-1-fall-2026",
          "writing-2-fall-2026",
          "math-1-fall-2026",
          "math-2-fall-2026",
        ].includes(p.id),
    );
    assert.ok(targetPacks.length >= 48, `expected K + all 10 K12-7 packs, found ${targetPacks.length}`);
    let testedMc = 0;
    let testedMatch = 0;
    let sawPositionShift = false;
    for (const pack of targetPacks) {
      for (const a of pack.activities) {
        const seg = { segmentId: "seg-test", phase: "practice", skillId: a.skillId, activityRefs: [a.id] } as any;
        const stepA = projectKStep(seg, a, pack, "STANDARD", 1, [], `seg-test:${a.id}`, "sess-alpha");
        const stepA2 = projectKStep(seg, a, pack, "STANDARD", 1, [], `seg-test:${a.id}`, "sess-alpha");
        assert.deepEqual(stepA.choices, stepA2.choices, `${pack.id}/${a.id}: same session+step shuffle is deterministic`);
        if (a.type === "multiple_choice" || a.type === "tap") {
          const choices = a.choices ?? [];
          const hasCorrect = choices.some((c) => c.correct === true);
          const hasWrong = choices.some((c) => !c.correct);
          if (hasCorrect && hasWrong) {
            testedMc += 1;
            const correctId = choices.find((c) => c.correct === true)!.id;
            const wrongId = choices.find((c) => !c.correct)!.id;
            assert.deepEqual(scoreKAnswer({ step: stepA, activity: a }, { choiceId: correctId }), { ok: true, isCorrect: true });
            assert.deepEqual(scoreKAnswer({ step: stepA, activity: a }, { choiceId: wrongId }), { ok: true, isCorrect: false });
          }
          if (choices.length >= 3) {
            const orders = new Set(
              ["sess-1", "sess-2", "sess-3", "sess-4", "sess-5", "sess-6"].map((sid) =>
                projectKStep(seg, a, pack, "STANDARD", 1, [], `seg-test:${a.id}`, sid).choices.map((c) => c.id).join(","),
              ),
            );
            if (a.fixedOrder) {
              assert.equal(orders.size, 1, `${pack.id}/${a.id}: fixedOrder preserves authored order`);
            } else if (orders.size > 1) {
              sawPositionShift = true;
            }
          }
        }
        if (a.type === "match" || a.type === "drag_drop") {
          const bins = stepA.bins ?? [];
          if (bins.length >= 2 && (a.choices ?? []).every((c) => typeof c.value === "string" && c.value.length > 0)) {
            testedMatch += 1;
            const byLabel = new Map(bins.map((b) => [b.label, b.id]));
            const right = Object.fromEntries(a.choices!.map((c) => [c.id, byLabel.get(c.value!)!]));
            assert.deepEqual(scoreKAnswer({ step: stepA, activity: a }, { placements: right }), { ok: true, isCorrect: true });
            const wrongBin = bins.find((b) => b.id !== right[a.choices![0]!.id])!.id;
            assert.deepEqual(
              scoreKAnswer({ step: stepA, activity: a }, { placements: { ...right, [a.choices![0]!.id]: wrongBin } }),
              { ok: true, isCorrect: false },
            );
          }
        }
      }
    }
    assert.ok(testedMc >= 20, `scored ${testedMc} MC/tap items by id`);
    assert.ok(testedMatch >= 5, `scored ${testedMatch} match/drag_drop items by id`);
    assert.ok(sawPositionShift, "session-seeded shuffle varies choice order across sessions");
    // Explicit fixedOrder check:
    const fixedAct: Activity = {
      id: "fixed-seq",
      skillId: "s",
      phase: "independent_practice",
      type: "multiple_choice",
      prompt: "Order?",
      fixedOrder: true,
      choices: [
        { id: "c1", label: "First", correct: true },
        { id: "c2", label: "Second" },
        { id: "c3", label: "Third" },
      ],
    };
    const fixedStep = projectKStep(
      { segmentId: "seg", phase: "practice", skillId: "s", activityRefs: ["fixed-seq"] } as any,
      fixedAct,
      { assets: [], levelAdaptations: {}, skillGraphRefs: [] },
      "STANDARD",
      1,
      [],
      "seg:fixed-seq",
      "any-session",
    );
    assert.deepEqual(fixedStep.choices.map((c) => c.id), ["c1", "c2", "c3"]);
  });

  it("C7: phoneme regex matches slash tokens without false positives on fractions/pairs, and read-aloud hold narrows to scored print/decoding targets", () => {
    for (const yes of ["Say /s/ /u/ /n/.", "Which starts with /sh/?", "Sound out -/a/", "Listen: (/oo/)"]) {
      assert.equal(containsPhonemeNotation(yes), true, yes);
    }
    for (const no of ["Half is 2/4", "Measure 5/8 inch", "Choose bear/pear", "Words like in / on / under"]) {
      assert.equal(containsPhonemeNotation(no), false, no);
    }
    assert.equal(isPrintTargetLabel("dog"), true);
    assert.equal(isPrintTargetLabel("h-a-t card"), true);
    assert.equal(isPrintTargetLabel("Letter card D"), true);
    assert.equal(isPrintTargetLabel("A fish"), false);

    const elaK = getSeededPack("ela-k-fall-2026")!;
    assert.ok(elaK);
    assert.equal(
      readAloudSuppressedFor({ tags: ["construct:decoding"], skillId: "ccss-ela.K.RF.3a", phase: "instruction", type: "narration" }, elaK),
      false,
      "instruction narration never holds read-aloud",
    );
    assert.equal(
      readAloudSuppressedFor({ tags: ["construct:decoding"], skillId: "ccss-ela.K.RF.3a", phase: "reteach", type: "multiple_choice" }, elaK),
      false,
      "reteach never holds read-aloud",
    );
    assert.equal(
      readAloudSuppressedFor({ tags: ["construct:decoding"], skillId: "ccss-ela.K.RF.3a", phase: "independent_practice", type: "multiple_choice" }, elaK),
      true,
      "scored construct:decoding holds read-aloud",
    );
    const rf3a = elaK.activities.find((a) => a.id.includes("rf-3a") && a.phase === "independent_practice" && (a.choices?.length ?? 0) >= 2);
    if (rf3a) {
      const s = projectKStep({ segmentId: "seg", phase: "practice", skillId: rf3a.skillId, activityRefs: [rf3a.id] } as any, rf3a, elaK, "STANDARD", 1);
      assert.notEqual(s.readAloudSuppressed, true, "rf-3a picture/sound prompt itself is not suppressed");
    }
    const rf3cMatch = elaK.activities.find((a) => a.id === "ela-k-rf-3c-match");
    if (rf3cMatch) {
      const s = projectKStep({ segmentId: "seg", phase: "practice", skillId: rf3cMatch.skillId, activityRefs: [rf3cMatch.id] } as any, rf3cMatch, elaK, "STANDARD", 1);
      assert.ok(s.choices.some((c) => c.readAloudSuppressed === true), "printed sight-word cards hold read-aloud");
      assert.ok((s.bins ?? []).every((b) => b.readAloudSuppressed !== true), "spoken-word bins allow read-aloud");
    }
  });
});

describe("G-K1 & C3 & C7a server enforcement (real Postgres)", { skip: SKIP }, () => {
  it("G-K1: resolves teacher assignmentId server-side for a LEARNER caller and refuses non-cohort / withdrawn / version-conflict / unmapped without creating a session", async () => {
    const pack = getSeededPack("math-k-fall-2026")!;
    const skills = [...new Set(pack.activities.filter((a) => a.skillId && a.phase === "summative").map((a) => a.skillId))];
    assert.ok(skills.length >= 2, `need >= 2 skills in math-k-fall-2026, got ${skills.length}`);
    const targetSkill = skills[1]!;

    const [activeAssign] = await h.db
      .insert(h.t.teacherLessonAssignments)
      .values({
        tenantId: h.tenantId,
        teacherId: h.parentId,
        title: "K Teacher Target",
        subject: "math",
        status: "active",
        learnerIds: [h.kLearnerId],
        version: 2,
        objectiveSnapshot: { skillIds: [targetSkill] },
      } as any)
      .returning();
    const [withdrawnAssign] = await h.db
      .insert(h.t.teacherLessonAssignments)
      .values({
        tenantId: h.tenantId,
        teacherId: h.parentId,
        title: "Withdrawn",
        subject: "math",
        status: "withdrawn",
        learnerIds: [h.kLearnerId],
        version: 1,
        objectiveSnapshot: { skillIds: [targetSkill] },
      } as any)
      .returning();
    const [unmappedAssign] = await h.db
      .insert(h.t.teacherLessonAssignments)
      .values({
        tenantId: h.tenantId,
        teacherId: h.parentId,
        title: "Unmapped",
        subject: "math",
        status: "active",
        learnerIds: [h.kLearnerId],
        version: 1,
        objectiveSnapshot: { skillIds: ["nonexistent.k.skill"] },
      } as any)
      .returning();

    try {
      asKLearner();
      const eligOk = await call(
        "GET",
        `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova&assignmentId=${activeAssign.id}&assignmentVersion=2`,
      );
      assert.equal(eligOk.status, 200);
      assert.equal(eligOk.body.eligible, true);

      const openOk = await call("POST", "/api/tutor/k-lessons/open", {
        learnerId: h.kLearnerId,
        tutorKey: "nova",
        assignmentId: activeAssign.id,
        assignmentVersion: 2,
        objectiveSkillIds: [skills[0]!], // ignored for non-service caller; server reads assignment snapshot
      });
      assert.equal(openOk.status, 200, JSON.stringify(openOk.body));
      assert.equal(openOk.body.skill.skillId, targetSkill);
      const audits = await h.db
        .select()
        .from(h.t.auditEvents)
        .where(eq(h.t.auditEvents.resourceId, openOk.body.sessionId));
      const openAudit = audits.find((a: any) => a.eventType === "TUTOR_K_LESSON_OPENED");
      assert.equal(openAudit?.details?.objectiveSource, "teacher_assigned");
      assert.equal(openAudit?.details?.assignmentId, activeAssign.id);
      assert.equal(openAudit?.details?.assignmentVersion, 2);

      // Refusals create zero sessions.
      const beforeSessions = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
      for (const [label, body, expectedStatus, expectedCode] of [
        ["version_conflict", { learnerId: h.kLearnerId, tutorKey: "nova", assignmentId: activeAssign.id, assignmentVersion: 1 }, 409, "assignment_changed"],
        ["withdrawn", { learnerId: h.kLearnerId, tutorKey: "nova", assignmentId: withdrawnAssign.id }, 409, "assignment_withdrawn"],
        ["unmapped", { learnerId: h.kLearnerId, tutorKey: "nova", assignmentId: unmappedAssign.id }, 409, "objective_unmapped"],
        ["not_found", { learnerId: h.kLearnerId, tutorKey: "nova", assignmentId: "00000000-0000-4000-8000-000000000099" }, 404, "assignment_not_found"],
      ] as const) {
        const res = await call("POST", "/api/tutor/k-lessons/open", body as any);
        assert.equal(res.status, expectedStatus, `${label}: ${JSON.stringify(res.body)}`);
        assert.equal(res.body.code, expectedCode, label);
      }
      // Not in cohort (another learner).
      await h.db
        .update(h.t.teacherLessonAssignments)
        .set({ learnerIds: ["00000000-0000-4000-8000-000000000088"] })
        .where(eq(h.t.teacherLessonAssignments.id, activeAssign.id));
      const notCohortElig = await call(
        "GET",
        `/api/tutor/k-lessons/eligibility?learnerId=${h.kLearnerId}&tutorKey=nova&assignmentId=${activeAssign.id}`,
      );
      assert.equal(notCohortElig.body.eligible, false);
      assert.equal(notCohortElig.body.assignmentGate, "not_in_cohort");
      const notCohortOpen = await call("POST", "/api/tutor/k-lessons/open", {
        learnerId: h.kLearnerId,
        tutorKey: "nova",
        assignmentId: activeAssign.id,
      });
      assert.equal(notCohortOpen.status, 404);
      assert.equal(notCohortOpen.body.code, "not_in_cohort");

      const afterSessions = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, h.kLearnerId));
      assert.equal(afterSessions.length, beforeSessions.length, "refused assignment opens create zero sessions");
    } finally {
      await h.db.delete(h.t.teacherLessonAssignments).where(eq(h.t.teacherLessonAssignments.id, activeAssign.id));
      await h.db.delete(h.t.teacherLessonAssignments).where(eq(h.t.teacherLessonAssignments.id, withdrawnAssign.id));
      await h.db.delete(h.t.teacherLessonAssignments).where(eq(h.t.teacherLessonAssignments.id, unmappedAssign.id));
    }
  });

  it("C3 & C7a: draw and narration answers record zero mastery evidence, zero receipt claims, zero progress attempts, and zero reteach", async () => {
    // Open a K lesson on the real pack, then record one narration + one synthetic draw row in that session before completion
    // and prove neither emits outcomes, receipt claims, mastery evidence, or progress feed attempts.
    asKLearner();
    const opened = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.kLearnerId, tutorKey: "nova" });
    assert.equal(opened.status, 200, JSON.stringify(opened.body));
    const sid = opened.body.sessionId as string;
    const seq = opened.body.steps as Step[];
    const narr = seq.find((s) => s.interaction === "narration");
    assert.ok(narr, "pack lesson carries a narration step");
    const narrAns = await call("POST", answerUrl(sid, narr!.stepId), submission(narr!, {}));
    assert.equal(narrAns.status, 200);
    assert.equal(narrAns.body.result, "correct");

    // Insert a persisted draw attempt for this session/step to verify observationsOf / outcomesOf / progress ignore interaction='draw'.
    const drawTarget = seq.find((s) => s.interaction !== "narration")!;
    await h.db.insert(h.t.tutorKStepAnswers).values({
      tenantId: h.tenantId,
      learnerId: h.kLearnerId,
      sessionId: sid,
      planId: opened.body.planId,
      planVersion: opened.body.planVersion,
      stepId: `${drawTarget.stepId}:draw-check`,
      activityId: drawTarget.taskId,
      contentPackId: "math-k-fall-2026",
      contentPackVersion: "1.0.0",
      skillId: opened.body.skill.skillId,
      phase: "independent_practice",
      interaction: "draw",
      attemptNo: 1,
      result: "support",
      supported: false,
      response: {},
      responseDigest: "0".repeat(64),
    } as any);

    const complete = await call("POST", `/api/tutor/k-lessons/${sid}/complete`);
    assert.equal(complete.status, 200, JSON.stringify(complete.body));
    assert.deepEqual(complete.body.outcomes, [], "narration and draw produce zero scored completion outcomes");
    const [rec] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sid));
    assert.equal(rec.document.masteryEvidence.length, 0, "no mastery evidence emitted from narration or draw");
    const claims = await h.db
      .select()
      .from(h.t.tutorOutcomeReceiptClaims)
      .where(eq(h.t.tutorOutcomeReceiptClaims.outcomeRecordId, rec.id));
    assert.equal(claims.length, 0, "no receipt claims emitted from narration or draw");

    const { loadCompletedKSkills } = await import("../src/routes/kLessons.js");
    const completedSkills = await loadCompletedKSkills(h.db, {
      tenantId: h.tenantId,
      learnerId: h.kLearnerId,
      tutorSku: "AGENT_NOVA",
    });
    assert.equal(completedSkills.has(opened.body.skill.skillId), false, "narration/draw-only session does not mark skill completed");
  });
});
