/**
 * C13 — kindergarten responses with truthful evidence status, against REAL
 * Postgres through the mounted routes. Synthetic learners only. Skipped
 * without DATABASE_URL.
 *
 * The audit finding: the K clients unlock submission on a single stroke but
 * serialize only a choice, placements or a touch trace, so a drawing was
 * never transmitted; and a voice-only step could only be skipped. The
 * extended `k-lesson/1` body carries learner-work/v1 artifact references, a
 * response mode, an adult observation, a deferral or an access failure.
 *
 *   - the original body still works and stores exactly what it stored;
 *   - an unsupported modality, raw media, an absent artifact and another
 *     learner's artifact are refused and record nothing;
 *   - a stale task version is 409 SURFACE_TASK_CHANGED;
 *   - one attempt key is one record: a retry replays, a concurrent duplicate
 *     writes one row, a reused key with other work is refused;
 *   - a draft (an unconfirmed capture included) is restored on resume and is
 *     never handed in as a response; it can be withdrawn; an artifact its
 *     store withdrew is refused;
 *   - a deferral, an access failure and an adult observation are durable,
 *     tagged and unscored;
 *   - a summative answer is `submitted` with `adult_review_pending`;
 *   - receipts read back unchanged after a restart, completion happens
 *     exactly once, and none of the unscored records reaches the outcome
 *     record, the receipt claims, the progress feed or a mastery table.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import type { Activity, ContentPack } from "@aivo/content-pack";
import { kEvidenceKind, kStepWorkReceiptSchema, type KStepWorkReceipt } from "@aivo/lesson-shell/client";
import type { KSpeechAttempt } from "../src/lib/k-learner-work.js";
import { tutorRouteLog } from "../src/lib/route-log.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const DRAW_SKILL = "ccss-writing.K.W.1";

type Step = {
  stepId: string; taskId: string; taskVersion: number; phase: string; interaction: string;
  choices: Array<{ id: string; label: string }>; bins?: Array<{ id: string; label: string }>;
};
interface Lesson {
  sessionId: string;
  planId: string;
  planVersion: number;
  skillId: string;
  steps: Step[];
  pack: ContentPack;
  work: any;
}
interface Harness {
  app: FastifyInstance;
  db: any;
  t: any;
  tenantId: string;
  learnerId: string;
  childUserId: string;
  otherLearnerId: string;
  otherChildUserId: string;
  parentId: string;
  assignmentId: string;
  auth: Record<string, unknown>;
  teardown: () => Promise<void>;
}

let h: Harness;
/** Recorded speech attempts the stubbed speech-eval lookup answers with. */
const speechAttempts = new Map<string, KSpeechAttempt>();
let speechDown = false;
/** Everything the route logger was handed while a test captured it. */
const logged: unknown[][] = [];

