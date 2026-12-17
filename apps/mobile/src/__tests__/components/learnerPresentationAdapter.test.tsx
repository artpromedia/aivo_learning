import {
  mobileLessonClientCapabilities,
  resolveMobileLearnerPresentation,
  type MobileGradeRegister,
} from "@mobile/lib/learnerPresentationAdapter";

describe("AG2-8: mobile learner presentation adapter & capabilities", () => {
  it("enforces >=64pt floor across all four grade registers and enlarges for prek2 (72pt) or learner minTargetPx", () => {
    const registers: MobileGradeRegister[] = ["prek2", "g35", "g68", "g912"];
    for (const register of registers) {
      const pres = resolveMobileLearnerPresentation({ register });
      expect(pres.minTargetPt).toBeGreaterThanOrEqual(64);
      if (register === "prek2") expect(pres.minTargetPt).toBeGreaterThanOrEqual(72);
    }

    const enlarged = resolveMobileLearnerPresentation({
      register: "g912",
      serverPresentation: { minTargetPx: 88 },
    });
    expect(enlarged.minTargetPt).toBe(88);
  });

  it("derives choiceLoad, readingLoad, stimulation, pacing, dwellMs, and audioRequired from RenderProfile + LearnerProfile", () => {
    const pres = resolveMobileLearnerPresentation({
      register: "g35",
      renderProfile: {
        reducedChoices: true,
        simplifiedCopy: true,
        extraWaitTime: true,
        readAloudAuto: true,
        lowStimulation: true,
      },
      learnerProfile: {
        aacInputMethod: "eye_gaze",
        dwellMs: 750,
        scanDelayMs: 2000,
        oneHanded: true,
        cviPresentation: true,
        confirmBeforeSubmit: true,
      },
    });

    expect(pres.choiceLoad).toBe(2);
    expect(pres.readingLoad).toBe("short");
    expect(pres.pacing).toBe("extended");
    expect(pres.stimulation).toBe("low");
    expect(pres.cviPresentation).toBe(true);
    expect(pres.dwellMs).toBe(750);
    expect(pres.scanDelayMs).toBe(2000);
    expect(pres.oneHanded).toBe(true);
    expect(pres.confirmBeforeSubmit).toBe(true);
    expect(pres.audioRequired).toBe(true);
  });

  it("lets future DV2-9 serverPresentation fields override RenderProfile fallbacks cleanly in one place", () => {
    const pres = resolveMobileLearnerPresentation({
      register: "g68",
      renderProfile: { reducedChoices: false, simplifiedCopy: false },
      serverPresentation: {
        choiceLoad: 3,
        readingLoad: "symbols",
        oneHanded: true,
        captionsRequired: true,
        confirmBeforeSubmit: true,
      },
    });

    expect(pres.choiceLoad).toBe(3);
    expect(pres.readingLoad).toBe("symbols");
    expect(pres.oneHanded).toBe(true);
    expect(pres.captionsRequired).toBe(true);
    expect(pres.confirmBeforeSubmit).toBe(true);
  });

  it("mobileLessonClientCapabilities declares generated_actions, first_then, and visual_timer and reflects switch_scan / aac", () => {
    expect(mobileLessonClientCapabilities()).toEqual({
      generated_actions: true,
      first_then: true,
      visual_timer: true,
    });
    expect(mobileLessonClientCapabilities({ scanning: true, aac: true })).toEqual({
      generated_actions: true,
      first_then: true,
      visual_timer: true,
      switch_scan: true,
      aac: true,
    });
  });
});

