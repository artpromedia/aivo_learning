/**
 * Family-learning-profile projector (pure, no DB; served as 2.1 = 2.0 plus
 * `placementAreas`, BK-F3) —
 * services/family-profile-projection.ts `projectFamilyLearningProfile`.
 *
 * Pins, against the contracts Zod schema on every output:
 *   - the 2.0 shape: every 1.0 field kept, the additive placement block, the
 *     header (assessment dates, Discovery coverage, sections, newer
 *     revisions, authorization);
 *   - exactly four Discovery areas whatever the revision holds (persisted,
 *     legacy, invalid persisted — reported, not silent — or no placements);
 *   - science / social-studies placements are out of blueprint and never an
 *     area; an academic `social` placement is never an SEL result;
 *   - a legacy placement is `legacy_uncalibrated` carrying its stored level,
 *     never an enrollment-centred band; so is a WS5 row with no measurement
 *     record — its enrollment-capped 1.0 label never becomes a claim (§5.4);
 *   - the care-team projector resolves the same measuring revision: its area
 *     states and evidence dates match the family view's;
 *   - a stored section failing its schema is reported, never a silent null;
 *   - staleness is decided here from BASELINE_EVIDENCE_MAX_AGE_DAYS;
 *   - θ, SE, information and lineage never reach the wire;
 *   - the SEL section is adult synthesis facts only, never a grade or score,
 *     never a contributor id, conflicts kept side by side;
 *   - no measured Speech section → communicationProfile null (the adult
 *     synthesis goes to reportedCommunication);
 *   - the shared web golden (packages/aivo-intelligence-contracts/schemas/
 *     golden/family-learning-profile-2.1.wire.json) IS this projector's
 *     output, and the route's closed serialization schema loses none of it;
 *   - 2.1 is additive: the same output without `placementAreas`, labelled
 *     2.0, IS the frozen 2.0 golden (family-learning-profile-2.0.wire.json,
 *     never regenerated) and passes the unchanged 2.0 schema;
 *   - placement areas: the Discovery subjects read this view's own coverage,
 *     other subjects their own placement or the served bank's items.
 *
 * Regenerate the 2.1 golden after an intended wire change with
 *   AIVO_UPDATE_FAMILY_VIEW_GOLDEN=1 npx tsx --test test/family-view-projection.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DISCOVERY_AREA_KEYS,
  OMITTED_GROUPS,
  findAcademicKeyPaths,
  legacyInferredCoverage,
  type DiscoveryBundleCoverage,
  type FamilyLearningProfileViewV2_1,
  type SubjectMeasurement,
} from "@aivo/aivo-intelligence-contracts";
import {
  familyLearningProfileViewV2Schema,
  familyLearningProfileViewV2_1Schema,
  roleScopedPlacementSummarySchema,
} from "@aivo/aivo-intelligence-contracts/schema";
import { BASELINE_EVIDENCE_MAX_AGE_DAYS } from "@aivo/scoring";
import { ESTIMATION_KERNEL_VERSION, SGD_ESTIMATOR_VERSION, type SubjectEstimate } from "@aivo/adaptive-baseline";
import { composeAdaptiveProfileRow } from "../src/services/adaptive-profile-writer.js";
import { buildSubjectMeasurements } from "../src/services/subject-measurement.js";
import {
  SUPPORT_PROMPT_CONDITION_KEYS,
  professionalReviewStatusFor,
  projectCareTeamView,
  projectFamilyLearningProfile,
  summarizeFieldProvenance,
  type FamilyLearningProfileInput,
  type FamilyProjectionRevision,
  type ProjectionIssue,
} from "../src/services/family-profile-projection.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const GOLDEN_2_1 = join(
  HERE,
  "../../../packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.1.wire.json",
);
/** The frozen 2.0 server payload: never regenerated — 2.1 minus `placementAreas` must equal it. */
const GOLDEN = join(
  HERE,
  "../../../packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.0.wire.json",
);

