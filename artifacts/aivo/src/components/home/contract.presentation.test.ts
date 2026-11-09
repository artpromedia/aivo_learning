/**
 * D0/D1 foundation locks on the shared web+mobile presentation contract.
 *
 * These are the invariants the whole learner redesign rests on, so they are
 * asserted for EVERY mode rather than for a sampled profile:
 *  1. mode threading: both resolvers carry the canonical dial, and `profile`
 *     is null exactly when the profile is genuinely unknown;
 *  2. RULE 6 (required mutation test 2): the support representation record
 *     covers every floor id in all six modes. Nothing is ever absent. There
 *     is no `hiddenSupportItems` any more;
 *  3. safe_unknown resolves to the low-density, everything-on presentation
 *     with 72px targets and zero motion, never to standard;
 *  4. resolveLearnerMission reads a real dueAt and stays pure and total.
 */
import { describe, expect, it } from "vitest";
import type { LearnerPresentationMode } from "@aivo/learner-ui/presentation";
import {
  LEARNER_PRESENTATION_MODES,
  SAFE_UNKNOWN_DENSITY,
  SUPPORT_FLOOR,
  SUPPORT_REPRESENTATION_IDS,
  supportRepresentationForMode,
  learnerDensityForMode,
  learnerHomeDensity,
  learnerHomePresentation,
  learnerMissionDueState,
  lessonShellPresentation,
  resolveLearnerMission,
  isKnownSupportProfile,
  SUPPORT_LEVEL_BY_PROFILE,
  SUPPORT_PROFILE_BY_LEVEL,
  MISSION_DUE_IMMINENT_MS,
} from "./contract";

const MODES = LEARNER_PRESENTATION_MODES;
const REPRESENTATIONS = ["full", "compact", "iconic"];

describe("mode threading (D0)", () => {
  it("covers exactly the five profiles plus safe_unknown", () => {
    expect([...MODES]).toEqual([
      "standard",
      "supported",
      "low_verbal",
      "non_verbal",
      "pre_symbolic",
      "safe_unknown",
    ]);
  });

  it("both resolvers echo the mode they were given, for every mode", () => {
    for (const mode of MODES) {
      expect(learnerHomePresentation(mode, "g35").mode).toBe(mode);
      expect(lessonShellPresentation(mode, "g35").mode).toBe(mode);
    }
  });

  it("profile is the known profile, and null ONLY for safe_unknown", () => {
    for (const mode of MODES) {
      const home = learnerHomePresentation(mode, "g35");
      const shell = lessonShellPresentation(mode, "g35");
      if (mode === "safe_unknown") {
        // A guessed profile here would be the level-1 default sin in a new
        // costume: unknown must stay unknown.
        expect(home.profile).toBeNull();
        expect(shell.profile).toBeNull();
      } else {
        expect(home.profile).toBe(mode);
        expect(shell.profile).toBe(mode);
      }
    }
  });

  it("keeps the existing (profile, ageBand, options) call shape working", () => {
    const p = learnerHomePresentation(SUPPORT_PROFILE_BY_LEVEL[1], "g35", { sideNavCapable: true });
    expect(p.recCount).toBe(3);
    expect(p.nav).toBe("side");
    expect(p.mode).toBe("standard");
    expect(isKnownSupportProfile(p.mode)).toBe(true);
    expect(SUPPORT_LEVEL_BY_PROFILE[SUPPORT_PROFILE_BY_LEVEL[4]]).toBe(4);
  });
});

