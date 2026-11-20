/**
 * K12-7 — the tutor-agent plan path on its real route handlers
 * (`POST …/agent/session/:id/plan | replan | outcome`) against real Postgres,
 * with production's content policy (draft tutor content denied). Synthetic
 * learners only.
 *
 * Agent sessions are seeded as `tutor_sessions` rows, exactly as the
 * neighbouring DB suites do: `POST /api/tutor/agent/session/open` is
 * certification-gated and answers 403 AGENTIC_DISABLED under the committed
 * production configuration (asserted below). The plan, replan and outcome
 * handlers under test are the mounted production handlers.
 *
 *   case 2 (tutor path)
 *     - the exact case: the grade-7 science graph objective
 *       `ngss.MS-PS2-2.g7` is planned as requested from
 *       `science-g7-lessons-fall-2026` (K12-9 Wave 3; review of record
 *       `owner-attested:2026-11-20`), pinned by content digest, citing no
 *       draft content. Before Wave 3 no pack taught it and this case recorded
 *       a refusal. The refusal is still certified on an objective no pack
 *       authors: typed `no_usable_content` naming the objective and what is
 *       missing; no plan row;
 *     - closest reviewed science slice with a prerequisite edge AND reviewed
 *       prerequisite teaching in the same pinned pack
 *       (`ngss.HS-PS3-1` ← `ngss.HS-PS2-1`, science-9-12): the objective is
 *       preserved, the reviewed edge is a prerequisite probe, a
 *       `prerequisite_gap` replan inserts a bridge segment on the prerequisite
 *       (supported evidence, never the target's) that RETURNS to the target
 *       segment, as a new plan version on the same pinned content;
 *     - remove the activity (an objective whose prerequisite the pack does not
 *       teach) or the edge (an objective with no prerequisite): the replan is
 *       an honest `refused` revision with its reason — no version is written.
 *   cross-path
 *     - a lesson-shell lesson prepared by learning-svc's REAL prepare route
 *       for a grade-3 Spark learner, then an agent session bound to that
 *       lesson run: the agent plan teaches the SAME objective, read from the
 *       server-held plan row; a client-sent objective is ignored. The two
 *       paths' loop shapes are recorded side by side.
 *   case 4 (Pre-K, tutor-svc side)
 *     - a PRE_K plan's observation-ladder probes, through the real outcome
 *       route: an unaided correct response is `independent`, a
 *       partner-assisted one stays `partner_assisted`, a probe nobody
 *       answered is `not_observed` (a state, not a score); a parent's
 *       observation is accepted, attributed to the adult, and creates NO
 *       ladder record.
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
import { getSeededPack } from "@aivo/content-pack";
import type { TutorLearningPlanV2 } from "@aivo/aivo-intelligence-contracts";
import { planPrekObservationKey, planPrekProbes } from "../src/lib/prek-probe-observations.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const TEST_FILE = "services/tutor-svc/tests/k12-7-agent-plan-paths.test.ts";

interface Harness {
  app: FastifyInstance;
  db: any;
  t: any;
  tenantId: string;
  learnerId: string;
  parentId: string;
  childUserId: string;
  auth: Record<string, unknown>;
  teardown: () => Promise<void>;
}

let h: Harness;
const priorEnv: Record<string, string | undefined> = {};

async function bootstrap(): Promise<Harness> {
  const t = await import("@aivo/db");
  const { registerLearningPlanRoutes } = await import("../src/routes/learningPlan.js");
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { db, teardown } = await t.provisionTestDatabase();
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db.insert(t.tenants).values({ name: `k127-agent-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(t.users).values({ tenantId: tenant.id, name: "Synthetic Parent", role: "PARENT", email: `k127-ap-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(t.users).values({ tenantId: tenant.id, name: "Synthetic Learner", role: "LEARNER", email: `k127-al-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner" } as any).returning();
  const harness: Harness = {
    app: Fastify({ logger: false }),
    db,
    t,
    tenantId: tenant.id,
    learnerId: learner.id,
    parentId: parent.id,
    childUserId: child.id,
    auth: { sub: parent.id, role: "PARENT", tenantId: tenant.id },
    teardown,
  };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = harness.auth;
  });
  registerLearningPlanRoutes(harness.app, db);
  registerAgentSessionRoutes(
    harness.app,
    db,
    {
      async callAiTurn() {
        throw new Error("no model in this suite");
      },
      async fetchBrainContext() {
        return { functioning_level_profile: { level: "STANDARD" }, grade_band: "7" };
      },
      async getCurriculumFocus() {
        return null;
      },
      async resolveMemoryConsent() {
        return { allowed: false };
      },
    },
    { composeParentNote: async () => null },
  );
  await harness.app.ready();
  return harness;
}

before(async () => {
  if (SKIP) return;
  for (const key of ["AIVO_DRAFT_TUTOR_CONTENT", "AIVO_FEATURE_TUTOR_AGENTIC_MODE", "TUTOR_AGENTIC_ENABLED", "AGENT_ENABLED_TUTORS"]) priorEnv[key] = process.env[key];
  process.env.AIVO_DRAFT_TUTOR_CONTENT = "deny"; // production's effective value
  delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE; // negative gate check: rollout flag unset
  delete process.env.TUTOR_AGENTIC_ENABLED;
  delete process.env.AGENT_ENABLED_TUTORS;
  h = await bootstrap();
});
after(async () => {
  if (SKIP) return;
  for (const [key, value] of Object.entries(priorEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await h.app.close();
  await h.teardown();
});

async function call(method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await h.app.inject({ method, url, payload });
  return { status: res.statusCode, body: res.json() as any, raw: res.body };
}

/** An agent session row (the open route is certification-gated; see the header). */
async function agentSession(opts: { tutorKey: string; band: string; lessonRunId?: string | null; learnerId?: string; tenantId?: string; startedAt?: Date }) {
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const state = { ...initialAgentState({ tutorKey: opts.tutorKey, negotiatedLevel: "STANDARD", deliveryLevel: opts.band, lessonRunId: opts.lessonRunId ?? null }), seq: 1 };
  const [row] = await h.db
    .insert(h.t.tutorSessions)
    .values({
      tenantId: opts.tenantId ?? h.tenantId,
      learnerId: opts.learnerId ?? h.learnerId,
      tutorSku: `AGENT_${opts.tutorKey.toUpperCase()}`,
      tutorName: opts.tutorKey,
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: opts.band, functioning_level_profile: { level: "STANDARD" } },
      messages: [],
      agentState: state,
      startedAt: opts.startedAt ?? new Date(Date.now() - 60_000),
    } as any)
    .returning();
  return row.id as string;
}

