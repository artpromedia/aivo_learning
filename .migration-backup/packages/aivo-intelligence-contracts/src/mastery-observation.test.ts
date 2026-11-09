/**
 * CC-08 — the completion contract carries observations, never mastery.
 *
 * Pins: the pure SHA-256 against FIPS test vectors (web, RN and the owners
 * must hash identical bytes); canonical evidence is order- and key-
 * independent; the Zod contract rejects every client-mastery key, a
 * tampered body, replayed observations and impossible timings; and the
 * brain-svc command envelope only admits the closed command vocabulary.
 */
import { describe, expect, it } from "vitest";
import { ZodEffects, type ZodObject, type ZodRawShape, type ZodTypeAny } from "zod";

import {
  CLIENT_MASTERY_FORBIDDEN_KEYS,
  LESSON_COMPLETION_OBSERVATION_KEYS,
  MASTERY_OBSERVATION_REJECTION_CODES,
  canonicalObservationEvidence,
  computeContentVersion,
  computeObservationEvidenceHash,
  sha256Hex,
  stableStringify,
} from "./mastery-observation.js";
import {
  brainStateCommandSchema,
  findClientMasteryKeys,
  lessonCompletionObservationSchema,
} from "./schema.js";
import { brainStateCommandFixture, lessonCompletionObservationFixture } from "./fixtures.js";

describe("sha256Hex (pure, platform-neutral)", () => {
  it("matches the FIPS 180-4 test vectors", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  it("hashes multi-byte UTF-8 the way the owners do", () => {
    // python3 -c "import hashlib;print(hashlib.sha256('héllo wörld ✓'.encode()).hexdigest())"
    expect(sha256Hex("héllo wörld ✓")).toBe("c2a59c71097b678dc5af2eb1f98ddc575b63948b0fa6740071a945673aaada4d");
    // Block-boundary lengths (55/56/64 bytes) exercise the padding paths.
    for (const n of [55, 56, 63, 64, 65, 119, 120]) {
      expect(sha256Hex("a".repeat(n))).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(sha256Hex("a".repeat(64))).toBe(
      "ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb",
    );
  });
});

describe("canonical evidence", () => {
  it("is independent of key order and observation order", () => {
    const base = lessonCompletionObservationFixture;
    const reordered = {
      ...base,
      observations: [...base.observations].reverse().map((o) => {
        // Reverse key insertion order too.
        const entries = Object.entries(o).reverse();
        return Object.fromEntries(entries) as typeof o;
      }),
    };
    expect(canonicalObservationEvidence(reordered)).toBe(canonicalObservationEvidence(base));
    expect(computeObservationEvidenceHash(reordered)).toBe(base.evidenceHash);
  });

  it("changes when any evidence field changes", () => {
    const base = lessonCompletionObservationFixture;
    const flipped = {
      ...base,
      observations: base.observations.map((o, i) => (i === 0 ? { ...o, correct: !o.correct } : o)),
    };
    expect(computeObservationEvidenceHash(flipped)).not.toBe(base.evidenceHash);
    const retimed = { ...base, timings: { ...base.timings, activeMs: base.timings.activeMs + 1 } };
    expect(computeObservationEvidenceHash(retimed)).not.toBe(base.evidenceHash);
  });

  it("stableStringify sorts keys recursively and drops undefined", () => {
    expect(stableStringify({ b: 1, a: { d: undefined, c: [3, { z: 1, y: 2 }] } })).toBe(
      '{"a":{"c":[3,{"y":2,"z":1}]},"b":1}',
    );
    expect(computeContentVersion([{ id: "x", k: 1 }])).toBe(
      computeContentVersion([{ k: 1, id: "x" }]),
    );
    expect(computeContentVersion([1])).toMatch(/^cv1:[0-9a-f]{64}$/);
  });
});

describe("lessonCompletionObservationSchema — clients cannot set mastery", () => {
  it("accepts the golden fixture", () => {
    expect(lessonCompletionObservationSchema.safeParse(lessonCompletionObservationFixture).success).toBe(
      true,
    );
  });

  it.each([...CLIENT_MASTERY_FORBIDDEN_KEYS])("rejects a body carrying %s", (key) => {
    const body = { ...lessonCompletionObservationFixture, [key]: { math: 1 } };
    expect(lessonCompletionObservationSchema.safeParse(body).success).toBe(false);
    expect(findClientMasteryKeys(body)).toEqual([key]);
  });

  it("rejects a tampered body whose hash no longer matches", () => {
    const base = lessonCompletionObservationFixture;
    const tampered = {
      ...base,
      observations: base.observations.map((o) => ({ ...o, correct: true })),
    };
    const result = lessonCompletionObservationSchema.safeParse(tampered);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => /evidenceHash/.test(i.message))).toBe(true);
    }
  });

  it("rejects replayed observations (same item, same capture time)", () => {
    const base = lessonCompletionObservationFixture;
    const body = { ...base, observations: [...base.observations, { ...base.observations[0]! }] };
    const rehashed = { ...body, evidenceHash: computeObservationEvidenceHash(body) };
    const result = lessonCompletionObservationSchema.safeParse(rehashed);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => /duplicate observation/.test(i.message))).toBe(true);
    }
  });

  it("rejects impossible timings (completed before started; activeMs beyond span)", () => {
    const base = lessonCompletionObservationFixture;
    const backwards = {
      ...base,
      timings: { ...base.timings, completedAt: "2026-03-01T09:00:00Z" },
    };
    expect(
      lessonCompletionObservationSchema.safeParse({
        ...backwards,
        evidenceHash: computeObservationEvidenceHash(backwards),
      }).success,
    ).toBe(false);
    const inflated = {
      ...base,
      timings: { ...base.timings, activeMs: 4 * 60 * 60 * 1000 },
    };
    expect(
      lessonCompletionObservationSchema.safeParse({
        ...inflated,
        evidenceHash: computeObservationEvidenceHash(inflated),
      }).success,
    ).toBe(false);
  });

  it("rejects an unsupported contract version and a non-cv1 content version", () => {
    const v1 = { ...lessonCompletionObservationFixture, contractVersion: "1" };
    expect(lessonCompletionObservationSchema.safeParse(v1).success).toBe(false);
    const stale = { ...lessonCompletionObservationFixture, contentVersion: "v7" };
    expect(lessonCompletionObservationSchema.safeParse(stale).success).toBe(false);
  });

  it("rejection vocabulary is closed and names client mastery explicitly", () => {
    expect(MASTERY_OBSERVATION_REJECTION_CODES).toContain("CLIENT_MASTERY_REJECTED");
    expect(new Set(MASTERY_OBSERVATION_REJECTION_CODES).size).toBe(
      MASTERY_OBSERVATION_REJECTION_CODES.length,
    );
  });
});

