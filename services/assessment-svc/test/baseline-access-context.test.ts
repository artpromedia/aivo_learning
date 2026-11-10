/**
 * AIVO-P1-08 — adult/official access context at baseline start.
 *
 * The pure derivations: finalised-IEP accommodation text and an approved
 * revision's accessProfile may ADD presentation supports (read-aloud, AAC,
 * response mode) — and are the ONLY legitimate sources for adult-sourced
 * facts. They never produce a score-shaped value; the composer's Rule A test
 * (adaptive-profile-writer.test.ts) separately proves placement invariance.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveAccessFromIepAccommodations,
  deriveAccessFromProfileRevision,
} from "../src/services/baseline-access-context.js";

test("IEP accommodation phrasings that mean read-aloud are recognised", () => {
  for (const text of [
    "Read-aloud for all assessments",
    "text to speech on written tasks",
    "TTS enabled",
    "Oral administration of directions",
    "audio support during independent work",
    "human reader for tests",
  ]) {
    assert.equal(deriveAccessFromIepAccommodations([text]).requiresReadAloud, true, text);
  }
});

test("IEP accommodation phrasings that mean AAC are recognised", () => {
  for (const text of [
    "AAC device available at all times",
    "augmentative communication supports",
    "speech-generating device",
    "partner-assisted scanning",
    "communication board during instruction",
  ]) {
    assert.equal(deriveAccessFromIepAccommodations([text]).requiresAAC, true, text);
  }
});

test("object-shaped accommodation entries are read through their fields", () => {
  const out = deriveAccessFromIepAccommodations([
    { accommodation: "Text-to-speech for reading passages", required: true },
    { name: "AAC device" },
  ]);
  assert.equal(out.requiresReadAloud, true);
  assert.equal(out.requiresAAC, true);
});

test("unrelated accommodations assert nothing (conservative, additive-only)", () => {
  const out = deriveAccessFromIepAccommodations([
    "Preferential seating",
    { accommodation: "Visual schedule posted" },
  ]);
  assert.deepEqual(out, {
    requiresReadAloud: false,
    requiresAAC: false,
    extendedTime: false,
    breaksPreferred: false,
  });
});

test("pacing accommodations (BD-2): extended time and breaks derive from official phrasings", () => {
  const out = deriveAccessFromIepAccommodations([
    "Extended time (1.5x)",
    { accommodation: "Frequent breaks" },
  ]);
  assert.deepEqual(out, {
    requiresReadAloud: false,
    requiresAAC: false,
    extendedTime: true,
    breaksPreferred: true,
  });
});

test("approved revision accessProfile drives read-aloud, AAC and response mode", () => {
  const out = deriveAccessFromProfileRevision({
    requiresReadAloud: true,
    requiresAAC: true,
    responseMode: "partner",
  });
  assert.deepEqual(out, {
    requiresReadAloud: true,
    requiresAAC: true,
    responseMode: "partner",
    extendedTime: false,
    breaksPreferred: false,
    sensory: { reducedMotion: false, reducedAudio: false },
    interests: [],
  });
});

test("AA-07: approved revision wrapper propagates extendedTime, breaksPreferred, sensory and interests", () => {
  const out = deriveAccessFromProfileRevision({
    accessProfile: {
      requiresSensoryBreaks: true,
      reducedMotion: true,
    },
    accommodations: [{ accommodation: "Extended time (1.5x)", required: true }],
    synthesisProfile: {
      sensoryAccessNeeds: ["Sensitive to loud sound"],
      interestsAndMotivators: ["dinosaurs", "music", "dinosaurs"],
    },
  });
  assert.equal(out.extendedTime, true);
  assert.equal(out.breaksPreferred, true);
  assert.deepEqual(out.sensory, { reducedMotion: true, reducedAudio: true });
  assert.deepEqual(out.interests, ["dinosaurs", "music"]);
});

test("audioSupportRequired alone also means read-aloud", () => {
  const out = deriveAccessFromProfileRevision({ audioSupportRequired: true });
  assert.equal(out.requiresReadAloud, true);
});

test("an absent or empty access profile asserts nothing", () => {
  for (const p of [null, undefined, {}, { responseMode: "  " }]) {
    const out = deriveAccessFromProfileRevision(p as Record<string, unknown> | null | undefined);
    assert.deepEqual(out, {
      requiresReadAloud: false,
      requiresAAC: false,
      responseMode: null,
      extendedTime: false,
      breaksPreferred: false,
      sensory: { reducedMotion: false, reducedAudio: false },
      interests: [],
    });
  }
});
