/**
 * K12-7 — where a Kindergarten lesson's OBJECTIVE comes from, on the real
 * `k-lessons` route handlers against real Postgres (synthetic learners).
 *
 * `POST /api/tutor/k-lessons/open` is the one route that serves a reviewed
 * content-pack loop to a learner without the agentic flag or scorecard
 * (contract k-lesson/1). Its objective used to be derived by the planner from
 * the FIRST K pack that could close a loop, with nothing that changed it
 * between sessions: a K learner was planned the same skill every time, and an
 * objective a school assigned could not reach the route at all.
 *
 * Proven here (production content flags: draft tutor content denied):
 *
 *   rotation   two consecutive K lessons for one learner and tutor: once the
 *              first is completed with scored work, the next lesson plans a
 *              DIFFERENT skill; a lesson that was opened but not completed
 *              (or completed with no scored answer) does not move it; over
 *              repeated completions every closable skill of the tutor's
 *              exact-K packs is planned once before any repeats, in a
 *              deterministic order (lead pack first), then the least recently
 *              completed skill comes round again. Nothing here moves mastery.
 *   assigned   an objective is taken ONLY from a trusted source: a service
 *              caller's `objectiveSkillIds`, validated against the tutor's own
 *              graphs. A learner's or a parent's body never selects it (the
 *              field is ignored and recorded as ignored). An assigned skill
 *              no registered pack in the learner's band group can close is a
 *              typed `no_usable_content` refusal naming that skill — never a
 *              silently different lesson; a skill outside the tutor's graphs
 *              is a typed `objective_unmapped` refusal.
 *
 * The K-anchored band standard the coordinator named (skill
 * `csta.depth.1.AP.11`, CSTA 1A-AP-11, graded 1 in graph coding-k12-depth) is
 * exercised against whatever packs are registered when this runs: the test
 * computes, with the same resolver and planner the route uses, whether a pack
 * in the K-2 group can close it, and asserts the matching outcome.
 *
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import type { Activity, ContentPack } from "@aivo/content-pack";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { composeLearningPlan, graphsForDefinition } from "../src/agent/planner.js";
import { getTutorDefinition, listTutorDefinitions } from "../src/modes/registry.js";
import { resolvePinnedContentPackWithCms, resolvePlanContentPacks, type PlanContentPackCandidate } from "../src/routes/learningPlan.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const DENY = { AIVO_DRAFT_TUTOR_CONTENT: "deny" } as const;
const K_ANCHORED_GRADE1_SKILL = "csta.depth.1.AP.11";
const TEST_FILE = "services/tutor-svc/tests/k12-7-k-lessons-objective.test.ts";

interface Harness {
  app: FastifyInstance;
  db: any;
  t: any;
  auth: Record<string, unknown>;
  teardown: () => Promise<void>;
}
/** One synthetic family: its own tenant, parent, subscription and K learner. */
interface Kinder {
  tenantId: string;
  parentId: string;
  learnerId: string;
  userId: string;
}

let h: Harness;
let priorDraftPolicy: string | undefined;

async function bootstrap(): Promise<Harness> {
  const t = await import("@aivo/db");
  const { registerKLessonRoutes } = await import("../src/routes/kLessons.js");
  const { db, teardown } = await t.provisionTestDatabase();
  const harness: Harness = { app: Fastify({ logger: false }), db, t, auth: {}, teardown };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = harness.auth;
  });
  registerKLessonRoutes(harness.app, db, {
    // An approved, readable K profile at STANDARD with no skill mastery on file.
    async fetchBrainContext() {
      return { state: "usable", context: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } } } as never;
    },
    // The lesson shell's gates are covered by k-lessons-route.test.ts; clear here.
    lessonShellGate: async () => ({ kind: "clear", source: "baseline_completed" }),
  });
  await harness.app.ready();
  return harness;
}