const planRows = (sessionId: string) => h.db.select().from(h.t.tutorLearningPlans).where(eq(h.t.tutorLearningPlans.sessionId, sessionId));

function segmentView(plan: TutorLearningPlanV2) {
  return plan.segments.map((s) => ({
    segmentId: s.segmentId,
    phase: s.phase,
    skillId: s.skillId,
    objectiveRole: s.objectiveRole ?? null,
    evidenceChannel: s.evidenceChannel,
    activityRefs: s.activityRefs,
    responseMethodOptions: s.responseMethodOptions,
    ...(s.returnToSegmentId ? { returnToSegmentId: s.returnToSegmentId } : {}),
  }));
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
        flags: {
          AIVO_DRAFT_TUTOR_CONTENT: process.env.AIVO_DRAFT_TUTOR_CONTENT ?? null,
          AIVO_FEATURE_TUTOR_AGENTIC_MODE: process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE ?? null,
          TUTOR_AGENTIC_ENABLED: process.env.TUTOR_AGENTIC_ENABLED ?? null,
          NODE_ENV: process.env.NODE_ENV ?? null,
        },
        observed: JSON.parse(body),
      },
      null,
      2,
    )}\n`,
  );
}

describe("K12-7 tutor-agent path — fail-closed gate", { skip: SKIP }, () => {
  it("without the rollout flag and evidence gate the agent session cannot be opened: typed 403", async () => {
    const r = await call("POST", "/api/tutor/agent/session/open", { learnerId: h.learnerId, tutorKey: "spark" });
    assert.equal(r.status, 403, r.raw.slice(0, 300));
    assert.equal(r.body.code, "AGENTIC_DISABLED");
    const sessions = await h.db.select().from(h.t.tutorSessions).where(and(eq(h.t.tutorSessions.learnerId, h.learnerId), eq(h.t.tutorSessions.sessionType, "agent_lesson")));
    assert.equal(sessions.length, 0, "no agent session row is created");
    writeReceipt("production-gate-agent-session-open", { route: "POST /api/tutor/agent/session/open", http: r.status, code: r.body.code, error: r.body.error });
  });
});

describe("K12-7 case 2 — grade-7 science on the tutor-agent plan path", { skip: SKIP }, () => {
  it("the exact case: a reviewed grade-7 science objective is planned as requested from its reviewed pack; an objective no pack authors is refused by name — never a substitute", async () => {
    // K12-9 Wave 3 authored this objective in science-g7-lessons-fall-2026.
    // Until then no reviewed pack taught it and this case recorded the typed
    // refusal; the refusal itself is kept below on an unauthored objective.
    const sessionId = await agentSession({ tutorKey: "spark", band: "7" });
    const objective = "ngss.MS-PS2-2.g7";
    const r = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { objectiveSkillIds: [objective] });
    assert.equal(r.status, 200, r.raw.slice(0, 400));
    const plan = r.body.plan as TutorLearningPlanV2;
    assert.deepEqual(plan.objective.skillIds, [objective], "the requested objective is planned, not a substitute");
    const packRef = plan.provenance.contentPackRefs[0]!;
    assert.equal(packRef.packId, "science-g7-lessons-fall-2026");
    assert.ok(packRef.contentDigest, "the plan pins the pack's content digest");
    assert.equal(packRef.draftSupplement, undefined, "no draft content is cited");
    assert.equal((await planRows(sessionId)).length, 1);

    // An objective that no pack authors (this id is not a graph skill) is still
    // refused with a typed error that names it, and no plan is written.
    const unauthored = "ngss.MS-UNAUTHORED.g7";
    const refusedSession = await agentSession({ tutorKey: "spark", band: "7" });
    const u = await call("POST", `/api/tutor/agent/session/${refusedSession}/plan`, { objectiveSkillIds: [unauthored] });
    assert.equal(u.status, 422, u.raw.slice(0, 400));
    assert.equal(u.body.code, "no_usable_content");
    assert.match(String(u.body.error), /ngss\.MS-UNAUTHORED\.g7 lacks/, "the refusal names the objective and what is missing");
    assert.equal((await planRows(refusedSession)).length, 0, "no plan — never a substitute objective");

    // With nothing requested, the planner derives one grade-7 science
    // objective from the same pack.
    const derived = await agentSession({ tutorKey: "spark", band: "7" });
    const d = await call("POST", `/api/tutor/agent/session/${derived}/plan`, {});
    assert.equal(d.status, 200, d.raw.slice(0, 400));
    const derivedPlan = d.body.plan as TutorLearningPlanV2;
    assert.equal(derivedPlan.objective.skillIds.length, 1);
    assert.equal(derivedPlan.provenance.contentPackRefs[0]?.packId, "science-g7-lessons-fall-2026");
    assert.equal((await planRows(derived)).length, 1);
    // The receipt keeps its name: it is this case's identifier in the K12-7
    // evidence packet, whatever the case now observes.
    writeReceipt("case2-tutor-grade7-science-exact-case-unavailable", {
      band: "7",
      contentPolicy: "AIVO_DRAFT_TUTOR_CONTENT=deny (production's effective value)",
      requestedObjective: { skillId: objective, http: r.status, skillIds: plan.objective.skillIds, packId: packRef.packId },
      unauthoredObjective: { skillId: unauthored, http: u.status, code: u.body.code, error: u.body.error },
      derivedObjective: { http: d.status, skillIds: derivedPlan.objective.skillIds },
      plansWritten: 2,
    });
  });

  it("closest reviewed science slice: objective kept, reviewed edge probed, a prerequisite_gap replan bridges on the prerequisite and returns to the target", async () => {
    const objective = "ngss.HS-PS3-1";
    const prerequisite = "ngss.HS-PS2-1";
    const sessionId = await agentSession({ tutorKey: "spark", band: "10" });
    const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { objectiveSkillIds: [objective] });
    assert.equal(planned.status, 200, planned.raw.slice(0, 400));
    const plan = planned.body.plan as TutorLearningPlanV2;
    assert.deepEqual(plan.objective.skillIds, [objective]);
    const packRef = plan.provenance.contentPackRefs[0]!;
    assert.equal(packRef.packId, "science-9-12-fall-2026");
    assert.ok(packRef.contentDigest, "the plan pins the reviewed pack's content digest");
    assert.equal(packRef.draftSupplement, undefined, "no draft content is cited");
    assert.ok(plan.prerequisiteProbes.some((p) => p.skillId === prerequisite && typeof p.activityRef === "string"), "the reviewed edge is a prerequisite probe with a reviewed check");
    for (const phase of ["concept", "guided_practice", "independent_practice", "transfer", "reflection"]) {
      assert.ok(plan.segments.some((s) => s.phase === phase && s.skillId === objective), `the target loop has a ${phase} segment`);
    }
    const target = plan.segments.find((s) => s.phase === "concept" && s.skillId === objective)!;

    const replan = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, {
      targetSegmentId: target.segmentId,
      reason: "prerequisite_gap",
      basePlanVersion: 1,
      requestId: "k127-bridge-1",
    });
    assert.equal(replan.status, 200, replan.raw.slice(0, 400));
    const revision = replan.body.revision;
    assert.equal(revision.disposition, "inserted", "a bridge always inserts — the target loop is not shortened");
    assert.equal(revision.newPlanVersion, 2);
    const bridge = revision.newSegments[0];
    assert.equal(bridge.skillId, prerequisite, "the bridge teaches the prerequisite");
    assert.equal(bridge.objectiveRole, "prerequisite_bridge");
    assert.equal(bridge.evidenceChannel, "supported", "bridge evidence is supported, never the target's independent evidence");
    assert.equal(bridge.returnToSegmentId, target.segmentId, "the bridge returns to the original goal");
    assert.ok(revision.changes.includes("prerequisite") && revision.changes.includes("skill"));
    const pack = getSeededPack(packRef.packId)!;
    for (const ref of bridge.activityRefs) {
      const activity = pack.activities.find((a) => a.id === ref)!;
      assert.equal(activity.skillId, prerequisite, `${ref} is reviewed prerequisite teaching from the pinned pack`);
    }
    const rows = await planRows(sessionId);
    assert.deepEqual(rows.map((r: any) => `${r.planVersion}:${r.status}`).sort(), ["1:superseded", "2:active"]);
    const v2 = rows.find((r: any) => r.planVersion === 2).document as TutorLearningPlanV2;
    assert.deepEqual(v2.objective.skillIds, [objective], "the objective is unchanged by the bridge");
    assert.deepEqual(v2.provenance.contentPackRefs[0], packRef, "the new version stays on the pinned content");
    const order = v2.segments.map((s) => s.segmentId);
    assert.ok(order.indexOf(bridge.segmentId) < order.indexOf(target.segmentId), "the bridge runs before the segment it returns to");

    writeReceipt("case2-tutor-reviewed-science-bridge-and-return", {
      objective,
      reviewedPrerequisiteEdge: `${objective} -> ${prerequisite}`,
      pinnedContent: packRef,
      planV1: { prerequisiteProbes: plan.prerequisiteProbes, segments: segmentView(plan), masteryCriteria: plan.masteryCriteria, retentionSchedule: plan.retentionSchedule },
      replan: { reason: "prerequisite_gap", disposition: revision.disposition, newPlanVersion: revision.newPlanVersion, changes: revision.changes, bridgeSegment: bridge },
      planV2: { objective: v2.objective.skillIds, segmentOrder: order },
      note: "grade 10 objective with a grade 9 prerequisite: the closest science slice whose prerequisite is taught by the same reviewed pack. No grade-6..8 science objective closes a loop from reviewed content.",
    });
  });

  it("remove the activity or the edge: the prerequisite_gap replan is an honest refused revision; nothing is written", async () => {
    const cases = [
      { label: "edge exists, pack has no teaching for it", objective: "ngss.3-ESS2-1", band: "3" },
      { label: "no prerequisite edge", objective: "ngss.3-LS1-1", band: "3" },
    ];
    const observed: Record<string, unknown>[] = [];
    for (const c of cases) {
      const sessionId = await agentSession({ tutorKey: "spark", band: c.band });
      const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { objectiveSkillIds: [c.objective] });
      assert.equal(planned.status, 200, `${c.label}: ${planned.raw.slice(0, 300)}`);
      const plan = planned.body.plan as TutorLearningPlanV2;
      const target = plan.segments.find((s) => s.phase === "concept")!;
      const r = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, {
        targetSegmentId: target.segmentId,
        reason: "prerequisite_gap",
        basePlanVersion: 1,
        requestId: `k127-refuse-${c.band}-${c.objective.length}`,
      });
      assert.equal(r.status, 200, `${c.label}: ${r.raw.slice(0, 300)}`);
      assert.equal(r.body.revision.disposition, "refused", c.label);
      assert.match(String(r.body.revision.refusalReason), /carries no usable teaching for a prerequisite/, c.label);
      assert.equal(r.body.revision.newPlanVersion, 1, `${c.label}: the plan version does not move`);
      const rows = await planRows(sessionId);
      assert.deepEqual(rows.map((row: any) => `${row.planVersion}:${row.status}`), ["1:active"], `${c.label}: no new version`);
      observed.push({ case: c.label, objective: c.objective, prerequisiteProbes: plan.prerequisiteProbes, revision: { disposition: r.body.revision.disposition, refusalReason: r.body.revision.refusalReason } });
    }
    writeReceipt("case2-tutor-bridge-unavailable-refused", { cases: observed });
  });
});

describe("K12-7 cross-path — one objective through the lesson shell and the tutor agent", { skip: SKIP }, () => {
  it("an agent session bound to a real lesson-shell lesson run plans that lesson's objective; the two loops are recorded side by side", async () => {
    // The lesson-shell side: learning-svc's REAL prepare route, same database.
    const { initKeys, signJWT } = await import("@aivo/security");
    await initKeys();
    const { buildApp } = await import("../../learning-svc/src/index.js");
    const learningApp = await buildApp();
    await learningApp.ready();
    try {
      const t = h.t;
      const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const [tenant] = await h.db.insert(t.tenants).values({ name: `k127-x-${stamp}`, type: "B2C_FAMILY" } as any).returning();
      const [parent] = await h.db.insert(t.users).values({ tenantId: tenant.id, name: "Synthetic Parent", role: "PARENT", email: `k127-xp-${stamp}@test.local` } as any).returning();
      const [child] = await h.db.insert(t.users).values({ tenantId: tenant.id, name: "Synthetic Learner", role: "LEARNER", email: `k127-xl-${stamp}@test.local` } as any).returning();
      const alignment = { grade_band: "3", delivery_level: "3" };
      const [learner] = await h.db.insert(t.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "3", curriculumAlignment: alignment } as any).returning();
      await h.db.insert(t.brainStates).values({ tenantId: tenant.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [], curriculumAlignment: alignment, approvalStatus: "approved", version: 1 } as any);
      await h.db.insert(t.learnerProfiles).values({ learnerId: learner.id, tenantId: tenant.id, thetaPlacement: 0, subjectThetas: {} } as any);
      await h.db.insert(t.subscriptions).values({ tenantId: tenant.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
      const token = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });

      const prep = await learningApp.inject({ method: "POST", url: "/api/learning/lesson-shell/prepare", headers: { authorization: `Bearer ${token}` }, payload: { learnerId: learner.id, tutorSlug: "spark" } });
      const prepared = prep.json() as any;
      assert.equal(prepared.status, "ready", prep.body.slice(0, 300));
      const lessonRunId = prepared.sessionId as string;
      const [lessonPlan] = await h.db.select().from(t.adaptiveLessonPlans).where(eq(t.adaptiveLessonPlans.lessonSessionId, lessonRunId));
      const [lessonSession] = await h.db.select().from(t.lessonSessions).where(eq(t.lessonSessions.id, lessonRunId));
      const shell = (lessonSession.sessionData as any).lessonShell;
      const shellObjective = lessonPlan.instructionContract.skills.targetSkill.id as string;
      assert.equal(shell.servedRole, "target", "the lesson shell serves a lesson bound to its objective");

      // The tutor-agent side: a session bound to that lesson run.
      h.auth = { sub: parent.id, role: "PARENT", tenantId: tenant.id };
      const sessionId = await agentSession({ tutorKey: "spark", band: "3", lessonRunId, learnerId: learner.id, tenantId: tenant.id });
      const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, { objectiveSkillIds: ["ngss.3-ESS2-1"] });
      assert.equal(planned.status, 200, planned.raw.slice(0, 400));
      const plan = planned.body.plan as TutorLearningPlanV2;
      assert.deepEqual(plan.objective.skillIds, [shellObjective], "the agent plan teaches the lesson run's objective; the client's objective is ignored");
      const audits = await h.db.select().from(t.auditEvents).where(eq(t.auditEvents.eventType, "TUTOR_LEARNING_PLAN_CREATED"));
      assert.match(JSON.stringify((audits as any[]).find((a) => JSON.stringify(a).includes(sessionId))), /"objectiveSource":"lesson_run"/);

      const stagesOf = (steps: any[]) => [...new Set(steps.map((s) => s.stage))];
      writeReceipt("cross-path-shared-objective-side-by-side", {
        learner: { enrolledGrade: "3", deliveryLevel: "3", functioningLevel: "STANDARD", tutor: "spark" },
        sharedObjective: shellObjective,
        lessonShell: {
          route: "POST /api/learning/lesson-shell/prepare",
          objectiveSelection: { source: "sequencer walk", reasonCodes: (await h.db.select().from(t.adaptiveNextActionDecisions).where(eq(t.adaptiveNextActionDecisions.lessonSessionId, lessonRunId)))[0]?.selectionReasonCodes },
          contentSource: { kind: "authored lesson-shell template", templateId: shell.templateId, lessonVersion: shell.lessonVersion, pin: shell.servedContentPin, contentSource: prepared.contentSource, generationMode: prepared.generationMode },
          loop: { stages: stagesOf(shell.lesson.steps), steps: shell.lesson.steps.map((s: any) => `${s.id}:${s.stage}:${s.kind}${s.isCheck ? ":check" : ""}`) },
          servingQualification: prepared.servingQualification,
          targetStatus: lessonPlan.targetStandard.targetStatus,
          bridge: lessonPlan.prerequisiteBridge,
          masteryEvidencePlan: lessonPlan.masteryEvidencePlan,
          pinned: {
            contractDigest: lessonPlan.contractDigest,
            plannerVersion: lessonPlan.plannerVersion,
            profileRevisionId: lessonPlan.profileRevisionId,
            accessPlanVersion: lessonSession.accessPlanVersion,
            brainVersion: lessonSession.brainVersion,
            contentHash: lessonSession.contentHash,
          },
        },
        tutorAgent: {
          route: "POST /api/tutor/agent/session/:sessionId/plan",
          objectiveSelection: { source: "lesson_run (server-held plan row); client objective ignored" },
          contentSource: { kind: "reviewed content pack", ...plan.provenance.contentPackRefs[0] },
          loop: { phases: [...new Set(plan.segments.map((s) => s.phase))], segments: segmentView(plan) },
          prerequisiteProbes: plan.prerequisiteProbes,
          masteryCriteria: plan.masteryCriteria,
          transferCriteria: plan.transferCriteria,
          retentionSchedule: plan.retentionSchedule,
          learnerAccess: plan.learnerAccess,
          pinned: {
            plannerVersion: plan.provenance.plannerVersion,
            pedagogyPackVersion: plan.provenance.pedagogyPackVersion,
            tutorProfileVersion: plan.provenance.tutorProfileVersion,
            adaptiveStateDigest: plan.provenance.adaptiveStateDigest,
            skillGraphRefs: plan.provenance.skillGraphRefs,
          },
        },
      });
    } finally {
      h.auth = { sub: h.parentId, role: "PARENT", tenantId: h.tenantId };
      await learningApp.close();
    }
  });
});

describe("K12-7 case 4 — Pre-K observation ladder through the real outcome route", { skip: SKIP }, () => {
  it("unaided = independent; partner-assisted stays partner_assisted; an unanswered probe is not_observed; a parent's observation is attributed and makes no ladder record", async () => {
    const sessionId = await agentSession({ tutorKey: "nova", band: "PRE_K" });
    const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, {});
    assert.equal(planned.status, 200, planned.raw.slice(0, 400));
    const plan = planned.body.plan as TutorLearningPlanV2;
    const packRef = plan.provenance.contentPackRefs[0]!;
    const pack = getSeededPack(packRef.packId)!;
    assert.equal(pack.gradeBand, "PRE_K", "a PRE_K learner is planned from a PRE_K-labelled reviewed pack");
    const probes = planPrekProbes(plan, pack);
    // One probe point per SEGMENT for this case (observations are keyed by segment).
    const bySegment = [...new Map(probes.map((p) => [p.segmentId, p])).values()];
    assert.ok(bySegment.length >= 3, `the plan exposes observation-ladder probe points on ${bySegment.length} segments`);
    const [independentProbe, partnerProbe, unansweredProbe] = bySegment;

    const receipt = async (probe: (typeof probes)[number]) => {
      const [row] = await h.db
        .insert(h.t.tutorScoringReceipts)
        .values({
          tenantId: h.tenantId,
          learnerId: h.learnerId,
          sessionId,
          tutorKey: "nova",
          surfaceId: "k127-prek-surface",
          segmentId: probe.segmentId,
          activityId: probe.activityId,
          contentPackId: packRef.packId,
          contentPackVersion: packRef.version,
          scoringMode: "exact",
          correct: true,
          score: 1,
          responseDigest: "b".repeat(64),
        } as any)
        .returning();
      return row.id as string;
    };
    const independentReceipt = await receipt(independentProbe!);
    const partnerReceipt = await receipt(partnerProbe!);
    const adultSegment = plan.segments.find((s) => s.phase === "independent_practice" && s.masterySignal)!;
    assert.ok(adultSegment, "the plan has an independent-practice segment with a mastery criterion");

    const outcome = await call("POST", `/api/tutor/agent/session/${sessionId}/outcome`, {
      observations: [
        { segmentId: independentProbe!.segmentId, receipt: { kind: "surface_submit", receiptId: independentReceipt } },
        { segmentId: partnerProbe!.segmentId, receipt: { kind: "surface_submit", receiptId: partnerReceipt }, responseMethod: "partner_assisted" },
      ],
      // A parent's own observation, on the plan's independent-practice segment.
      adultObservations: [{ segmentId: adultSegment.segmentId, result: "demonstrated" }],
    });
    assert.equal(outcome.status, 200, outcome.raw.slice(0, 500));
    assert.ok(outcome.body.prekProbeObservations, "the response states the Pre-K evidence that was enqueued");

    const rows = (await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, sessionId))) as any[];
    const probeRows = rows.filter((r) => r.eventType === "tutor.prek_probe_observations");
    assert.ok(probeRows.length >= 1, "ladder observations ride the outcome transaction as outbox rows");
    for (const r of probeRows) assert.equal(r.audience, "assessment-svc", "addressed to assessment-svc's intake");
    // Each ladder record carries its own idempotency key: <session>:segment:<segmentId>:<skillId>.
    const ladder = probeRows.flatMap((r) => (r.payload.observations as any[]).map((o) => ({ skillId: o.skillId, activityRef: o.activityRef, level: o.level, key: o.idempotencyKey as string })));
    const keyOf = (probe: (typeof probes)[number]) => planPrekObservationKey(sessionId, probe.segmentId, probe.skillId);
    const levelFor = (probe: (typeof probes)[number]) => ladder.find((o) => o.key === keyOf(probe))?.level ?? null;
    assert.equal(levelFor(independentProbe!), "independent");
    assert.equal(levelFor(partnerProbe!), "partner_assisted", "a partner-assisted response keeps its status — never independent");
    assert.equal(levelFor(unansweredProbe!), "not_observed", "an unanswered probe is a state, not a score");
    assert.equal(ladder.length, probes.length, "one ladder record per probe point — the parent's observation added none");
    const answeredSegments = new Set([independentProbe!.segmentId, partnerProbe!.segmentId]);
    for (const probe of probes) {
      if (!answeredSegments.has(probe.segmentId)) assert.equal(levelFor(probe), "not_observed", `${probe.segmentId}/${probe.activityId}: nothing was observed on its segment`);
    }
    assert.ok(!ladder.some((o) => !["independent", "prompted", "partner_assisted", "not_observed"].includes(o.level)));

    // The parent's observation is in the record, attributed to an adult, and never independent mastery.
    const [record] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, sessionId));
    const evidence = [...record.document.masteryEvidence, ...record.document.transferEvidence] as any[];
    const adult = evidence.filter((e) => e.signalSources.includes("adult_observation"));
    assert.ok(adult.length >= 1, "the parent's observation is recorded");
    for (const e of adult) assert.notEqual(e.evidenceChannel, "independent", "an adult observation never counts as independent evidence");
    const audits = await h.db.select().from(h.t.auditEvents).where(eq(h.t.auditEvents.eventType, "TUTOR_OUTCOME_RECORD_WRITTEN"));
    const audit = (audits as any[]).find((a) => JSON.stringify(a).includes(sessionId));
    assert.ok(audit, "the outcome write is audited");
    assert.match(JSON.stringify(audit), /"adultObservations":1/);
    assert.match(JSON.stringify(audit), new RegExp(h.parentId), "the audit names the adult who recorded it");
    assert.equal(outcome.body.masterySummary.criteriaMet, false, "nothing here is a mastery claim");

    // D-10 (fixed): an adult observation on a non-criterion segment (such as
    // prerequisite_check) is accepted as `supportedContextObservations`
    // (evidenceChannel: "supported", signalSources: ["adult_observation"])
    // without touching masteryEvidence or certifying mastery.
    const noCriterion = plan.segments.find((s) => !s.masterySignal)!;
    const other = await agentSession({ tutorKey: "nova", band: "PRE_K" });
    const otherPlan = await call("POST", `/api/tutor/agent/session/${other}/plan`, {});
    assert.equal(otherPlan.status, 200);
    const nonCriterionSeg = (otherPlan.body.plan as TutorLearningPlanV2).segments.find(
      (s) => s.phase === noCriterion.phase && !s.masterySignal,
    )!;
    const accepted = await call("POST", `/api/tutor/agent/session/${other}/outcome`, {
      observations: [],
      adultObservations: [{ segmentId: nonCriterionSeg.segmentId, result: "demonstrated" }],
    });
    assert.equal(accepted.status, 200, accepted.raw.slice(0, 400));
    assert.equal(accepted.body.masterySummary.criteriaMet, false);
    const [otherRecord] = await h.db.select().from(h.t.tutorOutcomeRecords).where(eq(h.t.tutorOutcomeRecords.sessionId, other));
    assert.ok(otherRecord, "outcome record is persisted with supportedContextObservations");
    assert.equal(otherRecord.document.masteryEvidence.length, 0, "non-criterion adult observation never enters masteryEvidence");
    assert.equal(otherRecord.document.supportedContextObservations?.length, 1);
    assert.equal(otherRecord.document.supportedContextObservations[0].segmentId, nonCriterionSeg.segmentId);
    assert.equal(otherRecord.document.supportedContextObservations[0].evidenceChannel, "supported");
    assert.deepEqual(otherRecord.document.supportedContextObservations[0].signalSources, ["adult_observation"]);
    assert.equal(otherRecord.document.supportedContextObservations[0].result, "demonstrated");
    const otherOutbox = (await h.db.select().from(h.t.adaptiveEventOutbox).where(eq(h.t.adaptiveEventOutbox.aggregateId, other))) as any[];
    const otherProbeRows = otherOutbox.filter((r) => r.eventType === "tutor.prek_probe_observations");
    const otherLadder = otherProbeRows.flatMap((r) => r.payload.observations as Array<{ level: string; idempotencyKey: string }>);
    assert.equal(
      otherLadder.length,
      probes.length,
      "adult-only supported context observation adds no extra Pre-K ladder entry beyond the plan's probes",
    );
    assert.ok(
      otherLadder.every((o) => o.level === "not_observed"),
      "adult observation never produces a demonstrated (independent/prompted/partner_assisted) ladder entry",
    );

    writeReceipt("case4-prek-observation-ladder", {
      d10SupportedContext: {
        segmentPhaseWithoutCriterion: noCriterion.phase,
        http: accepted.status,
        supportedContextObservations: otherRecord.document.supportedContextObservations,
        masteryEvidenceCount: otherRecord.document.masteryEvidence.length,
        criteriaMet: accepted.body.masterySummary.criteriaMet,
      },
      plan: { pack: packRef, objective: plan.objective.skillIds, probePoints: probes.length },
      observations: {
        unaidedCorrect: { level: levelFor(independentProbe!) },
        partnerAssistedCorrect: { level: levelFor(partnerProbe!) },
        unansweredProbeWithParentObservation: { level: levelFor(unansweredProbe!) },
      },
      outbox: probeRows.map((r) => ({ eventType: r.eventType, audience: r.audience, idempotencyKey: r.idempotencyKey, observations: r.payload.observations.map((o: any) => ({ skillId: o.skillId, level: o.level })) })),
      parentObservation: { recordedAs: adult.map((e) => ({ signalSources: e.signalSources, evidenceChannel: e.evidenceChannel, result: e.result })), auditedAdultObservations: 1 },
      masterySummaryCriteriaMet: outcome.body.masterySummary.criteriaMet,
      notProvenHere: "prompted (hints/scaffolds) is derived only from lesson-shell sibling rows — see prek-probe-observations.test.ts; the effect on the next play recommendation lives in assessment-svc (prek-observation-evidence.test.ts)",
    });
  });
});

describe("K12-7 Section F — cross-pack prerequisite bridge routing & return", { skip: SKIP }, () => {
  const CASES = [
    {
      label: "csta.depth.2.NI.04 <- csta.depth.1.DA.05",
      tutorKey: "pixel",
      band: "2",
      objective: "csta.depth.2.NI.04",
      prerequisite: "csta.depth.1.DA.05",
      primaryPack: "coding-2-depth-fall-2026",
      prereqPack: "coding-1-depth-fall-2026",
    },
    {
      label: "ccss-ela.2.RF.3b <- ccss-ela.1.RF.3c",
      tutorKey: "sage",
      band: "2",
      objective: "ccss-ela.2.RF.3b",
      prerequisite: "ccss-ela.1.RF.3c",
      primaryPack: "ela-2-foundations-fall-2026",
      prereqPack: "ela-1-foundations-fall-2026",
    },
    {
      label: "ccss-math.2.NBT.A.1 <- ccss-math.1.NBT.B.2 (grade-1 rung of 2.NBT.B.5)",
      tutorKey: "nova",
      band: "2",
      objective: "ccss-math.2.NBT.A.1",
      prerequisite: "ccss-math.1.NBT.B.2",
      primaryPack: "math-2-fall-2026",
      prereqPack: "math-1-fall-2026",
    },
  ] as const;

  for (const c of CASES) {
    it(`bridges ${c.label} across packs and returns to the target concept`, async () => {
      const sessionId = await agentSession({ tutorKey: c.tutorKey, band: c.band });
      const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, {
        objectiveSkillIds: [c.objective],
      });
      assert.equal(planned.status, 200, `${c.label}: ${planned.raw.slice(0, 400)}`);
      const plan = planned.body.plan as TutorLearningPlanV2;
      assert.deepEqual(plan.objective.skillIds, [c.objective]);
      assert.equal(plan.provenance.contentPackRefs[0]!.packId, c.primaryPack);

      const probeSeg = plan.segments.find(
        (s) => s.phase === "prerequisite_check" && s.skillId === c.prerequisite,
      );
      assert.ok(probeSeg, `${c.label}: plans prerequisite_check for ${c.prerequisite}`);
      const targetConcept = plan.segments.find(
        (s) => s.phase === "concept" && s.objectiveRole === "target" && s.skillId === c.objective,
      )!;
      assert.ok(targetConcept, `${c.label}: missing target concept segment`);

      const replan = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, {
        targetSegmentId: probeSeg!.segmentId,
        reason: "prerequisite_gap",
        basePlanVersion: 1,
        requestId: `sec-f-${c.tutorKey}-${c.objective.length}`,
      });
      assert.equal(replan.status, 200, `${c.label}: ${replan.raw.slice(0, 400)}`);
      const revision = replan.body.revision;
      assert.equal(revision.disposition, "inserted", c.label);
      assert.equal(revision.newPlanVersion, 2);
      assert.equal(revision.newSegments.length, 2, `${c.label}: inserts [concept, guided_practice] bridge loop`);
      for (const seg of revision.newSegments) {
        assert.equal(seg.skillId, c.prerequisite);
        assert.equal(seg.objectiveRole, "prerequisite_bridge");
        assert.equal(seg.evidenceChannel, "supported");
        assert.equal(seg.returnToSegmentId, targetConcept.segmentId);
      }
      assert.deepEqual(
        revision.newSegments.map((s: any) => s.phase),
        ["concept", "guided_practice"],
      );
      assert.ok(
        revision.addedContentPackRefs?.some((r: any) => r.packId === c.prereqPack),
        `${c.label}: revision records added prerequisite pack ${c.prereqPack}`,
      );

      const rows = await planRows(sessionId);
      const v2 = rows.find((r: any) => r.planVersion === 2).document as TutorLearningPlanV2;
      assert.deepEqual(v2.objective.skillIds, [c.objective], "objective preserved across cross-pack bridge");
      assert.equal(v2.objective.gradeBand, c.band, "grade band preserved across cross-pack bridge");
      assert.equal(v2.enrolledGradeBand, plan.enrolledGradeBand, "enrolledGradeBand preserved across cross-pack bridge");
      assert.ok(
        v2.provenance.contentPackRefs.some((r) => r.packId === c.prereqPack),
        "v2 provenance includes the prerequisite pack for subsequent outcome verification",
      );
      const order = v2.segments.map((s) => s.segmentId);
      assert.ok(
        order.indexOf(probeSeg!.segmentId) < order.indexOf(revision.newSegments[0].segmentId) &&
          order.indexOf(revision.newSegments[1].segmentId) < order.indexOf(targetConcept.segmentId),
        "bridge segments run after the failed probe and before returning to the target concept",
      );
    });
  }

  it("ccss-math.2.NBT.B.5 bridges first to its in-pack prerequisite ccss-math.2.NBT.A.1 and returns", async () => {
    const sessionId = await agentSession({ tutorKey: "nova", band: "2" });
    const planned = await call("POST", `/api/tutor/agent/session/${sessionId}/plan`, {
      objectiveSkillIds: ["ccss-math.2.NBT.B.5"],
    });
    assert.equal(planned.status, 200, planned.raw.slice(0, 400));
    const plan = planned.body.plan as TutorLearningPlanV2;
    const targetConcept = plan.segments.find((s) => s.phase === "concept" && s.skillId === "ccss-math.2.NBT.B.5")!;
    const probeSeg = plan.segments.find((s) => s.phase === "prerequisite_check" && s.skillId === "ccss-math.2.NBT.A.1")!;
    assert.ok(probeSeg);
    const replan = await call("POST", `/api/tutor/agent/session/${sessionId}/replan`, {
      targetSegmentId: probeSeg.segmentId,
      reason: "prerequisite_gap",
      basePlanVersion: 1,
      requestId: "sec-f-math-2nbtb5",
    });
    assert.equal(replan.status, 200, replan.raw.slice(0, 400));
    assert.equal(replan.body.revision.disposition, "inserted");
    assert.equal(replan.body.revision.newSegments[0].skillId, "ccss-math.2.NBT.A.1");
    assert.equal(replan.body.revision.newSegments[0].objectiveRole, "prerequisite_bridge");
    assert.equal(replan.body.revision.newSegments[0].returnToSegmentId, targetConcept.segmentId);
  });
});

