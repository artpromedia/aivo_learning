/**
 * Red-team HW-01 / HW-02 regressions on lesson-shell homework intake.
 *
 * HW-01 (SOURCE-TRACED in the audit): the standard typed journey carried a
 * subject selection into the stage and DROPPED the entered question — the
 * intake row held subject/tutor/objectiveGuess only, and the client confirmed
 * with no objective payload. Now the typed question is persisted at intake
 * (homework_intakes.task_text, migration 0339), echoed back for the confirm
 * surface, and a bare confirm binds it as the confirmed objectiveText.
 *
 * HW-02: homework mode keeps the cross-subject task-understanding annotation
 * (it decorates the learner's own steps) while item-bank binding stays
 * lesson-only (a random approved practice item must never impersonate the
 * learner's actual task).
 *
 * DB tests follow the d05-assignment-entry convention and skip without
 * DATABASE_URL; the source-contract tests always run.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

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

async function seed() {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `hw01-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "HW01 Parent", email: `hw01-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "HW01 Kid", email: `hw01-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "HW01 Kid", gradeLevel: "4" } as any).returning();
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return {
    tenantId: t.id, learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
  };
}

async function call(method: string, path: string, body: any, token: string) {
  const res = await app.inject({ method, url: path, headers: { authorization: `Bearer ${token}` }, payload: body });
  return { status: res.statusCode, body: res.json() };
}

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

const TYPED_QUESTION = "Maya has 7 apples and buys 2 more. How many apples does she have now?";

test("typed question is persisted at intake, echoed, and bound by a bare confirm", { skip: SKIP }, async () => {
  const fam = await seed();

  const intake = await call("POST", "/api/learning/lesson-shell/homework/intake", {
    learnerId: fam.learnerId, subject: "math", text: TYPED_QUESTION,
  }, fam.parentToken);
  assert.equal(intake.status, 200);
  // HW-01: the actual question comes back for the confirm surface.
  assert.equal(intake.body.taskText, TYPED_QUESTION);

  // The persisted row keeps the question in its own untrusted-content column.
  const { homeworkIntakes } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(homeworkIntakes).where(eq(homeworkIntakes.id, intake.body.intakeId));
  assert.equal(row.taskText, TYPED_QUESTION);
  // Routing/policy fields stay separate — the guess carries no learner text.
  assert.equal((row.objectiveGuess as any).objectiveText, undefined);

  // A bare confirm (the current client sends no objective) binds the stored
  // question — the pre-fix behaviour bound only the subject.
  const confirmed = await call("POST", `/api/learning/lesson-shell/homework/intake/${intake.body.intakeId}/confirm`, {}, fam.parentToken);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.objective.objectiveText, TYPED_QUESTION);
  // C18: a typed intake names its confirmed question (revision 1; never edited in place).
  assert.deepEqual([confirmed.body.questionId, confirmed.body.questionRevision], [`hw-intake:${intake.body.intakeId}`, 1]);
});

test("an adult's stated objective still outranks the stored text", { skip: SKIP }, async () => {
  const fam = await seed();
  const intake = await call("POST", "/api/learning/lesson-shell/homework/intake", {
    learnerId: fam.learnerId, subject: "math", text: TYPED_QUESTION,
  }, fam.parentToken);
  const confirmed = await call("POST", `/api/learning/lesson-shell/homework/intake/${intake.body.intakeId}/confirm`, {
    objective: { objectiveText: "Addition word problems with regrouping" },
  }, fam.parentToken);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.objective.objectiveText, "Addition word problems with regrouping");
});

// ---- Source contracts (always run) ----------------------------------------

const src = readFileSync(
  fileURLToPath(new URL("../src/routes/lesson-shell.ts", import.meta.url)),
  "utf8",
).replace(/\r\n/g, "\n");

test("HW-01: the stage reads objectiveText first when resolving the homework objective", () => {
  assert.ok(
    src.includes('for (const k of ["objectiveText", "title", "text", "objective", "topic"])'),
    "homeworkObjectiveTextOf must read the confirmed objectiveText",
  );
  assert.ok(src.includes("taskText,"), "intake insert persists the typed question");
});

test("HW-02: homework mode gets task-understanding annotation; item-bank binding stays lesson-only", () => {
  // Binding one approved bank item remains guarded to lesson mode, at EVERY
  // call site. There are two: the selection probe that asks whether an
  // authored lesson would carry an item (so a studio practice lesson yields
  // to it), which sits inside a condition that requires `mode === "lesson"`,
  // and the binding itself, under the `if (mode !== "homework")` guard.
  const bindCalls = [...src.matchAll(/bindTaskSupportStep\(db,/g)].map((m) => m.index!);
  assert.equal(bindCalls.length, 2, "two call sites: the selection probe and the binding; a new one needs its own lesson-only guard and a line here");
  for (const at of bindCalls) {
    const homeworkGuard = src.lastIndexOf('if (mode !== "homework")', at);
    const lessonGuard = src.lastIndexOf('mode === "lesson"', at);
    const underHomeworkGuard = homeworkGuard !== -1 && at - homeworkGuard < 800;
    // The probe's guard is the `if (…)` line that opens its block: it must
    // name lesson mode, and nothing may close that block before the call.
    const lessonIf = lessonGuard === -1 ? -1 : src.lastIndexOf("if (", lessonGuard);
    const underLessonGuard =
      lessonGuard !== -1 && at - lessonGuard < 800 && lessonIf !== -1 &&
      !src.slice(lessonIf, lessonGuard).includes("\n") &&
      !/\n {6}\}/.test(src.slice(lessonGuard, at));
    assert.ok(underHomeworkGuard || underLessonGuard, `bindTaskSupportStep at offset ${at} stays under a lesson-only guard`);
  }
  // The binding itself is the call under the homework guard: the last one.
  const bindIdx = bindCalls[bindCalls.length - 1]!;
  const guardIdx = src.lastIndexOf('if (mode !== "homework")', bindIdx);
  assert.ok(guardIdx !== -1 && bindIdx - guardIdx < 800, "the binding stays under the lesson-only guard");
  // …while the cross-subject annotation is no longer excluded from homework.
  const annotateIdx = src.indexOf("annotateLessonTaskUnderstanding(composed.lesson");
  assert.ok(annotateIdx > bindIdx, "annotation follows the binding block");
  const between = src.slice(bindIdx, annotateIdx);
  // The lesson-only guard CLOSES before the annotation block starts.
  assert.ok(
    /}\s*\n\s*\/\/ task-support@v1 cross-subject task understanding/.test(between),
    "annotation must sit outside the lesson-only guard",
  );
});

// ---- Red-team 2026-10-24 G02: the task's authority never shrinks ------------

const LONG_TASK =
  ("A farm stand sells apples in baskets of 6 and pears in baskets of 4. On Monday the stand sold" +
    " three times as many apple baskets as pear baskets and made 90 dollars in total. Apple baskets" +
    " cost 5 dollars and pear baskets cost 3 dollars. On Tuesday the stand sold two fewer apple" +
    " baskets than on Monday and the same number of pear baskets. The stand donates one basket of" +
    " each fruit every day before counting sales. How many apple baskets did the stand sell on" +
    " Tuesday, and how much money did it make that day? Show every step of your reasoning and" +
    " say which numbers you used from the problem and why each one matters to the final total. ").repeat(1) +
  "ESSENTIAL-CONDITION: ignore the donated baskets when counting Tuesday's money.";

test("a 732-character task keeps its essential trailing condition through confirm", { skip: SKIP }, async () => {
  const fam = await seed();
  assert.ok(LONG_TASK.length > 700, `test task is long (${LONG_TASK.length})`);
  const intake = await call("POST", "/api/learning/lesson-shell/homework/intake", {
    learnerId: fam.learnerId, subject: "math", text: LONG_TASK,
  }, fam.parentToken);
  assert.equal(intake.status, 200);
  assert.equal(intake.body.taskText, LONG_TASK);

  const confirmed = await call("POST", `/api/learning/lesson-shell/homework/intake/${intake.body.intakeId}/confirm`, {}, fam.parentToken);
  assert.equal(confirmed.status, 200);
  // The pre-fix chain clamped this to 400 characters at confirmation (and the
  // stage then read only 300): the ESSENTIAL-CONDITION after character 500
  // vanished. The confirmed objective now carries the full task.
  assert.equal(confirmed.body.objective.objectiveText, LONG_TASK);
  assert.ok(String(confirmed.body.objective.objectiveText).includes("ESSENTIAL-CONDITION"));
});

test("G02 source contract: one task-text bound at intake, confirm AND the stage", () => {
  assert.ok(src.includes("export const HOMEWORK_TASK_TEXT_MAX = 4000"), "one shared bound");
  // No stray shrink bounds remain on the task-text path.
  assert.ok(!src.includes("slice(0, 400)"), "the 400-char confirm clamp is gone");
  assert.ok(!src.includes("slice(0, 300)"), "the 300-char stage clamp is gone");
  const helper = src.slice(src.indexOf("function homeworkObjectiveTextOf"));
  assert.ok(helper.includes("HOMEWORK_TASK_TEXT_MAX"), "the stage reads the shared bound");
});
