/**
 * GL-F08 contract tests: "no work" and "could not tell" must be different
 * answers.
 *
 * Each home's priority resolver was fed hardcoded false/zero inputs because
 * nothing produced the tasks behind them. Replacing them with `0`/`false`
 * from a failed read would be the same defect wearing a feed: a network
 * failure would still render "all caught up". These pin the distinction.
 */
import { describe, expect, it } from "vitest";
import {
  KINDS_BY_ROLE,
  NO_PRODUCER,
  countOfKind,
  hasKind,
  hasUnreadableKinds,
  tasksOfKind,
  unreadableFeed,
  type RoleTask,
  type RoleTaskFeed,
} from "../index.js";

function task(over: Partial<RoleTask> = {}): RoleTask {
  return {
    id: "t1",
    kind: "grading_due",
    learnerId: "l1",
    learnerName: "A. Learner",
    subjectId: "s1",
    subjectType: "quiz_submission",
    dueAt: null,
    observedAt: "2026-09-15T12:00:00Z",
    source: "test",
    labelKey: "tasks.gradingDue",
    actions: [{ id: "open", href: "/teacher/x", primary: true }],
    ...over,
  };
}

function feed(over: Partial<RoleTaskFeed> = {}): RoleTaskFeed {
  return {
    role: "teacher",
    viewerUserId: "u1",
    generatedAt: "2026-09-15T12:00:00Z",
    tasks: [],
    coverage: [{ kind: "grading_due", verdict: "available" }],
    ...over,
  };
}

describe("available means the count is real", () => {
  it("an available kind with no tasks is genuinely zero", () => {
    const f = feed();
    expect(countOfKind(f, "grading_due")).toBe(0);
    expect(hasKind(f, "grading_due")).toBe(false);
    expect(tasksOfKind(f, "grading_due")).toEqual([]);
  });

  it("an available kind counts only its own tasks", () => {
    const f = feed({
      tasks: [task(), task({ id: "t2" }), task({ id: "t3", kind: "access_exception" })],
      coverage: [
        { kind: "grading_due", verdict: "available" },
        { kind: "access_exception", verdict: "available" },
      ],
    });
    expect(countOfKind(f, "grading_due")).toBe(2);
    expect(countOfKind(f, "access_exception")).toBe(1);
  });
});