const NOW = new Date("2026-09-25T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const ASSESSED_AT = "2026-09-20T15:05:00.000Z";
const STARTED_AT = "2026-09-20T14:30:00.000Z";
const LEARNER_ID = "4b0c9f7e-2d1a-4c3b-9e8f-7a6b5c4d3e2f";
const REVISION_ID = "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d";
const BASELINE_REVISION_ID = "0c2e4a6b-8d1f-4e3a-9b5c-7d9e1f3a5b7c";
const SESSION_ID = "0b9e8d7c-6a5f-4e3d-8c2b-1a0f9e8d7c6b";
const PENDING_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const ARTIFACT_DIGEST = `sha256:${"a".repeat(64)}`;
const BLUEPRINT_HASH = `sha256:${"4c3b2a19".repeat(8)}`;

/** A persisted SubjectMeasurement (θ / SE / lineage are server-side only). */
function measurement(subjectKey: string, overrides: Partial<SubjectMeasurement> = {}): SubjectMeasurement {
  const area =
    subjectKey === "math"
      ? { area: "math" as const }
      : { area: "ela" as const, subdomain: subjectKey as "reading" | "writing" };
  return {
    subjectKey,
    ...area,
    basis: "estimated",
    mode: "sgd",
    theta: -0.4217,
    standardError: 0.7133,
    information: 1.9654,
    independentCount: 6,
    supportedCount: 2,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    sufficiency: { level: "provisional", reasons: ["se_above_stop"], version: "evidence-sufficiency/1" },
    claim: {
      kind: "policy_band",
      value: null,
      lower: null,
      upper: null,
      resolution: null,
      unit: null,
      bandLabel: "4-6",
      storedPolicyLevel: null,
      reason: "no_artifact",
      artifact: null,
    },
    operational: { band: "5", policyVersion: "delivery-policy/1", clampedAtTarget: false, clampedAtFloor: false },
    supportedEvidence: { attempted: 2, helped: 1, promptTypes: ["visual_model"], conditionKeys: [] },
    lineage: {
      kernelVersion: "aivo-irt-kernel/1.0.0",
      estimatorVersion: "elo-sgd-3pl/1.0.0",
      sufficiencyVersion: "evidence-sufficiency/1",
      bankId: "baseline-core",
      bankVersion: "v2.0.0",
      bankContentHash: `sha256:${"9".repeat(64)}`,
      seed: 0,
      seedSource: "none",
    },
    ...overrides,
  };
}

/** K-T4: the same record, naming the language its items were served in. */
function measuredIn(m: SubjectMeasurement, language: string): SubjectMeasurement {
  return { ...m, lineage: { ...m.lineage, measuredInLanguage: language } };
}

/** A calibrated point (test-only artifact) with sufficient evidence. */
const readingPointMeasurement = measurement("reading", {
  standardError: 0.3,
  independentCount: 8,
  supportedCount: 0,
  sufficiency: { level: "sufficient", reasons: [], version: "evidence-sufficiency/1" },
  claim: {
    kind: "point",
    value: 5,
    lower: 4.5,
    upper: 5.5,
    resolution: 0.5,
    unit: "grade_equivalent",
    bandLabel: "4-6",
    storedPolicyLevel: null,
    reason: "calibrated",
    artifact: {
      artifactId: "reading-ge@1.0.0-test",
      key: "reading-ge",
      version: "1.0.0-test",
      digest: ARTIFACT_DIGEST,
      scope: "test_only",
    },
  },
  supportedEvidence: { attempted: 0, helped: 0, promptTypes: [], conditionKeys: [] },
});

const placement = (overrides: Record<string, unknown> = {}) => ({
  targetGrade: "7",
  currentIndependentLevel: "5",
  currentSupportedLevel: "5",
  currentInstructionalLevel: "5",
  confidence: 0.75,
  evidenceSources: ["baseline_adaptive"],
  lastUpdatedAt: ASSESSED_AT,
  calibration: "band",
  bandLabel: "4-6",
  exactGradeEquivalent: null,
  precisionReason: "no_validated_cut_scores",
  precisionMethod: "grade-precision/2.0.0",
  cutScoreVersion: null,
  ...overrides,
});

const persistedCoverage: DiscoveryBundleCoverage = {
  bundleId: SESSION_ID,
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: BLUEPRINT_HASH,
  status: "complete",
  resumable: false,
  breaksTaken: 1,
  basis: "persisted",
  areas: [
    { key: "math", state: "provisional", reason: "stopped_stable", itemsIndependent: 6, itemsNeeded: 4 },
    {
      key: "ela",
      state: "provisional",
      reason: "stopped_item_cap",
      itemsIndependent: 12,
      itemsNeeded: 8,
      subdomains: [
        { key: "reading", state: "sufficient", reason: "stopped_precise", itemsIndependent: 8, itemsNeeded: 4 },
        { key: "writing", state: "provisional", reason: "stopped_item_cap", itemsIndependent: 4, itemsNeeded: 4 },
      ],
    },
    { key: "speech", state: "unsupported", reason: "no_reviewed_speech_tasks", itemsIndependent: 0, itemsNeeded: 0 },
    { key: "sel", state: "provisional", reason: "adult_observation_only", itemsIndependent: 0, itemsNeeded: 4 },
  ],
  evaluatedAt: "2026-09-20T15:05:00Z",
};

/** An approved synthesis revision carrying the baseline's placements (the rich golden case). */
function synthesisRevision(overrides: Partial<FamilyProjectionRevision> = {}): FamilyProjectionRevision {
  return {
    id: REVISION_ID,
    profileVersion: 7,
    revisionReason: "evidence_synthesis",
    enrolledGrade: "7",
    targetCurriculumGrade: "7",
    curriculumFramework: "AIVO",
    assessmentMethod: "adaptive-baseline-2pl/elo-sgd-3pl/1.0.0",
    calibrationVersion: "baseline-core@v2.0.0",
    academicPlacements: {
      // K-T4: measured in Spanish (synthetic) — the language reaches the report.
      math: placement({ confidence: null, measurement: measuredIn(measurement("math"), "es") }),
      reading: placement({
        confidence: null,
        calibration: "point",
        bandLabel: "5",
        exactGradeEquivalent: "5",
        precisionReason: "validated_scale_artifact",
        currentIndependentLevel: "5",
        measurement: readingPointMeasurement,
      }),
      // Carried forward from an earlier run: keeps its own (stale) date.
      writing: placement({
        currentIndependentLevel: "4",
        bandLabel: "3-5",
        source: "carried_forward",
        assessedAt: "2026-05-01T09:00:00.000Z",
        lastUpdatedAt: "2026-05-01T09:00:00.000Z",
      }),
      // Legacy placements outside the four areas.
      science: {
        targetGrade: "7",
        currentIndependentLevel: "6",
        currentSupportedLevel: "7",
        currentInstructionalLevel: "6",
        confidence: 0.75,
        evidenceSources: ["baseline_adaptive"],
        lastUpdatedAt: "2026-05-02T09:00:00.000Z",
      },
      "social-studies": placement({ bandLabel: "5-7", currentIndependentLevel: "6" }),
      // An academic "social" placement (legacy SEL items scored as academics).
      social: placement({ bandLabel: "3-5", currentIndependentLevel: "4" }),
    },
    accessProfile: { readingAccessLevel: "5", responseMode: "touch", audioSupportRequired: true },
    accommodations: [{ source: "parent", accommodation: "Directions read aloud", required: false }],
    prerequisiteGaps: [],
    evidenceProvenance: [{ source: "evidence_synthesis", detail: "bundle", at: ASSESSED_AT }],
    fieldProvenance: {
      "synthesisProfile.strengths": {
        evidenceIds: ["EVIDENCE-ID-SECRET-1"],
        evidenceKinds: ["informant_report"],
        sourceRoles: ["parent", "teacher"],
        settings: ["home", "classroom"],
        confidence: 0.65,
        contradiction: "none",
        verification: "reported",
      },
      "synthesisProfile.regulationSupports": {
        evidenceIds: ["EVIDENCE-ID-SECRET-2", "EVIDENCE-ID-SECRET-3"],
        evidenceKinds: ["informant_report", "direct_observation"],
        sourceRoles: ["parent", "teacher", "learner"],
        settings: ["home; school"],
        confidence: 0.45,
        contradiction: "range_published",
        verification: "reported",
      },
    },
    synthesisProfile: {
      communicationProfile: {
        expressiveForms: ["spoken", "aac"],
        aacAvailable: true,
        bySetting: [
          { setting: "home", forms: ["spoken"], sourceRole: "parent" },
          { setting: "classroom", forms: ["spoken", "aac"], sourceRole: "teacher" },
        ],
      },
      strengths: ["Pattern spotting", "Names feelings with a visual scale"],
      interestsAndMotivators: ["Trains"],
      regulationSupports: ["Movement break every 15 minutes", "Advance warning before transitions"],
      contradictions: [
        {
          constructId: "REG-02",
          domain: "regulation",
          summary: "Contributors reported different pictures across settings.",
          positions: [
            { evidenceIds: ["ev-contradiction-4"], sourceRole: "teacher", setting: "classroom", value: "Takes a break after an adult prompt" },
            { evidenceIds: ["ev-contradiction-5"], sourceRole: "parent", setting: "home", value: "Asks for a break independently" },
            // The learner is not an adult observer: never a conflict side.
            { evidenceIds: ["ev-contradiction-7"], sourceRole: "learner", setting: "home", value: "I ask for breaks" },
            // A number is never a description.
            { evidenceIds: ["ev-contradiction-6"], sourceRole: "therapist", setting: "therapy", value: "3" },
          ],
          rule: "explained_by_setting",
          status: "explained_by_setting",
        },
      ],
      missingEvidence: [],
      evidenceSufficiency: [],
    },
    reviewStatus: "approved",
    reviewedBy: "7e6d5c4b-3a2f-4e1d-8c9b-0a1b2c3d4e5f",
    reviewedAt: new Date("2026-09-22T10:00:00.000Z"),
    guardianReviewStatus: "pending",
    effectiveAt: new Date("2026-09-22T10:00:00.000Z"),
    createdAt: new Date("2026-09-21T08:00:00.000Z"),
    measuredFromRevisionId: BASELINE_REVISION_ID,
    // Adult-private columns a raw row carries — never on the family wire.
    reviewNote: "REVIEWER-PRIVATE-NOTE",
    measurementLineage: { kernelVersion: "LINEAGE-SECRET" },
    ...overrides,
  } as FamilyProjectionRevision;
}

/** The reviewed bank main serves (baseline-core@v2.0.0): its six item subjects, canonical. */
const V2_SERVED_BANK = {
  bankId: "baseline-core",
  bankVersion: "v2.0.0",
  subjects: ["math", "reading", "writing", "science", "social-studies", "social"],
} as const;

function input(overrides: Partial<FamilyLearningProfileInput> = {}): FamilyLearningProfileInput {
  return {
    revision: synthesisRevision(),
    measuredFrom: {
      id: BASELINE_REVISION_ID,
      assessedAt: new Date(ASSESSED_AT),
      assessmentStartedAt: new Date(STARTED_AT),
      sourceBaselineSessionId: SESSION_ID,
      discoveryCoverage: persistedCoverage,
    },
    learner: { id: LEARNER_ID, gradeLevel: "7" },
    acknowledgement: null,
    newerRevisions: {
      newestPending: { id: PENDING_ID, profileVersion: 9, createdAt: new Date("2026-09-24T08:00:00.000Z") },
      newerNonGoverningCount: 2,
    },
    bundleContributors: [
      { contributorId: "CONTRIBUTOR-ID-SECRET-1", role: "parent", completedAt: "2026-09-12T18:00:00.000Z" },
      { contributorId: "CONTRIBUTOR-ID-SECRET-2", role: "teacher", completedAt: "2026-09-15T10:00:00.000Z" },
      { contributorId: "CONTRIBUTOR-ID-SECRET-3", role: "teacher", completedAt: "2026-09-10T10:00:00.000Z" },
      { role: "learner", sourceAssessmentId: BASELINE_REVISION_ID, kind: "adaptive_baseline" },
    ] as FamilyLearningProfileInput["bundleContributors"],
    authorization: { audience: "guardian", fingerprint: "a3f19c07d2b845e6" },
    now: NOW,
    servedPlacementBank: V2_SERVED_BANK,
    ...overrides,
  };
}

/** Project and validate: every output must pass the contracts schema. */
function project(i: FamilyLearningProfileInput, issues: ProjectionIssue[][] = []): FamilyLearningProfileViewV2_1 {
  const view = projectFamilyLearningProfile(i, {
    onInvalidPersistedCoverage: (found) => issues.push(found),
    onInvalidMeasurementRecord: (_subject, found) => issues.push(found),
  });
  const parsed = familyLearningProfileViewV2_1Schema.safeParse(view);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues, null, 2));
  return view;
}

