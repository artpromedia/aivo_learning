import { describe, expect, it } from "vitest";
import { TodayTargetSchema, TodayTaskSchema, TodayTasksVMSchema } from "./today-v1.js";

describe("Today wire contracts", () => {
  it.each(["nova", "atlas", "sage"])("retains exact opaque session identity for %s", (tutorId) => {
    expect(TodayTargetSchema.parse({ kind: "resume", tutorId, sessionId: "session-2" })).toEqual({ kind: "resume", tutorId, sessionId: "session-2" });
  });
  it.each([
    { kind: "resume", tutorId: "nova", sessionId: "" },
    { kind: "resume", tutorId: "nova", sessionId: "../other" },
    { kind: "lesson", tutorId: "https://example.test" },
    { kind: "assignment", tutorId: "nova", assignmentId: "a", assignmentVersion: 0 },
    { kind: "assignment", tutorId: "nova", assignmentId: "a", assignmentVersion: 1.5 },
    { kind: "browse", href: "https://example.test" },
  ])("rejects invalid or injected target %#", (target) => expect(TodayTargetSchema.safeParse(target).success).toBe(false));
  it("rejects unbounded text and non-ISO due times", () => {
    const task = { id: "task", title: "Lesson", target: { kind: "browse" }, state: "ready" };
    expect(TodayTaskSchema.safeParse({ ...task, title: "x".repeat(501) }).success).toBe(false);
    expect(TodayTaskSchema.safeParse({ ...task, dueAt: "tomorrow" }).success).toBe(false);
    expect(TodayTaskSchema.safeParse({ ...task, dueAt: "2026-11-16T12:00:00Z" }).success).toBe(true);
  });
  it("preserves a genuinely empty unavailable response", () => {
    const vm = { schemaVersion: 1, source: "mission", planId: null, civilDay: null, civilDayEndsAt: null, timeZone: null,
      asOf: "2026-11-16T12:00:00Z", primary: null, additional: [], availability: "unavailable" };
    expect(TodayTasksVMSchema.parse(vm)).toEqual(vm);
    expect(TodayTasksVMSchema.safeParse({ ...vm, civilDay: "2026-02-30" }).success).toBe(false);
  });
});
