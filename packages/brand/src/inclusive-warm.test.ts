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
      50: "#F5EEFD",
      100: "#E9DCFA",
      200: "#D6BEF5",
      300: "#B691EA",
      400: "#9368CE",
      500: "#7C4BBE",
      600: "#6836AA",
      700: "#562B8F",
      800: "#452275",
      900: "#34195A",
    });
    expect(LAVENDER).not.toEqual(LAVENDER_WARM);
    expect(INCLUSIVE_WARM_PALETTE_WARM).toMatchObject({
      primary: "#6836AA",
      primaryHover: "#562B8F",
      primaryDeep: "#452275",
      primarySoft: "#E9DCFA",
      bgPage: "#FFFAF1",
      bgCard: "#FFFFFF",
      bgRaised: "#EDF4EA",
      ink: "#143F35",
      inkMuted: "#425C52",
      border: "#D9E9D5",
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
