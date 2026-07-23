import { describe, expect, it } from "vitest";
import { STAGE_MOTION } from "@aivo/brand";
import { resolveMotionFlags } from "../motion.js";

describe("resolveMotionFlags", () => {
  it("K-5 full budget gets the full register", () => {
    const flags = resolveMotionFlags({ prefersReducedMotion: false, band: "k5" });
    expect(flags.bobEnabled).toBe(true);
    expect(flags.particleCap).toBe(STAGE_MOTION.celebrationParticleCap);
    expect(flags.themeCrossfadeMs).toBe(STAGE_MOTION.themeCrossfadeMs);
    expect(flags.wrongWiggleMs).toBe(STAGE_MOTION.wrongWiggleMs);
  });

  it("prefers-reduced-motion kills bob, burst, drift, crossfade and wiggle", () => {
    const flags = resolveMotionFlags({ prefersReducedMotion: true, band: "k5" });
    expect(flags.bobEnabled).toBe(false);
    expect(flags.particleCap).toBe(0);
    expect(flags.loadingDriftEnabled).toBe(false);
    expect(flags.themeCrossfadeMs).toBe(0);
    expect(flags.snapSettleMs).toBe(0);
    expect(flags.wrongWiggleMs).toBe(0);
  });

  it("9-12 register quiets bob and caps particles at 10 (SPECS §3/§5)", () => {
    const flags = resolveMotionFlags({ prefersReducedMotion: false, band: "9-12" });
    expect(flags.bobEnabled).toBe(false);
    expect(flags.particleCap).toBe(STAGE_MOTION.celebrationParticleCapBand912);
    // Positional motion is kept — only decoration is quieted.
    expect(flags.snapSettleMs).toBe(STAGE_MOTION.snapSettleMs);
  });

  it("motion budget is a render flag: reduced caps particles, minimal equals reduced-motion", () => {
    const reduced = resolveMotionFlags({
      prefersReducedMotion: false,
      band: "k5",
      motionBudget: "reduced",
    });
    expect(reduced.bobEnabled).toBe(false);
    expect(reduced.particleCap).toBe(STAGE_MOTION.celebrationParticleCapBand912);

    const minimal = resolveMotionFlags({
      prefersReducedMotion: false,
      band: "k5",
      motionBudget: "minimal",
    });
    expect(minimal).toEqual(resolveMotionFlags({ prefersReducedMotion: true, band: "k5" }));
  });
});
