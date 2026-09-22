/**
 * C03 (fix-2, verify-1 F3) — the WEB-LOCAL mastery fold carries an
 * independence channel.
 *
 * `foldShellMasteryIntoBrain` used to compute `correct / graded` with a
 * GUIDED pass (the step whose key the served explainer narrated) counted as
 * correct, and published MASTERY_UPDATED with before/after only — so on this
 * runtime a guided pass moved mastery exactly like an independent one and
 * no consumer (IEP progress sync, recommendations, egress) could tell.
 *
 * Now, against the real PGlite store:
 *   1. guided outcomes are excluded from the ratio on both sides — one guided
 *      pass + one independent miss folds as 0/1, not 1/2 — and the event
 *      payload carries independentGraded / independentCorrect / guidedSteps /
 *      supportedSteps;
 *   2. a session whose only graded work is guided makes NO mastery claim:
 *      the brain row is untouched and nothing is published;
 *   3. solve-together steps stay in the denominator (a supported step is not
 *      independent success) and are counted as supportedSteps.
 */
import { describe, it, expect, beforeAll } from "vitest";
import os from "node:os";
import path from "node:path";
import { initShellState, type LessonShellState, type StepOutcome } from "@aivo/lesson-shell";

const LEARNER = "c03-fold-liam";
let T: string;

function outcome(over: Partial<StepOutcome> & Pick<StepOutcome, "stepId" | "result">): StepOutcome {
  return {
    kind: "mcq",
    stage: "guided",
    attempts: 1,
    hintsUsed: 0,
    masteryDelta: over.result === "correct" ? 8 : over.result === "incorrect" ? -4 : 0,
    starsDelta: over.result === "correct" ? 1 : 0,
    response: { choiceIndex: 0 },
    isCheck: false,
    skillCode: "3.OA.A.1",
    answeredAt: "2026-09-21T10:01:00.000Z",
    ...over,
  };
}

function stateWith(outcomes: StepOutcome[]): LessonShellState {
  const base = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
  return { ...base, outcomes };
}

async function masteryEvents() {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { EVENTS } = await import("../events/types");
  const { and, eq } = await import("drizzle-orm");
  const rows = await (await getDb())
    .select({ payload: s.eventLog.payload })
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.MASTERY_UPDATED)));
  return rows.map((r) => r.payload as Record<string, unknown>).filter((p) => p.learnerId === LEARNER);
}

async function brainMath(): Promise<number> {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, desc, eq } = await import("drizzle-orm");
  const [row] = await (await getDb())
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)))
    .orderBy(desc(s.brainStates.version))
    .limit(1);
  return (row!.masteryLevels as Record<string, number>).math;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c03-fold-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Fold", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
}, 120_000);

describe("C03: foldShellMasteryIntoBrain treats guided passes as non-independent evidence", () => {
  it("excludes guided outcomes from the ratio and reports the independence counts on MASTERY_UPDATED", async () => {
    const { getDb } = await import("../db/client");
    const { foldShellMasteryIntoBrain } = await import("../services/lesson-shell/store");
    const before = await brainMath();
    expect(before).toBe(0.5);

    const fold = await foldShellMasteryIntoBrain(await getDb(), {
      tenantId: T,
      learnerId: LEARNER,
      subject: "math",
      skillCode: "3.OA.A.1",
      sessionId: "c03-fold-session-1",
      state: stateWith([
        outcome({ stepId: "s-narrated", result: "correct", practice: "guided", practiceReason: "worked_example_served" }),
        outcome({ stepId: "s-check", result: "incorrect", isCheck: true }),
      ]),
    });
    expect(fold).not.toBeNull();
    // Independent evidence is 0 of 1 (the guided pass is neither credit nor
    // penalty): 0.5 + (0 − 0.5) × 0.25 = 0.375. Counting the guided pass
    // would have left mastery at 0.5 (ratio 1/2).
    expect(fold!.after).toBe(0.375);
    expect(fold!.independentGraded).toBe(1);
    expect(fold!.independentCorrect).toBe(0);
    expect(fold!.guidedSteps).toBe(1);
    expect(fold!.supportedSteps).toBe(0);
    expect(await brainMath()).toBe(0.375);

    const [event] = (await masteryEvents()).filter((p) => p.sourceEventId === "c03-fold-session-1");
    expect(event).toBeTruthy();
    expect(event).toMatchObject({ before: 0.5, after: 0.375, independentGraded: 1, independentCorrect: 0, guidedSteps: 1, supportedSteps: 0 });
  });

  it("a session whose only graded work is guided makes no mastery claim at all", async () => {
    const { getDb } = await import("../db/client");
    const { foldShellMasteryIntoBrain } = await import("../services/lesson-shell/store");
    const before = await brainMath();
    const fold = await foldShellMasteryIntoBrain(await getDb(), {
      tenantId: T,
      learnerId: LEARNER,
      subject: "math",
      skillCode: "3.OA.A.1",
      sessionId: "c03-fold-session-2",
      state: stateWith([outcome({ stepId: "s-narrated", result: "correct", practice: "guided", practiceReason: "worked_example_narrated" })]),
    });
    expect(fold).toBeNull();
    expect(await brainMath()).toBe(before);
    expect((await masteryEvents()).some((p) => p.sourceEventId === "c03-fold-session-2")).toBe(false);
  });

  it("solve-together stays a non-success in the denominator and is counted as supportedSteps", async () => {
    const { getDb } = await import("../db/client");
    const { foldShellMasteryIntoBrain } = await import("../services/lesson-shell/store");
    const before = await brainMath();
    const fold = await foldShellMasteryIntoBrain(await getDb(), {
      tenantId: T,
      learnerId: LEARNER,
      subject: "math",
      skillCode: "3.OA.A.1",
      sessionId: "c03-fold-session-3",
      state: stateWith([
        outcome({ stepId: "s-a", result: "correct" }),
        outcome({ stepId: "s-b", result: "support", hintsUsed: 3 }),
        outcome({ stepId: "s-narrated", result: "correct", practice: "guided", practiceReason: "worked_example_served" }),
      ]),
    });
    expect(fold).not.toBeNull();
    expect(fold!.independentGraded).toBe(2);
    expect(fold!.independentCorrect).toBe(1);
    expect(fold!.supportedSteps).toBe(1);
    expect(fold!.guidedSteps).toBe(1);
    expect(fold!.after).toBe(Math.round((before + (0.5 - before) * 0.25) * 1000) / 1000);
  });
});
