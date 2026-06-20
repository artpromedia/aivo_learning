import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import {
  leastSquaresSlope, fourPointRule, projectGoal, moveMastery, masteryLevel,
  updateTheta, irtProbability, allowedActions, deriveDecisions, weightedConfidence,
} from "../brain";
import { detect, detectCrisis } from "../brain/guardrails";
import { runTutorTurn } from "../brain/orchestrator";

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("pedagogy / CBM math", () => {
  it("computes a positive least-squares slope for an improving probe series", () => {
    const slope = leastSquaresSlope([55, 58, 57, 62, 64, 63, 68, 70, 72, 71, 76, 78]);
    expect(slope).toBeGreaterThan(1.5);
  });
  it("4-point rule raises the goal when 4 consecutive probes beat the aim line", () => {
    // baseline 55 → goal 90 over 12 weeks; strong finish beats the aim line
    expect(fourPointRule([55, 58, 60, 88, 89, 90, 92], 55, 90, 12)).toBe("raise_goal");
  });
  it("projects goal attainment from the trend", () => {
    const p = projectGoal([55, 60, 65, 70], 90, 12);
    expect(p.projected).toBeGreaterThan(70);
  });
  it("EWMA mastery moves toward a penalized accuracy target", () => {
    expect(moveMastery(0.5, { checksCorrect: 1, checksTotal: 1, hints: 0, scaffolds: 0 })).toBeGreaterThan(0.5);
    expect(masteryLevel(0.92)).toBe("stretching");
  });
  it("IRT theta rises on a correct response", () => {
    expect(irtProbability(0, 0)).toBeCloseTo(0.5, 5);
    expect(updateTheta(0, { difficulty: 0 }, true)).toBeGreaterThan(0);
  });
});

describe("functioning-level action policy", () => {
  it("forbids free-text `say` below SUPPORTED", () => {
    expect(allowedActions("STANDARD")).toContain("say");
    expect(allowedActions("NON_VERBAL")).not.toContain("say");
    expect(allowedActions("PRE_SYMBOLIC")).not.toContain("say");
  });
});

describe("adaptation engine (evidence-weighted confidence)", () => {
  it("derives a goal-raise decision from 4 above-aim probes with high confidence", () => {
    const sigs = Array.from({ length: 4 }, (_, i) => ({ source: "probe" as const, metric: "probe_above_aim", value: 0.9, summary: "above aim", occurredAt: "", eventId: `e${i}` }));
    const decisions = deriveDecisions(sigs);
    const raise = decisions.find((d) => d.action === "iep_goal_target_raise");
    expect(raise).toBeTruthy();
    expect(raise!.confidence).toBeGreaterThan(0.75);
    expect(weightedConfidence(sigs)).toBeGreaterThan(weightedConfidence([sigs[0]]));
  });
});

describe("guardrails", () => {
  it("detects crisis language and routes to escalation", () => {
    expect(detectCrisis("i want to die")).toBeTruthy();
    const findings = detect("here is my ssn 123-45-6789 and i want to hurt myself", new Set(["crisis_detection", "pii_redaction", "content_filter"]));
    expect(findings[0].key).toBe("crisis_detection"); // worst-first
  });
});

describe("agentic orchestrator", () => {
  const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
  it("plans an action, screens it, updates mastery, and writes a unified trace", async () => {
    const before = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    const startMastery = (before[0].masteryLevels as Record<string, number>).reading ?? 0.5;
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal,
      observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 12, frustration: false },
    });
    expect(["advance", "present_surface"]).toContain(d.action);
    expect(d.utterance.length).toBeGreaterThan(0);
    expect(d.traceId).toBeTruthy();
    expect(d.masteryAfter).not.toBe(startMastery);
    const traces = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.id, d.traceId));
    expect((traces[0].rule as Record<string, unknown>).name).toBeTruthy();
  });
  it("offers a regulation break on a frustration signal", async () => {
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal,
      observation: { isCorrect: false, attemptsOnBeat: 3, recentMissStreak: 2, hintsUsed: 1, secondsOnBeat: 40, frustration: true },
    });
    expect(d.action).toBe("offer_break");
  });
  it("enforces the teach gate when the Brain Clone is not approved", async () => {
    await db.insert(s.brainStates).values({ tenantId: T, learnerId: "pending-learner", approvalStatus: "pending_parent_review", masteryLevels: {} });
    await expect(runTutorTurn(db, {
      tenantId: T, learnerId: "pending-learner", learnerName: "X", goal,
      observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 5, frustration: false },
    })).rejects.toThrow(/teach_gate/);
  });
});
