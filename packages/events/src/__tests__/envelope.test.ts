/**
 * GL-X-1/2/4 — the versioned envelope: schema version carried on the wire,
 * correlation/causation representable, subject rule exported from the
 * package (not re-declared per service), honest issue-list validation.
 */
import { describe, expect, it } from "vitest";

import {
  ENVELOPE_VERSION,
  EVENTS,
  isAivoEventEnvelope,
  makeEnvelope,
  subjectFor,
  validateEnvelope,
} from "../index.js";

describe("spine subjects backend services publish on for the web safety owner", () => {
  it("SAFETY_CRISIS_DETECTED rides aivo.events.safety.crisis.detected — the subject the web BFF's durable safety-notifier binds; learning-svc's P8 whole-learner route publishes on it", () => {
    expect(EVENTS.SAFETY_CRISIS_DETECTED).toBe("safety.crisis.detected");
    expect(subjectFor(EVENTS.SAFETY_CRISIS_DETECTED)).toBe("aivo.events.safety.crisis.detected");
  });
});

describe("versioned event envelope", () => {
  const good = makeEnvelope({
    id: "evt_1",
    type: EVENTS.NEXT_ACTION_DECIDED,
    source: "learning-svc",
    occurredAt: "2026-08-10T00:00:00Z",
    tenantId: "t1",
    learnerId: "l1",
    correlationId: "corr_1",
    causationId: "evt_0",
    payload: { decisionId: "nba_1" },
  });

  it("carries the envelope version and trace ids", () => {
    expect(good.envelopeVersion).toBe(ENVELOPE_VERSION);
    expect(good.correlationId).toBe("corr_1");
    expect(good.causationId).toBe("evt_0");
    expect(isAivoEventEnvelope(good)).toBe(true);
  });

  it("survives a JSON round-trip losslessly", () => {
    const back = JSON.parse(JSON.stringify(good));
    expect(isAivoEventEnvelope(back)).toBe(true);
    expect(back).toEqual(good);
  });

  it("reports every violation at once", () => {
    const issues = validateEnvelope({ envelopeVersion: 99, occurredAt: "yesterday" });
    expect(issues).toContain("envelope-version");
    expect(issues).toContain("missing:id");
    expect(issues).toContain("occurred-at-format");
    expect(issues).toContain("missing:payload");
  });

  it("makeEnvelope refuses invalid input instead of emitting it", () => {
    expect(() =>
      makeEnvelope({
        id: "",
        type: EVENTS.NEXT_ACTION_DECIDED,
        source: "learning-svc",
        occurredAt: "not-a-time",
        payload: {},
      }),
    ).toThrow(/invalid event envelope/);
  });

  it("subjectFor is the one JetStream subject rule", () => {
    expect(subjectFor(EVENTS.NEXT_ACTION_DECIDED)).toBe(
      "aivo.events.learning.next_action.decided",
    );
  });

  it("decision-plane event names exist (GL-X-3)", () => {
    for (const name of [
      EVENTS.NEXT_ACTION_DECIDED,
      EVENTS.POLICY_OUTCOME_RECORDED,
      EVENTS.ACCESS_BARRIER_RECORDED,
      EVENTS.BRAIN_REBUILT_NEW_EVIDENCE,
      EVENTS.MODEL_DEPLOYMENT_ACTIVATED,
      EVENTS.TUTOR_CAPABILITY_PACK_PUBLISHED,
      EVENTS.CURRICULUM_VERSION_PUBLISHED,
    ]) {
      expect(typeof name).toBe("string");
      expect(name).toMatch(/^[a-z_]+(\.[a-z_]+)+$/);
    }
  });
  it("rejects non-object input outright — a string or null is not an envelope", () => {
    // The early-return guards: a transport can hand parsers junk (null,
    // primitives) and both validators must answer without throwing.
    for (const junk of [null, undefined, "a string", 42, true]) {
      expect(isAivoEventEnvelope(junk)).toBe(false);
    }
    expect(validateEnvelope(null)).toEqual(["not-an-object"]);
    expect(validateEnvelope("junk")).toEqual(["not-an-object"]);
  });

});