async function mount(db: any, harness: { auth: Record<string, unknown> }): Promise<FastifyInstance> {
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = harness.auth;
  });
  registerKLessonRoutes(app, db, {
    async fetchBrainContext() {
      return { state: "usable", context: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    lessonShellGate: async () => ({ kind: "clear", source: "baseline_completed" }),
    speechEvalClient: {
      async getAttempt({ attemptId }) {
        if (speechDown) return { ok: false, code: "speech_eval_unavailable" };
        const attempt = speechAttempts.get(attemptId);
        return attempt ? { ok: true, attempt } : { ok: false, code: "attempt_not_found" };
      },
    },
  });
  await app.ready();
  return app;
}

async function bootstrap(): Promise<Harness> {
  const t = await import("@aivo/db");
  const { db, teardown } = await t.provisionTestDatabase();
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `c13-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "C13 Parent", role: "PARENT", email: `c13-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "C13 Kinder", role: "LEARNER", email: `c13-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "C13 Kinder", gradeLevel: "K" } as any).returning();
  const [otherChild] = await db.insert(t.users).values({ tenantId: tenant.id, name: "C13 Sibling", role: "LEARNER", email: `c13-s-${stamp}@test.local` } as any).returning();
  const [otherLearner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: otherChild.id, parentId: parent.id, name: "C13 Sibling", gradeLevel: "K" } as any).returning();
  // A teacher assignment whose objective is the K writing skill: its lesson
  // serves two draw steps and a voice-only step (the audit's two cases).
  const [assignment] = await db
    .insert(t.teacherLessonAssignments)
    .values({
      tenantId: tenant.id, teacherId: parent.id, title: "C13 draw and say", subject: "writing", status: "active",
      learnerIds: [learner.id], version: 1, objectiveSnapshot: { skillIds: [DRAW_SKILL] },
    } as any)
    .returning();
  const harness: Harness = {
    app: undefined as never, db, t, tenantId: tenant.id, learnerId: learner.id, childUserId: child.id,
    otherLearnerId: otherLearner.id, otherChildUserId: otherChild.id, parentId: parent.id, assignmentId: assignment.id, auth: {}, teardown,
  };
  harness.app = await mount(db, harness);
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

const asLearner = () => {
  h.auth = { sub: h.childUserId, role: "LEARNER", tenantId: h.tenantId };
};
const asOtherLearner = () => {
  h.auth = { sub: h.otherChildUserId, role: "LEARNER", tenantId: h.tenantId };
};
const asParent = () => {
  h.auth = { sub: h.parentId, role: "PARENT", tenantId: h.tenantId };
};
const asService = () => {
  h.auth = { sub: "service", role: "service", tenantId: h.tenantId, serviceName: "learning-svc" };
};

async function call(method: "GET" | "POST" | "PUT", url: string, payload?: Record<string, unknown>) {
  const res = await h.app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any };
}

/** A new process over the same database: nothing survives but the rows. */
async function restart(): Promise<void> {
  await h.app.close();
  h.app = await mount(h.db, h);
}

const stepUrl = (sessionId: string, stepId: string, tail: string) => `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(stepId)}/${tail}`;
const answer = (l: Lesson, s: Step, body: Record<string, unknown>) => call("POST", stepUrl(l.sessionId, s.stepId, "answer"), body);
const saveDraft = (l: Lesson, s: Step, body: Record<string, unknown>) => call("PUT", stepUrl(l.sessionId, s.stepId, "draft"), body);
const base = (s: Step) => ({ taskId: s.taskId, taskVersion: s.taskVersion });
const key = () => `k-${randomUUID()}`;
const confirmed = { status: "confirmed", text: null };

async function packOf(tutorKey: string, sessionId: string): Promise<ContentPack> {
  const [planRow] = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
  const { resolvePinnedContentPackWithCms } = await import("../src/routes/learningPlan.js");
  return (await resolvePinnedContentPackWithCms(h.db, tutorKey, planRow.document.provenance.contentPackRefs[0]))!;
}

/** The K writing lesson: draw steps (independent practice, summative) and a voice-only transfer step. */
async function openDrawLesson(): Promise<Lesson> {
  asLearner();
  const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.learnerId, tutorKey: "sage", assignmentId: h.assignmentId, assignmentVersion: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.skill.skillId, DRAW_SKILL);
  return { sessionId: r.body.sessionId, planId: r.body.planId, planVersion: r.body.planVersion, skillId: r.body.skill.skillId, steps: r.body.steps, pack: await packOf("sage", r.body.sessionId), work: r.body.work };
}

/** A K math lesson of scored steps only (the path the original body already served). */
async function openMathLesson(): Promise<Lesson> {
  asLearner();
  const r = await call("POST", "/api/tutor/k-lessons/open", { learnerId: h.learnerId, tutorKey: "nova" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { sessionId: r.body.sessionId, planId: r.body.planId, planVersion: r.body.planVersion, skillId: r.body.skill.skillId, steps: r.body.steps, pack: await packOf("nova", r.body.sessionId), work: r.body.work };
}

const stepOf = (l: Lesson, interaction: string, phase?: string): Step => {
  const found = l.steps.find((s) => s.interaction === interaction && (!phase || s.phase === phase) && !s.stepId.startsWith("reteach:"));
  assert.ok(found, `the lesson serves a ${phase ?? ""} ${interaction} step`);
  return found!;
};
/** The step the plan serves after `s` (routed-only reteach steps are not in the sequence); null after the last. */
const nextInPlan = (l: Lesson, s: Step): string | null => {
  const sequence = l.steps.filter((x) => !x.stepId.startsWith("reteach:"));
  return sequence[sequence.indexOf(s) + 1]?.stepId ?? null;
};
/** Receipts by attempt key, for comparing a read with what the answer route returned. */
const byAttemptKey = (receipts: any[]) => Object.fromEntries(receipts.map((r) => [r.work.attemptKey, r]));
const activityOf = (l: Lesson, s: Step): Activity => l.pack.activities.find((a) => a.id === s.taskId)!;
const correctChoice = (l: Lesson, s: Step) => activityOf(l, s).choices!.find((c) => c.correct)!.id;
const wrongChoice = (l: Lesson, s: Step) => activityOf(l, s).choices!.find((c) => !c.correct)!.id;

const rowsOf = (sessionId: string, stepId?: string) =>
  h.db
    .select()
    .from(h.t.tutorKStepAnswers)
    .where(stepId ? and(eq(h.t.tutorKStepAnswers.sessionId, sessionId), eq(h.t.tutorKStepAnswers.stepId, stepId)) : eq(h.t.tutorKStepAnswers.sessionId, sessionId)) as Promise<any[]>;

/** A scratch-pad session with one submitted artifact revision, owned by `learnerId`. */
async function seedInk(owner: { tenantId: string; learnerId: string }, opts: { lessonSessionId?: string } = {}) {
  const padId = `pad-${randomUUID()}`;
  const artifactId = `art-${randomUUID()}`;
  await h.db.insert(h.t.scratchPadSessions).values({ id: padId, tenantId: owner.tenantId, learnerId: owner.learnerId, mode: "free_draw", template: "blank" } as any);
  await h.db.insert(h.t.scratchPadArtifacts).values({ id: artifactId, sessionId: padId, tenantId: owner.tenantId, artifactRevision: 1, storageKey: `private/${artifactId}.json`, strokeCount: 7 } as any);
  if (opts.lessonSessionId) {
    await h.db.insert(h.t.scratchPadActivityLinks).values({ id: `link-${randomUUID()}`, sessionId: padId, tenantId: owner.tenantId, lessonSessionId: opts.lessonSessionId } as any);
  }
  return { kind: "ink" as const, scratchPadSessionId: padId, artifactId, artifactRevision: 1 };
}

/** A recorded speech attempt the lookup stub answers with. */
function seedVoice(binding: { learnerId: string; sessionId: string; stepId: string }) {
  const attemptId = randomUUID();
  const digest = createDigest();
  speechAttempts.set(attemptId, { attemptId, binding, receipt: { digest } });
  return { kind: "voice" as const, attemptId, digest };
}
const createDigest = () => randomUUID().replace(/-/g, "").padEnd(64, "a").slice(0, 64);

/** An uploaded page in the homework artifact store, owned by `learnerId`. */
async function seedPhoto(learnerId: string) {
  const [row] = await h.db
    .insert(h.t.homeworkArtifacts)
    .values({ learnerId, mimeType: "image/png", sha256: "sha256:synthetic", byteSize: 4, contentBase64: "c3ludGhldGlj" } as any)
    .returning({ id: h.t.homeworkArtifacts.id });
  return { kind: "photo" as const, artifactId: row.id as string };
}

const mine = () => ({ tenantId: h.tenantId, learnerId: h.learnerId });

function receiptOf(body: any): KStepWorkReceipt {
  return kStepWorkReceiptSchema.parse(body.receipt);
}
function assertStatus(receipt: KStepWorkReceipt, status: string, reasonCode: string | null, counts: boolean) {
  assert.deepEqual(
    { status: receipt.work.status, reasonCode: receipt.work.reasonCode, countsTowardMastery: receipt.work.countsTowardMastery },
    { status, reasonCode, countsTowardMastery: counts },
  );
}

describe("C13 kindergarten learner work (real Postgres)", { skip: SKIP }, () => {
  it("old body shape: the original answer and skip still work, store what they stored, and now read back with a receipt", async () => {
    const l = await openMathLesson();
    assert.equal(l.work.contractVersion, "learner-work/v1");
    assert.equal(l.work.resumeStepId, l.steps[0]!.stepId);
    assert.deepEqual(l.work.drafts, {});
    assert.deepEqual(l.work.receipts, {});
    const guided = stepOf(l, l.steps.find((s) => s.phase === "guided_practice")!.interaction, "guided_practice");
    const independent = l.steps.find((s) => s.phase === "independent_practice" && (s.interaction === "multiple_choice" || s.interaction === "tap"))!;
    const formative = l.steps.find((s) => s.phase === "formative_check")!;
    assert.ok(guided.choices.length > 0 && independent && formative);

    // The skip route answers exactly what it answered.
    const skipped = await call("POST", stepUrl(l.sessionId, formative.stepId, "skip"));
    assert.equal(skipped.status, 200);
    assert.deepEqual(Object.keys(skipped.body), ["nextStepId"]);

    // submissionFor()'s body: a guided correct answer is supported, never independent.
    const g = await answer(l, guided, { stepId: guided.stepId, ...base(guided), choiceId: correctChoice(l, guided) });
    assert.equal(g.status, 200, JSON.stringify(g.body));
    assert.equal(g.body.result, "correct");
    assert.equal(typeof g.body.nextStepId, "string");
    const gr = receiptOf(g.body);
    assertStatus(gr, "supported", "guided_practice", false);
    assert.equal(gr.responseMode, null, "a record made with the original body names no mode");
    assert.equal(kEvidenceKind(gr), "supported");

    // An unsupported, first-try correct answer on independent practice is the only independent evidence.
    const i = await answer(l, independent, { ...base(independent), choiceId: correctChoice(l, independent), touchTrace: [{ targetId: "c-1", at: 12 }] });
    assert.equal(i.status, 200, JSON.stringify(i.body));
    const [row] = await rowsOf(l.sessionId, independent.stepId);
    const ir = receiptOf(i.body);
    if (row.supported) assertStatus(ir, "supported", "reteach_served", false);
    else {
      assertStatus(ir, "independent", null, true);
      assert.equal(kEvidenceKind(ir), "independent");
    }
    assert.equal(ir.work.attemptKey, `k_step:${row.id}`);
    assert.equal(ir.attemptNo, 1);
    assert.deepEqual(ir.work.binding, { itemKey: independent.taskId, itemVersion: l.planVersion, planVersion: l.planVersion });
    // The stored row is the original shape: no work block was added to it.
    assert.deepEqual(Object.keys(row.response).sort(), ["choiceId", "touchTrace"]);
    assert.equal(row.result, "correct");

    // Resume: the saved session reads back with its receipts and the step to continue at.
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.equal(resumed.status, 200);
    assert.deepEqual(resumed.body.steps, l.steps);
    assert.equal(resumed.body.work.resumeStepId, i.body.nextStepId);
    assert.equal(resumed.body.work.receipts[formative.stepId].work.status, "skipped");
    assert.deepEqual(resumed.body.work.receipts[independent.stepId], i.body.receipt);
    assert.deepEqual(resumed.body.work.receipts[guided.stepId], g.body.receipt);

    // A miss, then a correct retry on the same step (a second lesson, so nothing was served before it):
    // supported (revised after feedback), never independent.
    const m = await openMathLesson();
    const again = m.steps.find((s) => s.stepId === independent.stepId)!;
    const miss = await answer(m, again, { ...base(again), choiceId: wrongChoice(m, again) });
    assert.equal(miss.status, 200, JSON.stringify(miss.body));
    assert.equal(miss.body.result, "incorrect");
    assertStatus(receiptOf(miss.body), "submitted", null, false);
    const fix = await answer(m, again, { ...base(again), choiceId: correctChoice(m, again) });
    assert.equal(fix.body.result, "correct");
    const fr = receiptOf(fix.body);
    assert.equal(fr.work.status, "supported");
    assert.notEqual(kEvidenceKind(fr), "independent");
    assert.equal(fr.attemptNo, 2);
    assert.equal(fr.work.revisedFrom?.attemptKey, receiptOf(miss.body).work.attemptKey);
    const readBack = await call("GET", `/api/tutor/k-lessons/${m.sessionId}/steps`);
    assert.deepEqual(readBack.body.work.receipts[again.stepId], fix.body.receipt, "a step reads back with its latest attempt's receipt");
  });

  it("old body shape on the steps the audit named: a voice step is still refused, a drawing still transmits nothing and says so", async () => {
    const l = await openDrawLesson();
    const voice = stepOf(l, "voice");
    const draw = stepOf(l, "draw", "independent_practice");
    assert.equal(voice.choices.length, 0, "the voice step is voice-only");
    const v = await answer(l, voice, { ...base(voice), choiceId: "anything" });
    assert.equal(v.status, 422);
    assert.equal(v.body.error, "interaction_unsupported");
    const d = await answer(l, draw, { ...base(draw), choiceId: null });
    assert.equal(d.status, 200, JSON.stringify(d.body));
    assert.equal(d.body.result, "support");
    const dr = receiptOf(d.body);
    assertStatus(dr, "unassessed", "not_scored", false);
    assert.equal(dr.artifact, null, "the original body carried no drawing");
    assert.equal(dr.review, "none", "nothing was kept, so there is nothing to review");
    assert.equal(kEvidenceKind(dr), "none");
    assert.deepEqual(l.work.responseModes.draw, ["ink", "photo", "symbol", "observation", "defer", "capture_denied"]);
    assert.deepEqual(l.work.responseModes.voice, ["voice", "symbol", "observation", "defer", "capture_denied"]);
  });

  it("unsupported modality and raw media are refused and record nothing", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const voice = stepOf(l, "voice");
    const choice = stepOf(l, "multiple_choice");
    const narration = stepOf(l, "narration");
    const ink = await seedInk(mine());
    const speech = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: draw.stepId });

    const cases: Array<[string, Step, Record<string, unknown>, number, string]> = [
      ["a recording on a draw step", draw, { responseMode: "voice", artifactRef: speech, interpretation: confirmed }, 422, "work_modality_unsupported"],
      ["a drawing on a voice step", voice, { responseMode: "ink", artifactRef: ink, interpretation: confirmed }, 422, "work_modality_unsupported"],
      ["a drawing on a choice step", choice, { responseMode: "ink", artifactRef: ink, interpretation: confirmed }, 422, "work_modality_unsupported"],
      ["an observation on a choice step", choice, { responseMode: "observation", observation: { level: "prompted" } }, 422, "work_modality_unsupported"],
      ["a denied microphone on a draw step", draw, { responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "permission_denied" } }, 422, "work_modality_unsupported"],
      ["a deferral of a narration", narration, { responseMode: "defer" }, 422, "work_modality_unsupported"],
      ["raw strokes beside the reference", draw, { responseMode: "ink", artifactRef: ink, interpretation: confirmed, strokes: [[0, 0], [4, 9]] }, 400, "invalid_work"],
      ["an SVG inside the reference", draw, { responseMode: "ink", artifactRef: { ...ink, svg: "<svg/>" }, interpretation: confirmed }, 400, "invalid_work"],
      ["inline audio", voice, { responseMode: "voice", audioBase64: "AAAA" }, 400, "invalid_work"],
      ["free text in the interpretation", draw, { responseMode: "ink", artifactRef: ink, interpretation: { status: "confirmed", text: "a cat" } }, 400, "invalid_work"],
      ["a reference of another kind than the mode", draw, { responseMode: "ink", artifactRef: speech, interpretation: confirmed }, 400, "invalid_work"],
      ["a mode that is not in the vocabulary", draw, { responseMode: "telepathy" }, 400, "invalid_work"],
      ["a choice id on a deferral", voice, { responseMode: "defer", choiceId: "c-1" }, 400, "invalid_work"],
      ["a reference without a mode", draw, { artifactRef: ink }, 400, "invalid_work"],
    ];
    for (const [label, step, fields, status, error] of cases) {
      const r = await answer(l, step, { ...base(step), attemptKey: key(), ...fields });
      assert.equal(r.status, status, `${label}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.error, error, label);
    }
    const unsupported = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "voice", artifactRef: speech, interpretation: confirmed });
    assert.deepEqual(unsupported.body.supportedModes, ["ink", "photo", "symbol", "observation", "defer", "capture_denied"]);
    // An extended body needs its attempt key.
    const keyless = await answer(l, voice, { ...base(voice), responseMode: "defer" });
    assert.equal(keyless.status, 400);
    assert.equal(keyless.body.error, "invalid_work");
    assert.equal((await rowsOf(l.sessionId)).length, 0, "no refusal recorded anything");
  });

  it("absent artifact: a reference to nothing is refused, an unverifiable one is retryable, and neither records anything", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const voice = stepOf(l, "voice");
    const missingInk = { kind: "ink", scratchPadSessionId: `pad-${randomUUID()}`, artifactId: `art-${randomUUID()}`, artifactRevision: 1 };
    const a = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: missingInk, interpretation: confirmed });
    assert.equal(a.status, 403, JSON.stringify(a.body));
    assert.deepEqual(a.body, { error: "work_artifact_not_authorized", retryable: false });
    // A real pad, an artifact that is not in it; and a revision that was never made.
    const ink = await seedInk(mine());
    const wrongArtifact = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: { ...ink, artifactId: `art-${randomUUID()}` }, interpretation: confirmed });
    assert.equal(wrongArtifact.status, 403);
    const wrongRevision = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: { ...ink, artifactRevision: 2 }, interpretation: confirmed });
    assert.equal(wrongRevision.status, 409);
    assert.equal(wrongRevision.body.error, "work_artifact_revision_mismatch");
    const missingVoice = { kind: "voice", attemptId: randomUUID(), digest: createDigest() };
    const v = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: missingVoice, interpretation: confirmed });
    assert.equal(v.status, 403);
    assert.deepEqual(v.body, a.body, "one answer for every artifact that is not this learner's to hand in");
    const missingPhoto = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "photo", artifactRef: { kind: "photo", artifactId: randomUUID() }, interpretation: confirmed });
    assert.equal(missingPhoto.status, 403);
    // A draft is held to the same rule.
    const draft = await saveDraft(l, draw, { ...base(draw), baseRevision: 0, responseMode: "ink", artifactRef: missingInk });
    assert.equal(draft.status, 403);

    // Not verified is not authorized: speech-eval down is a retryable 503, and the same key then succeeds.
    const speech = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: voice.stepId });
    const body = { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: speech, interpretation: confirmed };
    speechDown = true;
    const down = await answer(l, voice, body);
    speechDown = false;
    assert.equal(down.status, 503);
    assert.deepEqual(down.body, { error: "work_artifact_verification_unavailable", retryable: true });
    assert.equal((await rowsOf(l.sessionId)).length, 0, "nothing was recorded by any refusal");
    const retried = await answer(l, voice, body);
    assert.equal(retried.status, 200, JSON.stringify(retried.body));
    assert.equal(retried.body.replayed, false);
    assert.equal((await rowsOf(l.sessionId)).length, 1);
  });

  it("unauthorized and cross-learner references are refused without saying whose they are", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const voice = stepOf(l, "voice");
    const ink = (ref: unknown) => answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: ref, interpretation: confirmed });
    const say = (ref: unknown) => answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: ref, interpretation: confirmed });
    const notAuthorized = { error: "work_artifact_not_authorized", retryable: false };

    // The sibling's drawing, a drawing in another tenant, the sibling's photo, the sibling's recording.
    const siblingInk = await ink(await seedInk({ tenantId: h.tenantId, learnerId: h.otherLearnerId }));
    assert.equal(siblingInk.status, 403);
    assert.deepEqual(siblingInk.body, notAuthorized);
    const [otherTenant] = await h.db.insert(h.t.tenants).values({ name: `c13-other-${randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
    const foreignInk = await ink(await seedInk({ tenantId: otherTenant.id, learnerId: h.learnerId }));
    assert.deepEqual([foreignInk.status, foreignInk.body], [403, notAuthorized]);
    const siblingPhoto = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "photo", artifactRef: await seedPhoto(h.otherLearnerId), interpretation: confirmed });
    assert.deepEqual([siblingPhoto.status, siblingPhoto.body], [403, notAuthorized]);
    const siblingVoice = await say(seedVoice({ learnerId: h.otherLearnerId, sessionId: l.sessionId, stepId: voice.stepId }));
    assert.deepEqual([siblingVoice.status, siblingVoice.body], [403, notAuthorized]);

    // This learner's own artifact, bound to another session or step, or with another digest.
    const otherSession = await ink(await seedInk(mine(), { lessonSessionId: randomUUID() }));
    assert.deepEqual([otherSession.status, otherSession.body.error], [409, "work_artifact_session_mismatch"]);
    const voiceOtherSession = await say(seedVoice({ learnerId: h.learnerId, sessionId: randomUUID(), stepId: voice.stepId }));
    assert.deepEqual([voiceOtherSession.status, voiceOtherSession.body.error], [409, "work_artifact_session_mismatch"]);
    const voiceOtherStep = await say(seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: draw.stepId }));
    assert.deepEqual([voiceOtherStep.status, voiceOtherStep.body.error], [409, "work_artifact_step_mismatch"]);
    const good = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: voice.stepId });
    const forgedDigest = await say({ ...good, digest: createDigest() });
    assert.deepEqual([forgedDigest.status, forgedDigest.body.error], [409, "work_artifact_digest_mismatch"]);

    // Another learner's token cannot write to, save a draft on, or read this session at all.
    asOtherLearner();
    const mineInk = await seedInk({ tenantId: h.tenantId, learnerId: h.otherLearnerId });
    assert.equal((await ink(mineInk)).status, 403);
    assert.equal((await saveDraft(l, draw, { ...base(draw), baseRevision: 0, responseMode: "ink", artifactRef: mineInk })).status, 403);
    assert.equal((await call("POST", stepUrl(l.sessionId, draw.stepId, "draft/withdraw"), { ...base(draw), baseRevision: 0 })).status, 403);
    assert.equal((await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`)).status, 403);
    asLearner();
    assert.equal((await rowsOf(l.sessionId)).length, 0);
    const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, l.sessionId));
    assert.equal(session.agentState.kWork, undefined, "no draft was written either");

    // The learner's own drawing, linked to this session, and their own photo are accepted.
    const ok = await ink(await seedInk(mine(), { lessonSessionId: l.sessionId }));
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const photo = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "photo", artifactRef: await seedPhoto(h.learnerId), interpretation: confirmed });
    assert.equal(photo.status, 200, JSON.stringify(photo.body));
    assert.deepEqual(receiptOf(photo.body).artifact, { kind: "photo", interpretation: "confirmed" });
  });

  it("stale task version: an answer and a draft for a superseded task are 409 SURFACE_TASK_CHANGED; a draft saved against one reads back as a conflict", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const ink = await seedInk(mine());
    const body = { attemptKey: key(), responseMode: "ink", artifactRef: ink, interpretation: confirmed };
    const stale = await answer(l, draw, { taskId: draw.taskId, taskVersion: draw.taskVersion + 1, ...body });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error, "SURFACE_TASK_CHANGED");
    assert.deepEqual(stale.body.current, { taskId: draw.taskId, taskVersion: draw.taskVersion });
    const wrongTask = await answer(l, draw, { taskId: "not-this-activity", taskVersion: draw.taskVersion, ...body });
    assert.equal(wrongTask.body.error, "SURFACE_TASK_CHANGED");
    const staleDraft = await saveDraft(l, draw, { taskId: draw.taskId, taskVersion: 99, baseRevision: 0, responseMode: "ink", artifactRef: ink });
    assert.equal(staleDraft.status, 409);
    assert.equal(staleDraft.body.error, "SURFACE_TASK_CHANGED");
    const staleWithdraw = await call("POST", stepUrl(l.sessionId, draw.stepId, "draft/withdraw"), { taskId: draw.taskId, taskVersion: 99, baseRevision: 0 });
    assert.equal(staleWithdraw.body.error, "SURFACE_TASK_CHANGED");
    assert.equal((await rowsOf(l.sessionId)).length, 0);

    // A draft saved while an earlier task version was served: shown, flagged, never applied silently.
    const saved = await saveDraft(l, draw, { ...base(draw), baseRevision: 0, responseMode: "ink", artifactRef: ink });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, l.sessionId));
    const agentState = structuredClone(session.agentState);
    agentState.kWork.drafts[draw.stepId].taskVersion = 0;
    await h.db.update(h.t.tutorSessions).set({ agentState }).where(eq(h.t.tutorSessions.id, l.sessionId));
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    const draft = resumed.body.work.drafts[draw.stepId];
    assert.deepEqual(draft.work.artifactRef, ink, "the saved work is still returned");
    assert.equal(draft.receipt.work.status, "conflict");
    assert.equal(draft.receipt.work.reasonCode, "stale_task_binding");
    assert.equal(draft.receipt.work.countsTowardMastery, false);
  });

  it("a drawing is transmitted by reference, kept for review and never scored", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const summative = stepOf(l, "draw", "summative");
    const ink = await seedInk(mine(), { lessonSessionId: l.sessionId });
    const attemptKey = key();
    const r = await answer(l, draw, { ...base(draw), attemptKey, responseMode: "ink", artifactRef: ink, interpretation: confirmed });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.result, "recorded");
    assert.equal(r.body.replayed, false);
    assert.equal(r.body.nextStepId, nextInPlan(l, draw), "plan order: an unscored drawing never routes to reteach");
    const receipt = receiptOf(r.body);
    assertStatus(receipt, "unassessed", "not_scored", false);
    assert.deepEqual(
      { mode: receipt.responseMode, disposition: receipt.disposition, artifact: receipt.artifact, review: receipt.review, attemptNo: receipt.attemptNo, retry: receipt.retryAvailable },
      { mode: "ink", disposition: "response", artifact: { kind: "ink", interpretation: "confirmed" }, review: "available", attemptNo: 1, retry: false },
    );
    assert.equal(receipt.work.attemptKey, attemptKey);
    assert.equal(receipt.work.lessonSessionId, l.sessionId);
    assert.equal(receipt.work.stepId, draw.stepId);
    assert.deepEqual(receipt.work.binding, { itemKey: draw.taskId, itemVersion: l.planVersion, planVersion: l.planVersion });
    assert.match(receipt.work.workDigest!, /^sha256:[0-9a-f]{64}$/);
    assert.equal(kEvidenceKind(receipt), "reviewable");
    // The receipt names no artifact.
    assert.doesNotMatch(JSON.stringify(r.body), new RegExp(`${ink.artifactId}|${ink.scratchPadSessionId}`));

    // The row: bound to the learner, session, step, task version and attempt; the reference and nothing else.
    const [row] = await rowsOf(l.sessionId, draw.stepId);
    assert.deepEqual(
      { tenantId: row.tenantId, learnerId: row.learnerId, sessionId: row.sessionId, planVersion: row.planVersion, activityId: row.activityId, attemptNo: row.attemptNo },
      { tenantId: h.tenantId, learnerId: h.learnerId, sessionId: l.sessionId, planVersion: l.planVersion, activityId: draw.taskId, attemptNo: 1 },
    );
    assert.equal(row.result, "skipped", "no verdict is stored for a drawing");
    assert.equal(row.interaction, "draw");
    assert.equal(row.response.work.scored, false);
    assert.equal(row.response.work.attemptKey, attemptKey);
    assert.deepEqual(row.response.work.value.parts, [{ kind: "artifact", id: "response", ref: ink, interpretation: confirmed }]);
    assert.doesNotMatch(JSON.stringify(row.response), /strokes|<svg|base64|storageKey/i);

    // A drawing on the summative step is kept the same way; no rubric review is queued for work nobody can open yet.
    const s = await answer(l, summative, { ...base(summative), attemptKey: key(), responseMode: "ink", artifactRef: await seedInk(mine()), interpretation: confirmed });
    assert.equal(s.status, 200, JSON.stringify(s.body));
    assertStatus(receiptOf(s.body), "unassessed", "not_scored", false);
    assert.equal(receiptOf(s.body).review, "available");
    const outbox = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, l.sessionId));
    assert.equal(outbox.length, 0, "nothing was handed to mastery or to a review queue");

    // Recognition is never an answer either. A recognition nobody confirmed cannot be handed in as confirmed;
    // a confirmed one, however confident the recognizer was, is still kept without a verdict.
    const guessed = await seedInk(mine());
    const recognitionId = `rec-${randomUUID()}`;
    await h.db.insert(h.t.scratchPadRecognitionResults).values({
      id: recognitionId, sessionId: guessed.scratchPadSessionId, tenantId: h.tenantId, artifactId: guessed.artifactId, artifactRevision: 1,
      recognitionType: "shape", confidence: 0.99, confidenceBand: "recognized",
    } as any);
    const unknown = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: { ...guessed, recognitionId }, interpretation: confirmed });
    assert.deepEqual([unknown.status, unknown.body.error], [409, "work_interpretation_unconfirmed"]);
    await h.db.update(h.t.scratchPadRecognitionResults).set({ learnerConfirmed: true }).where(eq(h.t.scratchPadRecognitionResults.id, recognitionId));
    const recognized = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: { ...guessed, recognitionId }, interpretation: confirmed });
    assert.equal(recognized.status, 200, JSON.stringify(recognized.body));
    assertStatus(receiptOf(recognized.body), "unassessed", "not_scored", false);
    assert.equal((await rowsOf(l.sessionId, draw.stepId)).every((x: any) => x.result === "skipped"), true);

    // A stroke count is not an answer: the artifact store's count is never read, and no client count is accepted.
    const counted = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: ink, interpretation: confirmed, strokeCount: 40 });
    assert.equal(counted.status, 400);
  });

  it("retry: the same attempt key and work replays the record; the key with other work, or on another step, is refused", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const summative = stepOf(l, "draw", "summative");
    const ink = await seedInk(mine());
    const body = { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: ink, interpretation: confirmed };
    const first = await answer(l, draw, body);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    // The artifact's store going away does not turn a recorded attempt's retry into a failure.
    await h.db.update(h.t.scratchPadSessions).set({ deletedAt: new Date() }).where(eq(h.t.scratchPadSessions.id, ink.scratchPadSessionId));
    const again = await answer(l, draw, body);
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(again.body.replayed, true);
    assert.deepEqual({ ...again.body, replayed: false }, first.body, "the replay is the recorded result, next step and receipt");
    assert.equal((await rowsOf(l.sessionId, draw.stepId)).length, 1, "one record");

    const otherInk = await seedInk(mine());
    const changed = await answer(l, draw, { ...body, artifactRef: otherInk });
    assert.equal(changed.status, 409);
    assert.deepEqual(changed.body, { error: "attempt_key_reused", retryable: false });
    const elsewhere = await answer(l, summative, { ...body, ...base(summative), artifactRef: otherInk });
    assert.equal(elsewhere.status, 409);
    assert.equal(elsewhere.body.error, "attempt_key_reused");
    assert.equal((await rowsOf(l.sessionId)).length, 1);

    // A scored answer is idempotent on its key too.
    const choice = stepOf(l, "multiple_choice", "guided_practice");
    const scored = { ...base(choice), attemptKey: key(), responseMode: "choice", choiceId: correctChoice(l, choice) };
    const s1 = await answer(l, choice, scored);
    const s2 = await answer(l, choice, scored);
    assert.equal(s1.body.result, "correct");
    assert.deepEqual({ ...s2.body, replayed: false }, s1.body);
    assert.equal((await rowsOf(l.sessionId, choice.stepId)).length, 1);
    const flipped = await answer(l, choice, { ...scored, choiceId: wrongChoice(l, choice) });
    assert.equal(flipped.status, 409, "a key cannot be reused to change the answer");
  });

  it("concurrent duplicate submission: one row, one receipt; concurrent different attempts get their own numbers", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const ink = await seedInk(mine());
    const body = { ...base(draw), attemptKey: key(), responseMode: "ink", artifactRef: ink, interpretation: confirmed };
    const results = await Promise.all(Array.from({ length: 6 }, () => answer(l, draw, body)));
    for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(results.filter((r) => r.body.replayed === false).length, 1, "exactly one request wrote the record");
    for (const r of results) assert.deepEqual(r.body.receipt, results[0]!.body.receipt);
    assert.equal((await rowsOf(l.sessionId, draw.stepId)).length, 1);

    // Scored summative answers: a duplicated submission queues the adult review once.
    const m = await openMathLesson();
    const summative = m.steps.find((s) => s.phase === "summative" && s.choices.length > 0)!;
    const scored = { ...base(summative), attemptKey: key(), responseMode: "choice", choiceId: correctChoice(m, summative) };
    const dup = await Promise.all(Array.from({ length: 5 }, () => answer(m, summative, scored)));
    assert.ok(dup.every((r) => r.status === 200));
    assert.equal(dup.filter((r) => r.body.replayed === false).length, 1);
    assert.equal((await rowsOf(m.sessionId, summative.stepId)).length, 1);
    const outbox = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, m.sessionId));
    assert.equal(outbox.length, 1, "one intake row");

    // Different keys racing on one step: every attempt is kept, each with its own number.
    const voice = stepOf(l, "voice");
    const racing = await Promise.all(Array.from({ length: 4 }, () => answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "defer" })));
    assert.ok(racing.every((r) => r.status === 200), JSON.stringify(racing.map((r) => r.body)));
    const voiceRows = await rowsOf(l.sessionId, voice.stepId);
    assert.deepEqual(voiceRows.map((r: any) => r.attemptNo).sort(), [1, 2, 3, 4]);
  });

  it("review pending: a summative answer is submitted for adult review and carries no credit of its own", async () => {
    const m = await openMathLesson();
    const summative = m.steps.find((s) => s.phase === "summative" && s.choices.length > 0)!;
    assert.ok(summative, "the math lesson serves a scored summative");
    const r = await answer(m, summative, { ...base(summative), attemptKey: key(), responseMode: "choice", choiceId: correctChoice(m, summative) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.result, "correct", "the wire verdict is unchanged; the K screens show 'teacher will check'");
    const receipt = receiptOf(r.body);
    assertStatus(receipt, "submitted", "adult_review_pending", false);
    assert.equal(receipt.review, "pending");
    assert.equal(kEvidenceKind(receipt), "reviewable");
    // The receipt of a correct and of an incorrect summative read the same: it never tells the learner which.
    const wrong = await answer(m, summative, { ...base(summative), attemptKey: key(), responseMode: "choice", choiceId: wrongChoice(m, summative) });
    const { status, reasonCode, countsTowardMastery } = receiptOf(wrong.body).work;
    assert.deepEqual({ status, reasonCode, countsTowardMastery }, { status: "submitted", reasonCode: "adult_review_pending", countsTowardMastery: false });
    const outbox = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, m.sessionId));
    assert.deepEqual(outbox.map((o: any) => o.eventType), ["tutor.k_summative_review", "tutor.k_summative_review"]);
    // The original body on the same step derives the same receipt.
    const legacy = await answer(m, summative, { ...base(summative), choiceId: correctChoice(m, summative) });
    assertStatus(receiptOf(legacy.body), "submitted", "adult_review_pending", false);
    assert.equal(receiptOf(legacy.body).review, "pending");
  });

  it("an unconfirmed capture is a draft: saved, restored exactly on resume, and never handed in until the learner confirms it", async () => {
    const l = await openDrawLesson();
    const voice = stepOf(l, "voice");
    const speech = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: voice.stepId });
    const unconfirmed = { status: "unconfirmed", text: null };
    // Two devices: the first save wins, the retry of it replays, the other device is told.
    const draftBody = { ...base(voice), baseRevision: 0, responseMode: "voice", artifactRef: speech, interpretation: unconfirmed };
    const saved = await saveDraft(l, voice, draftBody);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.deepEqual({ saved: saved.body.saved, replayed: saved.body.replayed, revision: saved.body.revision }, { saved: true, replayed: false, revision: 1 });
    const draftReceipt = receiptOf(saved.body);
    assertStatus(draftReceipt, "draft", null, false);
    assert.deepEqual({ artifact: draftReceipt.artifact, attemptNo: draftReceipt.attemptNo, key: draftReceipt.work.attemptKey }, { artifact: { kind: "voice", interpretation: "unconfirmed" }, attemptNo: null, key: null });
    const retried = await saveDraft(l, voice, draftBody);
    assert.deepEqual({ status: retried.status, replayed: retried.body.replayed, revision: retried.body.revision }, { status: 200, replayed: true, revision: 1 });
    const otherDevice = await saveDraft(l, voice, { ...base(voice), baseRevision: 0, responseMode: "symbol", symbolIds: ["sym-dog"] });
    assert.equal(otherDevice.status, 409);
    assert.equal(otherDevice.body.error, "draft_conflict");
    assert.equal(otherDevice.body.current.revision, 1);
    assert.deepEqual(otherDevice.body.current.work.artifactRef, speech, "the stored draft is returned, not overwritten");
    assert.equal(otherDevice.body.receipt.work.status, "conflict");

    // Handing in an unconfirmed capture is refused and records nothing.
    const early = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: speech, interpretation: unconfirmed, baseRevision: 1 });
    assert.equal(early.status, 409);
    assert.equal(early.body.error, "work_interpretation_unconfirmed");
    assert.equal((await rowsOf(l.sessionId)).length, 0);

    // Restart, another device: the draft and its state come back exactly.
    await restart();
    asLearner();
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.equal(resumed.status, 200);
    const restored = resumed.body.work.drafts[voice.stepId];
    assert.deepEqual(
      { revision: restored.revision, taskId: restored.taskId, taskVersion: restored.taskVersion, work: restored.work },
      { revision: 1, taskId: voice.taskId, taskVersion: voice.taskVersion, work: { responseMode: "voice", artifactRef: speech, interpretation: unconfirmed } },
    );
    assert.deepEqual(restored.receipt, saved.body.receipt);
    assert.equal(resumed.body.work.resumeStepId, l.steps[0]!.stepId, "nothing was answered, so the lesson resumes at its first step");
    assert.deepEqual(resumed.body.work.receipts, {});

    // A stale base on the hand-in is refused; the confirmed capture is then recorded and closes the draft.
    const staleBase = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: speech, interpretation: confirmed, baseRevision: 0 });
    assert.deepEqual([staleBase.status, staleBase.body.error], [409, "draft_conflict"]);
    const done = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "voice", artifactRef: speech, interpretation: confirmed, baseRevision: 1 });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    const receipt = receiptOf(done.body);
    assertStatus(receipt, "unassessed", "not_scored", false);
    assert.equal(receipt.work.revision, 1, "the receipt names the draft revision that was handed in");
    assert.deepEqual(receipt.artifact, { kind: "voice", interpretation: "confirmed" });
    assert.equal(receipt.review, "available");
    const after = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.deepEqual(
      { work: after.body.work.drafts[voice.stepId].work, closed: after.body.work.drafts[voice.stepId].closed, revision: after.body.work.drafts[voice.stepId].revision },
      { work: null, closed: "submitted", revision: 1 },
    );
    assert.deepEqual(after.body.work.receipts[voice.stepId], done.body.receipt);
    // No oral performance was scored: the row has no verdict.
    const [row] = await rowsOf(l.sessionId, voice.stepId);
    assert.equal(row.result, "skipped");
    assert.equal(row.response.work.scored, false);
  });

  it("withdrawal: the learner takes a draft back; an artifact its store withdrew can no longer be handed in", async () => {
    const l = await openDrawLesson();
    const draw = stepOf(l, "draw", "independent_practice");
    const ink = await seedInk(mine());
    const saved = await saveDraft(l, draw, { ...base(draw), baseRevision: 0, responseMode: "ink", artifactRef: ink, interpretation: confirmed });
    assert.equal(saved.body.revision, 1);
    const withdrawUrl = stepUrl(l.sessionId, draw.stepId, "draft/withdraw");
    const staleWithdraw = await call("POST", withdrawUrl, { ...base(draw), baseRevision: 0 });
    assert.deepEqual([staleWithdraw.status, staleWithdraw.body.error], [409, "draft_conflict"]);
    const withdrawn = await call("POST", withdrawUrl, { ...base(draw), baseRevision: 1 });
    assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.body));
    assert.deepEqual({ withdrawn: withdrawn.body.withdrawn, revision: withdrawn.body.revision, receipt: withdrawn.body.receipt }, { withdrawn: true, revision: 2, receipt: null });
    const replay = await call("POST", withdrawUrl, { ...base(draw), baseRevision: 1 });
    assert.deepEqual({ status: replay.status, replayed: replay.body.replayed, revision: replay.body.revision }, { status: 200, replayed: true, revision: 2 });
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.deepEqual(resumed.body.work.drafts[draw.stepId], { revision: 2, savedAt: withdrawn.body.savedAt, taskId: draw.taskId, taskVersion: draw.taskVersion, work: null, closed: "withdrawn", receipt: null });
    const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, l.sessionId));
    assert.doesNotMatch(JSON.stringify(session.agentState.kWork), new RegExp(ink.artifactId), "the withdrawn reference is gone from the session row");
    // A writer that still holds the withdrawn revision cannot bring the work back.
    const zombie = await saveDraft(l, draw, { ...base(draw), baseRevision: 1, responseMode: "ink", artifactRef: ink, interpretation: confirmed });
    assert.equal(zombie.status, 409);
    assert.equal((await rowsOf(l.sessionId)).length, 0, "a withdrawn draft was never an attempt");

    // The scratch-pad store deletes the pad (retention, erasure): its artifact is no longer the learner's to hand in.
    const summative = stepOf(l, "draw", "summative");
    const gone = await seedInk(mine());
    const draft = await saveDraft(l, summative, { ...base(summative), baseRevision: 0, responseMode: "ink", artifactRef: gone, interpretation: confirmed });
    assert.equal(draft.status, 200);
    await h.db.update(h.t.scratchPadSessions).set({ deletedAt: new Date() }).where(eq(h.t.scratchPadSessions.id, gone.scratchPadSessionId));
    const refused = await answer(l, summative, { ...base(summative), attemptKey: key(), responseMode: "ink", artifactRef: gone, interpretation: confirmed, baseRevision: 1 });
    assert.deepEqual([refused.status, refused.body], [403, { error: "work_artifact_not_authorized", retryable: false }]);
    const resave = await saveDraft(l, summative, { ...base(summative), baseRevision: 1, responseMode: "ink", artifactRef: gone, interpretation: confirmed });
    assert.equal(resave.status, 403);
    assert.equal((await rowsOf(l.sessionId)).length, 0);
    // The learner is not trapped: the step can still be deferred.
    const deferred = await answer(l, summative, { ...base(summative), attemptKey: key(), responseMode: "defer" });
    assert.equal(deferred.status, 200, JSON.stringify(deferred.body));
  });

  it("a voice-only step: an access failure, a deferral, a retry and an adult observation are durable, tagged and unscored", async () => {
    const l = await openDrawLesson();
    const voice = stepOf(l, "voice");
    // The microphone was refused: recorded, never a miss, and the learner stays on the step.
    const denied = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "permission_denied" } });
    assert.equal(denied.status, 200, JSON.stringify(denied.body));
    assert.deepEqual({ result: denied.body.result, nextStepId: denied.body.nextStepId }, { result: "skipped", nextStepId: voice.stepId });
    const dr = receiptOf(denied.body);
    assertStatus(dr, "unassessed", "capture_denied", false);
    assert.deepEqual({ disposition: dr.disposition, captureDenied: dr.captureDenied, retry: dr.retryAvailable, review: dr.review }, { disposition: "capture_denied", captureDenied: { mode: "voice", reason: "permission_denied" }, retry: true, review: "none" });

    // A saved draft survives the deferral, so the retry finds the work again.
    const speech = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: voice.stepId });
    await saveDraft(l, voice, { ...base(voice), baseRevision: 0, responseMode: "voice", artifactRef: speech });
    const deferred = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "defer" });
    assert.equal(deferred.status, 200, JSON.stringify(deferred.body));
    assert.equal(deferred.body.result, "skipped");
    assert.equal(deferred.body.nextStepId, nextInPlan(l, voice), "a deferral moves on in plan order");
    const fr = receiptOf(deferred.body);
    assertStatus(fr, "skipped", "learner_skipped", false);
    assert.deepEqual({ mode: fr.responseMode, disposition: fr.disposition, retry: fr.retryAvailable, attemptNo: fr.attemptNo }, { mode: "defer", disposition: "skipped", retry: true, attemptNo: 2 });
    assert.equal(fr.work.revisedFrom?.attemptKey, dr.work.attemptKey);
    assert.equal(kEvidenceKind(fr), "none");
    const resumed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/steps`);
    assert.deepEqual(resumed.body.work.drafts[voice.stepId].work.artifactRef, speech, "the draft is still there for the retry");
    assert.deepEqual(resumed.body.work.receipts[voice.stepId], deferred.body.receipt, "the step's disposition is restored");
    assert.equal(resumed.body.work.resumeStepId, deferred.body.nextStepId);

    // A child never reports their own ladder level.
    const observation = { ...base(voice), responseMode: "observation", observation: { level: "prompted" } };
    const self = await answer(l, voice, { ...observation, attemptKey: key() });
    assert.deepEqual([self.status, self.body.error], [403, "adult_observer_required"]);
    const selfDraft = await saveDraft(l, voice, { ...observation, baseRevision: 1 });
    assert.equal(selfDraft.status, 403);
    // The adult's observation: supported, never independent, whatever level they saw.
    asParent();
    for (const [level, status, reason] of [["prompted", "supported", "assisted_observation"], ["independent", "supported", "assisted_observation"], ["not_observed", "unassessed", "not_observed"]] as const) {
      const seen = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "observation", observation: { level } });
      assert.equal(seen.status, 200, JSON.stringify(seen.body));
      assert.equal(seen.body.result, "recorded");
      const sr = receiptOf(seen.body);
      assertStatus(sr, status, reason, false);
      assert.deepEqual(sr.observation, { level, observedByRole: "PARENT" });
      assert.notEqual(kEvidenceKind(sr), "independent");
      assert.equal(sr.review, "none");
    }
    asLearner();
    // A symbol selection answers a step that has no choices: kept for review, never scored.
    const symbols = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "symbol", symbolIds: ["sym-dog", "sym-run"] });
    assert.equal(symbols.status, 200, JSON.stringify(symbols.body));
    assertStatus(receiptOf(symbols.body), "unassessed", "not_scored", false);
    assert.equal(receiptOf(symbols.body).review, "available");
    // On a step with choices a symbol selection is a choice, and is scored as one.
    const choice = stepOf(l, "multiple_choice", "guided_practice");
    const aac = await answer(l, choice, { ...base(choice), attemptKey: key(), responseMode: "symbol", choiceId: correctChoice(l, choice) });
    assert.equal(aac.body.result, "correct");
    assert.equal(receiptOf(aac.body).responseMode, "symbol");

    const rows = await rowsOf(l.sessionId, voice.stepId);
    assert.equal(rows.length, 6);
    assert.ok(rows.every((r: any) => r.result === "skipped" && r.response.work.scored === false), "no row on the voice step carries a verdict");
    assert.deepEqual(rows.map((r: any) => r.attemptNo).sort(), [1, 2, 3, 4, 5, 6]);
  });

  it("end to end: receipts survive a restart, completion happens exactly once, and no unscored record becomes mastery", async () => {
    // The route logger and the audit trail are read at the end: neither may carry a reference.
    const original = tutorRouteLog.logger;
    tutorRouteLog.logger = new Proxy(original, {
      get(target, prop) {
        const value = Reflect.get(target, prop);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          logged.push(args);
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    try {
      const l = await openDrawLesson();
      const draw = stepOf(l, "draw", "independent_practice");
      const summative = stepOf(l, "draw", "summative");
      const voice = stepOf(l, "voice");
      const ink = await seedInk(mine(), { lessonSessionId: l.sessionId });
      const ink2 = await seedInk(mine());
      const speech = seedVoice({ learnerId: h.learnerId, sessionId: l.sessionId, stepId: voice.stepId });
      const recorded: Record<string, any> = {};
      // A drawing (many strokes in its store), a drawing on the summative, a recording, a deferral,
      // an access failure and an adult's "independent" observation. Every other step is left unanswered.
      for (const [name, step, fields] of [
        ["drawing", draw, { responseMode: "ink", artifactRef: ink, interpretation: confirmed }],
        ["summativeDrawing", summative, { responseMode: "ink", artifactRef: ink2, interpretation: confirmed }],
        ["denied", voice, { responseMode: "capture_denied", captureDenied: { mode: "voice", reason: "no_consent" } }],
        ["deferred", voice, { responseMode: "defer" }],
        ["recording", voice, { responseMode: "voice", artifactRef: speech, interpretation: confirmed }],
      ] as const) {
        const r = await answer(l, step, { ...base(step), attemptKey: key(), ...fields });
        assert.equal(r.status, 200, `${name}: ${JSON.stringify(r.body)}`);
        recorded[name] = r.body.receipt;
      }
      asParent();
      const seen = await answer(l, draw, { ...base(draw), attemptKey: key(), responseMode: "observation", observation: { level: "independent" } });
      assert.equal(seen.status, 200, JSON.stringify(seen.body));
      recorded.observation = seen.body.receipt;
      asLearner();
      for (const receipt of Object.values(recorded)) {
        assert.equal(receipt.work.countsTowardMastery, false);
        assert.notEqual(kEvidenceKind(receipt), "independent");
      }

      // Restart before completion: the open receipt read returns what was recorded.
      await restart();
      asLearner();
      const open = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/receipt`);
      assert.equal(open.status, 200);
      assert.equal(open.body.status, "open");
      assert.deepEqual(open.body.outcomes, []);
      assert.equal(open.body.work.receipts.length, 6, "one receipt per attempt");
      assert.deepEqual(byAttemptKey(open.body.work.receipts), byAttemptKey(Object.values(recorded)), "unchanged");

      // Completion, three at once: one outcome record, one close, one completion audit row.
      const completions = await Promise.all(Array.from({ length: 3 }, () => call("POST", `/api/tutor/k-lessons/${l.sessionId}/complete`)));
      for (const c of completions) assert.equal(c.status, 200, JSON.stringify(c.body));
      assert.equal(new Set(completions.map((c) => c.body.outcomeRecordId)).size, 1);
      const records = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, l.sessionId));
      assert.equal(records.length, 1, "exactly one outcome record");
      const audits = await h.db.select().from(h.t.auditEvents).where(eq(h.t.auditEvents.resourceId, l.sessionId));
      assert.equal(audits.filter((a: any) => a.eventType === "TUTOR_K_LESSON_COMPLETED").length, 1, "exactly one completion");
      const late = await call("POST", `/api/tutor/k-lessons/${l.sessionId}/complete`);
      assert.equal(late.body.outcomeRecordId, records[0].id);
      assert.deepEqual(byAttemptKey(late.body.work.receipts), byAttemptKey(Object.values(recorded)));
      // Closed: no more attempts, no more drafts.
      const closedAnswer = await answer(l, voice, { ...base(voice), attemptKey: key(), responseMode: "defer" });
      assert.deepEqual([closedAnswer.status, closedAnswer.body.error], [409, "session_closed"]);
      assert.equal((await saveDraft(l, voice, { ...base(voice), baseRevision: 0, responseMode: "defer" })).status, 409);

      // Restart after completion: the same receipts.
      await restart();
      asLearner();
      const closed = await call("GET", `/api/tutor/k-lessons/${l.sessionId}/receipt`);
      assert.equal(closed.body.status, "completed");
      assert.deepEqual(byAttemptKey(closed.body.work.receipts), byAttemptKey(Object.values(recorded)));
      for (const receipt of closed.body.work.receipts) kStepWorkReceiptSchema.parse(receipt);

      // ── No mastery, anywhere. ──────────────────────────────────────
      // The completion screen's outcomes, the outcome record and its receipt claims.
      assert.deepEqual(late.body.outcomes, [], "no unscored record is an outcome");
      const doc = records[0].document;
      assert.equal(doc.masteryEvidence.length, 0, "no mastery evidence from a drawing, a recording, a deferral or an observation");
      assert.equal(doc.transferEvidence.length, 0, "the voice-only transfer step produced no transfer evidence");
      const claims = await h.db.select().from(h.t.tutorOutcomeReceiptClaims).where(eq(h.t.tutorOutcomeReceiptClaims.outcomeRecordId, records[0].id));
      assert.equal(claims.length, 0, "no receipt was claimed");
      // The K progress feed (what the K skill status is computed from).
      asService();
      const feed = await call("GET", `/api/tutor/internal/k-lessons/progress?tenantId=${h.tenantId}&learnerId=${h.learnerId}`);
      asLearner();
      const skill = feed.body.skills.find((s: any) => s.skillId === DRAW_SKILL);
      if (skill) {
        // Other cases in this file answered a guided choice on this skill; nothing here may add to it.
        const scoredRows = (await h.db.select().from(h.t.tutorKStepAnswers).where(and(eq(h.t.tutorKStepAnswers.learnerId, h.learnerId), eq(h.t.tutorKStepAnswers.skillId, DRAW_SKILL)))).filter(
          (r: any) => r.result !== "skipped" && r.interaction !== "draw" && r.interaction !== "narration",
        );
        assert.equal(skill.independentCount, 0, "no independent credit on the drawing skill");
        assert.equal(skill.attempts, scoredRows.length, "only server-scored answers are attempts");
        assert.ok(scoredRows.every((r: any) => r.sessionId !== l.sessionId), "this session has no scored row at all");
      }
      const { loadCompletedKSkills } = await import("../src/routes/kLessons.js");
      const [closedSession] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, l.sessionId));
      const completed = await loadCompletedKSkills(h.db, { tenantId: h.tenantId, learnerId: h.learnerId, tutorSku: closedSession.tutorSku });
      assert.equal(completed.has(DRAW_SKILL), false, "a lesson of unscored work does not complete the skill");
      // Nothing was queued for a mastery write or a review, and no mastery table has a row for this learner.
      const outbox = await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, l.sessionId));
      assert.equal(outbox.length, 0);
      for (const table of [h.t.masteryObservations, h.t.learnerSkillMastery, h.t.adaptiveMasteryEvidence, h.t.masteryObservationIntake]) {
        const rows = await h.db.select().from(table).where(eq(table.learnerId, h.learnerId));
        assert.equal(rows.length, 0);
      }
      const [session] = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.id, l.sessionId));
      assert.deepEqual({ masteryUpdates: session.masteryUpdates, xpEarned: session.xpEarned }, { masteryUpdates: {}, xpEarned: 0 });
      // Every row of this session is stored without a verdict.
      const rows = await rowsOf(l.sessionId);
      assert.equal(rows.length, 6);
      assert.ok(rows.every((r: any) => r.result === "skipped" && r.response.work.scored === false));

      // ── No reference and no digest in the audit trail or the logs. ──
      const secrets = [ink.artifactId, ink.scratchPadSessionId, ink2.artifactId, speech.attemptId, speech.digest, ...rows.map((r: any) => r.responseDigest)];
      const auditText = JSON.stringify(audits.map((a: any) => a.details));
      const logText = JSON.stringify(logged.map((args) => args.map((a) => (a instanceof Error ? a.message : a))));
      for (const secret of secrets) {
        assert.ok(!auditText.includes(secret), "an audit row carries a reference or a digest");
        assert.ok(!logText.includes(secret), "a log line carries a reference or a digest");
      }
      const answeredAudits = audits.filter((a: any) => a.eventType === "TUTOR_K_STEP_ANSWERED");
      assert.equal(answeredAudits.length, 6);
      assert.ok(answeredAudits.every((a: any) => a.details.countsTowardMastery === false && typeof a.details.responseMode === "string"));
      assert.ok(logged.some((args) => args[1] === "k lesson: learner work recorded"), "the recorded work is logged by shape");
    } finally {
      tutorRouteLog.logger = original;
    }
  });
});
