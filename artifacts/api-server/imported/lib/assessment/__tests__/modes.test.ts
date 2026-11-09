/**
 * Assessment-mode tests (E1). Covers mode derivation from the instrument's
 * access-profile answers, the per-mode presentation rules, building scan items,
 * driving the REAL aac-bridge SwitchScanController to select an option, and the
 * per-mode ARIA semantics. Pure logic — runs under Node, no DOM/RTL needed.
 */
import { describe, expect, it } from "vitest";
import {
  AssessmentMode,
  ariaForOption,
  buildScanItems,
  createAssessmentScanController,
  deriveAssessmentMode,
  modePresentation,
  scanToOption,
} from "../modes";

describe("deriveAssessmentMode", () => {
  it("defaults to STANDARD with no access constraints", () => {
    expect(deriveAssessmentMode({})).toBe(AssessmentMode.STANDARD);
    expect(deriveAssessmentMode({ method: "typing" })).toBe(AssessmentMode.STANDARD);
  });

  it("maps switch access to SWITCH_SCAN (response or device signal)", () => {
    expect(deriveAssessmentMode({ method: "switch_scan" })).toBe(AssessmentMode.SWITCH_SCAN);
    expect(deriveAssessmentMode({ mode: "switch_access" })).toBe(AssessmentMode.SWITCH_SCAN);
  });

  it("maps partner/scribe access to PARTNER_ASSISTED", () => {
    expect(deriveAssessmentMode({ method: "partner_response" })).toBe(AssessmentMode.PARTNER_ASSISTED);
    expect(deriveAssessmentMode({ mode: "partner_assisted" })).toBe(AssessmentMode.PARTNER_ASSISTED);
    expect(deriveAssessmentMode({ mode: "hand_over_hand" })).toBe(AssessmentMode.PARTNER_ASSISTED);
  });

  it("maps non-/pre-symbolic comms or eye-gaze to OBSERVATIONAL", () => {
    expect(deriveAssessmentMode({ communicationMode: "non_verbal" })).toBe(AssessmentMode.OBSERVATIONAL);
    expect(deriveAssessmentMode({ communicationMode: "pre_symbolic" })).toBe(AssessmentMode.OBSERVATIONAL);
    expect(deriveAssessmentMode({ method: "eye_gaze" })).toBe(AssessmentMode.OBSERVATIONAL);
  });

  it("maps AAC / visual supports to PICTURE_BASED", () => {
    expect(deriveAssessmentMode({ communicationMode: "aac_device" })).toBe(AssessmentMode.PICTURE_BASED);
    expect(deriveAssessmentMode({ communicationMode: "limited_verbal" })).toBe(AssessmentMode.PICTURE_BASED);
    expect(deriveAssessmentMode({ known: ["visual_supports"] })).toBe(AssessmentMode.PICTURE_BASED);
  });

  it("maps heavy print/processing accommodations to MODIFIED", () => {
    expect(deriveAssessmentMode({ known: ["large_print"] })).toBe(AssessmentMode.MODIFIED);
    expect(deriveAssessmentMode({ known: ["read_aloud"] })).toBe(AssessmentMode.MODIFIED);
    expect(deriveAssessmentMode({ motorAccess: "significant_support" })).toBe(AssessmentMode.MODIFIED);
  });

  it("applies access-first priority (switch beats picture)", () => {
    // A learner who is both AAC and switch-access must get SWITCH_SCAN.
    expect(
      deriveAssessmentMode({ communicationMode: "aac_device", mode: "switch_access" }),
    ).toBe(AssessmentMode.SWITCH_SCAN);
  });
});

describe("modePresentation", () => {
  it("enables scanning ONLY for SWITCH_SCAN", () => {
    const modes = Object.values(AssessmentMode);
    for (const m of modes) {
      expect(modePresentation(m).scanEnabled).toBe(m === AssessmentMode.SWITCH_SCAN);
    }
  });

  it("marks the observer-recorded and partner-controlled modes", () => {
    expect(modePresentation(AssessmentMode.OBSERVATIONAL).observerRecorded).toBe(true);
    expect(modePresentation(AssessmentMode.PARTNER_ASSISTED).partnerControlled).toBe(true);
    expect(modePresentation(AssessmentMode.STANDARD).observerRecorded).toBe(false);
  });

  it("simplifies the layout for every non-standard mode", () => {
    expect(modePresentation(AssessmentMode.STANDARD).simplified).toBe(false);
    for (const m of Object.values(AssessmentMode).filter((x) => x !== AssessmentMode.STANDARD)) {
      expect(modePresentation(m).simplified).toBe(true);
    }
  });
});

describe("buildScanItems", () => {
  it("builds single-column scan items in option order", () => {
    const items = buildScanItems(["a", "b", "c"], { labelFor: (o) => o.toUpperCase() });
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(items.map((i) => i.position)).toEqual([
      { row: 0, col: 0 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
    ]);
    expect(items[0].label).toBe("A");
    expect(items[0].boardId).toBe("assessment");
  });
});

describe("SWITCH_SCAN drives the real SwitchScanController", () => {
  it("selects the option the scanner is on when activated", () => {
    const controller = createAssessmentScanController(["calm", "headsUp", "tricky", "depends"]);
    // Start of scan highlights the first option.
    expect(controller.getHighlightedItem()?.id).toBe("calm");
    // Scan to the 3rd option and activate via the switch.
    const event = scanToOption(controller, 2);
    expect(event.targetId).toBe("tricky");
    expect(event.method).toBe("switch_1");
    expect(event.scanStep).toBe(2);
  });

  it("wraps to reach any in-range option", () => {
    const controller = createAssessmentScanController(["one", "two", "three"]);
    expect(scanToOption(controller, 0).targetId).toBe("one");
    // Advance past the end and confirm it can still land on the last option.
    expect(scanToOption(controller, 2).targetId).toBe("three");
  });
});

describe("ariaForOption", () => {
  it("uses option/aria-selected for scanning", () => {
    const aria = ariaForOption(AssessmentMode.SWITCH_SCAN, { selected: true });
    expect(aria.role).toBe("option");
    expect(aria["aria-selected"]).toBe(true);
    expect(aria["aria-roledescription"]).toBe("scanning option");
  });

  it("disables direct selection in OBSERVATIONAL mode", () => {
    const aria = ariaForOption(AssessmentMode.OBSERVATIONAL, { selected: false });
    expect(aria.role).toBe("button");
    expect(aria["aria-disabled"]).toBe(true);
  });

  it("uses button/aria-pressed for standard + picture modes", () => {
    expect(ariaForOption(AssessmentMode.STANDARD, { selected: true })).toEqual({
      role: "button",
      "aria-pressed": true,
    });
    const pic = ariaForOption(AssessmentMode.PICTURE_BASED, { selected: false });
    expect(pic.role).toBe("button");
    expect(pic["aria-roledescription"]).toBe("picture choice");
  });
});