function keysDeep(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, out));
  else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysDeep(v, out);
    }
  }
  return out;
}

const placementOf = (view: FamilyLearningProfileViewV2_1, key: string) => {
  const p = view.academicPlacements.find((x) => x.subjectKey === key);
  assert.ok(p, `placement ${key}`);
  return p;
};

test("2.0 shape: the rich synthesis revision validates, keeps 1.0 fields and carries the additive block", () => {
  const view = project(input());
  // Served as 2.1 (BK-F3): every 2.0 field below is unchanged.
  assert.equal(view.familyViewVersion, "family-learning-profile/2.1");
  assert.equal(view.revisionId, REVISION_ID);
  assert.equal(view.normalizedAssessmentBand, "7");
  assert.equal(view.exactEnrolledGrade, "7");
  assert.equal(view.professionalReviewStatus, "approved");
  // Measurement dates are the measured-from BASELINE's, not the synthesis row's.
  assert.deepEqual(view.assessment, { assessedAt: ASSESSED_AT, startedAt: STARTED_AT });
  assert.notEqual(view.effectiveAt, ASSESSED_AT);
  assert.equal(view.discovery.basis, "persisted");
  assert.deepEqual(view.discovery, persistedCoverage);
  assert.deepEqual(view.newerRevisions, {
    newestPending: { revisionId: PENDING_ID, profileVersion: 9, createdAt: "2026-09-24T08:00:00.000Z" },
    newerNonGoverningCount: 2,
  });
  assert.deepEqual(view.newerPendingRevision, { revisionId: PENDING_ID, profileVersion: 9 });
  assert.deepEqual(view.authorization, { audience: "guardian", fingerprint: "a3f19c07d2b845e6" });

  const math = placementOf(view, "math");
  assert.equal(math.precision.kind, "policy_band");
  assert.equal(math.precision.bandLabel, "4-6");
  assert.equal(math.confidence, null, "a row with a measurement record carries no confidence ramp");
  assert.deepEqual(math.estimate, { independentCount: 6, supportedCount: 2, evidenceCount: 8 });
  assert.equal(math.evidence.sufficiency, "provisional");
  assert.deepEqual(math.evidence, { assessedAt: ASSESSED_AT, stale: false, staleSince: null, sufficiency: "provisional" });
  assert.deepEqual(math.supportedEvidence, { conditionKeys: [SUPPORT_PROMPT_CONDITION_KEYS.visual_model] });
  assert.equal(math.source, "baseline");
  assert.equal(math.baselineArea, "math");
  assert.equal(math.baselineScope, "in_blueprint");

  // A calibrated test-only point: the point rule holds, so 1.0 keeps its point.
  const reading = placementOf(view, "reading");
  assert.equal(reading.precision.kind, "point");
  assert.equal(reading.calibration, "point");
  assert.equal(reading.exactGradeEquivalent, "5");
  assert.deepEqual(reading.calibrationArtifact, { artifactId: "reading-ge@1.0.0-test", scope: "test_only" });
  assert.equal(reading.supportedEvidence, null, "no supported attempt, no supported evidence");
  assert.equal(reading.subdomain, "reading");

  const writing = placementOf(view, "writing");
  assert.equal(writing.source, "carried_forward");
  assert.equal(writing.evidence.assessedAt, "2026-05-01T09:00:00.000Z", "a carried placement keeps its own date");
  assert.equal(writing.evidence.stale, true);
  assert.equal(writing.confidence, 0.75, "a record-less 1.0 row keeps its stored confidence");
  assert.deepEqual(writing.estimate, { independentCount: 0, supportedCount: 0, evidenceCount: 0 });
  // No measurement record: the stored level, uncalibrated — the 1.0 label is
  // a 1.0 field only (capped at enrollment, never a claim's label).
  assert.equal(writing.precision.kind, "legacy_uncalibrated");
  assert.equal(writing.precision.storedPolicyLevel, "4");
  assert.equal(writing.precision.bandLabel, null);
  assert.equal(writing.precision.reason, "legacy_revision");
  assert.equal(writing.bandLabel, "3-5", "the 1.0 field is unchanged");
  assert.equal(writing.precisionReason, "no_validated_cut_scores");

  // K-T4: each placement says the language it was measured in — the record's
  // own (math, es), English for a record or row written before K-T4.
  assert.equal(math.measuredInLanguage, "es");
  assert.equal(reading.measuredInLanguage, "en");
  assert.equal(writing.measuredInLanguage, "en");
  assert.equal(placementOf(view, "science").measuredInLanguage, "en");

  // The adult-reported synthesis moved off communicationProfile.
  assert.equal(view.communicationProfile, null, "no measured Speech section exists");
  assert.equal(view.reportedCommunication?.aacAvailable, true);
  assert.equal(view.fieldProvenanceSummary["synthesisProfile.regulationSupports"].contradiction, true);
});

