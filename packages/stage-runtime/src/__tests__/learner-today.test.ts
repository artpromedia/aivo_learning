import { describe, expect, it, vi } from "vitest";
import type { TodayTask, TodayTasksVM } from "@aivo/tutor-surface-protocol";
import { beginTodayRequest, createTodayLaunch, hydrateTodayCache, initialTodayState, missionToToday, reduceToday, resolveTodaySources, selectTodayTasks, todayTargetHref } from "../learner/today.js";

const scope = { accountId: "account", tenantId: "tenant", learnerId: "learner" };
const now = new Date("2026-11-16T12:00:00Z");
const resume: TodayTask = { id: "resume:run", title: "Continue", target: { kind: "resume", tutorId: "nova", sessionId: "run" }, state: "in-progress" };
const lesson: TodayTask = { id: "lesson", title: "Start", target: { kind: "lesson", tutorId: "atlas" }, state: "ready" };
const base: TodayTasksVM = { schemaVersion: 1, source: "plan", planId: "plan", civilDay: "2026-11-16", civilDayEndsAt: "2026-11-17T00:00:00Z", timeZone: "UTC", asOf: now.toISOString(), primary: lesson, additional: [resume], availability: "live" };

describe("canonical Today selection", () => {
  it("orders explicit required priority, exact resume and canonical order", () => {
    expect(selectTodayTasks(base).primary).toEqual(resume);
    expect(selectTodayTasks(base, ["lesson"]).primary).toEqual(lesson);
    expect(selectTodayTasks({ ...base, additional: [] }).primary).toEqual(lesson);
    expect(selectTodayTasks({ ...base, primary: { ...lesson, state: "unavailable" }, additional: [] }).primary).toBeNull();
  });
  it("uses a live mission for absent or ineligible plans without inventing empty success", () => {
    const mission = { ...base, source: "mission" as const, planId: null, primary: resume, additional: [] };
    expect(resolveTodaySources({ plan: null, mission })?.source).toBe("mission");
    expect(resolveTodaySources({ plan: { ...base, primary: null, additional: [] }, mission })?.primary).toEqual(resume);
    expect(resolveTodaySources({ plan: null, mission: null })).toBeNull();
    expect(resolveTodaySources({ plan: { ...base, primary: null, additional: [], availability: "partial" }, mission: null })?.availability).toBe("partial");
  });
  it("puts an authoritative Discovery task first", () => {
    const discovery: TodayTask = { id: "discovery", title: "Discover", state: "ready", target: { kind: "discovery" } };
    expect(resolveTodaySources({ plan: base, mission: null, discovery })?.primary).toEqual(discovery);
  });
  it.each(["nova", "atlas", "sage"])("preserves exact resume and assigned entry for %s", (tutorId) => {
    expect(todayTargetHref({ kind: "resume", tutorId, sessionId: "run-2" })).toBe(`/learner/stage/${tutorId}?resume=run-2`);
    expect(todayTargetHref({ kind: "assignment", tutorId, assignmentId: "a", assignmentVersion: 3 })).toContain("assignmentVersion=3&entrySource=teacher_assigned");
    expect(todayTargetHref({ kind: "holiday", tutorId, holidayItemId: "h" })).toContain("holidayItem=h");
    expect(todayTargetHref({ kind: "targeted", tutorId, graphSkillId: "g" })).toContain("graphSkillId=g");
  });
  it("opens the homework collection without reconstructing an assignment identity from a due time", () => {
    const vm = missionToToday({ kind: "homeworkFirst", title: null, tutorSlug: null, resumeSessionId: null, estimatedMinutesRemaining: null, dueAt: now.toISOString() }, now.toISOString(), { lesson: "Lesson", browse: "Browse", homework: "My work" });
    expect(vm.primary).toMatchObject({ title: "My work", target: { kind: "homework" }, dueAt: now.toISOString(), state: "ready" });
    expect(vm.primary!.target).not.toHaveProperty("assignmentId");
    expect(todayTargetHref(vm.primary!.target)).toBe("/learner/homework");
    expect(todayTargetHref({ kind: "homework", assignmentId: "real-assignment" })).toBe("/learner/homework/real-assignment");
    expect(vm.availability).toBe("live");
  });
});

