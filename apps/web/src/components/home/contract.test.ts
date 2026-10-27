import { describe, expect, it } from "vitest";
import {
  aboveFoldTasks,
  freshnessBadge,
  sourceState,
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
  learnerHomePresentation,
  lessonShellPresentation,
  ageBandFromGradeBand,
  SUPPORT_PROFILE_BY_LEVEL,
  homeworkCapturePresentation,
} from "./contract";

const task = (id: string, category: HomeTaskCategory) => ({ id, category });

describe("freshnessBadge: Live requires a streaming transport (G6)", () => {
  it("never returns live without streaming, however fresh the data", () => {
    const now = new Date("2026-10-26T12:00:00Z");
    expect(freshnessBadge({ readAt: now, now }).kind).toBe("updatedJustNow");
    expect(freshnessBadge({ readAt: new Date("2026-10-26T11:58:00Z"), now }).kind).toBe("updated");
    expect(freshnessBadge({}).kind).toBe("unknown");
  });

  it("returns live with pulse only for streaming reads", () => {
    const badge = freshnessBadge({ streaming: true });
    expect(badge.kind).toBe("live");
    expect(badge.pulse).toBe(true);
  });

  it("only live may pulse", () => {
    const kinds = [
      freshnessBadge({ readAt: new Date(), now: new Date() }),
      freshnessBadge({ readAt: new Date("2020-01-01T00:00:00Z"), now: new Date() }),
      freshnessBadge({ processing: true }),
      freshnessBadge({ delayed: true }),
      freshnessBadge({ offlineShowingDay: "Saturday" }),
      freshnessBadge({ unavailable: true }),
    ];
    for (const badge of kinds) expect(badge.pulse).toBe(false);
  });

  it("formats the same successful read instant in the active locale", () => {
    const now = new Date("2026-10-26T14:00:00Z");
    const serverGeneratedAt = "2026-10-26T12:00:00Z";
    const english = freshnessBadge({ serverGeneratedAt, now, locale: "en" });
    const french = freshnessBadge({ serverGeneratedAt, now, locale: "fr" });
    expect(english.kind).toBe("updated");
    expect(french.kind).toBe("updated");
    expect(english.time).not.toBe(french.time);
  });

  it("failure/offline states outrank the transport flag", () => {
    expect(freshnessBadge({ streaming: true, unavailable: true }).kind).toBe("unavailable");
    expect(freshnessBadge({ streaming: true, offlineShowingDay: "Monday" }).kind).toBe("offline");
  });
});