async function seedKinder(label: string): Promise<Kinder> {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await h.db.insert(h.t.tenants).values({ name: `k127-k-${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await h.db.insert(h.t.users).values({ tenantId: tenant.id, name: "Synthetic Parent", role: "PARENT", email: `k127-kp-${label}-${stamp}@test.local` } as any).returning();
  // Every tutor is in the family's plan, so the entitlement gate is not what these cases measure.
  await h.db.insert(h.t.subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
  } as any);
  const [child] = await h.db.insert(h.t.users).values({ tenantId: tenant.id, name: "Synthetic Kinder", role: "LEARNER", email: `k127-${label}-${stamp}@test.local` } as any).returning();
  const [learner] = await h.db
    .insert(h.t.learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Kinder", gradeLevel: "K" } as any)
    .returning();
  return { tenantId: tenant.id, parentId: parent.id, learnerId: learner.id, userId: child.id };
}

const asLearner = (k: Kinder) => {
  h.auth = { sub: k.userId, role: "LEARNER", tenantId: k.tenantId };
};
const asParent = (k: Kinder) => {
  h.auth = { sub: k.parentId, role: "PARENT", tenantId: k.tenantId };
};
const asService = (k: Kinder) => {
  h.auth = { sub: "service", role: "service", tenantId: k.tenantId, serviceName: "learning-svc" };
};

async function call(method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await h.app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any, raw: res.body };
}

const open = (k: Kinder, tutorKey: string, extra: Record<string, unknown> = {}) =>
  call("POST", "/api/tutor/k-lessons/open", { learnerId: k.learnerId, tutorKey, ...extra });

async function planRowFor(sessionId: string) {
  const [row] = await h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));
  return row;
}

async function planCreatedAudit(sessionId: string): Promise<any> {
  const rows = await h.db.select().from(h.t.auditEvents).where(eq(h.t.auditEvents.eventType, "TUTOR_LEARNING_PLAN_CREATED"));
  return (rows as any[]).find((a) => JSON.stringify(a).includes(sessionId)) ?? null;
}

type Step = { stepId: string; taskId: string; taskVersion: number; phase: string; interaction: string; choices: Array<{ id: string; label: string }>; bins?: Array<{ id: string; label: string }> };

/** The learner's correct work for a step, built from the pinned pack (the test holds the key; the client never does). */
function correctWork(pack: ContentPack, step: Step): Record<string, unknown> | null {
  const activity = pack.activities.find((a) => a.id === step.taskId) as Activity | undefined;
  if (!activity) return null;
  if (step.interaction === "narration") return {};
  if (step.interaction === "drag_drop") {
    if (!activity.choices || !step.bins) return null;
    const placements: Record<string, string> = {};
    for (const c of activity.choices) {
      const bin = step.bins.find((b) => b.label === c.value);
      if (!bin) return null;
      placements[c.id] = bin.id;
    }
    return { placements };
  }
  const correct = activity.choices?.find((c) => c.correct);
  return correct ? { choiceId: correct.id } : null;
}

/** Answer every step the test can answer from the key (others are skipped), then complete. */
async function workAndComplete(opened: any, tutorKey: string): Promise<{ scored: number }> {
  const sessionId = opened.sessionId as string;
  const ref = (await planRowFor(sessionId)).document.provenance.contentPackRefs[0];
  const pack = (await resolvePinnedContentPackWithCms(h.db, tutorKey, ref))!;
  assert.ok(pack, "the plan's pinned pack resolves");
  let scored = 0;
  for (const step of (opened.steps as Step[]).filter((s) => !s.stepId.startsWith("reteach:"))) {
    const work = correctWork(pack, step);
    const base = `/api/tutor/k-lessons/${sessionId}/steps/${encodeURIComponent(step.stepId)}`;
    if (work === null) {
      await call("POST", `${base}/skip`, { stepId: step.stepId, taskId: step.taskId, taskVersion: step.taskVersion });
      continue;
    }
    const r = await call("POST", `${base}/answer`, { stepId: step.stepId, taskId: step.taskId, taskVersion: step.taskVersion, ...work });
    if (r.status === 200 && r.body.result !== "skipped") scored += 1;
  }
  const done = await call("POST", `/api/tutor/k-lessons/${sessionId}/complete`);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.body.status, "completed");
  return { scored };
}

/* --------- the same resolver + planner the route uses, for expectations --------- */

function adaptiveStateFor(tutorKey: string) {
  const def = getTutorDefinition(tutorKey)!;
  return buildAdaptiveStateV2({
    brainContext: { grade_band: "K", functioning_level_profile: { level: "STANDARD" } },
    functioningLevel: "STANDARD" as never,
    def,
    aiPersonalizationConsent: false,
  });
}

function closes(tutorKey: string, candidate: PlanContentPackCandidate, skillId: string): boolean {
  const def = getTutorDefinition(tutorKey)!;
  try {
    composeLearningPlan({
      tutorKey: tutorKey as never,
      def,
      pedagogyPack: getPedagogyPack(tutorKey)!,
      contentPack: candidate.pack,
      adaptiveState: adaptiveStateFor(tutorKey),
      tenantId: "t",
      learnerId: "l",
      tutorProfileVersion: "v",
      objectiveSkillIds: [skillId],
      draftSupplement: candidate.draft,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Closable skills of the tutor's exact-K candidates (every candidate whose
 * pack is labelled K, the starter included), in the rotation's order:
 * candidate by candidate, each candidate's skills in pack order, a skill
 * listed at the first candidate that closes it (drafts denied).
 */
function exactKClosable(tutorKey: string): Array<{ skillId: string; packId: string }> {
  const out: Array<{ skillId: string; packId: string }> = [];
  const seen = new Set<string>();
  for (const candidate of resolvePlanContentPacks(tutorKey, undefined, "K", DENY).filter((c) => c.pack.gradeBand === "K")) {
    for (const skillId of new Set(candidate.pack.activities.map((a) => a.skillId))) {
      if (seen.has(skillId) || !closes(tutorKey, candidate, skillId)) continue;
      seen.add(skillId);
      out.push({ skillId, packId: candidate.pack.id });
    }
  }
  return out;
}

/* ------------------------------- receipts ------------------------------- */

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
function writeReceipt(caseName: string, observed: Record<string, unknown>): void {
  if (process.env.K12_7_WRITE_RECEIPTS !== "1") return;
  const git = (args: string[]) => {
    try {
      return execFileSync("git", args, { encoding: "utf8" }).trim();
    } catch {
      return "unknown";
    }
  };
  const tokens = new Map<string, string>();
  const body = JSON.stringify(observed, (_k, v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? "<timestamp>" : v)).replace(UUID_RE, (m) => {
    const k = m.toLowerCase();
    if (!tokens.has(k)) tokens.set(k, `id-${tokens.size + 1}`);
    return tokens.get(k)!;
  });
  let database = "local PostgreSQL";
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    database = `PostgreSQL at ${u.hostname}:${u.port || "5432"}${u.pathname} — local, migrated from the repository journal, synthetic rows only`;
  } catch {
    /* keep the generic description */
  }
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/adaptive-learning/fixtures/k12-7");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    resolve(dir, `${caseName}.receipt.json`),
    `${JSON.stringify(
      {
        receipt: caseName,
        evidenceClass: "ci-local-synthetic",
        statement: "Functional assertions observed by an automated test over synthetic rows. Not a learner outcome, not a measurement of learning, not an educator review.",
        service: "tutor-svc",
        producedBy: TEST_FILE,
        gitSha: process.env.GIT_SHA ?? git(["rev-parse", "HEAD"]),
        // Receipts are excluded: writing the first would make every later one of the same run say "uncommitted".
        workingTree: git(["status", "--porcelain", "--", ":(top)", ":(top,exclude)docs/adaptive-learning/fixtures/k12-7"]).length > 0 ? "uncommitted changes present (shared multi-agent tree)" : "clean",
        database,
        flags: { AIVO_DRAFT_TUTOR_CONTENT: process.env.AIVO_DRAFT_TUTOR_CONTENT ?? null, NODE_ENV: process.env.NODE_ENV ?? null },
        observed: JSON.parse(body),
      },
      null,
      2,
    )}\n`,
  );
}

before(async () => {
  if (SKIP) return;
  priorDraftPolicy = process.env.AIVO_DRAFT_TUTOR_CONTENT;
  process.env.AIVO_DRAFT_TUTOR_CONTENT = "deny"; // production's effective value
  h = await bootstrap();
});
after(async () => {
  if (SKIP) return;
  if (priorDraftPolicy === undefined) delete process.env.AIVO_DRAFT_TUTOR_CONTENT;
  else process.env.AIVO_DRAFT_TUTOR_CONTENT = priorDraftPolicy;
  await h.app.close();
  await h.teardown();
});

describe("K12-7 K lessons — the next lesson's objective", { skip: SKIP }, () => {
  it("completing a K lesson moves the next one to a different skill; an unfinished or unscored lesson does not", async () => {
    const kinder = await seedKinder("rot");
    asLearner(kinder);
    const first = await open(kinder, "pixel");
    assert.equal(first.status, 200, first.raw.slice(0, 300));
    const firstSkill = first.body.skill.skillId as string;
    const expected = exactKClosable("pixel");
    assert.equal(firstSkill, expected[0]!.skillId, "the first lesson is the lead pack's first closable skill (unchanged behaviour)");

    // Opened but never completed: the next open plans the SAME skill.
    const reopened = await open(kinder, "pixel");
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.skill.skillId, firstSkill, "an unfinished lesson does not move the objective");

    // Completed with no scored answer: still the same skill.
    const emptyDone = await call("POST", `/api/tutor/k-lessons/${reopened.body.sessionId}/complete`);
    assert.equal(emptyDone.status, 200, emptyDone.raw.slice(0, 300));
    const afterEmpty = await open(kinder, "pixel");
    assert.equal(afterEmpty.body.skill.skillId, firstSkill, "a lesson completed without scored work does not move the objective");

    // Completed with scored work: the next lesson is a different skill.
    const { scored } = await workAndComplete(first.body, "pixel");
    assert.ok(scored >= 1, "the first lesson recorded scored answers");
    const second = await open(kinder, "pixel");
    assert.equal(second.status, 200, second.raw.slice(0, 300));
    const secondSkill = second.body.skill.skillId as string;
    assert.notEqual(secondSkill, firstSkill, "the completed skill is not planned again while another closable K skill is waiting");
    assert.equal(secondSkill, expected[1]!.skillId, "the next closable skill in the deterministic exact-K order");
    const audit = await planCreatedAudit(second.body.sessionId);
    assert.match(JSON.stringify(audit), /"objectiveSource":"k_rotation"/);

    // Nothing here moved mastery: the K route writes no brain or mastery row.
    const outcomes = await h.db.select().from(h.t.tutorOutcomeRecords).where(and(eq(h.t.tutorOutcomeRecords.learnerId, kinder.learnerId), eq(h.t.tutorOutcomeRecords.tutorKey, "pixel")));
    assert.ok(outcomes.length >= 1, "the completion is an outcome record, not a mastery write");
    writeReceipt("case5-k-lessons-rotation-two-sessions", {
      tutor: "pixel",
      contentPolicy: "AIVO_DRAFT_TUTOR_CONTENT=deny (production's effective value)",
      exactKClosableSkills: expected,
      firstLesson: { skill: firstSkill, pack: (await planRowFor(first.body.sessionId)).document.provenance.contentPackRefs[0].packId },
      unfinishedLessonNextSkill: reopened.body.skill.skillId,
      unscoredCompletionNextSkill: afterEmpty.body.skill.skillId,
      afterScoredCompletion: { skill: secondSkill, pack: (await planRowFor(second.body.sessionId)).document.provenance.contentPackRefs[0].packId, objectiveSource: "k_rotation" },
    });
  });

  it("over repeated completions every closable exact-K skill is planned once before any repeats; then the least recently completed returns", async () => {
    const kinder = await seedKinder("cycle");
    asLearner(kinder);
    const expected = exactKClosable("pixel");
    assert.ok(expected.length >= 2, `pixel has ${expected.length} closable exact-K skills`);
    const planned: Array<{ skill: string; pack: string }> = [];
    for (let i = 0; i < expected.length; i++) {
      const opened = await open(kinder, "pixel");
      assert.equal(opened.status, 200, opened.raw.slice(0, 300));
      planned.push({ skill: opened.body.skill.skillId, pack: (await planRowFor(opened.body.sessionId)).document.provenance.contentPackRefs[0].packId });
      const { scored } = await workAndComplete(opened.body, "pixel");
      assert.ok(scored >= 1, `lesson ${i + 1} (${opened.body.skill.skillId}) recorded scored answers`);
    }
    assert.deepEqual(planned.map((p) => p.skill), expected.map((e) => e.skillId), "every closable exact-K skill, once, in the deterministic order");
    assert.deepEqual(planned.map((p) => p.pack), expected.map((e) => e.packId), "each planned from the pack that closes it");
    const again = await open(kinder, "pixel");
    assert.equal(again.body.skill.skillId, expected[0]!.skillId, "with everything completed, the least recently completed skill comes round again");
    writeReceipt("case5-k-lessons-rotation-full-cycle", { tutor: "pixel", planned, thenRepeats: again.body.skill.skillId });
  });

  it("reach of the route per tutor: closable exact-K skills (drafts denied), lead pack vs the whole exact-K tier", async () => {
    const reach: Record<string, unknown>[] = [];
    for (const [tutorKey, def] of listTutorDefinitions()) {
      if (!def.gradeBands.includes("K" as never)) continue;
      const all = exactKClosable(tutorKey);
      const lead = all[0]?.packId ?? null;
      const byPack: Record<string, number> = {};
      for (const s of all) byPack[s.packId] = (byPack[s.packId] ?? 0) + 1;
      reach.push({ tutor: tutorKey, leadPack: lead, closableInLeadPack: lead ? byPack[lead] : 0, closableAcrossExactKTier: all.length, byPack });
    }
    assert.ok(reach.length >= 10, "the K band is declared by the tutor registry");
    for (const r of reach) assert.ok((r.closableAcrossExactKTier as number) >= 1, `${r.tutor} can close at least one K skill`);
    writeReceipt("case5-k-lessons-reach-per-tutor", {
      note: "closable = the objective-bound planner composes a full loop for that skill from that pack at STANDARD with level-default response methods. Before K12-7 the route could only ever plan ONE of these per tutor (the lead pack's first closable skill); with rotation it reaches closableAcrossExactKTier.",
      reach,
    });
  });
});

describe("K12-7 K lessons — an assigned objective", { skip: SKIP }, () => {
  it("a learner's or a parent's body never selects the objective", async () => {
    const kinder = await seedKinder("body");
    const expected = exactKClosable("pixel");
    const wanted = expected[1]!.skillId;
    asLearner(kinder);
    const byLearner = await open(kinder, "pixel", { objectiveSkillIds: [wanted] });
    assert.equal(byLearner.status, 200, byLearner.raw.slice(0, 300));
    assert.equal(byLearner.body.skill.skillId, expected[0]!.skillId, "the learner's requested objective is not honoured");
    asParent(kinder);
    const byParent = await open(kinder, "pixel", { objectiveSkillIds: [wanted] });
    assert.equal(byParent.status, 200, byParent.raw.slice(0, 300));
    assert.equal(byParent.body.skill.skillId, expected[0]!.skillId, "a parent's requested objective is not honoured either");
    const rows = await h.db.select().from(h.t.auditEvents).where(eq(h.t.auditEvents.eventType, "TUTOR_K_LESSON_OPENED"));
    const opened = (rows as any[]).find((a) => JSON.stringify(a).includes(byLearner.body.sessionId));
    assert.match(JSON.stringify(opened), /objectiveSkillIds/, "the ignored client field is recorded on the open audit");
  });

  it("a service caller's assigned objective is planned exactly, from the first pack in the K-2 group that closes it", async () => {
    const kinder = await seedKinder("svc");
    const expected = exactKClosable("pixel");
    const assigned = expected.at(-1)!; // far from the derived default
    asService(kinder);
    const r = await open(kinder, "pixel", { objectiveSkillIds: [assigned.skillId] });
    assert.equal(r.status, 200, r.raw.slice(0, 300));
    assert.equal(r.body.skill.skillId, assigned.skillId, "the assigned objective is the lesson's objective");
    const plan = await planRowFor(r.body.sessionId);
    assert.deepEqual(plan.document.objective.skillIds, [assigned.skillId]);
    assert.equal(plan.document.provenance.contentPackRefs[0].packId, assigned.packId);
    for (const seg of plan.document.segments) if (seg.objectiveRole === "target") assert.equal(seg.skillId, assigned.skillId);
    assert.match(JSON.stringify(await planCreatedAudit(r.body.sessionId)), /"objectiveSource":"service_assigned"/);
    writeReceipt("case5-k-lessons-service-assigned-objective", {
      tutor: "pixel",
      assigned: assigned.skillId,
      planned: { skill: r.body.skill.skillId, pack: plan.document.provenance.contentPackRefs[0], phases: [...new Set(plan.document.segments.map((s: any) => s.phase))] },
      objectiveSource: "service_assigned",
    });
  });

  it(`the K-anchored band standard ${K_ANCHORED_GRADE1_SKILL} (grade-1 skill, CSTA 1A-AP-11): planned when a K-2 pack closes it, else a typed refusal naming it`, async () => {
    const kinder = await seedKinder("anchor");
    const def = getTutorDefinition("pixel")!;
    const node = graphsForDefinition(def).flatMap((g) => g.skills).find((s) => s.id === K_ANCHORED_GRADE1_SKILL);
    assert.ok(node, "the skill is in a graph Pixel declares");
    assert.equal(node!.gradeBand, "1", "it is graded 1 — a kindergarten-anchored band standard taught by a grade-1 skill");
    // What the registered content can do for it today, by the route's own resolver + planner.
    const kGroup = resolvePlanContentPacks("pixel", undefined, "K", DENY);
    const closer = kGroup.find((c) => closes("pixel", c, K_ANCHORED_GRADE1_SKILL)) ?? null;
    // With the K12-7 packs registered the grade-1 pack closes it; the refusal
    // branch below stays as the contract for an objective no pack teaches.
    assert.equal(closer?.pack.id, "coding-1-depth-fall-2026", "the registered grade-1 pack closes the kindergarten-anchored objective");
    assert.equal(closer?.pack.gradeBand, "1");

    asLearner(kinder);
    const learnerBefore = (await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, kinder.learnerId))).length;
    asService(kinder);
    const r = await open(kinder, "pixel", { objectiveSkillIds: [K_ANCHORED_GRADE1_SKILL] });
    if (closer) {
      assert.equal(r.status, 200, r.raw.slice(0, 300));
      assert.equal(r.body.skill.skillId, K_ANCHORED_GRADE1_SKILL);
      assert.equal((await planRowFor(r.body.sessionId)).document.provenance.contentPackRefs[0].packId, closer.pack.id);
    } else {
      assert.equal(r.status, 422, r.raw.slice(0, 300));
      assert.equal(r.body.code, "no_usable_content", "a typed refusal — never a silently different K lesson");
      assert.match(String(r.body.error), new RegExp(K_ANCHORED_GRADE1_SKILL.replace(/\./g, "\\.")), "the refusal names the assigned skill");
      const sessions = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, kinder.learnerId));
      assert.equal(sessions.filter((s: any) => !s.completedAt).length, 0, "no open session is left behind");
      assert.equal(sessions.length, learnerBefore + 1, "the unplanned session row is closed, not resumable");
    }
    writeReceipt("case5-k-gap-anchored-grade1-objective", {
      learner: { enrolledGrade: "K", planningBand: "K" },
      assignedObjective: { skillId: K_ANCHORED_GRADE1_SKILL, graph: "coding-k12-depth", gradeBand: node!.gradeBand, frameworkRefs: node!.frameworkRefs },
      registeredKGroupCandidates: kGroup.map((c) => `${c.pack.id}@${c.pack.version} (${c.pack.gradeBand})`),
      packThatClosesIt: closer ? `${closer.pack.id}@${closer.pack.version}` : null,
      route: { http: r.status, code: r.body.code ?? null, plannedSkill: r.body.skill?.skillId ?? null },
    });
  });

  // The ten kindergarten-anchored band objectives the K12-7 packs teach at
  // their own grade (CSTA 1A and C3 K-2 are K-2 BAND standards). A service
  // caller assigning one to a kindergarten learner reaches the grade-1 or
  // grade-2 pack through the K-2 band group; the learner's enrolled grade and
  // the pack's grade label are both unchanged. No committed caller supplies
  // this assignment (trace gap G-K1) — this proves the route, not a journey.
  const K_ANCHORED_BAND_OBJECTIVES: ReadonlyArray<[tutor: string, skillId: string, packId: string, packGrade: string]> = [
    ["pixel", "csta.depth.1.AP.11", "coding-1-depth-fall-2026", "1"],
    ["pixel", "csta.depth.1.AP.12", "coding-1-depth-fall-2026", "1"],
    ["pixel", "csta.depth.2.AP.13", "coding-2-depth-fall-2026", "2"],
    ["pixel", "csta.depth.2.AP.15", "coding-2-depth-fall-2026", "2"],
    ["pixel", "csta.depth.2.NI.04", "coding-2-depth-fall-2026", "2"],
    ["chrono", "c3.depth.1.Eco.1", "social-studies-1-fall-2026", "1"],
    ["chrono", "c3.depth.1.Geo.1", "social-studies-1-fall-2026", "1"],
    ["chrono", "c3.depth.1.His.1", "social-studies-1-fall-2026", "1"],
    ["chrono", "c3.depth.2.Civ.1", "social-studies-2-fall-2026", "2"],
    ["chrono", "c3.depth.2.His.2", "social-studies-2-fall-2026", "2"],
  ];
  it("each of the ten kindergarten-anchored band objectives, assigned by a service caller, is planned from the pack of the skill's own grade", async () => {
    const observed: unknown[] = [];
    for (const [tutor, skillId, packId, packGrade] of K_ANCHORED_BAND_OBJECTIVES) {
      const kinder = await seedKinder(`band-${skillId.replace(/[^a-z0-9]/gi, "")}`);
      asService(kinder);
      const r = await open(kinder, tutor, { objectiveSkillIds: [skillId] });
      assert.equal(r.status, 200, `${skillId}: ${r.raw.slice(0, 300)}`);
      assert.equal(r.body.skill.skillId, skillId, `${skillId}: the assigned objective is the lesson's objective`);
      const plan = await planRowFor(r.body.sessionId);
      const ref = plan.document.provenance.contentPackRefs[0];
      assert.equal(ref.packId, packId, `${skillId}: planned from the pack that teaches it`);
      const candidate = resolvePlanContentPacks(tutor, undefined, "K", DENY).find((c) => c.pack.id === packId)!;
      assert.equal(candidate.pack.gradeBand, packGrade, `${skillId}: the pack keeps its own grade label — never relabelled as kindergarten`);
      assert.equal(candidate.draft, null, `${skillId}: reviewed content only`);
      const target = plan.document.segments.filter((seg: any) => seg.objectiveRole === "target");
      assert.ok(target.length > 0 && target.every((seg: any) => seg.skillId === skillId), `${skillId}: every target segment teaches the assigned skill`);
      const phases = target.map((seg: any) => seg.phase);
      for (const phase of ["concept", "guided_practice", "independent_practice", "transfer", "reflection"]) {
        assert.ok(phases.includes(phase), `${skillId}: the plan carries ${phase}`);
      }
      assert.ok(phases.indexOf("independent_practice") > phases.indexOf("concept"), `${skillId}: teaches before it asks`);
      assert.match(JSON.stringify(await planCreatedAudit(r.body.sessionId)), /"objectiveSource":"service_assigned"/);
      observed.push({ tutor, assigned: skillId, pack: `${ref.packId}@${ref.version}`, packGradeLabel: packGrade, http: r.status, phases: [...new Set(plan.document.segments.map((seg: any) => seg.phase))] });
    }
    writeReceipt("case5-k-anchored-band-objectives-service-assigned", {
      learner: { enrolledGrade: "K", planningBand: "K" },
      note: "Route proof only: a service caller assigns the objective. No committed caller does (gap G-K1), so no kindergarten learner is served these lessons today.",
      observed,
    });
  });

  it("an assigned skill outside the tutor's graphs is a typed objective_unmapped refusal; nothing is created", async () => {
    const kinder = await seedKinder("unmapped");
    asService(kinder);
    const r = await open(kinder, "pixel", { objectiveSkillIds: ["ccss-math.K.CC.A.1"] });
    assert.equal(r.status, 409, r.raw.slice(0, 300));
    assert.equal(r.body.code, "objective_unmapped");
    assert.equal(r.body.reason, "skill_not_in_tutor_graphs");
    const sessions = await h.db.select().from(h.t.tutorSessions).where(eq(h.t.tutorSessions.learnerId, kinder.learnerId));
    assert.equal(sessions.length, 0, "no session row");
  });
});