test("the shared web golden IS this projector's output, and the closed response schema loses none of it", async () => {
  const view = project(input());
  const json = `${JSON.stringify(view, null, 2)}\n`;
  if (process.env.AIVO_UPDATE_FAMILY_VIEW_GOLDEN === "1") writeFileSync(GOLDEN_2_1, json);
  assert.equal(readFileSync(GOLDEN_2_1, "utf8"), json, "golden drifted from the projector — regenerate it (see header)");

  // Serialize through the route's closed response schema (fast-json-stringify).
  const Fastify = (await import("fastify")).default;
  const { FAMILY_VIEW_RESPONSE_SCHEMA } = await import("../src/routes/family-learning-profile.js");
  const app = Fastify({ logger: false });
  app.get("/golden", { schema: { response: { 200: FAMILY_VIEW_RESPONSE_SCHEMA } } }, async () => ({
    ...view,
    // A key the projector never sets is dropped by the closed schema.
    theta: -0.42,
    academicPlacements: view.academicPlacements.map((p) => ({ ...p, standardError: 0.71 })),
  }));
  await app.ready();
  try {
    const res = await app.inject({ method: "GET", url: "/golden" });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), JSON.parse(json));
  } finally {
    await app.close();
  }
});

test("2.1 is additive: without placementAreas, labelled 2.0, the output IS the frozen 2.0 golden and passes the 2.0 schema", () => {
  const { placementAreas: _rows, ...rest } = project(input());
  const asV2 = { ...rest, familyViewVersion: "family-learning-profile/2.0" };
  assert.equal(readFileSync(GOLDEN, "utf8"), `${JSON.stringify(asV2, null, 2)}\n`, "a 2.0 field changed (2.1 must be additive)");
  assert.ok(familyLearningProfileViewV2Schema.safeParse(asV2).success);
  // ...and the unchanged 2.0 schema still refuses the 2.1 payload itself.
  assert.equal(familyLearningProfileViewV2Schema.safeParse(project(input())).success, false);
});

const rowsOf = (view: FamilyLearningProfileViewV2_1) =>
  view.placementAreas.areas.map((a) => [a.subject, a.state, a.reason, a.placementSubjectKey]);

test("placement areas: Discovery subjects read this view's own coverage, others their own placement (v2 bank)", () => {
  const view = project(input());
  assert.equal(view.placementAreas.version, "placement-areas/1");
  assert.deepEqual(view.placementAreas.servedBank, { bankId: "baseline-core", bankVersion: "v2.0.0" });
  assert.deepEqual(rowsOf(view), [
    ["math", "provisional", "stopped_stable", "math"],
    ["reading", "sufficient", "stopped_precise", "reading"],
    // writing is its OWN subdomain's state, never the ELA roll-up or reading's
    ["writing", "provisional", "stopped_item_cap", "writing"],
    ["science", "provisional", "placement_evidence", "science"],
    ["social-studies", "provisional", "placement_evidence", "social-studies"],
    ["speech", "unsupported", "no_reviewed_speech_tasks", null],
    // the academic `social` placement is never an SEL result: SEL's coverage, no key
    ["social", "provisional", "adult_observation_only", null],
  ]);
  const ela = view.placementAreas.areas.filter((a) => a.discoveryArea === "ela").map((a) => a.subdomain);
  assert.deepEqual(ela, ["reading", "writing"]);
  // The four Discovery areas are untouched — placement areas are never a fifth one.
  assert.deepEqual(view.discovery.areas.map((a) => a.key), [...DISCOVERY_AREA_KEYS]);
});

test("placement areas follow the legacy rule when the revision carries no persisted coverage", () => {
  const view = project(input({ measuredFrom: null, revision: synthesisRevision({ discoveryCoverage: null }) }));
  const byKey = new Map(view.discovery.areas.map((a) => [a.key, a]));
  const rows = new Map(view.placementAreas.areas.map((a) => [a.subject, a]));
  assert.equal(rows.get("math")?.state, byKey.get("math")?.state);
  assert.equal(rows.get("math")?.reason, "legacy_placement_inferred");
  assert.equal(rows.get("speech")?.state, "not_started");
  assert.equal(rows.get("social")?.reason, "legacy_academic_items_only");
  assert.equal(rows.get("social")?.placementSubjectKey, null);
});

test("no served bank: only the Discovery subjects and placed subjects are reported, never a bank-only one", () => {
  const unknown = project(input({ servedPlacementBank: null }));
  assert.equal(unknown.placementAreas.servedBank, null);
  assert.deepEqual(
    unknown.placementAreas.areas.map((a) => a.subject),
    ["math", "reading", "writing", "science", "social-studies", "speech", "social"],
  );
  const bare = project(
    input({ servedPlacementBank: null, measuredFrom: null, revision: synthesisRevision({ academicPlacements: {}, discoveryCoverage: null }) }),
  );
  assert.deepEqual(bare.placementAreas.areas.map((a) => a.subject), ["math", "reading", "writing", "speech", "social"]);
  assert.ok(bare.placementAreas.areas.every((a) => a.state === "not_started"));
});

test("a 16-subject served bank: every bank subject is reported, an unplaced one as no_placement_yet", () => {
  const SUBJECTS16 = [
    "math", "reading", "writing", "science", "social-studies", "coding", "speech", "social", "geography",
    "music", "physical-education", "world-languages", "engineering", "executive-function", "life", "art",
  ];
  const view = project(input({ servedPlacementBank: { bankId: "baseline-core", bankVersion: "v3.0.0", subjects: SUBJECTS16 } }));
  assert.deepEqual(view.placementAreas.areas.map((a) => a.subject), SUBJECTS16);
  const unplaced = view.placementAreas.areas.filter((a) => a.reason === "no_placement_yet").map((a) => a.subject);
  assert.deepEqual(unplaced, ["coding", "geography", "music", "physical-education", "world-languages", "engineering", "executive-function", "life", "art"]);
  for (const a of view.placementAreas.areas.filter((x) => x.reason === "no_placement_yet")) {
    assert.equal(a.state, "not_started");
    assert.equal(a.placementSubjectKey, null);
    assert.equal(a.discoveryArea, null);
  }
});

