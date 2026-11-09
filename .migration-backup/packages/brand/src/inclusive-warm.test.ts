import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast-guard.js";
import {
  INCLUSIVE_WARM_BY_MODE,
  INCLUSIVE_WARM_BY_MODE_WARM,
  INCLUSIVE_WARM_GRADIENTS,
  INCLUSIVE_WARM_GRADIENTS_WARM,
  INCLUSIVE_WARM_PALETTE,
  INCLUSIVE_WARM_PALETTE_WARM,
  INCLUSIVE_WARM_WORKSPACE_WARM,
  LAVENDER,
  LAVENDER_WARM,
  getInclusiveWarmWorkspaceWarmDataset,
} from "./inclusive-warm.js";

describe("Inclusive Warm workspace variant", () => {
  it("uses the workspace purple ramp and cream/sage surfaces", () => {
    expect(LAVENDER_WARM).toEqual({
      50: "#F7F3FC",
      100: "#EFE8F8",
      200: "#DED1F1",
      300: "#BFA8E6",
      400: "#9B78D6",
      500: "#8A5FCF",
      600: "#7949C4",
      700: "#6336AA",
      800: "#522C8E",
      900: "#3F2270",
    });
    expect(LAVENDER).not.toEqual(LAVENDER_WARM);
    expect(INCLUSIVE_WARM_PALETTE_WARM).toMatchObject({
      primary: "#7949C4",
      primaryHover: "#6336AA",
      primaryDeep: "#522C8E",
      primarySoft: "#F0EAF8",
      bgPage: "#FFFEFA",
      bgCard: "#FAFBF7",
      bgRaised: "#F1F4EC",
      ink: "#203E36",
      inkMuted: "#56645C",
      border: "#E7EDDF",
    });
    expect(contrastRatio(INCLUSIVE_WARM_PALETTE_WARM.ink, INCLUSIVE_WARM_PALETTE_WARM.bgPage)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(INCLUSIVE_WARM_PALETTE_WARM.inkMuted, INCLUSIVE_WARM_PALETTE_WARM.border)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", INCLUSIVE_WARM_PALETTE_WARM.primary)).toBeGreaterThanOrEqual(4.5);
    expect(INCLUSIVE_WARM_GRADIENTS_WARM.brand).toContain("#7949C4");
    expect(INCLUSIVE_WARM_GRADIENTS_WARM.sensoryBrand).toBe(INCLUSIVE_WARM_GRADIENTS.sensoryBrand);
  });

  it("preserves semantic colors and lets high contrast win over warm", () => {
    expect(INCLUSIVE_WARM_PALETTE_WARM.success).toBe(INCLUSIVE_WARM_PALETTE.success);
    expect(INCLUSIVE_WARM_PALETTE_WARM.danger).toBe(INCLUSIVE_WARM_PALETTE.danger);
    expect(INCLUSIVE_WARM_PALETTE_WARM.info).toBe(INCLUSIVE_WARM_PALETTE.info);
    expect(INCLUSIVE_WARM_PALETTE_WARM.visualMath).toBe(INCLUSIVE_WARM_PALETTE.visualMath);
    expect(INCLUSIVE_WARM_BY_MODE_WARM["high-contrast"]).toEqual(INCLUSIVE_WARM_BY_MODE["high-contrast"]);
  });

  it("adds a workspace theme selector without changing sensory or dyslexia settings", () => {
    expect(
      getInclusiveWarmWorkspaceWarmDataset({ sensoryMode: "calm", dyslexiaFont: true }),
    ).toEqual({
      "data-sensory-mode": "calm",
      "data-brand": "inclusive-warm",
      "data-dyslexia-font": "on",
      "data-workspace-theme": "warm",
    });
  });
});