describe("rule 6: supports are re-presented, never removed", () => {
  it("the shell presentation carries EVERY floor id in EVERY mode", () => {
    for (const mode of MODES) {
      const record = lessonShellPresentation(mode, "g35").supportRepresentation;
      for (const id of SUPPORT_FLOOR) {
        expect(
          record[id],
          `support floor id "${id}" is missing from mode "${mode}"`,
        ).toBeDefined();
        expect(REPRESENTATIONS).toContain(record[id]);
      }
      // The two lesson-scoped tray entries ride the same record.
      expect(record.hint).toBeDefined();
      expect(record.ask_tutor).toBeDefined();
      // No extra keys, no missing keys: the record IS the id set.
      expect(Object.keys(record).sort()).toEqual([...SUPPORT_REPRESENTATION_IDS].sort());
    }
  });

  it("the record can only change HOW an item is drawn", () => {
    expect(supportRepresentationForMode("standard").read_aloud).toBe("full");
    expect(supportRepresentationForMode("supported").scratchpad).toBe("full");
    expect(supportRepresentationForMode("low_verbal").scratchpad).toBe("compact");
    expect(supportRepresentationForMode("non_verbal").ask_tutor).toBe("iconic");
    expect(supportRepresentationForMode("pre_symbolic").emergency_help).toBe("iconic");
    expect(supportRepresentationForMode("safe_unknown").show_differently).toBe("full");
  });

  it("no mode can yield an absent or falsy representation", () => {
    for (const mode of MODES) {
      const record = supportRepresentationForMode(mode);
      for (const id of SUPPORT_REPRESENTATION_IDS) {
        expect(record[id], `${mode}/${id}`).toBeTruthy();
      }
    }
  });

  it("has no hiddenSupportItems escape hatch left on the contract", () => {
    for (const mode of MODES) {
      const shell = lessonShellPresentation(mode, "g35") as unknown as Record<string, unknown>;
      expect(shell.hiddenSupportItems).toBeUndefined();
    }
  });
});

describe("safe_unknown presentation (D0)", () => {
  it("is low density with 72px targets and zero motion", () => {
    const density = learnerDensityForMode("safe_unknown");
    expect(density).toEqual({
      showSecondary: false,
      showTertiary: false,
      hitTarget: 72,
      motionBudget: 0,
      loopsAllowed: false,
    });
    expect(density.hitTarget).toBe(SAFE_UNKNOWN_DENSITY.hitTarget);
    // It is NOT the standard density, in any field that matters.
    expect(density).not.toEqual(learnerHomeDensity(1));
  });

  it("known modes keep today's exact learnerHomeDensity answers", () => {
    for (const mode of MODES) {
      if (!isKnownSupportProfile(mode)) continue;
      const level = SUPPORT_LEVEL_BY_PROFILE[mode];
      expect(learnerDensityForMode(mode)).toEqual(learnerHomeDensity(level));
      expect(learnerDensityForMode(mode, true)).toEqual(learnerHomeDensity(level, true));
    }
  });

  it("home: nothing competing for attention, universal supports visible", () => {
    const p = learnerHomePresentation("safe_unknown", "g35", { sideNavCapable: true });
    expect(p.recCount).toBe(0);
    expect(p.showJourney).toBe(false);
    expect(p.showIntentChips).toBe(false);
    expect(p.showStageMeter).toBe(false);
    expect(p.showRecentlyVisited).toBe(false);
    expect(p.collapseCatalog).toBe(true);
    expect(p.showMascot).toBe(false);
    expect(p.showAacStrip).toBe(true);
    expect(p.nav).toBe("bottom");
    expect(p.greeting).toBe("hi");
    expect(p.greetingExclaim).toBe(false);
    expect(p.bespokePreSymbolic).toBe(false);
    expect(p.vars.hitTarget).toBeGreaterThanOrEqual(72);
    expect(p.vars.ctaHeight).toBeGreaterThanOrEqual(72);
  });

  it("home: the bottom bar and the low density hold at every width and band", () => {
    for (const ageBand of ["prek2", "g35", "g68", "g912"] as const) {
      for (const narrow of [true, false]) {
        const p = learnerHomePresentation("safe_unknown", ageBand, {
          narrow,
          sideNavCapable: !narrow,
        });
        expect(p.nav).toBe("bottom");
        expect(p.recCount).toBe(0);
        expect(p.vars.hitTarget).toBeGreaterThanOrEqual(72);
        expect(p.vars.ctaHeight).toBeGreaterThanOrEqual(72);
      }
    }
  });

  it("shell: short prompt, top stage segments, trimmed choices, AAC strip", () => {
    const p = lessonShellPresentation("safe_unknown", "g35", { sideNavCapable: true });
    expect(p.prompt).toBe("short");
    expect(p.stageUi).toBe("top");
    expect(p.trimChoices).toBe(true);
    expect(p.showAacStrip).toBe(true);
    expect(p.bespokePreSymbolic).toBe(false);
    expect(p.compactSupportLabels).toBe(false);
    expect(p.vars.hitTarget).toBeGreaterThanOrEqual(72);
    expect(p.vars.ctaHeight).toBeGreaterThanOrEqual(72);
  });

  it("known modes expose a hit target matching their density", () => {
    for (const mode of MODES) {
      if (!isKnownSupportProfile(mode)) continue;
      const expected = learnerDensityForMode(mode).hitTarget;
      expect(learnerHomePresentation(mode, "g35").vars.hitTarget).toBe(expected);
      expect(lessonShellPresentation(mode, "g35").vars.hitTarget).toBe(expected);
    }
  });
});

