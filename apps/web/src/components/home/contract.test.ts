import { describe, expect, it } from "vitest";
import {
  aboveFoldTasks,
  freshnessBadge,
  HOME_INBOX_CAP,
  isOpenHomework,
  learnerHomeDensity,
  orderHomeTasks,
  resolveCaregiverPrimary,
  resolveLearnerMission,
  resolveNeedsBaseline,
  resolveParentPrimary,
  resolveTeacherPrimary,
  resolveTherapistPrimary,
  type HomeTaskCategory,
} from "./contract";

const task = (id: string, category: HomeTaskCategory) => ({ id, category });

describe("freshnessBadge — Live requires a streaming transport (G6)", () => {
  it("never returns live without streaming, however fresh the data", () => {
    expect(freshnessBadge({ justNow: true }).kind).toBe("updatedJustNow");
    expect(freshnessBadge({ updatedAtLabel: "9:41 AM" }).kind).toBe("updated");
    expect(freshnessBadge({}).kind).not.toBe("live");
  });

  it("returns live with pulse only for streaming reads", () => {
    const badge = freshnessBadge({ streaming: true });
    expect(badge.kind).toBe("live");
    expect(badge.pulse).toBe(true);
  });

  it("only live may pulse", () => {
    const kinds = [
      freshnessBadge({ justNow: true }),
      freshnessBadge({ updatedAtLabel: "8:00" }),
      freshnessBadge({ processing: true }),
      freshnessBadge({ delayed: true }),
      freshnessBadge({ offlineShowingDay: "Saturday" }),
      freshnessBadge({ unavailable: true }),
    ];
    for (const badge of kinds) expect(badge.pulse).toBe(false);
  });

  it("failure/offline states outrank the transport flag", () => {
    expect(freshnessBadge({ streaming: true, unavailable: true }).kind).toBe("unavailable");
    expect(freshnessBadge({ streaming: true, offlineShowingDay: "Monday" }).kind).toBe("offline");
  });
});

