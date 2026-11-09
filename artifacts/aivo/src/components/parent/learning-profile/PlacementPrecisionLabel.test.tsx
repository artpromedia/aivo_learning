// @vitest-environment jsdom
/**
 * PlacementPrecisionLabel — render-level precision honesty (D01 03):
 *   • a point renders only under the contracts' point rule, and a test-only
 *     calibration contract is labelled as such in BOTH sizes;
 *   • a 1.0 "point" (exactGradeEquivalent, no claim, no artifact) renders
 *     "not yet measured" — the chip never reads exactGradeEquivalent;
 *   • a band renders as a range; nothing renders as a number;
 *   • every label resolves in every locale catalog.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import type { MeasurementClaim, PlacementPrecisionInput } from "@aivo/aivo-intelligence-contracts";
import { familyMathPlacementFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { WEB_LOCALES, messagesFor, renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { PlacementPrecisionLabel } from "./PlacementPrecisionLabel";

const POINT_5_5: MeasurementClaim = {
  kind: "point",
  value: 5.5,
  lower: 5.1,
  upper: 5.9,
  resolution: 0.5,
  unit: "grade_equivalent",
  bandLabel: "5-6",
  storedPolicyLevel: null,
  reason: "calibrated",
  artifact: null,
};

const TEST_ONLY_POINT: PlacementPrecisionInput = {
  calibration: "point",
  bandLabel: null,
  precision: POINT_5_5,
  calibrationArtifact: { artifactId: "cal-math-2026-09", scope: "test_only" },
};
const PRODUCTION_POINT: PlacementPrecisionInput = {
  ...TEST_ONLY_POINT,
  calibrationArtifact: { artifactId: "cal-math-2026-10", scope: "production", approvedAt: "2026-10-01T00:00:00Z" },
};
const UNAPPROVED_POINT: PlacementPrecisionInput = {
  ...TEST_ONLY_POINT,
  calibrationArtifact: { artifactId: "cal-math-2026-10", scope: "production" },
};
/** What a 1.0 server serves for a "point" placement — and what must never render as one. */
const V1_POINT = {
  calibration: "point" as const,
  bandLabel: null,
  exactGradeEquivalent: "5.5",
};
const V1_BAND: PlacementPrecisionInput = { calibration: "band", bandLabel: "3-5" };

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

async function chip(placement: PlacementPrecisionInput | null, size?: "chip" | "short") {
  r = await renderWithIntl(<PlacementPrecisionLabel placement={placement} size={size} />);
  const el = r.container.querySelector("[data-precision]") as HTMLElement;
  return { el, text: el.textContent ?? "", kind: el.getAttribute("data-precision"), errors: r.intlErrors };
}

describe("PlacementPrecisionLabel — every variant", () => {
  it.each([
    ["test-only point", TEST_ONLY_POINT, "pointTestOnly", "Point · calibrated scale (test-only contract)", "Point (test-only)"],
    ["approved production point", PRODUCTION_POINT, "point", "Point · calibrated scale", "Point"],
    ["unapproved production point (degrades to its band)", UNAPPROVED_POINT, "band", "Range · provisional band", "Range"],
    ["2.0 policy band", familyMathPlacementFixture, "band", "Range · provisional band", "Range"],
    ["1.0 band", V1_BAND, "band", "Range · provisional band", "Range"],
    ["1.0 point with exactGradeEquivalent only", V1_POINT, "none", "Not measured yet", "Not measured yet"],
    ["no placement", null, "none", "Not measured yet", "Not measured yet"],
  ] as const)("%s", async (_name, placement, kind, chipText, shortText) => {
    const full = await chip(placement);
    expect(full.kind).toBe(kind);
    expect(full.text).toBe(chipText);
    expect(full.errors).toEqual([]);
    r!.unmount();
    const short = await chip(placement, "short");
    expect(short.kind).toBe(kind);
    expect(short.text).toBe(shortText);
    expect(short.errors).toEqual([]);
  });

  it("is text only — never the value, the bounds or exactGradeEquivalent", async () => {
    for (const placement of [TEST_ONLY_POINT, PRODUCTION_POINT, V1_POINT]) {
      const { text } = await chip(placement);
      expect(text).not.toMatch(/\d/);
      r!.unmount();
    }
  });

  it("uses token/palette tones; a test-only point keeps the point tone but says test-only", async () => {
    const point = await chip(TEST_ONLY_POINT);
    expect(point.el.className).toContain("bg-indigo-50");
    expect(point.el.className).not.toMatch(/#[0-9a-f]{3,8}/i);
    r!.unmount();
    const none = await chip(null);
    expect(none.el.className).toContain("bg-slate-100");
  });
});

describe("PlacementPrecisionLabel — every locale carries every label", () => {
  it.each(WEB_LOCALES)("%s", async (locale) => {
    const messages = await messagesFor(locale);
    for (const placement of [TEST_ONLY_POINT, PRODUCTION_POINT, V1_BAND, null]) {
      for (const size of ["chip", "short"] as const) {
        r = await renderWithIntl(<PlacementPrecisionLabel placement={placement} size={size} />, { locale, messages });
        expect(r.intlErrors).toEqual([]);
        expect(r.container.textContent?.trim()).not.toBe("");
        r.unmount();
        r = null;
      }
    }
  });
});
