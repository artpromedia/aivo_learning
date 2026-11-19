import { describe, expect, it } from "vitest";
import { deriveTaskActivationCommandId } from "@aivo/tutor-surface-protocol";
import type { PrepareLessonResponse } from "@aivo/lesson-shell/client";
import { matchesTodayPrepare, readTodayStageTarget } from "./today-launch";

describe("Today lesson shell identity", () => {
  const scope = { tenantId: "school", learnerId: "first-child" };
  const taskOccurrenceId = "occurrence-b";
  const query = {
    taskOccurrenceId,
    objectiveId: "objective-b",
    graphSkillId: "skill-b",
    lessonId: "lesson-b",
    commandId: deriveTaskActivationCommandId({ ...scope, occurrenceId: taskOccurrenceId, attemptOrdinal: 1 }),
  };
  const response: PrepareLessonResponse = {
    status: "ready", sessionId: "saved-b", lesson: {} as NonNullable<PrepareLessonResponse["lesson"]>, todayBinding: query,
  };

  it("rejects a route replay under a different child or ambiguous query", () => {
    expect(readTodayStageTarget(query, scope)).toMatchObject(query);
    expect(readTodayStageTarget(query, { ...scope, learnerId: "second-child" })).toEqual({ invalid: true });
    expect(readTodayStageTarget({ ...query, resume: ["saved-a", "saved-b"] }, scope)).toEqual({ invalid: true });
  });

  it("rejects a different session or canonical binding", () => {
    expect(matchesTodayPrepare(response, query, "saved-b")).toBe(true);
    expect(matchesTodayPrepare(response, query, "saved-a")).toBe(false);
    for (const key of Object.keys(query) as (keyof typeof query)[]) {
      expect(matchesTodayPrepare({ ...response, todayBinding: { ...query, [key]: "different" } }, query)).toBe(false);
    }
  });

  it("keeps the old service's resume and prepare behavior when no binding is published", () => {
    expect(matchesTodayPrepare({ ...response, todayBinding: undefined }, query, "saved-b")).toBe(true);
    expect(matchesTodayPrepare({ status: "resume" }, query)).toBe(true);
  });
});