describe("priority inbox ordering", () => {
  it("orders safety → required → due → intervention → communication → continuation", () => {
    const shuffled = [
      task("e", "communication"),
      task("c", "due"),
      task("a", "safety"),
      task("f", "continuation"),
      task("d", "intervention"),
      task("b", "required"),
    ];
    expect(orderHomeTasks(shuffled).map((t) => t.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("is stable within a category (server pre-ranking preserved)", () => {
    const tasks = [task("one", "required"), task("two", "required"), task("three", "required")];
    expect(orderHomeTasks(tasks).map((t) => t.id)).toEqual(["one", "two", "three"]);
  });

  it("caps the fold at 3 and reports the real total", () => {
    const tasks = [
      task("1", "communication"),
      task("2", "safety"),
      task("3", "due"),
      task("4", "required"),
      task("5", "continuation"),
    ];
    const { visible, totalCount } = aboveFoldTasks(tasks);
    expect(HOME_INBOX_CAP).toBe(3);
    expect(visible.map((t) => t.id)).toEqual(["2", "4", "3"]);
    expect(totalCount).toBe(5);
  });
});

describe("resolveNeedsBaseline — doc-04 rung-1 truth from the readiness report", () => {
  const complete = (type: string) => ({ type, status: "complete" });
  const pending = (type: string) => ({ type, status: "pending" });

  it("both required sources complete → no baseline needed (fallback ignored)", () => {
    expect(
      resolveNeedsBaseline([complete("parent_report"), complete("learner_baseline")], true),
    ).toBe(false);
  });

  it("either required source pending → baseline needed", () => {
    expect(
      resolveNeedsBaseline([pending("parent_report"), complete("learner_baseline")], false),
    ).toBe(true);
    expect(
      resolveNeedsBaseline([complete("parent_report"), pending("learner_baseline")], false),
    ).toBe(true);
  });

  it("failed read (null) falls back to the caller's heuristic — never fabricated", () => {
    expect(resolveNeedsBaseline(null, true)).toBe(true);
    expect(resolveNeedsBaseline(null, false)).toBe(false);
  });

  it("a malformed report missing a required row falls back instead of guessing", () => {
    expect(resolveNeedsBaseline([complete("parent_report")], false)).toBe(false);
    expect(resolveNeedsBaseline([], true)).toBe(true);
  });

  it("a finalized baseline awaiting review is DONE for rung-1 — never re-offer the runner", () => {
    expect(
      resolveNeedsBaseline(
        [complete("parent_report"), { type: "learner_baseline", status: "awaiting_review" }],
        true,
      ),
    ).toBe(false);
  });
});

describe("parent ladder — open learning never outranks a required review", () => {
  it("baseline wins over everything", () => {
    expect(
      resolveParentPrimary({ needsBaseline: true, brainReviewPending: true, lessonActiveOrReady: true }),
    ).toBe("baseline");
  });

  it.each([
    ["brainReviewPending", "brainReview"],
    ["profileAckPending", "profileAck"],
    ["recommendationPending", "recommendation"],
    ["iepSignatureRequired", "iepSignature"],
  ] as const)("%s outranks an active lesson", (key, expected) => {
    expect(resolveParentPrimary({ [key]: true, lessonActiveOrReady: true })).toBe(expected);
  });

  it("falls through to open learning, then progress", () => {
    expect(resolveParentPrimary({ lessonActiveOrReady: true })).toBe("openLearning");
    expect(resolveParentPrimary({})).toBe("seeProgress");
  });
});

describe("teacher / therapist / caregiver ladders", () => {
  it("teacher: roster error is the safety rung", () => {
    expect(resolveTeacherPrimary({ rosterError: true, reviewQueueCount: 4 })).toBe("rosterError");
    expect(resolveTeacherPrimary({ reviewQueueCount: 4 })).toBe("reviewQueue");
    expect(resolveTeacherPrimary({})).toBe("snapshotFocus");
  });

  it("therapist: access exception → next session → notes due", () => {
    expect(resolveTherapistPrimary({ accessException: true, sessionWithinHour: true })).toBe(
      "accessException",
    );
    expect(resolveTherapistPrimary({ sessionWithinHour: true, notesDueCount: 2 })).toBe(
      "nextSession",
    );
    expect(resolveTherapistPrimary({ notesDueCount: 2 })).toBe("notesDue");
    expect(resolveTherapistPrimary({})).toBe("scheduleFocus");
  });

  it("caregiver: requested observation wins; default is encouragement", () => {
    expect(
      resolveCaregiverPrimary({ observationRequested: true, sharedAssignmentToday: true }),
    ).toBe("observationRequested");
    expect(resolveCaregiverPrimary({})).toBe("encourage");
  });
});

describe("learner mission resolver (shared web/native)", () => {
  it("in-progress outranks everything — including imminent homework", () => {
    const runs = [{ status: "ready" as const }, { status: "in_progress" as const }];
    expect(resolveLearnerMission(runs, { homeworkDueImminently: true }).kind).toBe("continue");
  });

  it("imminent homework outranks a merely-ready lesson", () => {
    const runs = [{ status: "ready" as const }];
    expect(resolveLearnerMission(runs, { homeworkDueImminently: true }).kind).toBe(
      "homeworkFirst",
    );
    expect(resolveLearnerMission(runs).kind).toBe("start");
  });

  it("no runs → tutor chooser, never an empty hero", () => {
    expect(resolveLearnerMission([]).kind).toBe("chooseTutor");
  });
});

describe("learner density gates (board 1n parity with native tierTheme)", () => {
  it("matches the native thresholds", () => {
    expect(learnerHomeDensity(1)).toEqual({
      showSecondary: true,
      showTertiary: true,
      hitTarget: 48,
      motionBudget: 8,
      loopsAllowed: true,
    });
    expect(learnerHomeDensity(4).showSecondary).toBe(true);
    expect(learnerHomeDensity(4).showTertiary).toBe(false);
    expect(learnerHomeDensity(5)).toEqual({
      showSecondary: false,
      showTertiary: false,
      hitTarget: 96,
      motionBudget: 0,
      loopsAllowed: false,
    });
  });

  it("system reduced motion zeroes the budget at every level", () => {
    expect(learnerHomeDensity(1, true).motionBudget).toBe(0);
    expect(learnerHomeDensity(3, true).motionBudget).toBe(0);
  });

  it("loops (mascot bob) die at level 3+ and under reduced motion (doc 16)", () => {
    expect(learnerHomeDensity(2).loopsAllowed).toBe(true);
    expect(learnerHomeDensity(3).loopsAllowed).toBe(false);
    expect(learnerHomeDensity(1, true).loopsAllowed).toBe(false);
  });
});

describe("isOpenHomework — only workable assignments count as waiting", () => {
  it("accepts ready/in-progress, rejects completed/failed", () => {
    expect(isOpenHomework("READY")).toBe(true);
    expect(isOpenHomework("IN_PROGRESS")).toBe(true);
    expect(isOpenHomework("in_progress")).toBe(true);
    expect(isOpenHomework("COMPLETED")).toBe(false);
    expect(isOpenHomework("FAILED")).toBe(false);
  });
});
