/**
 * Care-team projection (pure, no DB) — services/family-profile-projection.ts.
 *
 * Pins the allowlist and the four-area rules of RoleScopedPlacementSummary:
 * exactly four areas in contract order, placements mapped only through
 * `discoveryAreaForSubject` (science / academic "social" never become an
 * area result), ELA levels only when BOTH subdomains are evidenced (never
 * reading-as-ELA), tier-gated levels / clinical supports / measured Speech
 * dimensions / SEL strengths, `omitted` naming every withheld group, and
 * nothing adult-private (guardian notes, review notes, provenance,
 * parent-reported context) on the wire whatever the revision carries. The
 * legacy area states match the contracts legacy rule for every key set, an
 * invalid persisted coverage is reported (never silently replaced), reading
 * demand is never sent in v1 (its only governed value is the withheld
 * independent level), and a blank name still projects.
 * Every output is checked against the contracts Zod schema.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OMITTED_GROUPS, legacyInferredCoverage, type OmittedGroup } from "@aivo/aivo-intelligence-contracts";
import { roleScopedPlacementSummarySchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  CARE_TEAM_LEARNER_LABEL_FALLBACK,
  careTeamLearnerLabel,
  projectCareTeamView,
  type CareTeamProjectionRevision,
  type ProjectionIssue,
} from "../src/services/family-profile-projection.js";

const NOW = new Date("2026-09-25T12:00:00.000Z");
const MEASURED_AT = "2026-09-01T10:00:00.000Z";
const WRITING_AT = "2026-08-20T10:00:00.000Z";

const placement = (target: string, instructional: string, at = MEASURED_AT) => ({
  targetGrade: target,
  currentIndependentLevel: "INDEPENDENT-LEVEL-SENTINEL",
  currentSupportedLevel: "SUPPORTED-LEVEL-SENTINEL",
  currentInstructionalLevel: instructional,
  confidence: 0.7,
  evidenceSources: ["baseline_adaptive"],
  lastUpdatedAt: at,
  calibration: "band",
  bandLabel: "4-6",
});

/** A revision row carrying everything a raw revision can carry — adult-private fields included. */
function revision(overrides: Partial<CareTeamProjectionRevision> & Record<string, unknown> = {}): CareTeamProjectionRevision {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    profileVersion: 3,
    academicPlacements: {
      math: placement("7", "6"),
      reading: placement("7", "5"),
      writing: placement("7", "4", WRITING_AT),
      science: placement("7", "9"),
      social: placement("7", "8"),
    },
    accessProfile: {
      requiresReadAloud: true,
      audioSupportRequired: false,
      requiresVisualSchedule: true,
      instructionChunkSize: "short",
      processingTimeMultiplier: 1.5,
      readingAccessLevel: "5",
    },
    accommodations: [
      { source: "baseline", accommodation: "Directions read aloud", required: false, confidence: 0.8 },
      { source: "iep", accommodation: "IEP extended time", required: true, confidence: 1 },
      { source: "therapist", accommodation: "Therapist AAC board", required: true, confidence: 1 },
    ],
    reviewedAt: null,
    effectiveAt: new Date("2026-09-02T00:00:00.000Z"),
    createdAt: new Date("2026-09-02T00:00:00.000Z"),
    // Adult-private fields a raw row carries — never allowlisted.
    guardianReviewNote: "GUARDIAN-PRIVATE-NOTE",
    reviewNote: "REVIEWER-PRIVATE-NOTE",
    fieldProvenance: { "accessProfile.responseMode": { evidenceIds: ["EVIDENCE-ID-SECRET"], sourceRoles: ["parent"] } },
    evidenceProvenance: [{ source: "PROVENANCE-SECRET" }],
    synthesisProfile: {
      communicationProfile: { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [] },
      strengths: ["SYNTHESIS-STRENGTH"],
      regulationSupports: ["SYNTHESIS-REGULATION"],
      reportedContext: [{ label: "PARENT-REPORTED-DIAGNOSIS", reportedByRole: "parent", evidenceIds: [], verificationStatus: "unverified_report" }],
    },
    ...overrides,
  } as CareTeamProjectionRevision;
}

