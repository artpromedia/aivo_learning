/**
 * Speech / SEL producer PURE builders (services/speech-sel-producer.ts) — no
 * database, no clock. Pins the composition rules the DB / finalize / projector
 * suite then exercises end to end (test/speech-sel-profile.test.ts):
 *   - buildCommunicationProfile: null without a completed, measure-named,
 *     renderable governed speech assessment; descriptive dimension levels;
 *     `slp` evidence; AAC detection; no academic key ever;
 *   - buildSelProfile: null without adult or task evidence; adult strengths /
 *     regulation-skill sources / supports; a single governed description shown,
 *     two disagreeing kept side by side as a conflict, none ⇒ null; unscored
 *     task counts carried, never a score;
 *   - the CASEL construct → contract SEL skill-key mapping and the coverage
 *     adapters.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { findAcademicKeyPaths } from "@aivo/aivo-intelligence-contracts";
import { communicationProfileSchema, selProfileSchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  aggregateSelBySkill,
  buildCommunicationProfile,
  buildSelProfile,
  selCoverageObservations,
  selSkillKeyForRawSkillId,
  speechCoverageEvidence,
  type SelAdultObservation,
  type SpeechAssessmentEvidence,
} from "../src/services/speech-sel-producer.js";

const AT = "2026-09-01T12:00:00.000Z";
const AT2 = "2026-09-10T12:00:00.000Z";

const speech = (over: Partial<SpeechAssessmentEvidence> = {}): SpeechAssessmentEvidence => ({
  instrumentVersion: "CELF-5@2.0",
  areasOfFocus: ["Receptive language comprehension"],
  strengths: ["Expressive vocabulary"],
  challenges: [],
  communicationNotes: null,
  recommendedAccommodations: ["Extended processing time"],
  completedAt: AT,
  ...over,
});

/* ------------------------------- Speech --------------------------------- */

test("buildCommunicationProfile: null when there is no governed speech assessment", () => {
  assert.equal(buildCommunicationProfile({ speech: null }), null);
});

test("buildCommunicationProfile: null when the assessment is not completed", () => {
  assert.equal(buildCommunicationProfile({ speech: speech({ completedAt: null }) }), null);
});

test("buildCommunicationProfile: null when no measure ref (instrument_version) is recorded", () => {
  assert.equal(buildCommunicationProfile({ speech: speech({ instrumentVersion: null }) }), null);
  assert.equal(buildCommunicationProfile({ speech: speech({ instrumentVersion: "  " }) }), null);
});

test("buildCommunicationProfile: null when no dimension can be derived from the governed content", () => {
  const p = buildCommunicationProfile({
    speech: speech({ areasOfFocus: ["something unclassifiable"], strengths: [], communicationNotes: null }),
  });
  assert.equal(p, null);
});

test("buildCommunicationProfile: descriptive dimensions, external_assessment measure, slp evidence, no academic key", () => {
  const p = buildCommunicationProfile({
    speech: speech({
      instrumentVersion: "PLS-5/2019",
      areasOfFocus: ["Receptive language comprehension", "Articulation of speech sounds"],
      strengths: ["Expressive vocabulary"],
      communicationNotes: "Emerging classroom participation and conversation skills",
      recommendedAccommodations: ["Extended processing time", "Extended processing time"],
    }),
  })!;
  assert.ok(p);
  assert.equal(p.measure.kind, "external_assessment");
  assert.equal(p.measure.id, "PLS-5");
  assert.equal(p.measure.version, "2019");
  assert.deepEqual(p.evidence, { taskCount: 0, sources: ["slp"], assessedAt: AT });
  const byKey = new Map(p.dimensions.map((d) => [d.key, d]));
  assert.equal(byKey.get("receptive")?.level, "area_of_focus");
  assert.equal(byKey.get("speech_sounds")?.level, "area_of_focus");
  assert.equal(byKey.get("classroom_demands")?.level, "area_of_focus");
  assert.equal(byKey.get("expressive")?.level, "strength");
  assert.equal(byKey.get("expressive")?.independent, true);
  assert.deepEqual(p.supports, ["Extended processing time"]); // deduped
  assert.equal(p.accessMode, "verbal");
  assert.deepEqual(findAcademicKeyPaths(p), []);
  assert.ok(communicationProfileSchema.safeParse(p).success);
});

