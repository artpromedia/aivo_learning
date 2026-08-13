/**
 * Registry shell identity (design: AIVO Learner Shell spec §2 — registry
 * identity). Pins that every tutor carries a learner-facing shellName (the
 * named workspace the shell header/gate cards can show) and that the two
 * meter-label overrides stay registry-driven, so no client ever hardcodes
 * per-tutor special cases again.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { HOMEWORK_SHELL, TUTOR_SHELLS } from "../src/registry.js";

const EXPECTED_SHELL_NAMES: Record<string, string> = {
  nova: "Math workspace",
  sage: "Reading room",
  spark: "Discovery lab",
  chrono: "Time machine",
  pixel: "Code studio",
  echo: "Voice room",
  harmony: "Calm corner",
  atlas: "Explorer deck",
  cadence: "Music studio",
  vigor: "Movement mat",
  lingua: "Language café",
  forge: "Maker bench",
  compass: "Planning desk",
  muse: "Art studio",
};

describe("registry shellName", () => {
  it("is populated for all 14 tutors with the approved names", () => {
    expect(ALL_TUTOR_KEYS).toHaveLength(14);
    for (const key of ALL_TUTOR_KEYS) {
      expect(TUTOR_SHELLS[key].shellName, key).toBe(EXPECTED_SHELL_NAMES[key]);
    }
  });

  it("homework mode carries its own frame name", () => {
    expect(HOMEWORK_SHELL.shellName).toBe("Homework desk");
  });

  it("meter-label overrides stay registry-driven (Harmony feeling, homework frame)", () => {
    expect(TUTOR_SHELLS.harmony.meterLabel).toBe("feeling");
    expect(HOMEWORK_SHELL.meterLabel).toBe("homework");
    for (const key of ALL_TUTOR_KEYS) {
      if (key === "harmony") continue;
      expect(TUTOR_SHELLS[key].meterLabel, key).toBeUndefined();
    }
  });
});