describe("unavailable is NOT zero — the core of the fix", () => {
  it("an unreadable kind returns undefined, not 0", () => {
    const f = feed({ coverage: [{ kind: "grading_due", verdict: "unavailable", reason: "db down" }] });
    // If this were 0 or false, a failed read would render "nothing to grade"
    // — exactly the defect the audit named.
    expect(countOfKind(f, "grading_due")).toBeUndefined();
    expect(hasKind(f, "grading_due")).toBeUndefined();
    expect(tasksOfKind(f, "grading_due")).toBeUndefined();
  });

  it("a kind absent from coverage entirely is also undefined", () => {
    const f = feed({ coverage: [] });
    expect(countOfKind(f, "grading_due")).toBeUndefined();
  });

  it("hasUnreadableKinds flags a partial outage so a home can say so", () => {
    expect(hasUnreadableKinds(feed())).toBe(false);
    expect(
      hasUnreadableKinds(
        feed({
          coverage: [
            { kind: "grading_due", verdict: "available" },
            { kind: "access_exception", verdict: "unavailable", reason: "timeout" },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("a no_producer kind does NOT count as an outage", () => {
    // A declared gap is a known, stable fact — not a failure to report.
    expect(
      hasUnreadableKinds(
        feed({ coverage: [{ kind: "class_starting_soon", verdict: "no_producer", reason: "x" }] }),
      ),
    ).toBe(false);
  });
});

describe("no_producer is declared, not disguised as false", () => {
  it("a kind with no producer returns undefined", () => {
    const f = feed({
      coverage: [{ kind: "class_starting_soon", verdict: "no_producer", reason: NO_PRODUCER.class_starting_soon }],
    });
    // The pre-fix homes passed `false` here, which asserted "no class is
    // starting soon" when the truth was "we cannot know".
    expect(hasKind(f, "class_starting_soon")).toBeUndefined();
  });

  it("every declared gap explains what is missing", () => {
    for (const [kind, reason] of Object.entries(NO_PRODUCER)) {
      expect(reason, kind).toBeTruthy();
      expect(reason!.length, kind).toBeGreaterThan(20);
    }
  });

  it("only the schedule-derived kind and the nurse health check are declared gaps (R19, DV17)", () => {
    // observation_requested and iep_input_requested left this list on
    // 2026-09-17: role_task_requests is their durable producer. A kind may
    // only leave when a REAL producer is wired — never by deleting the entry.
    expect(Object.keys(NO_PRODUCER).sort()).toEqual(["class_starting_soon", "health_check_requested"]);
  });
});

describe("unreadableFeed is the fail-closed client fallback", () => {
  it("every kind of the role is covered, and none reads as available", () => {
    for (const role of ["teacher", "therapist", "caregiver", "intervener", "school_nurse"] as const) {
      const f = unreadableFeed(role, "the task feed could not be read");
      expect(f.coverage.map((c) => c.kind).sort()).toEqual([...KINDS_BY_ROLE[role]].sort());
      expect(f.coverage.every((c) => c.verdict !== "available")).toBe(true);
      // Every kind resolves to UNKNOWN — a client cannot read a zero out of it.
      for (const kind of KINDS_BY_ROLE[role]) {
        expect(countOfKind(f, kind), `${role}/${kind}`).toBeUndefined();
      }
    }
  });

  it("a declared gap stays a declared gap even in the fallback", () => {
    const f = unreadableFeed("teacher", "network");
    const cls = f.coverage.find((c) => c.kind === "class_starting_soon");
    // Not mislabelled as a transient outage: nothing produces it either way.
    expect(cls?.verdict).toBe("no_producer");
  });

  it("carries no tasks", () => {
    expect(unreadableFeed("therapist", "x").tasks).toEqual([]);
  });
});

describe("every role's kinds line up with its resolver", () => {
  it("each kind belongs to exactly the roles that can act on it", () => {
    expect(KINDS_BY_ROLE.teacher).toContain("grading_due");
    expect(KINDS_BY_ROLE.therapist).toContain("session_note_due");
    expect(KINDS_BY_ROLE.caregiver).toContain("observation_requested");
    // A caregiver has no grading obligation.
    expect(KINDS_BY_ROLE.caregiver).not.toContain("grading_due");
    // A teacher has no therapy-session note obligation.
    expect(KINDS_BY_ROLE.teacher).not.toContain("session_note_due");
    // Least privilege (DV17): a nurse sees health checks only; an intervener
    // never grades and never sees another practitioner's access grants.
    expect(KINDS_BY_ROLE.school_nurse).toEqual(["health_check_requested"]);
    expect(KINDS_BY_ROLE.intervener).not.toContain("grading_due");
    expect(KINDS_BY_ROLE.intervener).not.toContain("access_exception");
    expect(KINDS_BY_ROLE.intervener).not.toContain("health_check_requested");
  });
});

describe("a task names an exact destination", () => {
  it("carries a primary action with a concrete href", () => {
    const t = task();
    const primary = t.actions.find((a) => a.primary);
    expect(primary).toBeDefined();
    expect(primary!.href).toMatch(/^\//);
    // Not a bare role landing page: the audit called out cards that opened a
    // generic destination without the record they named.
    expect(primary!.href.split("/").filter(Boolean).length).toBeGreaterThan(1);
  });

  it("records where the fact came from and when it was true", () => {
    const t = task();
    expect(t.source).toBeTruthy();
    expect(Number.isNaN(Date.parse(t.observedAt))).toBe(false);
  });
});