describe("sourceState", () => {
  it("distinguishes pending, denied, failed, successful, and empty reads", () => {
    expect(sourceState({ status: "loading" })).toBe("pending");
    expect(sourceState({ status: "error", error: { code: "SVC_403" } })).toBe("denied");
    expect(sourceState({ status: "error", error: { code: "SVC_500" } })).toBe("failed");
    expect(sourceState({ status: "success", data: [] })).toBe("empty");
    expect(sourceState({ status: "success", data: [{ id: "x" }] })).toBe("success");
    expect(sourceState({ status: "error", data: [] })).toBe("failed");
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

describe("resolveNeedsBaseline: doc-04 rung-1 truth from the readiness report", () => {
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

  it("failed read (null) falls back to the caller's heuristic, never fabricated", () => {
    expect(resolveNeedsBaseline(null, true)).toBe(true);
    expect(resolveNeedsBaseline(null, false)).toBe(false);
  });

  it("a malformed report missing a required row falls back instead of guessing", () => {
    expect(resolveNeedsBaseline([complete("parent_report")], false)).toBe(false);
    expect(resolveNeedsBaseline([], true)).toBe(true);
  });

  it("a finalized baseline awaiting review is DONE for rung-1, never re-offer the runner", () => {
    expect(
      resolveNeedsBaseline(
        [complete("parent_report"), { type: "learner_baseline", status: "awaiting_review" }],
        true,
      ),
    ).toBe(false);
  });
});

describe("parent ladder: open learning never outranks a required review", () => {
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
  it("in-progress outranks everything, including imminent homework", () => {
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

describe("isOpenHomework: only workable assignments count as waiting", () => {
  it("accepts ready/in-progress, rejects completed/failed", () => {
    expect(isOpenHomework("READY")).toBe(true);
    expect(isOpenHomework("IN_PROGRESS")).toBe(true);
    expect(isOpenHomework("in_progress")).toBe(true);
    expect(isOpenHomework("COMPLETED")).toBe(false);
    expect(isOpenHomework("FAILED")).toBe(false);
  });
});

describe("learnerHomePresentation: W1 support/age matrix (redesign handoff §8/§9)", () => {
  it("standard g35 shows the full composition", () => {
    const p = learnerHomePresentation("standard", "g35");
    expect(p.recCount).toBe(3);
    expect(p.showJourney).toBe(true);
    expect(p.showStageMeter).toBe(true);
    expect(p.showRecentlyVisited).toBe(true);
    expect(p.showIntentChips).toBe(true);
    expect(p.collapseCatalog).toBe(false);
    expect(p.nav).toBe("side");
    expect(p.greeting).toBe("goodMorning");
    expect(p.vars).toMatchObject({ radius: 22, h1: 26, ctaHeight: 56, ctaFont: 17.5 });
  });

  it("profile changes composition, not just type size", () => {
    const supported = learnerHomePresentation("supported", "g35");
    expect(supported.recCount).toBe(2);
    expect(supported.showJourney).toBe(false);
    expect(supported.collapseCatalog).toBe(true);
    expect(supported.vars.ctaHeight).toBe(64);

    const lowVerbal = learnerHomePresentation("low_verbal", "g35");
    expect(lowVerbal.showStageMeter).toBe(false);
    expect(lowVerbal.showRecentlyVisited).toBe(false);
    expect(lowVerbal.showIntentChips).toBe(false);

    const nonVerbal = learnerHomePresentation("non_verbal", "g35");
    expect(nonVerbal.recCount).toBe(0);
    expect(nonVerbal.nav).toBe("none");
    expect(nonVerbal.showAacStrip).toBe(true);

    const presym = learnerHomePresentation("pre_symbolic", "prek2");
    expect(presym.bespokePreSymbolic).toBe(true);
    expect(presym.nav).toBe("none");
    expect(presym.greeting).toBe("hi");
  });

  it("age registers: Pre-K-2 grows, high school quiets", () => {
    const prek = learnerHomePresentation("standard", "prek2");
    expect(prek.vars).toMatchObject({ radius: 28, h1: 30, ctaHeight: 64, ctaFont: 21, avatar: 62, tutorAvatar: 84 });
    expect(prek.greetingExclaim).toBe(true);
    expect(prek.showRecentlyVisited).toBe(false);
    expect(prek.collapseCatalog).toBe(true);
    expect(prek.showMascot).toBe(true);

    const hsP = learnerHomePresentation("standard", "g912");
    expect(hsP.vars).toMatchObject({ radius: 16, h1: 22, h2: 20 });
    expect(hsP.greeting).toBe("welcomeBack");
    expect(hsP.showMascot).toBe(false);
  });

  it("narrow devices shrink headings and move nav to the bottom", () => {
    const p = learnerHomePresentation("standard", "g35", { narrow: true });
    expect(p.vars.h1).toBe(23);
    expect(p.vars.h2).toBe(21);
    expect(p.vars.tutorAvatar).toBe(62);
    expect(p.nav).toBe("bottom");
  });

  it("maps the five functioning levels onto the five profiles", () => {
    expect(SUPPORT_PROFILE_BY_LEVEL[1]).toBe("standard");
    expect(SUPPORT_PROFILE_BY_LEVEL[5]).toBe("pre_symbolic");
  });

  it("derives the age register from the adult grade band", () => {
    expect(ageBandFromGradeBand("K-2")).toBe("prek2");
    expect(ageBandFromGradeBand("3-5")).toBe("g35");
    expect(ageBandFromGradeBand("9-12")).toBe("g912");
    expect(ageBandFromGradeBand(undefined)).toBe("g35");
  });
});

describe("lessonShellPresentation: W2 shell matrix (redesign handoff W2 §7/§9)", () => {
  it("standard keeps the full shell with a side stage rail on wide screens", () => {
    const p = lessonShellPresentation("standard", "g68", { sideNavCapable: true });
    expect(p.prompt).toBe("full");
    expect(p.stageUi).toBe("side");
    expect(p.supportRepresentation.scratchpad).toBe("full");
    expect(p.vars).toMatchObject({ radius: 20, h2: 20, ctaHeight: 52, ctaFont: 16 });
  });

  it("low verbal: short prompt, no stage UI on narrow, compact supports (never removed)", () => {
    const wide = lessonShellPresentation("low_verbal", "g35", { sideNavCapable: true });
    expect(wide.stageUi).toBe("side");
    const phone = lessonShellPresentation("low_verbal", "g35", { narrow: true });
    expect(phone.stageUi).toBe("none");
    expect(phone.prompt).toBe("short");
    // hiddenSupportItems is RETIRED (rule 6): scratchpad is re-presented,
    // never dropped.
    expect(phone.supportRepresentation.scratchpad).toBe("compact");
    expect(phone.compactSupportLabels).toBe(true);
  });

  it("non-verbal: no stage UI anywhere, trimmed choices, AAC strip, larger CTA", () => {
    const p = lessonShellPresentation("non_verbal", "g35", { sideNavCapable: true });
    expect(p.stageUi).toBe("none");
    expect(p.trimChoices).toBe(true);
    expect(p.showAacStrip).toBe(true);
    // Previously hidden for this profile; now iconic and still present.
    expect(p.supportRepresentation.ask_tutor).toBe("iconic");
    expect(p.supportRepresentation.show_differently).toBe("iconic");
    expect(p.vars.ctaHeight).toBe(60);
  });

  it("high school shrinks the prompt by 2px; pre-symbolic replaces the shell", () => {
    expect(lessonShellPresentation("standard", "g912").vars.h2).toBe(18);
    expect(lessonShellPresentation("supported", "g912").vars.h2).toBe(22);
    expect(lessonShellPresentation("pre_symbolic", "g35").bespokePreSymbolic).toBe(true);
  });
});

describe("homeworkCapturePresentation: W3 capture matrix (redesign handoff W3 §10)", () => {
  it("standard/pre-symbolic keep the full composition and base register", () => {
    for (const profile of ["standard", "pre_symbolic"] as const) {
      const p = homeworkCapturePresentation(profile);
      expect(p.shortTitle).toBe(false);
      expect(p.showOptionSubtitles).toBe(true);
      expect(p.maxOptions).toBe(6);
      expect(p.showTypedPath).toBe(true);
      expect(p.vars).toEqual({ radius: 20, h2: 20, ctaHeight: 52, ctaFont: 15.5 });
    }
  });

  it("supported grows the register but trims nothing", () => {
    const p = homeworkCapturePresentation("supported");
    expect(p.shortTitle).toBe(false);
    expect(p.showOptionSubtitles).toBe(true);
    expect(p.maxOptions).toBe(6);
    expect(p.vars).toEqual({ radius: 24, h2: 23, ctaHeight: 60, ctaFont: 17.5 });
  });

  it("low verbal: short title, no subtitles, full option set, grown register", () => {
    const p = homeworkCapturePresentation("low_verbal");
    expect(p.shortTitle).toBe(true);
    expect(p.showOptionSubtitles).toBe(false);
    expect(p.maxOptions).toBe(6);
    expect(p.showTypedPath).toBe(true);
    expect(p.vars).toEqual({ radius: 24, h2: 23, ctaHeight: 60, ctaFont: 17.5 });
  });

  it("non-verbal: short title, no subtitles, only the 3 capture lanes, tall CTA", () => {
    const p = homeworkCapturePresentation("non_verbal");
    expect(p.shortTitle).toBe(true);
    expect(p.showOptionSubtitles).toBe(false);
    expect(p.maxOptions).toBe(3);
    expect(p.showTypedPath).toBe(false);
    expect(p.vars).toEqual({ radius: 20, h2: 20, ctaHeight: 60, ctaFont: 15.5 });
  });
});