test("buildCommunicationProfile: an AAC recommendation sets the aac access mode", () => {
  const p = buildCommunicationProfile({
    speech: speech({ recommendedAccommodations: ["Provide AAC device for expressive communication"] }),
  })!;
  assert.equal(p.accessMode, "aac");
});

test("buildCommunicationProfile: a focus signal takes precedence over a strength for the same dimension", () => {
  const p = buildCommunicationProfile({
    speech: speech({ areasOfFocus: ["Receptive comprehension"], strengths: ["Receptive listening"], communicationNotes: null }),
  })!;
  const receptive = p.dimensions.find((d) => d.key === "receptive")!;
  assert.equal(receptive.level, "area_of_focus");
  assert.equal(receptive.independent, false);
});

/* --------------------------------- SEL ---------------------------------- */

const adult = (over: Partial<SelAdultObservation> = {}): SelAdultObservation => ({
  role: "therapist",
  setting: "clinic",
  observedAt: AT,
  strengths: ["Stays calm during transitions"],
  supports: ["First-then board"],
  skills: [{ key: "regulation", description: null }],
  ...over,
});

test("buildSelProfile: null when there is neither adult nor task evidence", () => {
  assert.equal(buildSelProfile({ adultObservations: [], learnerTaskEvidence: null, taskObservedAt: null }), null);
  assert.equal(
    buildSelProfile({ adultObservations: [], learnerTaskEvidence: { tasksResponded: 0, bySkill: {} }, taskObservedAt: AT }),
    null,
  );
});

test("buildSelProfile: task evidence alone → counts carried, no adult strengths / sources, valid section", () => {
  const p = buildSelProfile({
    adultObservations: [],
    learnerTaskEvidence: { tasksResponded: 5, bySkill: { regulation: 3, emotional_awareness: 2 } },
    taskObservedAt: AT,
  })!;
  assert.ok(p);
  assert.deepEqual(p.strengths, []);
  assert.deepEqual(p.supports, []);
  assert.equal(p.observedAt, AT);
  for (const s of p.skills) {
    assert.equal(s.description, null);
    assert.deepEqual(s.sources, []);
  }
  assert.deepEqual(p.learnerTaskEvidence, { tasksResponded: 5, bySkill: { regulation: 3, emotional_awareness: 2 } });
  assert.deepEqual(findAcademicKeyPaths(p), []);
  assert.ok(selProfileSchema.safeParse(p).success);
});

test("buildSelProfile: a structured adult observation → strengths, regulation sources, supports; other skills stay 'not yet described'", () => {
  const p = buildSelProfile({ adultObservations: [adult()], learnerTaskEvidence: null, taskObservedAt: null })!;
  assert.deepEqual(p.strengths, ["Stays calm during transitions"]);
  assert.deepEqual(p.supports, ["First-then board"]);
  assert.equal(p.observedAt, AT);
  const regulation = p.skills.find((s) => s.key === "regulation")!;
  assert.equal(regulation.description, null);
  assert.deepEqual(regulation.sources, [{ role: "therapist", setting: "clinic", observedAt: AT }]);
  for (const key of ["emotional_awareness", "social_interaction"] as const) {
    const s = p.skills.find((x) => x.key === key)!;
    assert.equal(s.description, null);
    assert.deepEqual(s.sources, []);
    assert.equal(s.conflict, undefined);
  }
  assert.ok(selProfileSchema.safeParse(p).success);
});

test("buildSelProfile: a single governed description is shown; a skill with none stays null (never invented)", () => {
  const p = buildSelProfile({
    adultObservations: [adult({ skills: [{ key: "regulation", description: "Uses breathing strategies with a prompt" }] })],
    learnerTaskEvidence: null,
    taskObservedAt: null,
  })!;
  const regulation = p.skills.find((s) => s.key === "regulation")!;
  assert.equal(regulation.description, "Uses breathing strategies with a prompt");
  assert.equal(regulation.conflict, undefined);
  const emo = p.skills.find((s) => s.key === "emotional_awareness")!;
  assert.equal(emo.description, null);
});

