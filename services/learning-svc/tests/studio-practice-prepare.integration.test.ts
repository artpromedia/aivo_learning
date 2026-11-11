/**
 * studio-practice/v1 through the real prepare route — real Postgres,
 * authored_only, generation unavailable, synthetic learners.
 *
 * Each teaching-studio kind that no authored lesson reaches has a compiled,
 * unscored practice lesson for one mapped skill. This suite serves every
 * one of them the way a learner reaches it (an objective bound by topic
 * intake, `objectiveGraphSkillId`), with the rollout gate on, and reads the
 * result from the stored session and the learner wire. It also proves the
 * gate (off: nothing changes), the evidence policy (practice only), and a
 * complete walk to the server-confirmed completion for every tutor.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { signJWT } from "@aivo/security";
import {
  STUDIO_PRACTICE_MANIFEST,
  correctAnswerFor,
  studioPracticeTemplateId,
  teachingSegmentOwner,
  type ServedContentPin,
  type Step,
  type StudioPracticeEntry,
  type TeachingAttachmentOutcome,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const FLAG = "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS";

let app: any;
let db: any;
let closeDb: any;
const realFetch = globalThis.fetch;
const outbound: string[] = [];

interface Family { tenantId: string; learnerId: string; parentToken: string }

async function seedFamily(grade: string): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, learnerAdaptiveProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `sp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `sp-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `sp-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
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

const gradeFor = (entry: StudioPracticeEntry) => (entry.gradeBand === "PRE_K" ? "K" : entry.gradeBand);

async function prepare(fam: Family, tutorSlug: string, extra: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug, mode: "lesson", ...extra },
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
  process.env[FLAG] = "true";
  globalThis.fetch = (async (input: any) => {
    outbound.push(String(typeof input === "string" ? input : input?.url ?? input));
    throw new Error("outbound calls are unavailable in the studio practice suite");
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
  delete process.env[FLAG];
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function answer(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

/** Every (tutor, kind) the route served as a practice lesson in this run. */
const routeServed = new Set<string>();
/**
 * Every (tutor, kind) whose practice lesson the route did NOT serve because
 * the tutor has no authored lesson at that grade. A practice lesson stands in
 * for a band pick, never for an empty catalogue: the tutor list shows the
 * tutor as unavailable there and prepare must agree with it.
 */
const routeNoInventory = new Set<string>();

test("gate off: an objective for a practice-only skill is served exactly as before", { skip: SKIP }, async () => {
  process.env[FLAG] = "false";
  try {
    for (const entry of [STUDIO_PRACTICE_MANIFEST[0]!, STUDIO_PRACTICE_MANIFEST[40]!, STUDIO_PRACTICE_MANIFEST[100]!]) {
      const fam = await seedFamily(gradeFor(entry));
      const res = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId });
      const row = res.body.sessionId ? await sessionRow(res.body.sessionId) : null;
      const templateId = (row?.sessionData as any)?.lessonShell?.templateId ?? null;
      assert.ok(!String(templateId ?? "").includes(".studio-practice."), `${entry.tutor}/${entry.kind}: served ${templateId} with the gate off`);
    }
  } finally {
    process.env[FLAG] = "true";
  }
});

test("gate on: a practice lesson is served for its skill, with its studio, as practice only, wherever the tutor has authored lessons at that grade", { skip: SKIP }, async () => {
  for (const entry of STUDIO_PRACTICE_MANIFEST) {
    const where = `${entry.tutor}/${entry.kind}`;
    const fam = await seedFamily(gradeFor(entry));
    const res = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId });
    if (res.body.status === "empty_curriculum") {
      // No authored lesson for this tutor at this grade: nothing is served,
      // a practice lesson included, and no session is opened.
      assert.equal(res.body.sessionId ?? null, null, where);
      routeNoInventory.add(`${entry.tutor}:${entry.kind}`);
      continue;
    }
    assert.equal(res.body.status, "ready", `${where}: ${JSON.stringify(res.body).slice(0, 300)}`);
    assert.equal(res.body.contentSource, "authored", where);
    assert.equal(res.body.generationMode, "authored_only", where);

    const row = await sessionRow(res.body.sessionId);
    const shell = (row.sessionData as any).lessonShell;
    assert.equal(shell.templateId, studioPracticeTemplateId(entry), where);
    // Bound to the objective the learner came in with, not an unbound band pick.
    assert.equal(shell.objectiveBinding, "target", where);
    // Practice only: the session carries the evidence role that keeps it out of graph evidence.
    assert.equal(shell.evidenceRole, "practice_only", where);
    assert.deepEqual(shell.graphSkillIds, [entry.skillId], where);

    const gate = row.qualityGateResult as { teachingAttachment: TeachingAttachmentOutcome; servedContentPin: ServedContentPin };
    assert.equal(gate.teachingAttachment.status, "attached", `${where}: ${gate.teachingAttachment.reason}`);
    assert.equal(gate.teachingAttachment.kind, entry.kind, where);
    assert.equal(gate.teachingAttachment.boundSkillId, entry.skillId, where);
    assert.equal(gate.teachingAttachment.modelSource, "bound", where);
    assert.equal(gate.servedContentPin.teaching.kind, entry.kind, where);

    // The wire: the studio is mounted on the teach step and owned by this tutor.
    const wire = res.body.lesson as { title: string; steps: { id: string; stage: string; teaching?: unknown; choices?: { correct?: boolean }[] }[] };
    assert.equal(wire.title, entry.title, where);
    const owner = teachingSegmentOwner(wire.steps.find((step) => step.id === "sp-model")?.teaching);
    assert.ok(owner, `${where}: no valid, owned studio on the wire`);
    assert.equal(owner!.tutor, entry.tutor, where);
    assert.equal(owner!.kind, entry.kind, where);
    assert.deepEqual([...new Set(wire.steps.map((step) => step.stage))], ["ready", "learn", "guided", "practice", "show", "reflect"], where);
    assert.doesNotMatch(JSON.stringify(wire), /"correct":\s*true/, `${where}: a keyed choice is on the learner wire`);
    routeServed.add(`${entry.tutor}:${entry.kind}`);
  }
  assert.equal(routeServed.size + routeNoInventory.size, 126);
  console.log(`studio practice: served ${routeServed.size}; no authored lesson at that grade: ${[...routeNoInventory].sort().join(", ")}`);
  assert.ok(routeServed.size > routeNoInventory.size * 5, `served ${routeServed.size}, no inventory ${routeNoInventory.size}`);
});

