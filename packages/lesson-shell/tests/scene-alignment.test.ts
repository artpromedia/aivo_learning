/**
 * SceneSpec ↔ shell alignment gate (Session 0, design handoff).
 *
 * SceneSpec v1 (`@aivo/content-pack`) keeps its tutor + primitive lists
 * literal so the content contract stays dependency-light; this test pins
 * them to the authoritative shell registry and step-kind union so the two
 * packages can never drift.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import {
  SCENE_PRIMITIVES,
  SCENE_PRIMITIVE_TO_STEP_KIND,
  SCENE_TUTORS,
} from "@aivo/content-pack";
import { STEP_KINDS, type StepKind } from "../src/types.js";
import { TUTOR_SHELLS } from "../src/registry.js";

describe("SceneSpec alignment", () => {
  it("SCENE_TUTORS matches the canonical tutor keys exactly", () => {
    expect([...SCENE_TUTORS].sort()).toEqual([...ALL_TUTOR_KEYS].sort());
  });

  it("every scene primitive maps to a declared StepKind", () => {
    for (const primitive of SCENE_PRIMITIVES) {
      const stepKind = SCENE_PRIMITIVE_TO_STEP_KIND[primitive];
      expect(STEP_KINDS).toContain(stepKind as StepKind);
    }
  });

  it("the Stage step kinds from the handoff exist in the union", () => {
    for (const kind of ["manipulate", "ink", "move", "pads"] as const) {
      expect(STEP_KINDS).toContain(kind);
    }
  });

  it("registry colors stay the tutor identity the scenes render with (ADR-001 spot check)", () => {
    // The eight drifted marketing hues from REGISTRY-PARITY.md must never
    // re-enter the registry.
    expect(TUTOR_SHELLS.chrono.color).toBe("#6366F1");
    expect(TUTOR_SHELLS.pixel.color).toBe("#06B6D4");
    expect(TUTOR_SHELLS.harmony.color).toBe("#8B5CF6");
    expect(TUTOR_SHELLS.atlas.color).toBe("#14B8A6");
    expect(TUTOR_SHELLS.vigor.color).toBe("#22C55E");
    expect(TUTOR_SHELLS.forge.color).toBe("#EF4444");
    expect(TUTOR_SHELLS.compass.color).toBe("#F97316");
    expect(TUTOR_SHELLS.muse.color).toBe("#A855F7");
  });
});
