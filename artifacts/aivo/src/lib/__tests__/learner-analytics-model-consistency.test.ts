/**
 * No-drift guarantee between the wire contract (apps/web/src/lib/learner-analytics.ts)
 * and the analytics models (@aivo/learning-analytics). A model can never depend
 * on an event the client cannot emit, and the coarse cohort enums the client may
 * hint must exactly match the enums the models segment by. This test can import
 * BOTH, which the pure package cannot.
 */
import { describe, expect, it } from "vitest";
import {
  LEARNER_EVENT_NAMES,
  SESSION_DEVICE_CLASSES,
  SESSION_INPUT_METHODS,
} from "../learner-analytics";
import { EVIDENCE_EVENT_NAMES, DEVICE_CLASSES, INPUT_METHODS } from "@aivo/learning-analytics";

describe("wire contract <-> models consistency", () => {
  it("every event the models depend on exists in the wire vocabulary", () => {
    const wire = new Set<string>(LEARNER_EVENT_NAMES);
    for (const name of EVIDENCE_EVENT_NAMES) {
      expect(wire.has(name), `model event "${name}" missing from LEARNER_EVENT_NAMES`).toBe(true);
    }
  });

  it("the coarse device-class hint enum matches the model cohort enum", () => {
    expect([...SESSION_DEVICE_CLASSES]).toEqual([...DEVICE_CLASSES]);
  });

  it("the coarse input-method hint enum matches the model cohort enum", () => {
    expect([...SESSION_INPUT_METHODS]).toEqual([...INPUT_METHODS]);
  });
});