function tiers(granted: OmittedGroup[]): Record<OmittedGroup, boolean> {
  return Object.fromEntries(OMITTED_GROUPS.map((g) => [g, granted.includes(g)])) as Record<OmittedGroup, boolean>;
}

const TEACHER_TIERS = tiers(["academic_levels", "communication_dimensions", "sel_skills", "clinical_supports"]);

function project(rev: CareTeamProjectionRevision, audience: string, t: Record<OmittedGroup, boolean>) {
  const summary = projectCareTeamView(rev, { name: "Ada Lovelace" }, { audience, fingerprint: "0123456789abcdef", tiers: t }, NOW);
  const parsed = roleScopedPlacementSummarySchema.safeParse(summary);
  assert.equal(parsed.success, true, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  return summary;
}

const SENTINELS = [
  "GUARDIAN-PRIVATE-NOTE",
  "REVIEWER-PRIVATE-NOTE",
  "EVIDENCE-ID-SECRET",
  "PROVENANCE-SECRET",
  "PARENT-REPORTED-DIAGNOSIS",
  "SYNTHESIS-STRENGTH",
  "SYNTHESIS-REGULATION",
  "INDEPENDENT-LEVEL-SENTINEL",
  "SUPPORTED-LEVEL-SENTINEL",
  "Lovelace",
];

test("teacher: four areas in contract order, levels from evidenced sections, no adult-private field", () => {
  const s = project(revision(), "teacher", TEACHER_TIERS);
  assert.equal(s.role, "teacher");
  assert.equal(s.learnerLabel, "Ada");
  assert.deepEqual(s.areas.map((a) => a.key), ["math", "ela", "speech", "sel"]);
  const [math, ela, speech, sel] = s.areas;
  assert.deepEqual([math.classTarget, math.instructionalStart], ["7", "6"]);
  // Both ELA subdomains evidenced (legacy: provisional each): the start is the LOWER one.
  assert.deepEqual([ela.classTarget, ela.instructionalStart], ["7", "4"]);
  assert.equal(ela.evidence.state, "provisional");
  // The oldest evidence date backing the ELA levels (writing's).
  assert.equal(ela.evidence.assessedAt, WRITING_AT);
  assert.equal(math.evidence.assessedAt, MEASURED_AT);
  // Academic `social` is never an SEL result; science is no area at all.
  assert.equal(sel.evidence.state, "not_started");
  assert.equal(sel.classTarget, null);
  assert.equal(speech.instructionalStart, null);
  assert.equal(JSON.stringify(s).includes('"9"'), false, "science placement never projected");
  assert.deepEqual(s.omitted, ["independent_vs_supported", "guardian_notes", "evidence_provenance"]);
  assert.equal(s.readingDemand, null);
  assert.equal(s.approvedAt, "2026-09-02T00:00:00.000Z");
  assert.deepEqual(s.authorization, { audience: "teacher", fingerprint: "0123456789abcdef" });
  // Access supports as catalog keys + base and (clinical tier) clinical accommodations.
  assert.deepEqual(math.supports, [
    "read_aloud",
    "visual_schedule",
    "short_instruction_chunks",
    "extended_processing_time",
    "Directions read aloud",
    "IEP extended time",
    "Therapist AAC board",
  ]);
  const wire = JSON.stringify(s);
  for (const sentinel of SENTINELS) assert.equal(wire.includes(sentinel), false, sentinel);
  // No Speech/SEL section is fabricated from the 1.0 adult-reported synthesis.
  assert.equal(s.communication, null);
  assert.equal(s.sel, null);
});

test("reading without writing: ELA says so by state and carries no level (never reading-as-ELA)", () => {
  const rev = revision({ academicPlacements: { math: placement("7", "6"), reading: placement("7", "5") } });
  const s = project(rev, "teacher", TEACHER_TIERS);
  const ela = s.areas[1];
  assert.equal(ela.key, "ela");
  assert.equal(ela.evidence.state, "not_started", "ELA roll-up takes writing's not_started");
  assert.equal(ela.classTarget, null);
  assert.equal(ela.instructionalStart, null, "reading's 5 is never presented as ELA's start");
  assert.equal(ela.evidence.assessedAt, null);
  assert.equal(s.areas[0].instructionalStart, "6");
});

test("an umbrella `ela` placement is the historical reading key, never writing", () => {
  const rev = revision({ academicPlacements: { ela: placement("7", "5"), writing: placement("7", "6") } });
  const s = project(rev, "teacher", TEACHER_TIERS);
  assert.deepEqual([s.areas[1].evidence.state, s.areas[1].instructionalStart], ["provisional", "5"]);
  const umbrellaOnly = project(revision({ academicPlacements: { ela: placement("7", "5") } }), "teacher", TEACHER_TIERS);
  assert.deepEqual([umbrellaOnly.areas[1].evidence.state, umbrellaOnly.areas[1].instructionalStart], ["not_started", null]);
});

test("caregiver is supports-only: no class target, start or reading demand; academic_levels omitted", () => {
  // Even a caregiver decision that (wrongly) carried academic_levels cannot
  // pass the contract; the route's tiers never grant it (careTeamTiers).
  const s = project(revision(), "caregiver", tiers(["communication_dimensions", "sel_skills"]));
  for (const area of s.areas) {
    assert.equal(area.classTarget, null);
    assert.equal(area.instructionalStart, null);
  }
  assert.equal(s.readingDemand, null);
  assert.deepEqual(s.omitted, [
    "academic_levels",
    "independent_vs_supported",
    "guardian_notes",
    "evidence_provenance",
    "clinical_supports",
  ]);
  // Supports stay; the clinical (IEP / therapist-sourced) accommodations do not.
  assert.ok(s.areas[0].supports.includes("Directions read aloud"));
  assert.equal(s.areas[0].supports.includes("IEP extended time"), false);
  assert.equal(s.areas[0].supports.includes("Therapist AAC board"), false);
  // Evidence states and dates are not level data: still present.
  assert.equal(s.areas[0].evidence.state, "provisional");
});

test("persisted coverage wins over the legacy rule: an insufficient math section shows no level", () => {
  const coverage = {
    bundleId: "22222222-2222-4222-8222-222222222222",
    coverageBlueprintVersion: "discovery-coverage/1",
    coverageBlueprintHash: `sha256:${"b".repeat(64)}`,
    status: "complete",
    resumable: false,
    breaksTaken: 0,
    basis: "persisted",
    areas: [
      { key: "math", state: "insufficient", reason: "finalized_early", itemsIndependent: 2, itemsNeeded: 4 },
      {
        key: "ela",
        state: "sufficient",
        reason: "stopped_precise",
        itemsIndependent: 10,
        itemsNeeded: 8,
        subdomains: [
          { key: "reading", state: "sufficient", reason: "stopped_precise", itemsIndependent: 5, itemsNeeded: 4 },
          { key: "writing", state: "sufficient", reason: "stopped_precise", itemsIndependent: 5, itemsNeeded: 4 },
        ],
      },
      { key: "speech", state: "unsupported", reason: "no_reviewed_speech_tasks", itemsIndependent: 0, itemsNeeded: 0 },
      { key: "sel", state: "deferred", reason: "deferred_by_adult", itemsIndependent: 0, itemsNeeded: 4 },
    ],
    evaluatedAt: "2026-09-01T11:00:00.000Z",
  };
  const s = project(revision({ discoveryCoverage: coverage }), "teacher", TEACHER_TIERS);
  const [math, ela, speech, sel] = s.areas;
  assert.deepEqual([math.evidence.state, math.classTarget, math.instructionalStart], ["insufficient", null, null]);
  assert.deepEqual([ela.evidence.state, ela.instructionalStart], ["sufficient", "4"]);
  assert.equal(speech.evidence.state, "unsupported");
  assert.equal(sel.evidence.state, "deferred");
  // An invalid persisted value is not trusted: the legacy rule decides —
  // and the drift is REPORTED (paths and codes only), never silent.
  const reported: ProjectionIssue[][] = [];
  const bad = { ...coverage, areas: [{ ...coverage.areas[0], state: "BAD-STATE-VALUE" }, ...coverage.areas.slice(1)] };
  const invalid = projectCareTeamView(
    revision({ discoveryCoverage: bad }),
    { name: "Ada" },
    { audience: "teacher", fingerprint: "0123456789abcdef", tiers: TEACHER_TIERS },
    NOW,
    { onInvalidPersistedCoverage: (issues) => reported.push(issues) },
  );
  assert.equal(roleScopedPlacementSummarySchema.safeParse(invalid).success, true);
  assert.equal(invalid.areas[0].evidence.state, "provisional");
  assert.equal(reported.length, 1, "invalid persisted coverage is reported once");
  assert.ok(reported[0].some((i) => i.path === "areas.0.state"), JSON.stringify(reported[0]));
  assert.equal(JSON.stringify(reported).includes("BAD-STATE-VALUE"), false, "issues carry no values");
  // A legacy row (no persisted coverage at all) is not drift: nothing reported.
  for (const legacy of [undefined, null]) {
    projectCareTeamView(
      revision({ discoveryCoverage: legacy }),
      { name: "Ada" },
      { audience: "teacher", fingerprint: "0123456789abcdef", tiers: TEACHER_TIERS },
      NOW,
      { onInvalidPersistedCoverage: (issues) => reported.push(issues) },
    );
  }
  assert.equal(reported.length, 1);
});

test("legacy area states match THE contracts legacy rule for every placement key set", () => {
  // Every subset of these spellings — canonical keys, the ELA umbrella, an
  // alias, academic speech/social, and non-Discovery subjects.
  const keys = ["math", "reading", "writing", "ela", "english", "speech", "social", "science", "social_studies"];
  const ctx = {
    bundleId: "legacy-parity",
    coverageBlueprintVersion: "legacy_inferred",
    coverageBlueprintHash: `sha256:${"0".repeat(64)}`,
    status: "complete" as const,
    resumable: false,
    breaksTaken: 0,
    evaluatedAt: NOW.toISOString(),
    itemsNeeded: { math: 4, "ela.reading": 4, "ela.writing": 4, speech: 4, sel: 4 },
  };
  for (let mask = 0; mask < 1 << keys.length; mask += 1) {
    const subset = keys.filter((_, i) => (mask & (1 << i)) !== 0);
    const placements = Object.fromEntries(subset.map((k) => [k, placement("7", "5")]));
    const s = project(revision({ academicPlacements: placements }), "teacher", TEACHER_TIERS);
    const expected = legacyInferredCoverage(subset, ctx).areas.map((a) => a.state);
    assert.deepEqual(s.areas.map((a) => a.evidence.state), expected, subset.join(","));
  }
});

test("reading demand is never sent in v1: its only governed value is the withheld independent level", () => {
  // Writer-faithful: the baseline writer (adaptive-profile-writer) sets
  // accessProfile.readingAccessLevel to the reading placement's INDEPENDENT
  // level — a group every care-team role has in `omitted` in v1.
  const writerFaithful = (independent: string) =>
    revision({
      academicPlacements: {
        math: placement("7", "6"),
        reading: { ...placement("7", "5"), currentIndependentLevel: independent },
        writing: placement("7", "4", WRITING_AT),
      },
      accessProfile: { requiresReadAloud: true, readingAccessLevel: independent },
    });
  for (const independent of ["3", "K", "not_assessed"]) {
    for (const [audience, t] of [
      ["teacher", TEACHER_TIERS],
      ["therapist", TEACHER_TIERS],
      ["caregiver", tiers(["communication_dimensions", "sel_skills", "clinical_supports"])],
    ] as const) {
      const s = project(writerFaithful(independent), audience, t);
      assert.equal(s.readingDemand, null, `${audience} ${independent}`);
      assert.ok(s.omitted.includes("independent_vs_supported"), audience);
      assert.equal(JSON.stringify(s).includes(`"${independent}"`), false, `${audience} received the independent level ${independent}`);
    }
  }
});

test("a blank learner name still projects a valid summary with the neutral label", () => {
  for (const name of ["", "   ", null]) {
    assert.equal(careTeamLearnerLabel(name), CARE_TEAM_LEARNER_LABEL_FALLBACK);
    const summary = projectCareTeamView(
      revision(),
      { name },
      { audience: "teacher", fingerprint: "0123456789abcdef", tiers: TEACHER_TIERS },
      NOW,
    );
    const parsed = roleScopedPlacementSummarySchema.safeParse(summary);
    assert.equal(parsed.success, true, parsed.success ? "" : JSON.stringify(parsed.error.issues));
    assert.equal(summary.learnerLabel, CARE_TEAM_LEARNER_LABEL_FALLBACK);
  }
  assert.equal(careTeamLearnerLabel("  Ada  Lovelace "), "Ada");
});

test("governed Speech / SEL sections: dimensions and strengths only per tier, supports always", () => {
  const speechProfile = {
    measure: { id: "slp-measure-1", version: "1", kind: "external_assessment" },
    dimensions: [
      { key: "receptive", level: "age_expected", independent: true },
      { key: "expressive", level: "emerging", note: "SLP-PRIVATE-NOTE", independent: false },
    ],
    accessMode: "aac_device",
    supports: ["visual_choice_board"],
    evidence: { taskCount: 3, sources: ["slp"], assessedAt: "2026-08-15T09:00:00.000Z" },
  };
  const selProfile = {
    strengths: ["helps_peers"],
    skills: [{ key: "regulation", description: "SEL-OBSERVATION-TEXT", sources: [{ role: "teacher", setting: "class", observedAt: "2026-08-10T09:00:00.000Z" }] }],
    supports: ["calm_corner"],
    observedAt: "2026-08-10T09:00:00.000Z",
  };
  const rev = revision({ speechProfile, selProfile });

  const full = project(rev, "therapist", TEACHER_TIERS);
  assert.deepEqual(full.communication, {
    dimensions: [
      { key: "receptive", level: "age_expected" },
      { key: "expressive", level: "emerging" },
    ],
    accessMode: "aac_device",
    measureId: "slp-measure-1",
  });
  assert.deepEqual(full.sel, { supports: ["calm_corner"], strengths: ["helps_peers"] });
  assert.deepEqual(full.areas[2].supports, ["visual_choice_board"]);
  assert.equal(full.areas[2].evidence.assessedAt, "2026-08-15T09:00:00.000Z");
  assert.deepEqual(full.areas[3].supports, ["calm_corner"]);
  assert.equal(full.areas[3].evidence.assessedAt, "2026-08-10T09:00:00.000Z");
  const wire = JSON.stringify(full);
  assert.equal(wire.includes("SLP-PRIVATE-NOTE"), false);
  assert.equal(wire.includes("SEL-OBSERVATION-TEXT"), false);

  const narrowed = project(rev, "therapist", tiers(["academic_levels"]));
  assert.deepEqual(narrowed.communication?.dimensions, []);
  assert.equal(narrowed.communication?.accessMode, "aac_device");
  assert.deepEqual(narrowed.sel, { supports: ["calm_corner"], strengths: null });
  assert.ok(narrowed.omitted.includes("communication_dimensions"));
  assert.ok(narrowed.omitted.includes("sel_skills"));
  assert.ok(narrowed.omitted.includes("clinical_supports"));
});

test("recommendation-approved accommodations reach the supports: canonical entries and legacy { token } rows (D-D)", () => {
  // A parent-approved recommendation is non-clinical: every tier sees it.
  // Pre-D-D revisions stored it as `{ token }` — history is append-only, so
  // the reader takes the name from `token` when `accommodation` is absent.
  const rev = revision({
    accommodations: [
      { source: "parent_approved_recommendation", accommodation: "graphic_organizer", required: false, confidence: 0.7, recommendationId: "r-1" },
      { token: "large_print", source: "parent_approved_recommendation", required: false, recommendationId: "r-0" },
      { source: "iep", accommodation: "IEP extended time", required: true, confidence: 1 },
    ],
  });
  const caregiver = project(rev, "caregiver", tiers(["communication_dimensions", "sel_skills"]));
  assert.ok(caregiver.areas[0].supports.includes("graphic_organizer"));
  assert.ok(caregiver.areas[0].supports.includes("large_print"));
  assert.equal(caregiver.areas[0].supports.includes("IEP extended time"), false);
});

test("a non-care-team audience cannot be projected", () => {
  assert.throws(
    () => projectCareTeamView(revision(), { name: "Ada" }, { audience: "guardian", fingerprint: "x", tiers: TEACHER_TIERS }, NOW),
    /care-team audience/,
  );
});
