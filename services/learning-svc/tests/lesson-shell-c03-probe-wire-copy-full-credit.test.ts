/**
 * C03 verifier probe (round 0, re-run) — a scene answer copied out of the
 * WIRE COPY earns full independent credit through the real answer route.
 *
 * `nova.balance-equations.v1` (above_grade) serves the `band-balance` scene:
 * `answer: { kind: "values", expected: { x: 4 } }`, `masteryDelta: 12`. The
 * projection strips `expected`; the same wire object carries
 * `win: "x = 4. You solved an equation the way algebra really works."`.
 * The band support ladder charges hints on the client and only emits the
 * `stage_help_request` learner event (never `hint_requested`), so the
 * server's `hintLevel` for the step is 0 and the credit rule runs on the
 * client-reported `hintsUsed`.
 *
 * Sequence, through the REAL prepare + answer routes against Postgres:
 *   prepare → read `x = 4` off `lesson.steps[i].scene.win` → walk to the
 *   step → POST `{ sceneResponse: { values: { x: 4 } }, hintsUsed: 0 }`.
 *
 * Assertion (remedy-agnostic): the wire scene's copy states no expected
 * value; and, while it does, the failure message records what the route
 * graded the copied value as. Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { TUTOR_KEY_TO_SKU } from "@aivo/billing-entitlements";
import { correctAnswerFor, getTemplatesForTutor, type ClientLesson, type Lesson, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { authoredSkillsToMaster, masteryEvidenceRows } from "./helpers/authored-walk.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family { tenantId: string; learnerId: string; parentToken: string }

/** Above-grade band (mastery 0.9 / theta 1.2) — the band the balance template is authored for.
 * BX01: grade 4 (not 3) — grade-3 Nova now binds objective-first to the
 * 3.NF.A.1 templates, which would outrank the recency steering to balance. */
async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c03copy-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Copy Parent", email: `c03c-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Cleo Copy", email: `c03c-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Cleo Copy", gradeLevel: "4" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.9 }, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: "4" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 1.2, subjectThetas: { math: 1.2 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000) } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function seedRecentCompleted(fam: Family, templateIds: string[]) {
  const { lessonSessions } = await import("@aivo/db");
  for (const [i, templateId] of templateIds.entries()) {
    const completedAt = new Date(Date.now() - (i + 1) * 3600_000);
    await db.insert(lessonSessions).values({
      tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: TUTOR_KEY_TO_SKU.nova, subject: "seeded", status: "COMPLETED", contentType: "LESSON",
      startedAt: new Date(completedAt.getTime() - 600_000), completedAt, durationSeconds: 600,
      sessionData: { lessonShell: { templateId, lesson: { skillCode: `seed-${templateId}` }, state: {} } },
    } as any);
  }
}

async function inject(fam: Family, method: "GET" | "POST", url: string, payload?: Record<string, unknown>) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, ...(payload ? { payload } : {}) });
  return { status: res.statusCode, body: res.json() };
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; stepIndex: number; hintLevel: number }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  return { lesson: shell.lesson as Lesson, stepIndex: shell.state.stepIndex, hintLevel: shell.state.hintLevel };
}

before(async () => { if (!SKIP) await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("C03 probe: the balance scene's wire copy states x = 4 (the stripped expected value) and the route grades the copied value correct at full credit with hintsUsed 0", { skip: SKIP }, async () => {
  const above = getTemplatesForTutor("nova").filter((t) => t.difficultyBand === "above_grade");
  const index = above.findIndex((t) => t.lesson.steps.some((s) => s.scene?.answer.kind === "values" && s.scene.bandActivity?.kind === "balance"));
  assert.ok(index >= 0 && index <= 3, "nova authors an above_grade balance template within the recency window");
  const fam = await seedFamily();
  // skill-sequencer/4: this probe reaches the template through the BAND
  // HEURISTIC, so the grade-4 walk is kept on an unauthored target by
  // recording mastery of the skills the authored-lesson preference would
  // pick (tests/helpers/authored-walk.ts), older than the recency rows.
  const { lessonSessions } = await import("@aivo/db");
  const evidence = masteryEvidenceRows(
    { tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSku: TUTOR_KEY_TO_SKU.nova },
    authoredSkillsToMaster("nova", "math", "4"),
  );
  if (evidence.length > 0) await db.insert(lessonSessions).values(evidence as any);
  await seedRecentCompleted(fam, above.slice(0, index).map((t) => t.id));

  const prep = await inject(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { lesson: stored } = await storedShell(sessionId);
  const storedStep = stored.steps.find((s) => s.scene?.answer.kind === "values" && s.scene.bandActivity?.kind === "balance") as Step | undefined;
  assert.ok(storedStep?.scene, `prepare served ${above[index].id} with its balance scene`);
  const expected = (storedStep.scene!.answer as { expected: Record<string, number> }).expected;

  // The WIRE step: the scoring field is gone …
  const wireStep = (prep.body.lesson as ClientLesson).steps.find((s) => s.id === storedStep.id)!;
  assert.equal("expected" in wireStep.scene!.answer, false, "answer.expected is stripped from the wire");

  // … but does the wire COPY state the value? Build the response ONLY from wire copy.
  const copy = [wireStep.scene!.win, wireStep.scene!.nudge, wireStep.scene!.another, wireStep.scene!.oops, wireStep.scene!.greet].filter((s): s is string => !!s);
  const copied: Record<string, number> = {};
  for (const [name] of Object.entries(expected)) {
    for (const text of copy) {
      const m = new RegExp(`(^|[^\\p{L}])${name}\\s*=\\s*([−-]?\\s*\\d+(?:\\.\\d+)?)`, "iu").exec(text);
      if (m) copied[name] = Number(m[2].replace(/\s/g, "").replace("−", "-"));
    }
  }

  let graded: string | null = null;
  if (Object.keys(copied).length === Object.keys(expected).length) {
    // Walk to the scene step with the stored keys (the harness's privilege, not the client's).
    const { lesson, stepIndex } = await storedShell(sessionId);
    for (const step of lesson.steps.slice(stepIndex)) {
      if (step.id === storedStep.id) break;
      const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `c03copy-${step.id}` });
      assert.equal(r.status, 200, `${step.id}: ${JSON.stringify(r.body)}`);
      assert.equal(r.body.advance, true);
    }
    // The client showed the learner every band rung locally and posted only
    // learner events, so the server's hint level for this step is still 0.
    const { hintLevel } = await storedShell(sessionId);
    assert.equal(hintLevel, 0, "no server-side hint recorded for the scene step (band ladder is client-side)");
    const r = await inject(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: storedStep.id, response: { sceneResponse: { values: copied } }, hintsUsed: 0, inputMode: "tap", clientEventId: "c03copy-scene",
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    graded = `result=${r.body.result} masteryDelta=${r.body.masteryDelta} (step masteryDelta ${storedStep.masteryDelta ?? "default"}) reveal=${JSON.stringify(r.body.reveal)}`;
  }

  assert.deepEqual(
    copied,
    {},
    `the wire copy of ${storedStep.scene!.sceneId} states the stripped expected value(s) ${JSON.stringify(copied)} — copy: ${JSON.stringify(copy)}; submitted as-is through the real answer route with hintsUsed 0 → ${graded}`,
  );
});
