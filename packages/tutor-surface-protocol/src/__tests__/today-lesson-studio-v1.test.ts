import { describe, expect, it } from "vitest";
import {
  FIXTURE_PLAN_REST_DAY,
  FIXTURE_TWO_SAME_TUTOR_TASKS,
} from "../learner-journey-fixtures.js";
import {
  TODAY_LESSON_STUDIO_SOURCE_VERSION,
  TODAY_LESSON_TARGET_KINDS,
  TodayLessonStudioSchema,
  TodayLessonStudioSourceSchema,
  TodayTargetV2Schema,
  TodayTasksV2Schema,
  withTodayLessonStudio,
  withoutTodayLessonStudio,
  type TodayLessonStudioSource,
  type TodayTasksV2VM,
} from "../today-v1.js";

const active = FIXTURE_TWO_SAME_TUTOR_TASKS;
const ready = active.primary!; // targeted, ready, bound by occurrence
const completed = active.additional[0]!; // assignment, completed

const source = (over: Partial<TodayLessonStudioSource> = {}): TodayLessonStudioSource => ({
  version: TODAY_LESSON_STUDIO_SOURCE_VERSION,
  learnerId: active.planId!,
  asOf: active.asOf,
  taskOccurrenceIds: [ready.occurrenceId],
  ...over,
});
// The fixtures carry no learner id of their own; the join only compares the
// scope to the source, so any shared value exercises it.
const scope = { learnerId: active.planId! };

describe("today-lesson-studio/v1 wire contract", () => {
  it("is the occurrence id alone, strictly", () => {
    expect(TodayLessonStudioSchema.parse({ taskOccurrenceId: ready.occurrenceId })).toEqual({
      taskOccurrenceId: ready.occurrenceId,
    });
    expect(TodayLessonStudioSchema.safeParse({ taskOccurrenceId: ready.occurrenceId, lesson: "x" }).success).toBe(false);
    expect(TodayLessonStudioSchema.safeParse({}).success).toBe(false);
  });

  it("is optional on lesson targets and refused on every other target", () => {
    const marker = { taskOccurrenceId: ready.occurrenceId };
    for (const kind of TODAY_LESSON_TARGET_KINDS) {
      const base =
        kind === "resume"
          ? { kind, tutorId: "nova", sessionId: "sess-1" }
          : kind === "assignment"
            ? { kind, tutorId: "nova", assignmentId: "asg-1", assignmentVersion: 1 }
            : kind === "holiday"
              ? { kind, tutorId: "nova", holidayItemId: "holiday-1" }
              : kind === "targeted"
                ? { kind, tutorId: "nova", graphSkillId: "skill-1" }
                : { kind, tutorId: "nova" };
      const parsed = TodayTargetV2Schema.safeParse({ ...base, lessonStudio: marker });
      expect(parsed.success, kind).toBe(true);
    }
    expect(TodayTargetV2Schema.safeParse({ kind: "discovery", lessonStudio: marker }).success).toBe(false);
    expect(TodayTargetV2Schema.safeParse({ kind: "calm", lessonStudio: marker }).success).toBe(false);
  });

  it("is additive: the existing fixtures parse and carry no marker", () => {
    const parsed = TodayTasksV2Schema.parse(active);
    for (const task of [parsed.primary!, ...parsed.additional]) {
      expect("lessonStudio" in task.target).toBe(false);
    }
  });

  it("validates the source strictly", () => {
    expect(TodayLessonStudioSourceSchema.safeParse(source()).success).toBe(true);
    expect(TodayLessonStudioSourceSchema.safeParse({ ...source(), version: "today-resume/v1" }).success).toBe(false);
    expect(TodayLessonStudioSourceSchema.safeParse({ ...source(), extra: true }).success).toBe(false);
  });
});

describe("withTodayLessonStudio", () => {
  it("marks the ready task the source names, and no other", () => {
    const vm = TodayTasksV2Schema.parse(active);
    const next = withTodayLessonStudio(vm, source(), scope);
    expect(next.primary?.target).toMatchObject({ lessonStudio: { taskOccurrenceId: ready.occurrenceId } });
    for (const task of next.additional) {
      expect("lessonStudio" in task.target, task.id).toBe(false);
    }
    // The result still parses as the strict contract.
    expect(TodayTasksV2Schema.safeParse(next).success).toBe(true);
  });

  it("never marks a completed task, even when the source names it", () => {
    const vm = TodayTasksV2Schema.parse(active);
    const next = withTodayLessonStudio(vm, source({ taskOccurrenceIds: [completed.occurrenceId] }), scope);
    for (const task of [next.primary!, ...next.additional]) {
      expect("lessonStudio" in task.target, task.id).toBe(false);
    }
  });

  it("child switching: a source for another learner changes nothing", () => {
    const vm = TodayTasksV2Schema.parse(active);
    expect(withTodayLessonStudio(vm, source({ learnerId: "someone-else" }), scope)).toEqual(vm);
  });

  it("a rest day and an unreadable source change nothing", () => {
    const rest = TodayTasksV2Schema.parse(FIXTURE_PLAN_REST_DAY) as TodayTasksV2VM;
    expect(withTodayLessonStudio(rest, source(), scope)).toEqual(rest);
    const vm = TodayTasksV2Schema.parse(active);
    expect(withTodayLessonStudio(vm, { nonsense: true }, scope)).toEqual(vm);
    expect(withTodayLessonStudio(vm, null, scope)).toEqual(vm);
  });

  it("withoutTodayLessonStudio returns the shape every earlier build parses", () => {
    const vm = TodayTasksV2Schema.parse(active);
    const marked = withTodayLessonStudio(vm, source(), scope);
    expect(withoutTodayLessonStudio(marked)).toEqual(vm);
  });
});
