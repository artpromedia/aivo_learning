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
 * Two rows pin their studio in the lesson (Nova finance_ledger and
 * logic_graph, whose kinds are the topic-map kind of no serving skill). They
 * are an enumerated case below with their own strict assertions: the studio
 * attaches as the lesson's authored model (authored_step_model, modelSource
 * authored), never through the skill's topic row. Every other row is held to
 * the bound-skill path exactly as before.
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

/** The pinned-studio rows, enumerated: kind, bound skill and the spec values the studio must show. */
const PINNED: Record<string, { skillId: string; focus: string; values: number[] }> = {
  "nova:finance_ledger": { skillId: "ccss-math.7.RP.A.3", focus: "discount_tax", values: [4000, 2500, 800] },
  "nova:logic_graph": { skillId: "ccss-math.HSF.BF.A.2", focus: "recursion_trace", values: [3, 4, 5] },
};
const pinnedOf = (entry: StudioPracticeEntry) => PINNED[`${entry.tutor}:${entry.kind}`] ?? null;
const PINNED_ENTRIES = STUDIO_PRACTICE_MANIFEST.filter((entry) => pinnedOf(entry));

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

async function tutorReadiness(fam: Family, tutorSlug: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/tutors?learnerId=${fam.learnerId}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 300));
  return (res.json().readiness as Record<string, any>)[tutorSlug];
}

/**
 * Whether the tutor has an AUTHORED lesson for a learner at this grade, read
 * the way a learner meets it: with the gate off, an ordinary prepare either
 * serves or answers empty_curriculum.
 */
const authoredAtGrade = new Map<string, boolean>();
async function hasAuthoredLessonAt(tutor: string, grade: string): Promise<boolean> {
  const key = `${tutor}@${grade}`;
  if (!authoredAtGrade.has(key)) {
    process.env[FLAG] = "false";
    try {
      const res = await prepare(await seedFamily(grade), tutor);
      authoredAtGrade.set(key, res.body.status !== "empty_curriculum");
    } finally {
      process.env[FLAG] = "true";
    }
  }
  return authoredAtGrade.get(key)!;
}

