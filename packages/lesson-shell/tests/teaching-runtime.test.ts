import { describe, expect, it } from "vitest";
import {
  SHELL_EVENT_TYPES,
  TEACHING_SHELL_EVENT_TYPES,
  applyTeachingEvent,
  isClientShellEventType,
  scoreAnswer,
  shellEventRequestSchema,
  teachingLedgerOf,
  teachingVariantForInterest,
  teachingVariantForRealizationContext,
  teachingWireOf,
  validateTeachingEvent,
  interestSlugForTeachingVariant,
  type Step,
} from "../src/index.js";
import * as client from "../src/client.js";

const AT = "2026-11-09T10:00:00.000Z";

describe("teaching-runtime/v1 vocabulary", () => {
  it("every teaching event is in the stored vocabulary and client-postable", () => {
    for (const t of TEACHING_SHELL_EVENT_TYPES) {
      expect(SHELL_EVENT_TYPES).toContain(t);
      expect(isClientShellEventType(t)).toBe(true);
      expect(shellEventRequestSchema.safeParse({ eventType: t, clientEventId: `evt-${t}`, stepId: "s1" }).success).toBe(true);
    }
  });
  it("is reachable from the client entry point", () => {
    expect(client.TEACHING_VARIANT_IDS).toEqual(["plain", "train_cargo", "orange", "apple"]);
    expect(typeof client.validateTeachingEvent).toBe("function");
  });
});

describe("interest → picture", () => {
  it("maps the constraint engine's slug, anything else is plain", () => {
    expect(teachingVariantForInterest("trains")).toBe("train_cargo");
    expect(teachingVariantForInterest("vehicles")).toBe("train_cargo");
    expect(teachingVariantForInterest("fruit")).toBe("orange");
    expect(teachingVariantForInterest("apples")).toBe("apple");
    expect(teachingVariantForInterest("dinosaurs")).toBe("plain");
    expect(teachingVariantForInterest(null)).toBe("plain");
  });
  it("maps a realized teaching program's context", () => {
    expect(teachingVariantForRealizationContext("trains.rail-logistics")).toBe("train_cargo");
    expect(teachingVariantForRealizationContext("oranges.sectors")).toBe("orange");
    expect(teachingVariantForRealizationContext("apples.tart")).toBe("apple");
    expect(teachingVariantForRealizationContext("neutral.bar")).toBe("plain");
  });
  it("maps a server picture back to the slug a studio understands (round trip)", () => {
    for (const v of ["train_cargo", "orange", "apple"] as const) expect(teachingVariantForInterest(interestSlugForTeachingVariant(v))).toBe(v);
    expect(interestSlugForTeachingVariant("plain")).toBeNull();
  });
  it("accepts the segment ids the studios mint", () => {
    expect(validateTeachingEvent("teaching_cursor", "n4", { segmentId: "nova.comparing-fractions.v1#n4/auto", stage: "model", beat: 0 }).ok).toBe(true);
  });
});

describe("payload validation", () => {
  it("cursor needs a step, a stage and a beat; unknown keys are dropped", () => {
    const ok = validateTeachingEvent("teaching_cursor", "s1", { segmentId: "seg-1", stage: "model", beat: 3, variant: "orange", extra: "x" });
    expect(ok).toEqual({ ok: true, payload: { segmentId: "seg-1", stage: "model", beat: 3, variant: "orange" } });
    expect(validateTeachingEvent("teaching_cursor", null, { stage: "model", beat: 0 }).ok).toBe(false);
    expect(validateTeachingEvent("teaching_cursor", "s1", { stage: "Model!", beat: 0 }).ok).toBe(false);
    expect(validateTeachingEvent("teaching_cursor", "s1", { stage: "model", beat: -1 }).ok).toBe(false);
    expect(validateTeachingEvent("teaching_cursor", "s1", { stage: "model", beat: 1, variant: "pear" }).ok).toBe(false);
  });
  it("variant choice must be a known picture", () => {
    expect(validateTeachingEvent("teaching_variant_chosen", null, { variantId: "plain" }).ok).toBe(true);
    expect(validateTeachingEvent("teaching_variant_chosen", null, { variantId: "banana" }).ok).toBe(false);
  });
  it("a guided attempt carries pickedCount and correct", () => {
    expect(validateTeachingEvent("teaching_guided_attempt", "s1", { pickedCount: 1, correct: false, hintIndex: 2 }).ok).toBe(true);
    expect(validateTeachingEvent("teaching_guided_attempt", "s1", { pickedCount: 1 }).ok).toBe(false);
  });
  it("speak reveal names how it was revealed, if at all", () => {
    expect(validateTeachingEvent("speak_model_revealed", "s1", { via: "show_example" }).ok).toBe(true);
    expect(validateTeachingEvent("speak_model_revealed", "s1", { via: "shout" }).ok).toBe(false);
  });
});

describe("ledger transitions", () => {
  it("cursor is last-write, choice is the learner's, help history counts per step", () => {
    let l = teachingLedgerOf({});
    l = applyTeachingEvent(l, "teaching_cursor", "s1", { stage: "model", beat: 2, segmentId: "seg" }, AT);
    l = applyTeachingEvent(l, "teaching_variant_chosen", null, { variantId: "plain" }, AT);
    l = applyTeachingEvent(l, "teaching_guided_attempt", "s1", { pickedCount: 1, correct: false, hintIndex: 1 }, AT);
    l = applyTeachingEvent(l, "teaching_guided_attempt", "s1", { pickedCount: 1, correct: true }, AT);
    l = applyTeachingEvent(l, "teaching_reteach_viewed", "s1", {}, AT);
    l = applyTeachingEvent(l, "speak_model_revealed", "s2", { via: "hear_it" }, AT);
    expect(l.cursor).toEqual({ stepId: "s1", segmentId: "seg", stage: "model", beat: 2, variant: null, at: AT });
    expect(l.variant).toEqual({ variantId: "plain", source: "learner_choice", chosenAt: AT });
    expect(l.assistance.s1).toMatchObject({ guidedAttempts: 2, guidedCorrect: 1, maxGuidedHintIndex: 1, reteachViewed: 1 });
    expect(l.assistance.s2?.speakModelRevealed).toBe(true);
    expect(teachingWireOf({ teaching: l }).teachingCursor?.beat).toBe(2);
  });
});

describe("speak capture labels", () => {
  const speak = { id: "sp1", kind: "speak", stage: "practice", prompt: "Say it", hints: [], isCheck: true } as unknown as Step;
  const shell = { scoringMode: "standard" } as const;
  it("an 'I said it' tap is a tap attestation, never observed speech, and earns nothing", () => {
    const out = scoreAnswer({ step: speak, shell, answer: { saidAloud: true }, priorAttempts: 0, hintsUsed: 0 });
    expect(out.masteryDelta).toBe(0);
    expect(out.responseInterpretation).toMatchObject({ status: "unscored", capture: "tap_attestation" });
  });
  it("a revealed example is recorded on the attempt", () => {
    const out = scoreAnswer({ step: speak, shell, answer: { saidAloud: true }, priorAttempts: 0, hintsUsed: 0, answerExposed: true });
    expect(out.responseInterpretation).toMatchObject({ modelRevealed: true });
  });
});