test("K-T4: an unmeasured placement says no language; every placement is measured in exactly one", () => {
  const view = project(
    input({
      revision: synthesisRevision({
        academicPlacements: {
          math: placement({ bandLabel: null, currentIndependentLevel: null, measurement: undefined }),
          reading: placement({ confidence: null, measurement: measuredIn(readingPointMeasurement, "es") }),
        },
      }),
    }),
  );
  assert.equal(placementOf(view, "math").precision.kind, "unmeasured");
  assert.equal(placementOf(view, "math").measuredInLanguage, null);
  assert.equal(placementOf(view, "reading").measuredInLanguage, "es");
  for (const p of view.academicPlacements) assert.ok("measuredInLanguage" in p, p.subjectKey);
});

test("θ, SE, information and lineage never reach the family wire", () => {
  const view = project(input());
  const keys = keysDeep(view);
  for (const forbidden of ["theta", "standardError", "information", "lineage", "seed", "operational", "measurement", "measurementLineage"]) {
    assert.equal(keys.has(forbidden), false, `${forbidden} reached the wire`);
  }
  const body = JSON.stringify(view);
  for (const secret of ["-0.4217", "0.7133", "1.9654", "LINEAGE-SECRET", "REVIEWER-PRIVATE-NOTE", "EVIDENCE-ID-SECRET", "CONTRIBUTOR-ID-SECRET"]) {
    assert.equal(body.includes(secret), false, `${secret} reached the wire`);
  }
});

test("exactly four Discovery areas: persisted, legacy, invalid persisted (reported) and no placements", () => {
  const legacy = project(input({ measuredFrom: null, revision: synthesisRevision({ discoveryCoverage: null }) }));
  const issues: ProjectionIssue[][] = [];
  const invalid = project(
    input({
      measuredFrom: null,
      revision: synthesisRevision({
        discoveryCoverage: { ...persistedCoverage, areas: [...persistedCoverage.areas, { key: "science" }] },
      }),
    }),
    issues,
  );
  const empty = project(
    input({ measuredFrom: null, revision: synthesisRevision({ academicPlacements: {}, discoveryCoverage: null }) }),
  );
  for (const [name, view] of [["persisted", project(input())], ["legacy", legacy], ["invalid", invalid], ["empty", empty]] as const) {
    assert.deepEqual(view.discovery.areas.map((a) => a.key), [...DISCOVERY_AREA_KEYS], name);
  }
  assert.equal(legacy.discovery.basis, "legacy_inferred");
  assert.equal(issues.length, 1, "an invalid persisted coverage is reported, never a silent fallback");
  assert.ok(issues[0].every((i) => typeof i.path === "string" && typeof i.code === "string"));
  assert.equal(invalid.discovery.basis, "legacy_inferred");
  assert.equal(empty.discovery.status, "not_started");
  assert.ok(empty.discovery.areas.every((a) => a.state === "not_started"));
  // The legacy states are THE contracts rule's, for this placement key set.
  const rule = legacyInferredCoverage(Object.keys(synthesisRevision().academicPlacements as object), {
    ...legacy.discovery,
    itemsNeeded: { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 0, sel: 4 },
  });
  assert.deepEqual(
    legacy.discovery.areas.map((a) => [a.key, a.state, a.reason]),
    rule.areas.map((a) => [a.key, a.state, a.reason]),
  );
  // A legacy bundle has no session: its identity says so.
  assert.equal(legacy.discovery.bundleId, `legacy:${REVISION_ID}`);
  // Its evaluation instant is the revision's, never the request clock: the
  // same revision read later serves byte-identical coverage.
  assert.equal(legacy.discovery.evaluatedAt, "2026-09-21T08:00:00.000Z");
  const later = project(
    input({ measuredFrom: null, now: new Date(NOW.getTime() + 3 * DAY), revision: synthesisRevision({ discoveryCoverage: null }) }),
  );
  assert.deepEqual(later.discovery, legacy.discovery);
});

test("science / social studies are out of blueprint and never an area; academic `social` is never SEL", () => {
  const view = project(input({ measuredFrom: null, revision: synthesisRevision({ discoveryCoverage: null }) }));
  for (const key of ["science", "social-studies", "social"]) {
    const p = placementOf(view, key);
    assert.equal(p.baselineArea, null, key);
    assert.equal(p.baselineScope, "out_of_blueprint", key);
    assert.equal("subdomain" in p, false, key);
  }
  assert.deepEqual(view.discovery.areas.map((a) => a.key), ["math", "ela", "speech", "sel"]);
  const sel = view.discovery.areas.find((a) => a.key === "sel");
  assert.equal(sel?.state, "not_started", "an academic social placement is never an SEL result");
  assert.equal(sel?.reason, "legacy_academic_items_only");
  // The SEL section holds no academic key even though a `social` band exists.
  assert.deepEqual(findAcademicKeyPaths(view.selProfile), []);
});

test("legacy low placement: legacy_uncalibrated with the stored level, never a near-enrollment band", () => {
  const legacyRevision = synthesisRevision({
    revisionReason: "baseline",
    reviewedBy: null,
    measuredFromRevisionId: null,
    enrolledGrade: "7",
    discoveryCoverage: null,
    academicPlacements: {
      math: {
        targetGrade: "7",
        currentIndependentLevel: "3",
        currentSupportedLevel: "4",
        currentInstructionalLevel: "4",
        confidence: 0.5,
        evidenceSources: ["baseline_adaptive"],
        lastUpdatedAt: "2025-01-15T00:00:00.000Z",
      },
    },
    synthesisProfile: {},
    fieldProvenance: {},
  });
  const view = project(input({ revision: legacyRevision, measuredFrom: null, bundleContributors: null }));
  const math = placementOf(view, "math");
  assert.deepEqual(math.precision, {
    kind: "legacy_uncalibrated",
    value: null,
    lower: null,
    upper: null,
    resolution: null,
    unit: null,
    bandLabel: null,
    storedPolicyLevel: "3",
    reason: "legacy_revision",
    artifact: null,
  });
  assert.equal(math.calibration, "band");
  assert.equal(math.bandLabel, null);
  assert.equal(math.precisionReason, "legacy_revision");
  assert.equal(math.source, "legacy");
  assert.equal(math.currentIndependentLevel, "3");
  assert.equal(view.professionalReviewStatus, "not_required");
  assert.equal(view.assessment, null, "a legacy row records no measurement date — none is inferred");
  assert.equal(math.evidence.assessedAt, null);
  assert.equal(JSON.stringify(view.academicPlacements).includes("5-7"), false);
});