describe("resolveLearnerMission dueAt (D2 rung)", () => {
  const NOW = Date.parse("2026-03-01T12:00:00.000Z");
  const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
  const ready = [{ status: "ready" as const }];
  const inProgress = [{ status: "in_progress" as const }, { status: "ready" as const }];

  it("keeps today's behavior when no due information is passed", () => {
    expect(resolveLearnerMission(ready, { now: NOW }).kind).toBe("start");
    expect(resolveLearnerMission([], { now: NOW }).kind).toBe("chooseTutor");
    expect(resolveLearnerMission(inProgress, { now: NOW }).kind).toBe("continue");
  });

  it("keeps the existing homeworkDueImminently rung working", () => {
    expect(resolveLearnerMission(ready, { homeworkDueImminently: true, now: NOW }).kind).toBe(
      "homeworkFirst",
    );
  });

  it("a real dueAt inside 48h outranks a READY lesson", () => {
    expect(resolveLearnerMission(ready, { dueAt: iso(47 * 3600_000), now: NOW }).kind).toBe(
      "homeworkFirst",
    );
    expect(resolveLearnerMission(ready, { dueAt: iso(MISSION_DUE_IMMINENT_MS), now: NOW }).kind).toBe(
      "homeworkFirst",
    );
  });

  it("a dueAt beyond 48h does not outrank a READY lesson", () => {
    expect(resolveLearnerMission(ready, { dueAt: iso(49 * 3600_000), now: NOW }).kind).toBe("start");
  });

  it("work already past due still counts as waiting", () => {
    expect(resolveLearnerMission(ready, { dueAt: iso(-3 * 3600_000), now: NOW }).kind).toBe(
      "homeworkFirst",
    );
  });

  it("an in-progress lesson always wins, due or not", () => {
    expect(resolveLearnerMission(inProgress, { dueAt: iso(3600_000), now: NOW }).kind).toBe(
      "continue",
    );
  });

  it("is total: junk, empty and absent dueAt invent nothing", () => {
    for (const dueAt of [undefined, null, "", "   ", "tomorrow", "not-a-date"]) {
      expect(resolveLearnerMission(ready, { dueAt, now: NOW }).kind).toBe("start");
      expect(learnerMissionDueState(dueAt, NOW)).toEqual({ imminent: false, msUntilDue: null });
    }
  });

  it("reports the real distance to the deadline when there is one", () => {
    expect(learnerMissionDueState(iso(3600_000), NOW)).toEqual({
      imminent: true,
      msUntilDue: 3600_000,
    });
    expect(learnerMissionDueState(iso(72 * 3600_000), NOW).imminent).toBe(false);
  });
});

describe("no clinical vocabulary leaks through the contract", () => {
  it("modes and floor ids are presentation words, never numbers or labels", () => {
    const words = [...MODES, ...SUPPORT_REPRESENTATION_IDS].join(" ");
    for (const banned of ["level", "functioning", "deficit", "disorder", "tier"]) {
      expect(words).not.toContain(banned);
    }
    for (const mode of MODES as readonly LearnerPresentationMode[]) {
      expect(/\d/.test(mode)).toBe(false);
    }
  });
});
