import { describe, expect, it } from "vitest";
import type { TodayTask, TodayTasksVM } from "@aivo/tutor-surface-protocol";
import { resolveTodaySources, todayCompletedTasks, todayDayDisposition } from "../learner/today.js";

const task = (id: string, state: TodayTask["state"], kind: "lesson" | "calm" = "lesson"): TodayTask =>
  ({ id, title: id, state, target: kind === "calm" ? { kind: "calm" } : { kind: "lesson", tutorId: "nova" } });
const vm = (tasks: TodayTask[], availability: TodayTasksVM["availability"] = "live"): TodayTasksVM => ({
  schemaVersion: 1, source: "plan", planId: "plan-1", civilDay: "2026-11-18", civilDayEndsAt: null, timeZone: "America/Chicago",
  asOf: "2026-11-18T12:00:00Z", primary: tasks.find((item) => item.state === "ready" || item.state === "in-progress") ?? null,
  additional: tasks.filter((item) => !(item.state === "ready" || item.state === "in-progress")), availability,
});

describe("todayDayDisposition", () => {
  it("is loading until a source answers, and unavailable on failure", () => {
    expect(todayDayDisposition(null)).toBeNull();
    expect(todayDayDisposition(null, "timeout")).toBe("unavailable");
    expect(todayDayDisposition(vm([task("a", "ready")]), "permission")).toBe("unavailable");
  });
  it("keeps work remaining while a required task can start", () => {
    expect(todayDayDisposition(vm([task("a", "completed"), task("b", "ready")]))).toBe("work_remaining");
  });
  it("finishes only a live plan whose required tasks are all completed", () => {
    const done = vm([task("a", "completed"), task("b", "completed")]);
    expect(todayDayDisposition(done)).toBe("finished");
    expect(todayCompletedTasks(done).map((item) => item.id)).toEqual(["a", "b"]);
    expect(todayDayDisposition(vm([task("a", "completed"), task("calm", "ready", "calm")]))).toBe("finished");
  });
  it("never treats a cached hint or a partial read as finished", () => {
    expect(todayDayDisposition(vm([task("a", "completed")], "cached"))).toBe("stale");
    expect(todayDayDisposition(vm([task("a", "completed")], "partial"))).toBe("unavailable");
    expect(todayCompletedTasks(vm([task("a", "completed")], "cached"))).toEqual([]);
  });
  it("separates rest, empty and unavailable", () => {
    expect(todayDayDisposition(vm([task("calm", "ready", "calm")]))).toBe("deferred");
    expect(todayDayDisposition(vm([task("a", "unavailable")]))).toBe("deferred");
    expect(todayDayDisposition(vm([]))).toBe("empty");
    expect(todayDayDisposition(vm([task("a", "ready")], "unavailable"))).toBe("unavailable");
  });
  it("preserves finished and deferred live plans when resolveTodaySources also receives a fallback mission", () => {
    const done = vm([task("a", "completed"), task("b", "completed")]);
    const rest = vm([task("calm", "ready", "calm")]);
    const mission: TodayTasksVM = {
      schemaVersion: 1, source: "mission", planId: null, civilDay: null, civilDayEndsAt: null, timeZone: null,
      asOf: "2026-11-18T12:00:00Z", primary: task("fallback", "ready"), additional: [], availability: "live",
    };
    const resolvedDone = resolveTodaySources({ plan: done, mission });
    expect(resolvedDone?.source).toBe("plan");
    expect(todayDayDisposition(resolvedDone)).toBe("finished");
    const resolvedRest = resolveTodaySources({ plan: rest, mission });
    expect(resolvedRest?.source).toBe("plan");
    expect(todayDayDisposition(resolvedRest)).toBe("deferred");
  });
});
