/**
 * Unit tests for the canonical parent-assessment schema + normalizer.
 *
 * Pins the Phase-1 guarantees: both response-key conventions normalize into one
 * model, web and legacy shapes converge, normalization is idempotent, bad
 * payloads are rejected, and a sparse legacy row backfills cleanly.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeToCanonical,
  canonicalToSections,
  backfillLegacyParentRow,
  validateCanonicalAssessment,
  normalizeInformants,
  CANONICAL_SCHEMA_VERSION,
} from "../src/services/canonical-assessment.js";

test("maps the enterprise web response-key convention (${section}.${field})", () => {
  const a = normalizeToCanonical({
    sourcePlatform: "web",
    communicationMode: "aac_device",
    diagnoses: ["ADHD"],
    responses: {
      "comfort.reading_comfort": "ongrade",
      "comfort.math_comfort": "new",
      "sensory.sensory": ["loudNoises", "crowds"],
      "goals.goals": ["readingConfidence"],
      "interests.interests": ["space"],
    },
  });
  assert.equal(a.reading?.comfort, "ongrade");
  assert.equal(a.math?.comfort, "new");
  assert.equal(a.communication?.mode, "aac_device");
  assert.equal(a.communication?.aacUsed, true);
  assert.deepEqual(a.sensory?.sensitivities, ["loudNoises", "crowds"]);
  assert.deepEqual(a.goals, ["readingConfidence"]);
  assert.deepEqual(a.diagnoses, ["ADHD"]);
});

test("maps the legacy validator key convention", () => {
  const a = normalizeToCanonical({
    sourcePlatform: "legacy",
    responses: {
      "reading.comfort": "confident",
      "frustration.triggers": ["transitions"],
      "accommodations.known": ["extra time"],
      "background.services": ["Speech therapy"],
      "concerns.concerns": "melts down at homework",
    },
  });
  assert.equal(a.reading?.comfort, "confident");
  assert.deepEqual(a.frustration?.triggers, ["transitions"]);
  assert.deepEqual(a.accommodations?.known, ["extra time"]);
  assert.deepEqual(a.services, ["Speech therapy"]);
  assert.equal(a.concerns, "melts down at homework");
});

test("web and legacy reading-comfort keys converge to the same field", () => {
  const web = normalizeToCanonical({ responses: { "comfort.reading_comfort": "ongrade" } });
  const legacy = normalizeToCanonical({ responses: { "reading.comfort": "ongrade" } });
  assert.equal(web.reading?.comfort, legacy.reading?.comfort);
});

test("normalization is idempotent (round-trips through canonical sections)", () => {
  const once = normalizeToCanonical({
    communicationMode: "non_verbal",
    deviceInteraction: "eye_gaze",
    diagnoses: ["autism spectrum"],
    responses: {
      "comfort.reading_comfort": "new",
      "frustration.triggers": ["loud rooms"],
      "accommodations.extendedTime": true,
    },
  });
  const envelope = canonicalToSections(once, "web");
  const twice = normalizeToCanonical({ sections: envelope.sections });
  assert.deepEqual(twice, once);
});

test("canonicalToSections carries the schema version + source platform", () => {
  const env = canonicalToSections(normalizeToCanonical({ communicationMode: "verbal" }), "mobile");
  assert.equal(env.schemaVersion, CANONICAL_SCHEMA_VERSION);
  assert.equal(env.sourcePlatform, "mobile");
  assert.equal(env.sections.communication?.mode, "verbal");
});

test("validation rejects bad enums and out-of-range values, accepts good ones", () => {
  const good = validateCanonicalAssessment(normalizeToCanonical({ communicationMode: "aac_device" }));
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, []);

  const bad = validateCanonicalAssessment({
    communication: { mode: "banana" as any },
    deviceInteraction: "rocket" as any,
    attention: { focusWindowMinutes: 999 },
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => /communication.mode/.test(e)));
  assert.ok(bad.errors.some((e) => /deviceInteraction/.test(e)));
  assert.ok(bad.errors.some((e) => /focusWindowMinutes/.test(e)));
});

test("backfillLegacyParentRow upgrades a sparse row", () => {
  const a = backfillLegacyParentRow({
    communicationMode: "non_verbal",
    deviceInteraction: "partner_assisted",
    diagnoses: ["dyslexia"],
    responses: { "comfort.math_comfort": "new" },
  });
  assert.equal(a.communication?.mode, "non_verbal");
  assert.equal(a.deviceInteraction, "partner_assisted");
  assert.equal(a.math?.comfort, "new");
  assert.deepEqual(a.diagnoses, ["dyslexia"]);
});

test("backfill short-circuits when the row already holds a canonical envelope", () => {
  const original = normalizeToCanonical({ communicationMode: "verbal", responses: { "comfort.reading_comfort": "loves" } });
  const env = canonicalToSections(original, "web");
  const restored = backfillLegacyParentRow({ responses: env as any });
  assert.deepEqual(restored, original);
});

test("maps the NEW web/mobile instrument sections (communication/device/response/diagnoses/motor/concerns)", () => {
  // Shape produced by the extended instrument: ${section}.${field} keys with
  // canonical enum values.
  const a = normalizeToCanonical({
    sourcePlatform: "web",
    responses: {
      "communicationMode.mode": "aac_device",
      "deviceInteraction.mode": "partner_assisted",
      "responseMethod.method": "switch_scan",
      "diagnoses.list": ["autism spectrum"],
      "services.current": ["Speech therapy"],
      "motorAccess.rating": "with_support",
      "concerns.areas": ["academicProgress", "anxiety"],
      "writing.comfort": "new",
      "pace.preferred": "slow",
    },
  });
  assert.equal(a.communication?.mode, "aac_device");
  assert.equal(a.communication?.aacUsed, true);
  assert.equal(a.deviceInteraction, "partner_assisted");
  assert.equal(a.responseMethod, "switch_scan");
  assert.deepEqual(a.diagnoses, ["autism spectrum"]);
  assert.deepEqual(a.services, ["Speech therapy"]);
  assert.equal(a.motorAccess, "with_support");
  assert.equal(a.concerns, "academicProgress, anxiety");
  assert.equal(a.writing?.comfort, "new");
  assert.equal(a.pace, "slow");
  // And it still validates as a canonical model.
  assert.equal(validateCanonicalAssessment(a).valid, true);
});

test("scalar columns still win over instrument keys when both present", () => {
  const a = normalizeToCanonical({
    communicationMode: "non_verbal", // scalar column
    responses: { "communicationMode.mode": "verbal" }, // instrument key
  });
  assert.equal(a.communication?.mode, "non_verbal");
});

test("normalizeInformants tags teacher vs therapist and keeps challenges", () => {
  const infs = normalizeInformants(
    [{ submittedBy: "u1", challenges: ["decoding"], strengths: ["effort"], observations: "tries hard" }],
    [{ submittedBy: "u2", therapyDiscipline: "speech", communicationNotes: "uses AAC well" }],
  );
  assert.equal(infs.length, 2);
  assert.equal(infs[0].relationship, "teacher");
  assert.deepEqual(infs[0].challenges, ["decoding"]);
  assert.equal(infs[1].relationship, "therapist");
  assert.equal(infs[1].discipline, "speech");
  assert.equal(infs[1].observations, "uses AAC well");
});