test("a learner can walk a practice lesson to the server-confirmed completion, and it records no skill-graph evidence", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // One lesson per tutor.
  const perTutor = new Map<string, StudioPracticeEntry>();
  for (const entry of STUDIO_PRACTICE_MANIFEST) {
    if (!perTutor.has(entry.tutor) && routeServed.has(`${entry.tutor}:${entry.kind}`)) perTutor.set(entry.tutor, entry);
  }
  assert.equal(perTutor.size, 14);

  for (const entry of perTutor.values()) {
    const where = `${entry.tutor}/${entry.kind}`;
    const fam = await seedFamily(gradeFor(entry));
    const prep = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId });
    assert.equal(prep.body.status, "ready", where);
    const sessionId = prep.body.sessionId as string;
    const stored = ((await sessionRow(sessionId)).sessionData as any).lessonShell.lesson as { steps: Step[] };

    // Answer every step the way the shell's own inverse does. On the one
    // ladder step that is "the first accepted chip"; every chip is accepted.
    let completed = false;
    let moved = 0;
    for (const step of stored.steps) {
      const res = await answer(fam, sessionId, {
        stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `sp-${sessionId}-${step.id}`,
      });
      assert.equal(res.status, 200, `${where}: answer ${step.id} -> ${JSON.stringify(res.body).slice(0, 300)}`);
      assert.notEqual(res.body.result, "incorrect", `${where}/${step.id}`);
      moved += Number(res.body.masteryDelta ?? 0);
      if (res.body.completed) completed = true;
    }
    assert.equal(completed, true, `${where}: the lesson never completed`);
    assert.equal(moved, 0, `${where}: a practice lesson moved mastery`);

    const done = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/complete`, headers: { authorization: `Bearer ${fam.parentToken}` }, payload: {} });
    assert.equal(done.statusCode, 200, `${where}: ${done.body.slice(0, 300)}`);
    const summary = done.json().summary;
    assert.equal(summary.completed, true, where);
    assert.equal(summary.lesson, entry.title, where);

    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    assert.equal(row.status, "COMPLETED", where);
    // No skill-graph evidence: nothing is written under the graph skill.
    const masteryAfter = (row.masteryAfter ?? {}) as Record<string, unknown>;
    assert.ok(!(entry.skillId in masteryAfter), `${where}: masteryAfter was written under the graph skill`);
    assert.ok(!Object.keys(masteryAfter).some((key) => key.toLowerCase() === entry.skillId.toLowerCase()), where);

    // Offered once: asking for the same objective again does not hand back the same practice.
    const again = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId, startFresh: true });
    const againRow = again.body.sessionId ? await sessionRow(again.body.sessionId) : null;
    const againTemplate = (againRow?.sessionData as any)?.lessonShell?.templateId ?? null;
    assert.notEqual(againTemplate, studioPracticeTemplateId(entry), `${where}: the same practice lesson was served twice in a row`);
  }
});

test("the shared studio checklist marks as practice-route-tested exactly the studios this run served, and as practice-compiled exactly those with no authored lesson at their grade", { skip: SKIP }, async () => {
  const checklist = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as {
    rows: { tutor: string; model_kind: string; authored_prepare: string }[];
  };
  const marked = checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested").map((row) => `${row.tutor}:${row.model_kind}`).sort();
  assert.deepEqual(marked, [...routeServed].sort());
  const compiledOnly = checklist.rows.filter((row) => row.authored_prepare === "practice-compiled").map((row) => `${row.tutor}:${row.model_kind}`).sort();
  assert.deepEqual(compiledOnly, [...routeNoInventory].sort());
});

test("authored_only: serving practice lessons never reaches a generation endpoint", { skip: SKIP }, async () => {
  const hosts = [...new Set(outbound.map((url) => url.split("?")[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id")))];
  for (const url of hosts) assert.doesNotMatch(url, /generat|lesson-script|completion|\/llm|\/chat|ai-svc/i, `generation was attempted: ${url}`);
});
