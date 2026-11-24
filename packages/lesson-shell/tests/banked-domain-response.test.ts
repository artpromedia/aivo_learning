/**
 * C6 — the canonical banked-domain response contract both clients send.
 * The server-side reading of every fixture (and of the historical shapes) is
 * covered in learning-svc (tests/domain-item-scoring.test.ts and
 * tests/banked-domain-answer-route.test.ts); this suite pins the wire
 * shapes themselves.
 */
import { describe, expect, it } from "vitest";
import {
  BANKED_DOMAIN_RESPONSE_VERSION,
  BANKED_RESPONSE_SCHEMAS,
  BANKED_RESPONSE_VALUE_SCHEMAS,
  BANKED_RHYTHM_LATENCY_MAX_MS,
  bankedQuestionIds,
  isBankedResponseSchema,
} from "../src/index";
import { BANKED_RESPONSE_FIXTURES } from "./fixtures/banked-domain-responses";

/** Canonical fixtures the server refuses at the shape level (not at the item level). */
const SHAPE_REFUSALS = new Set(["unknown_field", "kind_not_accepted_for_item", "unsupported_response_version", "unreadable_shape", "calibration_invalid"]);

describe("banked-domain-response@v1", () => {
  it("covers the five compatibility families and nothing else", () => {
    expect([...BANKED_RESPONSE_SCHEMAS]).toEqual(["CAD-NOTE@v1", "CAD-BEAT@v1", "SAGE-COMP@v1", "ECHO-COMM@v1", "HAR-ID@v1"]);
    expect(Object.keys(BANKED_RESPONSE_VALUE_SCHEMAS).sort()).toEqual([...BANKED_RESPONSE_SCHEMAS].sort());
    expect(isBankedResponseSchema("SAGE-COMP@v1")).toBe(true);
    for (const other of ["CHR-SEQ@v1", "ATL-MAP@v1", "NOVA-RATIO@v1", "SAGE-COMP", "HAR-CHECK@v1", null]) {
      expect(isBankedResponseSchema(other)).toBe(false);
    }
  });

  it("every canonical fixture names the contract and parses unless its fixture says the shape is refused", () => {
    const canonical = BANKED_RESPONSE_FIXTURES.filter((f) => f.source === "canonical");
    expect(canonical.length).toBeGreaterThan(20);
    for (const fixture of canonical) {
      const parsed = BANKED_RESPONSE_VALUE_SCHEMAS[fixture.schema].safeParse(fixture.value);
      const refused = fixture.expect.reasonCode !== null && SHAPE_REFUSALS.has(fixture.expect.reasonCode);
      expect(parsed.success, fixture.id).toBe(!refused);
      if (parsed.success) {
        expect(parsed.data.responseVersion, fixture.id).toBe(BANKED_DOMAIN_RESPONSE_VERSION);
        if (fixture.expect.kind) expect(parsed.data.kind, fixture.id).toBe(fixture.expect.kind);
      }
    }
  });

  it("no historical shape claims the contract, so the server always knows which rules it is applying", () => {
    for (const fixture of BANKED_RESPONSE_FIXTURES.filter((f) => f.source !== "canonical")) {
      expect((fixture.value as Record<string, unknown>).responseVersion, fixture.id).toBeUndefined();
      expect(BANKED_RESPONSE_VALUE_SCHEMAS[fixture.schema].safeParse(fixture.value).success, fixture.id).toBe(false);
    }
  });

  it("canonical values are closed: unknown fields, another family's kind and a first-tap timing reference are refused", () => {
    const note = BANKED_RESPONSE_VALUE_SCHEMAS["CAD-NOTE@v1"];
    const base = { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "note_identification", noteId: "mi" };
    expect(note.safeParse(base).success).toBe(true);
    expect(note.safeParse({ ...base, surface: "web" }).success).toBe(true);
    expect(note.safeParse({ ...base, surface: "kiosk" }).success).toBe(false);
    expect(note.safeParse({ ...base, noteId: "" }).success).toBe(false);
    expect(note.safeParse({ ...base, correct: true }).success).toBe(false);
    expect(note.safeParse({ ...base, kind: "receptive_choice", choiceId: "mi" }).success).toBe(false);

    const beat = BANKED_RESPONSE_VALUE_SCHEMAS["CAD-BEAT@v1"];
    const taps = { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: [10, -20, 30], calibration: { latencyMs: 80 } };
    expect(beat.safeParse(taps).success).toBe(true);
    expect(beat.safeParse({ ...taps, calibration: null }).success).toBe(true);
    expect(beat.safeParse({ ...taps, timingReference: "first_tap" }).success).toBe(false);
    expect(beat.safeParse({ ...taps, calibration: { latencyMs: BANKED_RHYTHM_LATENCY_MAX_MS + 1 } }).success).toBe(false);
    expect(beat.safeParse({ ...taps, calibration: { latencyMs: -1 } }).success).toBe(false);
    const { calibration: _omitted, ...withoutCalibration } = taps;
    expect(beat.safeParse(withoutCalibration).success).toBe(false);
  });

  it("bankedQuestionIds: a question's own id when authored, otherwise its index — the id the starter key is written in", () => {
    expect(bankedQuestionIds({ questions: [{ q: "Where was the seed?", choices: ["On a leaf", "Under the soil"] }] })).toEqual(["0"]);
    expect(bankedQuestionIds({ questions: [{ id: "where", q: "Where?" }, { q: "When?" }, { id: "", q: "Why?" }] })).toEqual(["where", "1", "2"]);
    expect(bankedQuestionIds({})).toEqual([]);
    expect(bankedQuestionIds(null)).toEqual([]);
  });
});
