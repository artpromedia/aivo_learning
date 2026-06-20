import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { getSubjectContext, invokeSubjectTool } from "../brain/subjectBrain";
import { actionEfficacy, adjustedConfidence } from "../brain/learningLoop";
import { runTutorTurn } from "../brain/orchestrator";

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("subject brain as a first-class tool (#4)", () => {
  it("returns domain context per subject", () => {
    expect(getSubjectContext("math").focusSkills).toContain("regrouping");
    expect(getSubjectContext("speech").strategy).toMatch(/minimal pairs/i);
    expect(getSubjectContext("unknown-subject").focusSkills.length).toBeGreaterThan(0);
  });
  it("runs deterministic domain tools", () => {
    expect(invokeSubjectTool("score_pronunciation", { answer: "rabbit", correct: "rabbit" }).data.score).toBe(1);
    const math = invokeSubjectTool("read_math_work", { answer: "42", correct: "52" });
    expect(math.data.offByPlace).toBe(true);
  });
});

describe("closed learning loop (#3)", () => {
  it("leaves confidence unchanged with no history, and blends toward realized efficacy with evidence", () => {
    expect(adjustedConfidence(0.8, { action: "advance", samples: 0, successRate: 0.5, recommendDemote: false })).toBe(0.8);
    const lowered = adjustedConfidence(0.8, { action: "advance", samples: 5, successRate: 0.1, recommendDemote: true });
    expect(lowered).toBeLessThan(0.8);
    const raised = adjustedConfidence(0.7, { action: "advance", samples: 5, successRate: 1, recommendDemote: false });
    expect(raised).toBeGreaterThan(0.7);
  });
  it("computes efficacy from prior traces and feeds it into the next turn's confidence", async () => {
    const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
    // run several turns so the loop has history to learn from
    for (let i = 0; i < 4; i++) {
      await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false } });
    }
    const eff = await actionEfficacy(db, T, "liam", "present_surface");
    expect(eff.samples).toBeGreaterThan(0);
    const last = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false } });
    expect(last.confidence).toBeGreaterThan(0);
    expect(last.toolsUsed).toContain("get_subject_context");
  });
  it("calls a domain tool when the tutor owns one and the learner is struggling", async () => {
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal: { skillId: "oa.7", subject: "math", targetMastery: 0.8 }, observation: { isCorrect: false, attemptsOnBeat: 2, recentMissStreak: 1, hintsUsed: 1, secondsOnBeat: 25, frustration: false } });
    expect(d.toolsUsed).toContain("read_math_work"); // nova owns read_math_work
  });
});
