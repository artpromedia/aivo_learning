import { describe, expect, it, vi } from "vitest";
import type { Step, StudioTaskV1 } from "@aivo/lesson-shell/server";
import { projectAnswerReplacements, replayCommittedAttempt, type DbLike } from "../services/lesson-shell/answerPersistence";
import type { ShellSessionData } from "../services/lesson-shell/store";

const flags = vi.hoisted(() => ({ learnerExperienceV2: false }));
vi.mock("@aivo/feature-flags", () => ({ enterpriseFeatureFlags: flags }));
vi.mock("../services/lesson-shell/store", () => ({ duplicateAnswerResponse: vi.fn() }));
vi.mock("../db/schema", async () => import("../db/schema/lesson_shell"));

const task: StudioTaskV1 = {
  contract: "aivo.studio-task.v1", taskId: "mark.s1.a3fe09bc", version: 1,
  gradeLabel: "Grade 2", subject: "Reading", title: "Read the signs", goal: "Find the exit.",
  stimulus: ["Exit", "Tickets"], action: "mark", prompt: "Mark the exit.",
  options: [{ id: "option:0", label: "Exit" }], feedbackCue: "Find the sign.", evidence: "review",
};
const answered = { id: "first", kind: "mcq" } as Step;
const next = {
  id: "second", kind: "mcq", studioTask: task, prompt: task.prompt,
  choices: [{ t: "Exit", correct: true }, { t: "Tickets" }], hints: ["private"], masteryDelta: 1,
} as unknown as Step;

// Only the three reads for the stored attempt, verdict and continuation.
function events(): DbLike {
  const rows = ["response_submitted", "answer_correct", "difficulty_adjusted"].map((eventType) => ({
    id: eventType, createdAt: new Date("2026-01-01T00:00:00Z"), eventType, stepId: answered.id,
    payload: { inputDigest: "stored" },
  }));
  const query = { select: () => query, from: () => query, where: () => query, limit: async () => [rows.shift()] };
  return query as unknown as DbLike;
}

describe("web-local Studio continuation", () => {
  it.each([true, false])("keeps the pinned session learner projection on replay with V2=%s even when the process flag disagrees", async (v2) => {
    // Deliberately flip process flag to the opposite of the pinned session version (D7-B2)
    flags.learnerExperienceV2 = !v2;
    const current = {
      experienceVersion: v2 ? "v2" : "v1",
      lesson: { steps: [answered, next] }, renderProfile: { reducedChoices: true },
      state: { applied: { first: "attempt" }, outcomes: [], stepIndex: 1, masteryEst: 0, stars: 0 },
    } as unknown as ShellSessionData;
    const result = await replayCommittedAttempt(events(), {
      sessionId: "session", tenantId: "tenant", learnerId: "learner", tutorSlug: "sage",
    }, current, answered, "attempt", null);
    expect(result.response.replayed).toBe(true);
    expect(result.response.replacementSteps).toEqual(projectAnswerReplacements([next], current.renderProfile, v2));
    const wire = result.response.replacementSteps?.[0];
    expect(wire?.studioTask?.taskId).toBe(task.taskId);
    expect(wire?.studioTask?.contract).toBe(v2 ? "aivo.studio-task.v2" : "aivo.studio-task.v1");
    if (v2) expect(JSON.stringify(wire)).not.toMatch(/gradeLabel|Grade 2/);
    else expect(wire?.studioTask).toEqual(task);
    expect(JSON.stringify(wire)).not.toMatch(/correct|masteryDelta|private/);
    expect(next.studioTask?.gradeLabel).toBe("Grade 2");
  });
});