/* ---------------- band exemplar: the plain kindergarten launch ---------------- */

describe("Band exemplar — a plain kindergarten launch with Nova serves a real K objective (ccss-math.K.CC.A.1)", { skip: SKIP }, () => {
  it("no objective is named by anyone: rotation plans counting to 100 from the kindergarten pack, taught before it is asked, with no key on the wire", async () => {
    const kinder = await seedKinder("exemplar-kcc");
    asLearner(kinder);
    // The body names no objective, no assignment and no skill: this is the
    // plain entry the kindergarten stage makes.
    const opened = await open(kinder, "nova");
    assert.equal(opened.status, 200, opened.raw.slice(0, 300));
    assert.equal(opened.body.skill.skillId, "ccss-math.K.CC.A.1", "the first plain K lesson with Nova is counting to 100");
    assert.equal(exactKClosable("nova")[0]!.skillId, "ccss-math.K.CC.A.1", "and that is the lead exact-K pack's first closable skill, by the route's own resolver and planner");
    const plan = (await planRowFor(opened.body.sessionId)).document;
    const ref = plan.provenance.contentPackRefs[0];
    assert.equal(ref.packId ?? ref.id, "math-k-lessons-fall-2026");
    assert.match(JSON.stringify(await planCreatedAudit(opened.body.sessionId)), /"objectiveSource":"(k_rotation|derived_k_rotation)"/);

    // Teach first: the lesson opens with instruction, then guided work, and
    // independent work only after both.
    const steps = opened.body.steps as Step[];
    const phases = steps.map((s) => s.phase);
    const firstOf = (phase: string) => phases.indexOf(phase);
    assert.ok(firstOf("instruction") >= 0 && firstOf("guided_practice") > firstOf("instruction"), `phases: ${phases.join(", ")}`);
    assert.ok(firstOf("independent_practice") > firstOf("guided_practice"), `phases: ${phases.join(", ")}`);
    // No answer key leaves the server: a choice is an id and a label.
    assert.ok(!/"correct"\s*:/.test(opened.raw), "no keyed choice on the wire");
    for (const step of steps) for (const choice of step.choices ?? []) assert.deepEqual(Object.keys(choice).filter((k) => !["id", "label", "hearLabel", "say", "image", "imageAlt"].includes(k)), [], `${step.stepId}: a choice carries nothing that marks it right`);

    const { scored } = await workAndComplete(opened.body, "nova");
    assert.ok(scored >= 1, "the lesson recorded scored work");
    // The next plain launch moves on: the completed skill is not planned again.
    const next = await open(kinder, "nova");
    assert.equal(next.status, 200, next.raw.slice(0, 300));
    assert.notEqual(next.body.skill.skillId, "ccss-math.K.CC.A.1");
    writeReceipt("exemplar-plain-k-nova-counting", {
      entry: "plain kindergarten launch: POST /api/tutor/k-lessons/open with learnerId and tutorKey only",
      objective: { skillId: opened.body.skill.skillId, source: "rotation over the kindergarten-labelled packs" },
      pack: ref,
      phasesServed: phases,
      scoredAnswers: scored,
      nextPlainLaunch: next.body.skill.skillId,
    });
  });
});