test("staleness is a server decision from BASELINE_EVIDENCE_MAX_AGE_DAYS and the evidence date", () => {
  const at = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  const revisionAt = (assessedAt: string) =>
    synthesisRevision({
      revisionReason: "baseline",
      measuredFromRevisionId: null,
      assessedAt,
      discoveryCoverage: null,
      academicPlacements: {
        math: placement({ lastUpdatedAt: assessedAt }),
        // Unmeasured (no label): never "stale" — there is no evidence to age.
        reading: placement({ bandLabel: null, precisionReason: "no_theta", lastUpdatedAt: at(400) }),
      },
    });
  const fresh = project(input({ revision: revisionAt(at(BASELINE_EVIDENCE_MAX_AGE_DAYS - 1)), measuredFrom: null }));
  assert.equal(placementOf(fresh, "math").evidence.stale, false);
  assert.equal(placementOf(fresh, "math").evidence.staleSince, null);

  const old = at(BASELINE_EVIDENCE_MAX_AGE_DAYS + 1);
  const staleView = project(input({ revision: revisionAt(old), measuredFrom: null }));
  const math = placementOf(staleView, "math");
  assert.equal(math.evidence.stale, true);
  assert.equal(math.evidence.assessedAt, old);
  assert.equal(math.evidence.staleSince, new Date(Date.parse(old) + BASELINE_EVIDENCE_MAX_AGE_DAYS * DAY).toISOString());
  const reading = placementOf(staleView, "reading");
  assert.equal(reading.precision.kind, "unmeasured");
  assert.equal(reading.evidence.sufficiency, "not_assessed");
  assert.equal(reading.evidence.stale, false, "unmeasured evidence is never stale");

  // A legacy placement with no recorded date ages from its own lastUpdatedAt;
  // its assessedAt stays unknown.
  const legacy = project(
    input({
      measuredFrom: null,
      revision: synthesisRevision({
        revisionReason: "baseline",
        measuredFromRevisionId: null,
        discoveryCoverage: null,
        academicPlacements: { science: { currentIndependentLevel: "6", lastUpdatedAt: "2026-05-02T09:00:00.000Z" } },
      }),
    }),
  );
  const science = placementOf(legacy, "science");
  assert.equal(science.evidence.assessedAt, null);
  assert.equal(science.evidence.stale, true);
  assert.equal(science.evidence.staleSince, "2026-07-31T09:00:00.000Z");
});

test("SEL section: adult synthesis facts only — no grade or score, no contributor id, conflicts side by side", () => {
  const view = project(input());
  const sel = view.selProfile;
  assert.ok(sel);
  assert.deepEqual(sel.strengths, ["Pattern spotting", "Names feelings with a visual scale"]);
  assert.deepEqual(sel.supports, ["Movement break every 15 minutes", "Advance warning before transitions"]);
  assert.deepEqual(sel.skills.map((s) => s.key), ["emotional_awareness", "regulation", "social_interaction"]);
  const regulation = sel.skills.find((s) => s.key === "regulation");
  // The learner is not an adult observer; each adult role in its recorded
  // setting, dated by that role's latest contribution.
  assert.deepEqual(regulation?.sources, [
    { role: "caregiver", setting: "home", observedAt: "2026-09-12T18:00:00.000Z" },
    { role: "teacher", setting: "class", observedAt: "2026-09-15T10:00:00.000Z" },
  ]);
  assert.equal(regulation?.description, null, "adult supports are never interpreted into a description");
  assert.deepEqual(regulation?.conflict, {
    entries: [
      { role: "teacher", setting: "class", description: "Takes a break after an adult prompt" },
      { role: "caregiver", setting: "home", description: "Asks for a break independently" },
    ],
  });
  assert.equal(sel.observedAt, "2026-09-15T10:00:00.000Z");
  for (const skill of sel.skills.filter((s) => s.key !== "regulation")) {
    assert.deepEqual(skill.sources, [], `${skill.key} never borrows another skill's evidence`);
    assert.equal(skill.description, null);
  }
  assert.deepEqual(findAcademicKeyPaths(sel), []);
  const text = JSON.stringify(sel);
  assert.equal(/"\s*-?\d+(\.\d+)?\s*%?"/.test(text), false, "no bare number anywhere in the SEL section");
  assert.equal(text.includes("CONTRIBUTOR-ID-SECRET"), false);

  // Undatable facts (no bundle snapshot) never fabricate a date: no section.
  assert.equal(project(input({ bundleContributors: null })).selProfile, null);
  // No adult SEL fact: no section.
  assert.equal(project(input({ revision: synthesisRevision({ synthesisProfile: {} }) })).selProfile, null);

  // Each fact list rides only on ITS OWN adult sources: strengths recorded
  // only by the learner / official records never enter on the regulation
  // supports' adult sources, and vice versa.
  const base = synthesisRevision();
  const withProvenance = (field: string, sourceRoles: string[]) =>
    synthesisRevision({
      fieldProvenance: {
        ...(base.fieldProvenance as Record<string, unknown>),
        [field]: { ...(base.fieldProvenance as Record<string, Record<string, unknown>>)[field], sourceRoles },
      },
    });
  const nonAdultStrengths = project(input({ revision: withProvenance("synthesisProfile.strengths", ["learner", "official"]) }));
  assert.deepEqual(nonAdultStrengths.selProfile?.strengths, []);
  assert.deepEqual(nonAdultStrengths.selProfile?.supports, sel.supports);
  const nonAdultSupports = project(
    input({ revision: withProvenance("synthesisProfile.regulationSupports", ["learner", "system"]) }),
  );
  assert.deepEqual(nonAdultSupports.selProfile?.strengths, sel.strengths);
  assert.deepEqual(nonAdultSupports.selProfile?.supports, []);
  assert.deepEqual(nonAdultSupports.selProfile?.skills.find((s) => s.key === "regulation")?.sources, []);
  // The 1.0 fields still carry every stored fact.
  assert.deepEqual(nonAdultStrengths.strengths, sel.strengths);
});

test("communicationProfile is the MEASURED Speech section only; the synthesis shape never stands in", () => {
  const none = project(input());
  assert.equal(none.communicationProfile, null);
  const measured = {
    measure: { id: "aivo-slp-classroom-communication", version: "1.0.0", kind: "external_assessment" },
    dimensions: [{ key: "receptive", level: "follows_multi_step_directions_with_visuals", independent: true }],
    accessMode: "speech_with_aac_backup",
    supports: ["Visual directions"],
    evidence: { taskCount: 0, sources: ["slp"], assessedAt: "2026-09-18T14:00:00Z" },
  };
  const withSection = project(input({ revision: synthesisRevision({ speechProfile: measured }) }));
  assert.deepEqual(withSection.communicationProfile, measured);
  // A section smuggling a grade is refused, never shown.
  const graded = project(input({ revision: synthesisRevision({ speechProfile: { ...measured, grade: "3" } }) }));
  assert.equal(graded.communicationProfile, null);
});

test("an invalid or foreign measurement record is reported and the placement projects without it", () => {
  const issues: ProjectionIssue[][] = [];
  const view = project(
    input({
      revision: synthesisRevision({
        academicPlacements: {
          math: placement({ measurement: { ...measurement("math"), theta: "not-a-number" } }),
          reading: placement({ measurement: measurement("writing") }),
        },
      }),
    }),
    issues,
  );
  assert.equal(issues.length, 2);
  assert.deepEqual(issues[1], [{ path: "subjectKey", code: "subject_mismatch" }]);
  for (const key of ["math", "reading"]) {
    const p = placementOf(view, key);
    assert.deepEqual(p.estimate, { independentCount: 0, supportedCount: 0, evidenceCount: 0 }, key);
    assert.equal(p.precision.kind, "legacy_uncalibrated", key);
  }
});

