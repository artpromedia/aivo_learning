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

  it("a g912 learner keeps a k5 scene in the quiet register", () => {
    const flags = resolveMotionFlags({
      prefersReducedMotion: false,
      band: "k5",
      register: "g912",
    });
    expect(flags.bobEnabled).toBe(false);
    expect(flags.particleCap).toBe(STAGE_MOTION.celebrationParticleCapBand912);
  });

  it("a prek2 learner keeps a 9-12 scene out of the quiet register", () => {
    const flags = resolveMotionFlags({
      prefersReducedMotion: false,
      band: "9-12",
      register: "prek2",
    });
    expect(flags.bobEnabled).toBe(true);
    expect(flags.particleCap).toBe(STAGE_MOTION.celebrationParticleCap);
  });

  it("reduced motion wins over every learner register", () => {
    for (const register of ["prek2", "g35", "g68", "g912"] as const) {
      const flags = resolveMotionFlags({
        prefersReducedMotion: true,
        band: "k5",
        register,
      });
      expect(flags.bobEnabled, register).toBe(false);
      expect(flags.particleCap, register).toBe(0);
      expect(flags.loadingDriftEnabled, register).toBe(false);
      expect(flags.themeCrossfadeMs, register).toBe(0);
      expect(flags.wrongWiggleMs, register).toBe(0);

      const minimal = resolveMotionFlags({
        prefersReducedMotion: false,
        band: "k5",
        register,
        motionBudget: "minimal",
      });
      expect(minimal.bobEnabled, register).toBe(false);
      expect(minimal.particleCap, register).toBe(0);
      expect(minimal.loadingDriftEnabled, register).toBe(false);
    }
  });
});
