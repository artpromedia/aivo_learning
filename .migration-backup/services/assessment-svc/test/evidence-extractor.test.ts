/**
 * Evidence extraction (ADR 0009 §1) — pure conversion of source rows into
 * ledger records. Pins: caregiver attribution preserved (never promoted to
 * parent), teacher/therapist evidence fields no longer discarded (audit
 * defect #15), knowledge states carried as declared missing data, official
 * IEP records verified-only, and baseline evidence keeping independent vs
 * supported levels separate.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractBaselineEvidence,
  extractIepEvidence,
  extractParentEvidence,
  extractTeacherEvidence,
  extractTherapistEvidence,
} from "../src/services/evidence-extractor.js";

test("caregiver submission extracts as caregiver evidence with relationship preserved", () => {
  const out = extractParentEvidence({
    id: "pa-1",
    submittedBy: "user-cg",
    submitterRelationship: "caregiver",
    communicationMode: "aac_device",
    deviceInteraction: "guided",
    responseMethod: "touch_select",
    responses: {},
  });
  assert.ok(out.length >= 3);
  for (const e of out) {
    assert.equal(e.contributorRole, "caregiver");
    assert.equal(e.contributorRelationship, "caregiver");
    assert.equal(e.evidenceKind, "informant_report");
  }
});

test("role-instrument answers extract with evidence context (setting/when/support/example)", () => {
  const out = extractParentEvidence({
    id: "pa-2",
    submittedBy: "user-p",
    submitterRelationship: "parent",
    responses: {
      "attention.EF-01": "almost_always",
      evidenceContext: {
        "attention.EF-01": { settings: ["Home"], when: "week", support: "reminders", example: "20 min of LEGO" },
      },
    },
  });
  const ef = out.find((e) => e.constructId === "EF-01");
  assert.ok(ef);
  assert.equal(ef!.setting, "Home");
  assert.equal(ef!.frequency, "week");
  assert.equal(ef!.independenceLevel, "reminders");
  assert.equal(ef!.narrativeExample, "20 min of LEGO");
});

test("knowledge states extract as declared missing data (value cleared)", () => {
  const out = extractParentEvidence({
    id: "pa-3",
    submitterRelationship: "parent",
    responses: {
      "attention.EF-01": null,
      evidenceContext: { "attention.EF-01": { knowledge: "not_observed" } },
    },
  });
  const ef = out.find((e) => e.constructId === "EF-01");
  assert.ok(ef, "knowledge-marked answers still produce evidence records");
  assert.equal(ef!.knowledgeState, "not_observed");
  assert.equal(ef!.value, undefined);
});

test("reported diagnoses extract flagged unverified — never as categories", () => {
  const out = extractParentEvidence({
    id: "pa-4",
    submitterRelationship: "parent",
    diagnoses: ["autism_spectrum", "adhd"],
    responses: {},
  });
  const diag = out.find((e) => e.constructId === "HIS-DIAGNOSES");
  assert.ok(diag);
  assert.deepEqual(diag!.validityFlags, ["unverified_report"]);
  assert.equal(diag!.domain, "reported_history");
});

test("teacher extraction preserves the previously-discarded fields (defect 15)", () => {
  const out = extractTeacherEvidence({
    id: "ta-1",
    submittedBy: "user-t",
    teacherRole: "General Ed Teacher",
    subjectArea: "Math",
    strengths: ["Noticing patterns"],
    challenges: ["Transitions"],
    accommodations: ["Chunked assignments"],
    recommendedFocusAreas: ["Reading confidence"],
    observations: "Works best in small group.",
    responses: {},
  });
  const ids = out.map((e) => e.constructId);
  // Accommodations, focus areas, subject area, and observations all survive.
  assert.ok(ids.includes("ACM-01"));
  assert.ok(ids.includes("FOC-01"));
  assert.ok(ids.includes("CTX-SUBJECT"));
  assert.ok(ids.includes("OBS-NARRATIVE"));
  for (const e of out) {
    assert.equal(e.contributorRole, "teacher");
    assert.equal(e.evidenceKind, "direct_observation");
    assert.equal(e.setting, "classroom");
  }
});

test("therapist extraction preserves discipline + sensory/regulation/accommodation fields (defect 15)", () => {
  const out = extractTherapistEvidence({
    id: "th-1",
    submittedBy: "user-th",
    therapyDiscipline: "occupational",
    strengths: ["Fine-motor progress"],
    regulationStrategies: ["Deep pressure"],
    recommendedAccommodations: ["Sensory breaks", "Movement breaks"],
    sensoryNotes: "Seeks proprioceptive input.",
    communicationNotes: "Uses AAC consistently in session.",
    responses: {},
  });
  const ids = out.map((e) => e.constructId);
  assert.ok(ids.includes("REG-01"));
  assert.ok(ids.includes("ACM-02"));
  assert.ok(ids.includes("SEN-NOTES"));
  assert.ok(ids.includes("COM-NOTES"));
  for (const e of out) {
    assert.equal(e.discipline, "occupational");
    assert.equal(e.contributorRole, "therapist");
  }
});

test("two therapists with different disciplines stay distinct evidence streams", () => {
  const slp = extractTherapistEvidence({ id: "th-slp", submittedBy: "u1", therapyDiscipline: "speech", strengths: ["AAC growth"], responses: {} });
  const ot = extractTherapistEvidence({ id: "th-ot", submittedBy: "u2", therapyDiscipline: "occupational", strengths: ["Motor planning"], responses: {} });
  assert.equal(slp[0].discipline, "speech");
  assert.equal(ot[0].discipline, "occupational");
  assert.notEqual(slp[0].sourceAssessmentId, ot[0].sourceAssessmentId);
});

test("baseline evidence keeps independent vs supported levels separate", () => {
  const out = extractBaselineEvidence({
    adaptiveProfileRow: {
      id: "rev-1",
      profileVersion: 2,
      academicPlacements: {
        math: { currentIndependentLevel: "3", currentSupportedLevel: "4", targetGrade: "4", confidence: 0.8 },
      },
      prerequisiteGaps: [],
    },
    learnerProfileRow: null,
  });
  const placement = out.find((e) => e.constructId === "PLACEMENT-MATH");
  assert.ok(placement);
  assert.equal(placement!.evidenceKind, "direct_task");
  assert.equal(placement!.contributorRole, "learner");
  const value = placement!.value as Record<string, string>;
  assert.equal(value.independentLevel, "3");
  assert.equal(value.supportedLevel, "4");
});

test("a carried-forward placement is ledgered under this revision, flagged carried_forward with its origin; the legacy `all` override never is", () => {
  const out = extractBaselineEvidence({
    adaptiveProfileRow: {
      id: "rev-2",
      profileVersion: 3,
      academicPlacements: {
        math: { currentIndependentLevel: "3", source: "baseline" },
        reading: {
          currentIndependentLevel: "2",
          source: "carried_forward",
          carriedFromRevisionId: "rev-1",
          assessedAt: "2026-02-01T09:00:00.000Z",
        },
        geography: {
          currentInstructionalLevel: "3",
          source: "carried_forward",
          carriedSource: "parent_approved_recommendation",
          carriedFromRevisionId: "rev-rec",
          assessedAt: "2026-02-01T09:00:00.000Z",
        },
        all: { currentInstructionalLevel: "3" },
      },
      prerequisiteGaps: [],
    },
    learnerProfileRow: null,
  });
  const placements = out.filter((e) => e.domain === "academic_placement");
  assert.deepEqual(placements.map((e) => e.constructId), ["PLACEMENT-MATH", "PLACEMENT-READING", "PLACEMENT-GEOGRAPHY"]);
  const [math, reading, geography] = placements;
  // A synthesis bundle reads only this revision's evidence: the carried
  // subject must be cited from here, never silently dropped.
  assert.equal(reading!.sourceAssessmentId, "rev-2");
  assert.deepEqual(reading!.validityFlags, ["carried_forward"]);
  const value = reading!.value as Record<string, unknown>;
  assert.equal(value.carriedFromRevisionId, "rev-1");
  assert.equal(value.assessedAt, "2026-02-01T09:00:00.000Z");
  assert.equal(value.carriedSource, undefined, "a carried measurement has no adult source");
  // A carried adult override names the decision's revision and its own source.
  const decided = geography!.value as Record<string, unknown>;
  assert.deepEqual(geography!.validityFlags, ["carried_forward"]);
  assert.equal(decided.carriedFromRevisionId, "rev-rec");
  assert.equal(decided.carriedSource, "parent_approved_recommendation");
  assert.equal(math!.validityFlags, undefined, "a placement this revision measured is not flagged");
});

test("only finalised IEP profiles extract as verified official evidence", () => {
  const draft = extractIepEvidence({ id: "iep-1", lifecycleState: "draft", disabilityCategories: ["autism"] });
  assert.equal(draft.length, 0);
  const finalised = extractIepEvidence({
    id: "iep-2",
    lifecycleState: "finalised",
    disabilityCategories: ["speech_language_impairment"],
    accommodations: ["Read-aloud"],
    communicationSystem: "AAC tablet",
    revisionCounter: 2,
  });
  assert.ok(finalised.length >= 3);
  for (const e of finalised) {
    assert.equal(e.evidenceKind, "official_iep_504");
    assert.equal(e.contributorRole, "official");
    assert.equal(e.sourceAssessmentId, "iep-2:rev2");
  }
});
