/**
 * The optional session-capability hint on the learner-analytics wire batch.
 *
 * The hint is the ONLY client-provided cohort input, so it is held to the same
 * closed-vocabulary, whole-batch-rejection discipline as everything else: only
 * deviceClass and inputMethod, only from their enums, and never an identity- or
 * profile-shaped key (those cohort dimensions are attached server-side).
 */
import { describe, expect, it } from "vitest";
import {
  LEARNER_ANALYTICS_SCHEMA_VERSION,
  SESSION_DEVICE_CLASSES,
  SESSION_INPUT_METHODS,
  validateLearnerEventBatch,
} from "../learner-analytics";

function batch(session: unknown) {
  return {
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    surface: "web",
    events: [{ name: "learner_session_started", at: "2026-08-31T10:00:00.000Z", idempotencyKey: "k_00000001", props: { entry: "self" } }],
    session,
  };
}

describe("session-capability hint", () => {
  it("accepts a valid deviceClass + inputMethod", () => {
    const v = validateLearnerEventBatch(batch({ deviceClass: "android_tablet", inputMethod: "switch" }));
    expect(v.problems).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it("covers exactly the shipped device classes and input methods", () => {
    for (const dc of SESSION_DEVICE_CLASSES) {
      expect(validateLearnerEventBatch(batch({ deviceClass: dc })).ok).toBe(true);
    }
    for (const im of SESSION_INPUT_METHODS) {
      expect(validateLearnerEventBatch(batch({ inputMethod: im })).ok).toBe(true);
    }
  });

  it("refuses an out-of-enum device class or input method (whole batch)", () => {
    expect(validateLearnerEventBatch(batch({ deviceClass: "smart_fridge" })).problems).toContain(
      "session_invalid_value_deviceClass",
    );
    expect(validateLearnerEventBatch(batch({ inputMethod: "telepathy" })).problems).toContain(
      "session_invalid_value_inputMethod",
    );
  });

  it("refuses an unknown key in the hint", () => {
    expect(validateLearnerEventBatch(batch({ deviceClass: "desktop_web", surprise: "x" })).problems).toContain(
      "session_unknown_key",
    );
  });

  it("refuses an identity- or profile-shaped key smuggled into the hint", () => {
    // profile / age / learner are server-governed; they may never arrive here.
    expect(validateLearnerEventBatch(batch({ profile: "standard" })).problems.some((p) => p.startsWith("session_"))).toBe(true);
    expect(validateLearnerEventBatch(batch({ learnerId: "x" })).problems).toContain("session_prohibited_key_learner");
    expect(validateLearnerEventBatch(batch({ ageBand: "k2" })).problems).toContain("session_prohibited_key_age");
  });

  it("refuses a non-object hint", () => {
    expect(validateLearnerEventBatch(batch("mobile")).problems).toContain("session_shape");
    expect(validateLearnerEventBatch(batch(["x"])).problems).toContain("session_shape");
  });
});