test("a 1.0 point with no measurement record cannot satisfy the point rule: both wires say band", () => {
  const view = project(
    input({
      revision: synthesisRevision({
        academicPlacements: {
          math: placement({ calibration: "point", bandLabel: "5", exactGradeEquivalent: "5", precisionReason: "validated_scale_artifact" }),
        },
      }),
    }),
  );
  const math = placementOf(view, "math");
  assert.equal(math.calibration, "band");
  assert.equal(math.exactGradeEquivalent, null);
  assert.equal(math.precision.kind, "legacy_uncalibrated");
  assert.equal(math.precision.storedPolicyLevel, "5");
  assert.equal(math.bandLabel, "5");
});

test("a record-less WS5 band is never a claim: the 1.0 label is capped at enrollment (contract §5.4)", () => {
  // Enrolled grade 3, measured far above grade: operationalPolicyBand caps the
  // stored 1.0 label at the enrolled band ("2-3"); the honest claim label
  // ("≥2") needs θ and the bound flags, which only a measurement record keeps.
  const view = project(
    input({
      measuredFrom: null,
      revision: synthesisRevision({
        revisionReason: "baseline",
        measuredFromRevisionId: null,
        enrolledGrade: "3",
        targetCurriculumGrade: "3",
        discoveryCoverage: null,
        academicPlacements: {
          math: placement({
            targetGrade: "3",
            currentIndependentLevel: "3",
            currentSupportedLevel: "3",
            currentInstructionalLevel: "3",
            bandLabel: "2-3",
            precisionReason: "no_validated_cut_scores",
          }),
          // Nothing resolved: no label, no claim.
          reading: placement({ bandLabel: null, precisionReason: "no_theta" }),
        },
      }),
    }),
  );
  const math = placementOf(view, "math");
  assert.notEqual(math.precision.kind, "policy_band");
  assert.equal(math.precision.bandLabel, null, "the capped 1.0 label never becomes the claim's label");
  assert.deepEqual(
    { kind: math.precision.kind, storedPolicyLevel: math.precision.storedPolicyLevel, reason: math.precision.reason },
    { kind: "legacy_uncalibrated", storedPolicyLevel: "3", reason: "legacy_revision" },
  );
  assert.equal(math.bandLabel, "2-3", "the 1.0 field keeps the 1.0 label");
  assert.equal(math.calibration, "band");
  const reading = placementOf(view, "reading");
  assert.equal(reading.precision.kind, "unmeasured");
  assert.equal(reading.precision.reason, "no_evidence", "a claim-vocabulary reason, not the 1.0 one");
});

test("the governing revision's own measurement columns count when no measured-from row is found", () => {
  const view = project(
    input({
      measuredFrom: null,
      revision: synthesisRevision({ assessedAt: new Date(ASSESSED_AT), discoveryCoverage: null }),
    }),
  );
  assert.deepEqual(view.assessment, { assessedAt: ASSESSED_AT });
  const noDates = project(input({ measuredFrom: null, revision: synthesisRevision({ discoveryCoverage: null }) }));
  assert.equal(noDates.assessment, null, "never the synthesis row's review or creation date");
});

test("helpers: provenance summary counts only; professional review status unchanged", () => {
  assert.deepEqual(
    summarizeFieldProvenance({
      a: { evidenceIds: ["x", "y"], sourceRoles: ["parent"], contradiction: "range_published" },
      b: { evidenceIds: [], sourceRoles: ["teacher"], contradiction: "none" },
      c: "not-an-object",
    }),
    {
      a: { evidenceCount: 2, sourceRoles: ["parent"], contradiction: true },
      b: { evidenceCount: 0, sourceRoles: ["teacher"], contradiction: false },
    },
  );
  assert.equal(professionalReviewStatusFor({ reviewStatus: "approved", revisionReason: "baseline", reviewedBy: null }), "not_required");
  assert.equal(professionalReviewStatusFor({ reviewStatus: "approved", revisionReason: "evidence_synthesis", reviewedBy: "u" }), "approved");
  assert.equal(professionalReviewStatusFor({ reviewStatus: "pending_review", revisionReason: "baseline", reviewedBy: null }), "pending");
});

test("a row the current baseline writer composes projects its persisted measurement record: claim, counts, date, supports", () => {
  // Kernel estimates as `estimateSubjects` reports them (θ / SE server-side).
  const estimate = (subjectKey: string, theta: number, independentCount: number): SubjectEstimate => ({
    subjectKey,
    basis: "estimated",
    mode: "sgd",
    theta,
    standardError: 0.7,
    information: 2,
    independentCount,
    supportedCount: subjectKey === "math" ? 2 : 0,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
    estimatorVersion: SGD_ESTIMATOR_VERSION,
  });
  const subjectMeasurements = buildSubjectMeasurements({
    estimates: { math: estimate("math", -0.6, 8), reading: estimate("reading", 0.5, 6), science: estimate("science", -1.4, 5) },
    retestEvidence: {
      math: { attempted: 3, helped: 2, promptTypes: ["hint"], conditionKeys: ["hint_given"], helpedDifficulties: [-0.9, -0.8] },
    },
    enrolledBand: "7",
    artifacts: new Map(),
    bank: { bankId: "baseline-core", bankVersion: "v2.0.0", bankContentHash: null, contentLanguage: "en" },
    mode: "sgd",
    now: new Date(ASSESSED_AT),
  });
  const row = composeAdaptiveProfileRow({
    learnerId: LEARNER_ID,
    tenantId: "tenant-1",
    enrolledGradeRaw: "7",
    result: {
      finalTheta: -0.6,
      itemsAdministered: 16,
      profile: {
        modalityFit: [],
        processingSpeedMs: 8000,
        frustrationRate: 0.1,
        attentionRunLength: 12,
        thetaPlacement: -0.6,
        frustrationTolerance: "high",
      },
    },
    subjectMeasurements,
    retestSummaries: { math: { attempted: 3, helped: 2, supportBoost: false } },
    readingDifficulty: false,
    now: ASSESSED_AT,
    assessedAt: ASSESSED_AT,
    assessmentMethod: "adaptive-baseline-3pl/test",
    calibrationVersion: "baseline-core@v2.0.0",
  });
  assert.ok(row);
  const view = project(
    input({
      measuredFrom: null,
      bundleContributors: null,
      revision: {
        ...row,
        id: REVISION_ID,
        profileVersion: 1,
        curriculumFramework: "AIVO",
        fieldProvenance: {},
        synthesisProfile: {},
        reviewStatus: "approved",
        reviewedBy: null,
        reviewedAt: null,
        guardianReviewStatus: "pending",
        createdAt: new Date(ASSESSED_AT),
      } as unknown as FamilyProjectionRevision,
    }),
  );
  assert.deepEqual(view.academicPlacements.map((p) => p.subjectKey).sort(), ["math", "reading", "science"]);
  for (const p of view.academicPlacements) {
    const recorded = subjectMeasurements[p.subjectKey].record;
    // The writer's persisted record IS the claim (no pinned artifact ⇒ the
    // uncapped policy band) — never the record-less legacy projection.
    assert.equal(p.precision.kind, "policy_band", p.subjectKey);
    assert.deepEqual(p.precision, recorded.claim, p.subjectKey);
    assert.deepEqual(
      p.estimate,
      {
        independentCount: recorded.independentCount,
        supportedCount: recorded.supportedCount,
        evidenceCount: recorded.independentCount + recorded.supportedCount,
      },
      p.subjectKey,
    );
    assert.equal(p.evidence.sufficiency, recorded.sufficiency.level, p.subjectKey);
    assert.equal(p.evidence.assessedAt, ASSESSED_AT, p.subjectKey);
    assert.equal(p.confidence, null, p.subjectKey);
    assert.equal(p.source, "baseline", p.subjectKey);
  }
  assert.deepEqual(placementOf(view, "math").supportedEvidence, { conditionKeys: ["hint_given"] });
  assert.equal(placementOf(view, "reading").supportedEvidence, null);
  assert.equal(placementOf(view, "science").baselineScope, "out_of_blueprint");
  // θ / SE / lineage stay on the server.
  const wire = JSON.stringify(view);
  for (const key of ['"theta"', '"standardError"', '"information"', '"lineage"', '"measurement"', '"operational"']) {
    assert.equal(wire.includes(key), false, key);
  }
  assert.equal(view.professionalReviewStatus, "not_required");
  assert.equal(view.discovery.basis, "legacy_inferred");
  assert.equal(view.discovery.status, "complete");
});