test("gate off: an objective for a practice-only skill is served exactly as before", { skip: SKIP }, async () => {
  process.env[FLAG] = "false";
  try {
    for (const entry of [STUDIO_PRACTICE_MANIFEST[0]!, STUDIO_PRACTICE_MANIFEST[40]!, STUDIO_PRACTICE_MANIFEST[100]!, ...PINNED_ENTRIES]) {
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

test("gate on: every practice lesson is served for its skill, with its studio, as practice only", { skip: SKIP }, async () => {
  for (const entry of STUDIO_PRACTICE_MANIFEST) {
    const where = `${entry.tutor}/${entry.kind}`;
    const fam = await seedFamily(gradeFor(entry));
    const res = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId });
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

    const gate = row.qualityGateResult as { teachingAttachment: TeachingAttachmentOutcome; servedContentPin: ServedContentPin; teachingIsolationRecheck?: unknown };
    const pinned = pinnedOf(entry);
    assert.equal(gate.teachingAttachment.status, "attached", `${where}: ${gate.teachingAttachment.reason}`);
    assert.equal(gate.teachingAttachment.kind, entry.kind, where);
    assert.equal(gate.teachingAttachment.boundSkillId, entry.skillId, where);
    assert.equal(gate.teachingAttachment.stepId, "sp-model", where);
    assert.equal(gate.teachingAttachment.path, "segment", where);
    if (pinned) {
      // The studio pinned in the lesson: its authored model, not the skill's topic row.
      assert.equal(entry.skillId, pinned.skillId, where);
      assert.equal(gate.teachingAttachment.reason, "authored_step_model", where);
      assert.equal(gate.teachingAttachment.modelSource, "authored", where);
      assert.equal(gate.teachingAttachment.modelSkillId, null, where);
      assert.equal(gate.servedContentPin.teaching.modelSource, "authored", where);
    } else {
      assert.equal(gate.teachingAttachment.reason, "attached_bound_skill", where);
      assert.equal(gate.teachingAttachment.modelSource, "bound", where);
      assert.equal(gate.teachingAttachment.modelSkillId, entry.skillId, where);
      assert.equal(gate.servedContentPin.teaching.modelSource, "bound", where);
    }
    assert.equal(gate.servedContentPin.teaching.kind, entry.kind, where);
    // The final answer re-check left the studio as composed.
    assert.equal(gate.teachingIsolationRecheck, undefined, where);

    // The wire: the studio is mounted on the teach step and owned by this tutor.
    const wire = res.body.lesson as { title: string; steps: { id: string; stage: string; teaching?: unknown; choices?: { correct?: boolean }[] }[] };
    assert.equal(wire.title, entry.title, where);
    const owner = teachingSegmentOwner(wire.steps.find((step) => step.id === "sp-model")?.teaching);
    assert.ok(owner, `${where}: no valid, owned studio on the wire`);
    assert.equal(owner!.tutor, entry.tutor, where);
    assert.equal(owner!.kind, entry.kind, where);
    if (pinned) {
      // The pinned spec's values are what the learner's studio shows.
      const model = (wire.steps.find((step) => step.id === "sp-model")!.teaching as { model: { construct: string; beats: { state: Record<string, { values?: number[] }> }[] } }).model;
      assert.equal(model.construct, pinned.focus, where);
      const state = model.beats[0]!.state;
      assert.deepEqual((state.finance ?? state.logic)?.values, pinned.values, where);
    }
    assert.deepEqual([...new Set(wire.steps.map((step) => step.stage))], ["ready", "learn", "guided", "practice", "show", "reflect"], where);
    assert.doesNotMatch(JSON.stringify(wire), /"correct":\s*true/, `${where}: a keyed choice is on the learner wire`);
    routeServed.add(`${entry.tutor}:${entry.kind}`);
  }
  assert.equal(routeServed.size, 128);
  assert.ok(Object.keys(PINNED).every((key) => routeServed.has(key)));
});

test("a grade with no authored lesson is practice only on the tutor list and at prepare; with the gate off it is closed on both", { skip: SKIP }, async () => {
  // The grades where a tutor has practice lessons and nothing authored.
  const cells = new Map<string, { tutor: string; grade: string; kinds: string[] }>();
  for (const entry of STUDIO_PRACTICE_MANIFEST) {
    const grade = gradeFor(entry);
    if (await hasAuthoredLessonAt(entry.tutor, grade)) continue;
    const key = `${entry.tutor}@${grade}`;
    cells.set(key, { tutor: entry.tutor, grade, kinds: [...(cells.get(key)?.kinds ?? []), entry.kind] });
  }
  assert.deepEqual([...cells.keys()].sort(), ["atlas@6", "cadence@3", "cadence@4", "cadence@5", "cadence@8", "echo@7", "muse@3", "pixel@6", "pixel@9"]);
  assert.equal([...cells.values()].reduce((n, cell) => n + cell.kinds.length, 0), 12);

  for (const { tutor, grade } of cells.values()) {
    const where = `${tutor} grade ${grade}`;
    // Gate on: the tutor list offers practice, and an ordinary prepare (no
    // objective named by the caller) serves one of the tutor's practice lessons.
    const fam = await seedFamily(grade);
    const listed = await tutorReadiness(fam, tutor);
    assert.equal(listed.readinessV2.state, "practice_only", `${where}: ${JSON.stringify(listed.readinessV2).slice(0, 300)}`);
    assert.equal(listed.readiness, "practice_only", where);
    assert.ok(listed.nextLessonTitle, `${where}: the tutor list names no lesson`);
    const served = await prepare(fam, tutor);
    assert.equal(served.body.status, "ready", `${where}: ${JSON.stringify(served.body).slice(0, 300)}`);
    const shell = ((await sessionRow(served.body.sessionId)).sessionData as any).lessonShell;
    const row = STUDIO_PRACTICE_MANIFEST.find((entry) => studioPracticeTemplateId(entry) === shell.templateId);
    assert.ok(row, `${where}: served ${shell.templateId}, not a practice lesson`);
    assert.equal(row!.tutor, tutor, where);
    assert.equal(shell.evidenceRole, "practice_only", where);
    const owner = teachingSegmentOwner((served.body.lesson as { steps: { id: string; teaching?: unknown }[] }).steps.find((step) => step.id === "sp-model")?.teaching);
    assert.equal(owner?.kind, row!.kind, `${where}: the practice lesson's studio is not on the wire`);

    // Gate off: the same grade is closed on both, as it was before.
    process.env[FLAG] = "false";
    try {
      const closed = await seedFamily(grade);
      const off = await tutorReadiness(closed, tutor);
      assert.equal(off.readinessV2.state, "unavailable", where);
      assert.ok(off.readinessV2.reasons.includes("no_inventory"), where);
      assert.equal((await prepare(closed, tutor)).body.status, "empty_curriculum", where);
    } finally {
      process.env[FLAG] = "true";
    }
  }
});

test("a learner can walk a practice lesson to the server-confirmed completion, and it records no skill-graph evidence", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  // One lesson per tutor.
  const perTutor = new Map<string, StudioPracticeEntry>();
  for (const entry of STUDIO_PRACTICE_MANIFEST) {
    if (!perTutor.has(entry.tutor)) perTutor.set(entry.tutor, entry);
  }
  assert.equal(perTutor.size, 14);
  // Plus both pinned-studio lessons.
  assert.equal(PINNED_ENTRIES.length, 2);

  for (const entry of [...perTutor.values(), ...PINNED_ENTRIES]) {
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

    const again = await prepare(fam, entry.tutor, { objectiveGraphSkillId: entry.skillId, startFresh: true });
    const againRow = again.body.sessionId ? await sessionRow(again.body.sessionId) : null;
    const againTemplate = (againRow?.sessionData as any)?.lessonShell?.templateId ?? null;
    if (await hasAuthoredLessonAt(entry.tutor, gradeFor(entry))) {
      // Offered once: with authored lessons at this grade, asking for the same
      // objective again falls back to them, not to the same practice.
      assert.notEqual(againTemplate, studioPracticeTemplateId(entry), `${where}: the same practice lesson was served twice in a row`);
    } else {
      // Nothing authored at this grade: the lesson for the named objective is
      // served again rather than refusing the learner.
      assert.equal(again.body.status, "ready", where);
      assert.equal(againTemplate, studioPracticeTemplateId(entry), where);
    }
  }
});

test("the shared studio checklist marks as practice-route-tested exactly the studios this run served", { skip: SKIP }, async () => {
  const checklist = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as {
    rows: { tutor: string; model_kind: string; authored_prepare: string }[];
  };
  const marked = checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested").map((row) => `${row.tutor}:${row.model_kind}`).sort();
  assert.deepEqual(marked, [...routeServed].sort());
});

test("authored_only: serving practice lessons never reaches a generation endpoint", { skip: SKIP }, async () => {
  const hosts = [...new Set(outbound.map((url) => url.split("?")[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id")))];
  for (const url of hosts) assert.doesNotMatch(url, /generat|lesson-script|completion|\/llm|\/chat|ai-svc/i, `generation was attempted: ${url}`);
});
