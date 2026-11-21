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
      50: "#F8F3FE",
      100: "#F1E8FC",
      200: "#E9DCFA",
      300: "#CBB2E6",
      400: "#8A54CA",
      500: "#7B4CC0",
      600: "#6836AA",
      700: "#502784",
      800: "#42256D",
      900: "#321B54",
    });
    expect(LAVENDER).not.toEqual(LAVENDER_WARM);
    expect(INCLUSIVE_WARM_PALETTE_WARM).toMatchObject({
      primary: "#6836AA",
      primaryHover: "#502784",
      primaryDeep: "#42256D",
      primarySoft: "#EFE5FC",
      bgPage: "#FFFAF1",
      bgCard: "#FFFFFF",
      bgRaised: "#F3F7EF",
      ink: "#143F35",
      inkMuted: "#425C52",
      border: "#E5EFDF",
    });
    expect(contrastRatio(INCLUSIVE_WARM_PALETTE_WARM.ink, INCLUSIVE_WARM_PALETTE_WARM.bgPage)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(INCLUSIVE_WARM_PALETTE_WARM.inkMuted, INCLUSIVE_WARM_PALETTE_WARM.border)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", INCLUSIVE_WARM_PALETTE_WARM.primary)).toBeGreaterThanOrEqual(4.5);
    expect(INCLUSIVE_WARM_GRADIENTS_WARM.brand).toContain("#6836AA");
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
