import { describe, expect, it } from "vitest";
import { countOfKind, hasKind, hasUnreadableKinds, tasksOfKind, type RoleTask, type RoleTaskCoverage, type RoleTaskFeed } from "../index.js";

const task: RoleTask = {
  id: "grading_due:submission-b", kind: "grading_due", learnerId: "learner-b", learnerName: "Learner B",
  subjectId: "submission-b", subjectType: "quiz_submission", dueAt: null,
  observedAt: "2026-10-26T12:00:00.000Z", source: "quiz_submissions", labelKey: "tasks.gradingDue",
  actions: [{ id: "open_submission", href: "/teacher/quizzes/quiz-b/submissions/submission-b", primary: true }],
};

function feed(coverage: Partial<RoleTaskCoverage>, tasks: RoleTask[] = []): RoleTaskFeed {
  return {
    role: "teacher", viewerUserId: "teacher-b", generatedAt: "2026-10-26T12:00:00.000Z", tasks,
    contractVersion: "role-tasks/2", scope: { learnerId: "learner-b" }, pagination: { consistency: "live-keyset", pageSize: 2 },
    coverage: [{ kind: "grading_due", verdict: "available", ...coverage }],
  };
}

describe("task pagination truth", () => {
  it("does not report a bounded preview length as an exact count", () => {
    const preview = feed({ complete: false, returnedCount: 1, totalCount: null, nextCursor: "continue-b" }, [task]);
    expect(tasksOfKind(preview, "grading_due")).toEqual([task]);
    expect(countOfKind(preview, "grading_due")).toBeUndefined();
    expect(hasKind(preview, "grading_due")).toBe(true);
    expect(hasUnreadableKinds(preview)).toBe(true);
  });

  it("keeps an empty filtered candidate page unknown while it has more candidates", () => {
    const filtered = feed({ complete: false, returnedCount: 0, totalCount: null, nextCursor: "more-candidates" });
    expect(tasksOfKind(filtered, "grading_due")).toEqual([]);
    expect(countOfKind(filtered, "grading_due")).toBeUndefined();
    expect(hasKind(filtered, "grading_due")).toBeUndefined();
    expect(hasUnreadableKinds(filtered)).toBe(true);
  });

  it("does not turn an exhausted empty continuation into a whole-feed all clear", () => {
    const lastPage = feed({ complete: true, returnedCount: 0, totalCount: null, nextCursor: null });
    expect(countOfKind(lastPage, "grading_due")).toBeUndefined();
    expect(hasKind(lastPage, "grading_due")).toBeUndefined();
    expect(hasUnreadableKinds(lastPage)).toBe(true);
  });

  it("reports a confirmed zero only on an authoritative complete first page", () => {
    const complete = feed({ complete: true, returnedCount: 0, totalCount: 0, nextCursor: null });
    expect(countOfKind(complete, "grading_due")).toBe(0);
    expect(hasKind(complete, "grading_due")).toBe(false);
    expect(hasUnreadableKinds(complete)).toBe(false);
  });

  it("uses an authoritative total instead of a rendered preview count", () => {
    const complete = feed({ complete: true, returnedCount: 1, totalCount: 7, nextCursor: null }, [task]);
    expect(countOfKind(complete, "grading_due")).toBe(7);
    expect(hasKind(complete, "grading_due")).toBe(true);
  });

  it("keeps failed or unsupported sources distinct from an empty available source", () => {
    for (const verdict of ["unavailable", "no_producer"] as const) {
      const unreadable = feed({ verdict, complete: true, totalCount: 0 });
      expect(tasksOfKind(unreadable, "grading_due")).toBeUndefined();
      expect(countOfKind(unreadable, "grading_due")).toBeUndefined();
      expect(hasKind(unreadable, "grading_due")).toBeUndefined();
    }
    expect(hasUnreadableKinds(feed({ verdict: "unavailable" }))).toBe(true);
  });

  it("retains the legacy complete-feed behavior when v2 completeness metadata is absent", () => {
    const legacy = feed({}, [task]);
    delete legacy.contractVersion;
    delete legacy.scope;
    delete legacy.pagination;
    expect(countOfKind(legacy, "grading_due")).toBe(1);
    expect(hasKind(legacy, "grading_due")).toBe(true);
    expect(hasUnreadableKinds(legacy)).toBe(false);
  });

  it("does not confuse a missing coverage row with a confirmed zero", () => {
    const absent = feed({});
    absent.coverage = [];
    expect(countOfKind(absent, "grading_due")).toBeUndefined();
    expect(hasKind(absent, "grading_due")).toBeUndefined();
  });
});
