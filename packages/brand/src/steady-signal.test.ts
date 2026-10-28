import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast-guard.js";
import {
  getSteadySignalWarmDataset,
  getSteadySignalDataset,
  resolveSteadySignal,
  resolveSteadySignalWarm,
} from "./steady-signal.js";

describe("Steady Signal", () => {
  it("keeps primary actions readable in every appearance mode", () => {
    for (const resolve of [resolveSteadySignal, resolveSteadySignalWarm]) {
      for (const appearance of ["light", "dark", "high-contrast"] as const) {
        const { colors } = resolve({ appearance });
        expect(contrastRatio(colors.signal, colors.signalOn)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps body text readable in every appearance mode", () => {
    for (const resolve of [resolveSteadySignal, resolveSteadySignalWarm]) {
      for (const appearance of ["light", "dark", "high-contrast"] as const) {
        const { colors } = resolve({ appearance });
        expect(contrastRatio(colors.ink, colors.surface)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(colors.inkMuted, colors.surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("warms only light appearance colors while preserving role and high-contrast semantics", () => {
    const warm = resolveSteadySignalWarm({ appearance: "light", role: "learner" });
    const classic = resolveSteadySignal({ appearance: "light", role: "learner" });
    expect(warm.colors.canvas).toBe("#FFFEFA");
    expect(warm.colors.surface).toBe("#FAFBF7");
    expect(warm.colors.signal).toBe("#7949C4");
    expect(warm.colors.accent).toBe(classic.colors.accent);
    expect(contrastRatio(warm.colors.inkMuted, warm.colors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(getSteadySignalWarmDataset()["data-workspace-theme"]).toBe("warm");
    expect(resolveSteadySignalWarm({ appearance: "high-contrast" }).colors).toEqual(
      resolveSteadySignal({ appearance: "high-contrast" }).colors,
    );
  });

  it("resolves independent adaptivity axes without per-screen branching", () => {
    const theme = resolveSteadySignal({
      appearance: "dark",
      sensory: "calm",
      age: "early",
      communication: "symbol-first",
      role: "learner",
    });

    expect(theme.sensory.motionScale).toBe(0);
    expect(theme.age.minTouchTarget).toBe("64px");
    expect(theme.communication.aacDock).toBe("persistent");
    expect(getSteadySignalDataset(theme.selection)["data-ss-appearance"]).toBe("dark");
  });
});