test("the care-team view reads the SAME measuring revision: coverage states and evidence dates match the family view", () => {
  // A synthesis revision with NO coverage of its own, whose measured-from
  // baseline carries the persisted coverage and the measurement date.
  const measuredFrom = {
    id: BASELINE_REVISION_ID,
    assessedAt: new Date(ASSESSED_AT),
    assessmentStartedAt: new Date(STARTED_AT),
    sourceBaselineSessionId: SESSION_ID,
    discoveryCoverage: persistedCoverage,
  };
  const revision = synthesisRevision({
    discoveryCoverage: null,
    academicPlacements: {
      math: placement({ lastUpdatedAt: "2026-09-21T08:00:00.000Z" }),
      reading: placement({ lastUpdatedAt: "2026-09-21T08:00:00.000Z" }),
      writing: placement({ lastUpdatedAt: "2026-09-21T08:00:00.000Z" }),
    },
  });
  const family = project(input({ revision, measuredFrom }));
  // Every tier a care-team role can hold (the v1 groups are always withheld).
  const allTiers = Object.fromEntries(
    OMITTED_GROUPS.map((g) => [g, ["academic_levels", "communication_dimensions", "sel_skills", "clinical_supports"].includes(g)]),
  );
  const team = projectCareTeamView(revision, { name: "Ada" }, { audience: "teacher", fingerprint: "f".repeat(16), tiers: allTiers }, NOW, {
    measuredFrom,
  });
  const teamParsed = roleScopedPlacementSummarySchema.safeParse(team);
  assert.ok(teamParsed.success, JSON.stringify(teamParsed.success ? null : teamParsed.error.issues));

  assert.equal(family.discovery.basis, "persisted");
  assert.deepEqual(
    team.areas.map((a) => [a.key, a.evidence.state]),
    family.discovery.areas.map((a) => [a.key, a.state]),
    "the two views never derive area states two ways",
  );
  // Evidence dates: the measuring baseline's, never the synthesis row's placement stamp.
  assert.equal(placementOf(family, "math").evidence.assessedAt, ASSESSED_AT);
  assert.equal(team.areas.find((a) => a.key === "math")?.evidence.assessedAt, ASSESSED_AT);
  assert.equal(team.areas.find((a) => a.key === "ela")?.evidence.assessedAt, ASSESSED_AT);

  // Without the measured-from row both views fall back to the governing row's
  // own columns and the legacy rule — again the same states.
  const familyLegacy = project(input({ revision, measuredFrom: null }));
  const teamLegacy = projectCareTeamView(revision, { name: "Ada" }, { audience: "teacher", fingerprint: "f".repeat(16), tiers: allTiers }, NOW);
  assert.deepEqual(
    teamLegacy.areas.map((a) => [a.key, a.evidence.state]),
    familyLegacy.discovery.areas.map((a) => [a.key, a.state]),
  );
  // A legacy placement's evidence ages from its own stamp in both views.
  assert.equal(teamLegacy.areas.find((a) => a.key === "math")?.evidence.assessedAt, "2026-09-21T08:00:00.000Z");
});

test("a stored section that fails its schema is reported (paths and codes), never a silent null", () => {
  const sections: Array<[string, ProjectionIssue[]]> = [];
  const measured = {
    measure: { id: "aivo-slp-classroom-communication", version: "1.0.0", kind: "external_assessment" },
    dimensions: [{ key: "receptive", level: "follows_multi_step_directions_with_visuals", independent: true }],
    accessMode: "speech_with_aac_backup",
    supports: ["Visual directions"],
    evidence: { taskCount: 0, sources: ["slp"], assessedAt: "2026-09-18T14:00:00Z" },
  };
  const base = synthesisRevision();
  const drifted = synthesisRevision({
    speechProfile: { ...measured, grade: "3" },
    synthesisProfile: {
      ...(base.synthesisProfile as Record<string, unknown>),
      // A synthesizer shape drift: a non-string communication form.
      communicationProfile: { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [{ setting: "home", forms: [3], sourceRole: "parent" }] },
    },
  });
  const view = projectFamilyLearningProfile(input({ revision: drifted }), {
    onInvalidProfileSection: (section, issues) => sections.push([section, issues]),
  });
  assert.ok(familyLearningProfileViewV2_1Schema.safeParse(view).success);
  assert.equal(view.communicationProfile, null);
  assert.equal(view.reportedCommunication, null);
  assert.deepEqual(sections.map(([s]) => s).sort(), ["reportedCommunication", "speechProfile"]);
  for (const [, issues] of sections) {
    assert.ok(issues.length > 0 && issues.every((i) => typeof i.path === "string" && typeof i.code === "string"));
  }
  assert.equal(JSON.stringify(sections).includes("Visual directions"), false, "never the offending values");

  // Absent sections (no producer wrote one) are not drift.
  const quiet: unknown[] = [];
  projectFamilyLearningProfile(input({ revision: synthesisRevision({ synthesisProfile: {} }) }), {
    onInvalidProfileSection: (...args) => quiet.push(args),
  });
  assert.deepEqual(quiet, []);

  // The care-team projector reports the same drift.
  const teamSections: string[] = [];
  // Every tier a care-team role can hold (the v1 groups are always withheld).
  const allTiers = Object.fromEntries(
    OMITTED_GROUPS.map((g) => [g, ["academic_levels", "communication_dimensions", "sel_skills", "clinical_supports"].includes(g)]),
  );
  const team = projectCareTeamView(drifted, { name: "Ada" }, { audience: "therapist", fingerprint: "f".repeat(16), tiers: allTiers }, NOW, {
    onInvalidProfileSection: (section) => teamSections.push(section),
  });
  assert.equal(team.communication, null);
  assert.deepEqual(teamSections, ["speechProfile"]);
});