test("buildSelProfile: two disagreeing adult descriptions are kept side by side as a conflict, never averaged", () => {
  const p = buildSelProfile({
    adultObservations: [
      adult({ role: "therapist", setting: "clinic", observedAt: AT, skills: [{ key: "regulation", description: "Regulates independently in the clinic" }] }),
      adult({ role: "teacher", setting: "class", observedAt: AT2, strengths: [], supports: [], skills: [{ key: "regulation", description: "Needs adult support to regulate in class" }] }),
    ],
    learnerTaskEvidence: null,
    taskObservedAt: null,
  })!;
  const regulation = p.skills.find((s) => s.key === "regulation")!;
  assert.equal(regulation.description, null, "no single description is chosen when they disagree");
  assert.ok(regulation.conflict, "a conflict is recorded");
  assert.equal(regulation.conflict!.entries.length, 2);
  assert.deepEqual(
    regulation.conflict!.entries.map((e) => e.description).sort(),
    ["Needs adult support to regulate in class", "Regulates independently in the clinic"],
  );
  // Both sources are still credited; the section is dated by the freshest.
  assert.equal(regulation.sources.length, 2);
  assert.equal(p.observedAt, AT2);
  assert.ok(selProfileSchema.safeParse(p).success);
});

/* ---------------------------- Mapping + adapters ------------------------ */

test("selSkillKeyForRawSkillId: CASEL constructs map to the three contract SEL keys; unknown ⇒ null", () => {
  assert.equal(selSkillKeyForRawSkillId("sel.self_management.k"), "regulation");
  assert.equal(selSkillKeyForRawSkillId("sel.goal_setting.4"), "regulation");
  assert.equal(selSkillKeyForRawSkillId("sel.responsible_decisions.3"), "regulation");
  assert.equal(selSkillKeyForRawSkillId("sel.emotion_recognition.1"), "emotional_awareness");
  assert.equal(selSkillKeyForRawSkillId("sel.emotion.2"), "emotional_awareness");
  assert.equal(selSkillKeyForRawSkillId("sel.empathy.6"), "emotional_awareness");
  assert.equal(selSkillKeyForRawSkillId("sel.perspective_taking.1"), "social_interaction");
  assert.equal(selSkillKeyForRawSkillId("sel.conflict_resolution.4"), "social_interaction");
  assert.equal(selSkillKeyForRawSkillId("sel.social_problem_solving.2"), "social_interaction");
  assert.equal(selSkillKeyForRawSkillId("sel.kindness_sharing.k"), "social_interaction");
  assert.equal(selSkillKeyForRawSkillId("math.fractions.4"), null);
  assert.equal(selSkillKeyForRawSkillId("sel.unknown_construct.1"), null);
});

test("aggregateSelBySkill: sums raw CASEL counts into contract keys; drops unmappable and non-positive", () => {
  const out = aggregateSelBySkill({
    "sel.self_management.k": 1,
    "sel.goal_setting.4": 2,
    "sel.emotion_recognition.1": 1,
    "sel.unknown.1": 5,
    "sel.empathy.6": 0,
  });
  assert.deepEqual(out, { regulation: 3, emotional_awareness: 1 });
});

test("selCoverageObservations: adult observations → governed SEL coverage inputs (learner role dropped)", () => {
  const obs = selCoverageObservations([
    adult({ role: "therapist", observedAt: AT }),
    adult({ role: "learner", observedAt: AT2 }),
  ]);
  assert.deepEqual(obs, [{ area: "sel", role: "therapist", governed: true, observedAt: AT }]);
});

test("speechCoverageEvidence: sufficient when renderable, provisional when present-but-not, none when absent", () => {
  assert.deepEqual(speechCoverageEvidence(speech()), [{ area: "speech", status: "governed", sufficiency: "sufficient" }]);
  assert.deepEqual(speechCoverageEvidence(speech({ completedAt: null })), [
    { area: "speech", status: "governed", sufficiency: "provisional" },
  ]);
  assert.deepEqual(speechCoverageEvidence(null), []);
});