describe("request identity and launch commands", () => {
  it("ignores stale generations and clears data on account or tenant switch", () => {
    const first = beginTodayRequest(initialTodayState(scope), scope);
    const next = beginTodayRequest(first, scope);
    expect(reduceToday(next, { type: "SOURCE_READY", requestId: first.requestId!, vm: base })).toBe(next);
    const ready = reduceToday(next, { type: "SOURCE_READY", requestId: next.requestId!, vm: base });
    expect(beginTodayRequest(ready, { ...scope, tenantId: "other" }).vm).toBeNull();
    expect(reduceToday(ready, { type: "ACCOUNT_CHANGED" }).vm).toBeNull();
    expect(reduceToday(next, { type: "SOURCE_FAILED", requestId: next.requestId!, reason: "permission" }).failure).toBe("permission");
  });
  it("navigates once before withheld bookkeeping and reuses its operation identity", async () => {
    const navigate = vi.fn();
    let settle!: () => void;
    const record = vi.fn(() => new Promise<void>((resolve) => { settle = resolve; }));
    const launch = createTodayLaunch({ commandId: () => "command", navigate, record });
    for (let i = 0; i < 20; i++) launch.activate(resume, base);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith("plan", resume.id, "command");
    settle();
    await Promise.resolve();
    const retry = launch.retrySync();
    expect(record.mock.calls[1]).toEqual(record.mock.calls[0]);
    settle();
    await retry;
  });
  it("never launches unavailable or cached work without device evidence", () => {
    const navigate = vi.fn();
    const launch = createTodayLaunch({ commandId: () => "command", navigate, record: vi.fn() });
    expect(launch.activate(resume, { ...base, availability: "cached" })).toBe(false);
    expect(launch.activate({ ...resume, state: "completed" }, base)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
  it("resumes the saved session without binding the resume card as a new lesson", () => {
    const navigate = vi.fn();
    const record = vi.fn(async () => {});
    const launch = createTodayLaunch({ commandId: () => "command", scope, navigate, record });
    launch.activate({ ...resume, occurrenceId: "resume-card", objectiveId: "skill", sessionId: "run", category: "selected" }, base);
    expect(navigate).toHaveBeenCalledWith("/learner/stage/nova?resume=run", resume.target);
    expect(record).toHaveBeenCalledWith("plan", resume.id, expect.any(String));
  });
});

describe("approved scoped cache hydration", () => {
  const cache = { owner: scope, expiresAt: "2026-11-17T00:00:00Z", vm: base };
  it("rejects wrong account, tenant, learner, expiry and invalid data", () => {
    for (const field of ["accountId", "tenantId", "learnerId"]) expect(hydrateTodayCache(cache, { ...scope, [field]: "other" }, now, () => true)).toBeNull();
    expect(hydrateTodayCache({ ...cache, expiresAt: "2026-11-15T00:00:00Z" }, scope, now, () => true)).toBeNull();
    expect(hydrateTodayCache({ ...cache, vm: {} }, scope, now, () => true)).toBeNull();
  });
  it("retains only an exact package-and-session verified resume hint, not old assignments", () => {
    expect(hydrateTodayCache(cache, scope, now, () => false)?.primary).toBeNull();
    const hydrated = hydrateTodayCache(cache, scope, now, (target) => target.sessionId === "run");
    expect(hydrated?.primary).toEqual(resume);
    expect(hydrated?.additional).toEqual([]);
    expect(hydrated?.civilDayEndsAt).toBeNull();
    expect(hydrated?.availability).toBe("cached");
  });

  it("gates graded task launches on Discovery readiness and cancels in-flight sync on learner switch", async () => {
    const {
      FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT,
      FIXTURE_DISCOVERY_PAUSED_RESUMABLE,
      FIXTURE_RECEIPT_DELAYED_PENDING,
      FIXTURE_TWO_SAME_TUTOR_TASKS,
    } = await import("@aivo/tutor-surface-protocol");
    const { canLaunchTodayTask, todayTargetHrefV2 } = await import("../learner/today.js");
    const { ceremonyFromCompletion, extractGovernedEvidenceOutcome } = await import("../learner/recognition.js");

    // Discovery hold cannot launch; Discovery paused_resumable launches with sessionId
    expect(
      canLaunchTodayTask(
        FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT.primary!,
        FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT.discovery,
      ),
    ).toBe(false);
    expect(
      canLaunchTodayTask(
        FIXTURE_DISCOVERY_PAUSED_RESUMABLE.primary!,
        FIXTURE_DISCOVERY_PAUSED_RESUMABLE.discovery,
      ),
    ).toBe(true);
    expect(todayTargetHrefV2(FIXTURE_DISCOVERY_PAUSED_RESUMABLE.primary!.target)).toBe(
      "/learner/baseline?sessionId=disc-sess-001",
    );

    // Graded lesson cannot launch while Discovery is awaiting_adult or paused_resumable
    expect(
      canLaunchTodayTask(lesson, FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT.discovery),
    ).toBe(false);
    expect(
      canLaunchTodayTask(lesson, FIXTURE_DISCOVERY_PAUSED_RESUMABLE.discovery),
    ).toBe(false);
    expect(
      canLaunchTodayTask(
        FIXTURE_TWO_SAME_TUTOR_TASKS.primary!,
        FIXTURE_TWO_SAME_TUTOR_TASKS.discovery,
      ),
    ).toBe(true);

    // Account switch cancels in-flight sync and unlocks launcher for the next learner
    const navigate = vi.fn();
    const record = vi.fn(() => Promise.reject(new Error("transient")));
    const launch = createTodayLaunch({ scope, commandId: () => "fallback", navigate, record });
    const cmdId = launch.activate(FIXTURE_TWO_SAME_TUTOR_TASKS.primary!, FIXTURE_TWO_SAME_TUTOR_TASKS);
    expect(typeof cmdId).toBe("string");
    launch.cancel();
    await launch.retrySync();
    expect(record).toHaveBeenCalledTimes(1);

    // Ceremony accepts v2 recognition projection seamlessly
    const delayed = ceremonyFromCompletion({
      sessionId: "sess-delayed-01",
      learnerRecognition: FIXTURE_RECEIPT_DELAYED_PENDING,
    });
    expect(delayed.kind).toBe("received");
    expect(extractGovernedEvidenceOutcome({
      sessionId: "sess-delayed-01",
      learnerRecognition: FIXTURE_RECEIPT_DELAYED_PENDING,
    })).toBe("pending_evidence");
  });
});