describe("LESSON_COMPLETION_OBSERVATION_KEYS — the split list a server uses before the strict schema", () => {
  it("is exactly the strict schema's key set (so no contract key can be mistaken for an engagement sibling)", () => {
    let inner: ZodTypeAny = lessonCompletionObservationSchema;
    while (inner instanceof ZodEffects) inner = inner.innerType();
    const shapeKeys = Object.keys((inner as ZodObject<ZodRawShape>).shape).sort();
    expect([...LESSON_COMPLETION_OBSERVATION_KEYS].sort()).toEqual(shapeKeys);
  });

  it("the strict schema itself refuses the wire body's engagement siblings — which is why a server splits first", () => {
    const wire = { beatsCompleted: 2, beatsTotal: 2, ...lessonCompletionObservationFixture };
    const result = lessonCompletionObservationSchema.safeParse(wire);
    expect(result.success).toBe(false);
    const picked = Object.fromEntries(
      Object.entries(wire).filter(([k]) => (LESSON_COMPLETION_OBSERVATION_KEYS as readonly string[]).includes(k)),
    );
    expect(lessonCompletionObservationSchema.safeParse(picked).success).toBe(true);
  });
});

describe("brainStateCommandSchema — only the closed command vocabulary", () => {
  it("accepts the golden fixture", () => {
    expect(brainStateCommandSchema.safeParse(brainStateCommandFixture).success).toBe(true);
  });

  it("rejects an unknown command type and a raw column patch", () => {
    expect(
      brainStateCommandSchema.safeParse({ ...brainStateCommandFixture, commandType: "brain.set_row" })
        .success,
    ).toBe(false);
    expect(
      brainStateCommandSchema.safeParse({ ...brainStateCommandFixture, masteryLevels: { math: 1 } })
        .success,
    ).toBe(false);
  });
});
