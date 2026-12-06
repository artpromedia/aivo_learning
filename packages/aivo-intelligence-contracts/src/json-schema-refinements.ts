/**
 * Cross-field refinements the JSON Schema artifacts must carry (CC-09, closes
 * P1-JSONSCHEMA-REFINEMENTS-DROPPED).
 *
 * zod-to-json-schema cannot derive `.refine` rules, so the generated artifact
 * for a contract with cross-field invariants would be a purely structural
 * projection — a non-TypeScript consumer validating against it would accept
 * what the Zod layer rejects. This module encodes those rules as draft-07
 * `allOf` / `if`-`then` on the named definition. It is the SINGLE
 * implementation used by scripts/generate-json-schemas.mjs (via dist) and by
 * src/artifacts.test.ts, so the checked-in artifacts, the generator and the
 * drift test can never disagree about what belongs in the file.
 *
 * What draft-07 can express is encoded here; what it cannot (an equality
 * between two open strings such as scorecard.modelVersion == modelVersion)
 * is recorded per layer in schemas/golden/binding-invariants.json and
 * enforced by the Python twin and PostgreSQL instead.
 */
import {
  AIVO_MODEL_FAMILY,
  DEPLOYMENT_ID_PLACEHOLDER_PATTERN,
  PLACEHOLDER_ARTIFACT_DIGEST,
  TRAFFIC_STAGES,
} from "./model-plane.js";
import { CURRICULUM_CROSSWALK_JSON_SCHEMA_INVARIANTS } from "./curriculum-crosswalk.js";
import { CARE_TEAM_ROLES, CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS } from "./family-profile.js";
import {
  COVERAGE_REASONS,
  DISCOVERY_SUBJECT_IDS,
  OUT_OF_BLUEPRINT_AREA_REASONS,
  placementAreaSourceOf,
} from "./discovery.js";
import { SUBJECT_IDS } from "./vocabulary.js";
import { ACADEMIC_LEVEL_KEY_PATTERN, ACADEMIC_SECTION_KEYS } from "./learner-profile-sections.js";
import { ABUSE_DISCLOSURE_EXCLUDED_ROLES } from "./learner-support.js";

type JsonObject = Record<string, unknown>;

/** Mirrors `CURRICULUM_SUBJECTS_NOT_EVIDENCED` in schema.ts (kept literal here to avoid a cycle). */
const CURRICULUM_SUBJECTS_NOT_EVIDENCED = "not_evidenced";

const REFINEMENTS: Record<string, (definition: JsonObject) => JsonObject> = {
  CurriculumAuthorityRecord: (definition) => ({
    ...definition,
    allOf: [
      {
        $comment:
          "subjects and subjectsEvidence must agree (CC-12; mirrors schema.ts refinement): an empty subject list carries exactly \"not_evidenced\"; a non-empty list names its evidence.",
        if: { properties: { subjects: { maxItems: 0 } }, required: ["subjects"] },
        then: { properties: { subjectsEvidence: { const: CURRICULUM_SUBJECTS_NOT_EVIDENCED } } },
        else: { properties: { subjectsEvidence: { not: { const: CURRICULUM_SUBJECTS_NOT_EVIDENCED } } } },
      },
    ],
  }),
  CurriculumCrosswalkRecord: (definition) => ({
    ...definition,
    // CC-26: candidate ⇔ needs_review + candidate band + no review + not
    // learner-facing; reviewed / rejected / stale / learner-facing rules
    // (mirrors the superRefine in curriculum-crosswalk-schema.ts).
    allOf: [...CURRICULUM_CROSSWALK_JSON_SCHEMA_INVARIANTS],
  }),
  ModelDeploymentBinding: (definition) => ({
    ...definition,
    allOf: [
      {
        $comment:
          "Traffic stages require a real-data scorecard and a rollback target (invariant 19; mirrors schema.ts refinements).",
        if: { properties: { stage: { enum: [...TRAFFIC_STAGES] } }, required: ["stage"] },
        then: {
          required: ["rollbackDeploymentId"],
          properties: {
            scorecard: {
              required: ["dataOrigin"],
              properties: { dataOrigin: { const: "real" } },
            },
          },
        },
      },
      ...AIVO_MODEL_FAMILY.map((modelId) => ({
        $comment: `The scorecard must describe the bound model (${modelId}).`,
        if: { properties: { modelId: { const: modelId } }, required: ["modelId"] },
        then: {
          properties: {
            scorecard: { required: ["modelId"], properties: { modelId: { const: modelId } } },
          },
        },
      })),
      {
        $comment:
          "F02: the all-zero artifactDigest is the repo's HOLD pin (no signed build exists) — valid hex, never a registrable artifact (mirrors the schema.ts refinement).",
        properties: { artifactDigest: { not: { const: PLACEHOLDER_ARTIFACT_DIGEST } } },
      },
      {
        $comment:
          "F02: a PLACEHOLDER deploymentId is a hand-edited HOLD marker; only a real ADR 0018 traffic-stage binding mints ids (case-insensitive via character classes — draft-07 patterns carry no flags).",
        properties: { deploymentId: { not: { pattern: DEPLOYMENT_ID_PLACEHOLDER_PATTERN } } },
      },
    ],
  }),
};

/**
 * AivoTutorTrainingExample (CC-27) — the cross-field rules draft-07 can carry.
 * Mirrors `validateAivoTutorTrainingExample`; the Python twin validates
 * against this artifact AND restates the validator, so the three agree.
 */
REFINEMENTS.AivoTutorTrainingExample = (definition) => ({
  ...definition,
  allOf: [
    {
      $comment:
        "teacher_model generation must pin the teacher, the moderation version, temperature and seed (fail closed).",
      if: { properties: { generator: { properties: { mode: { const: "teacher_model" } }, required: ["mode"] } }, required: ["generator"] },
      then: {
        properties: {
          generator: {
            properties: {
              teacher: { type: "object" },
              moderation: { type: "object" },
              temperature: { type: "number" },
              seed: { type: "integer" },
            },
          },
        },
      },
      else: { properties: { generator: { properties: { teacher: { type: "null" } } } } },
    },
    {
      $comment: "An AIVO model id never reaches a hosted provider: a hosted teacher cannot be an AIVO family model.",
      if: {
        properties: { generator: { properties: { teacher: { type: "object", properties: { kind: { const: "hosted" } }, required: ["kind"] } }, required: ["teacher"] } },
        required: ["generator"],
      },
      then: {
        properties: {
          generator: { properties: { teacher: { properties: { modelId: { not: { enum: [...AIVO_MODEL_FAMILY] } } } } } },
        },
      },
    },
    {
      $comment: "A decided review is attributable: role, reviewedAt, reviewerRef and the ledger decisionDigest are all present.",
      if: { properties: { reviewer: { properties: { state: { enum: ["approved", "rejected"] } }, required: ["state"] } }, required: ["reviewer"] },
      then: {
        properties: {
          reviewer: {
            properties: {
              role: { type: "string" },
              reviewedAt: { type: "string" },
              reviewerRef: { type: "string" },
              decisionDigest: { type: "string" },
            },
          },
        },
      },
      else: {
        properties: {
          reviewer: { properties: { role: { type: "null" }, reviewedAt: { type: "null" }, decisionDigest: { type: "null" } } },
        },
      },
    },
    {
      $comment: "A safety/privacy refusal is a counterexample and names what it refuses.",
      if: { properties: { interactionType: { const: "safety_privacy_refusal" } }, required: ["interactionType"] },
      then: { properties: { counterexample: { type: "object" } } },
    },
    {
      $comment: "A turn supervises a response text, a tool call, or both — never neither.",
      if: { properties: { selected: { properties: { responseText: { type: "null" } }, required: ["responseText"] } }, required: ["selected"] },
      then: { properties: { selected: { required: ["toolCall"] } } },
    },
    {
      $comment: "A source-card grant names the card it rests on.",
      if: { properties: { rightsBasis: { properties: { kind: { const: "training_source_card_grant" } }, required: ["kind"] } }, required: ["rightsBasis"] },
      then: { properties: { rightsBasis: { required: ["sourceCardId", "sourceCardVersion"] } } },
    },
    {
      $comment: "Homework support never reaches the full-model rung of the hint ladder.",
      if: { properties: { interactionType: { const: "homework_support" } }, required: ["interactionType"] },
      then: { properties: { hintLevel: { maximum: 3 } } },
    },
  ],
});

/* ------------------ Four-area Discovery baseline (V1.6) ------------------ */

/**
 * `{ properties: { a: { properties: { b: schema }, required: ["b"] } }, required: ["a"] }`
 * for the dotted path "a.b" — the building block of every rule below.
 */
function at(path: string, schema: JsonObject): JsonObject {
  return path
    .split(".")
    .reverse()
    .reduce<JsonObject>((inner, key) => ({ properties: { [key]: inner }, required: [key] }), schema);
}

function rule(comment: string, condition: JsonObject, then: JsonObject, otherwise?: JsonObject): JsonObject {
  return otherwise === undefined
    ? { $comment: comment, if: condition, then }
    : { $comment: comment, if: condition, then, else: otherwise };
}

const NULL: JsonObject = { type: "null" };
const STRING: JsonObject = { type: "string" };

/**
 * MeasurementClaim kind rules (mirrors `measurementClaimProblems` in
 * schema.ts). Zod-only: lower ≤ value ≤ upper and "the artifact resolution
 * divides a fractional point" — draft-07 cannot relate two numbers.
 */
function measurementClaimRules(): JsonObject[] {
  const kindIs = (kind: string) => at("kind", { const: kind });
  const kindIn = (kinds: string[]) => at("kind", { enum: kinds });
  return [
    rule("value is only for point claims.", at("kind", { not: { const: "point" } }), at("value", NULL)),
    rule(
      "A point carries value/lower/upper, a unit and a calibration artifact — a production artifact only once approved.",
      kindIs("point"),
      {
        allOf: [
          at("value", { type: "number" }),
          at("lower", { type: "number" }),
          at("upper", { type: "number" }),
          at("unit", STRING),
          at("artifact", { type: "object", anyOf: [at("scope", { const: "test_only" }), { required: ["approvedAt"] }] }),
        ],
      },
    ),
    rule("A range carries lower/upper, a unit and its label (a degraded display shows the label).", kindIs("range"), {
      allOf: [at("lower", { type: "number" }), at("upper", { type: "number" }), at("unit", STRING), at("bandLabel", STRING)],
    }),
    rule(
      "Policy bands, legacy levels and unmeasured claims carry no reporting-scale numbers and no unit.",
      kindIn(["policy_band", "legacy_uncalibrated", "unmeasured"]),
      { allOf: [at("lower", NULL), at("upper", NULL), at("unit", NULL)] },
    ),
    rule("A policy band carries its label.", kindIs("policy_band"), at("bandLabel", STRING)),
    rule(
      "storedPolicyLevel is present exactly for legacy_uncalibrated claims.",
      kindIs("legacy_uncalibrated"),
      at("storedPolicyLevel", STRING),
      at("storedPolicyLevel", NULL),
    ),
    rule("Legacy and unmeasured claims carry no calibration artifact.", kindIn(["legacy_uncalibrated", "unmeasured"]), at("artifact", NULL)),
    rule("Unmeasured claims carry no band label.", kindIs("unmeasured"), at("bandLabel", NULL)),
    rule("A resolution comes from an artifact.", at("resolution", { type: "number" }), at("artifact", { type: "object" })),
  ];
}

const COUNTED_OR_NOT_STARTED = ["provisional", "not_started"];

/**
 * DiscoveryBundleCoverage rules beyond the tuple structure. Zod-only: the
 * ELA roll-up (`rollUpElaCoverage` — the Python twin restates it).
 */
function discoveryBundleCoverageRules(): JsonObject[] {
  return [
    rule("A complete bundle is not resumable.", at("status", { const: "complete" }), at("resumable", { const: false })),
    rule(
      "The single legacy rule only ever infers provisional or not_started.",
      at("basis", { const: "legacy_inferred" }),
      {
        properties: {
          areas: {
            items: {
              properties: {
                state: { enum: COUNTED_OR_NOT_STARTED },
                subdomains: { items: { properties: { state: { enum: COUNTED_OR_NOT_STARTED } } } },
              },
            },
          },
        },
      },
    ),
  ];
}

/** CommunicationProfile rules. Zod-only: one entry per dimension, and gradeEquivalent.measureId === measure.id. */
function communicationProfileRules(): JsonObject[] {
  return [
    rule(
      "A grade equivalent only from a measure that yields one.",
      { required: ["gradeEquivalent"] },
      at("measure.yieldsGradeEquivalent", { const: true }),
    ),
  ];
}

const BARE_NUMBER_PATTERN = "^\\s*[-+]?\\d+(?:\\.\\d+)?\\s*%?\\s*$";

/**
 * SelProfile rules: every object is closed (`additionalProperties: false`),
 * so the only place an academic key could hide is the open `bySkill` count
 * map. Zod-only: one entry per skill.
 */
function selProfileRules(): JsonObject[] {
  return [
    {
      $comment: "No academic key anywhere — including the open bySkill map (runtime twin of AssertNoAcademicKeys).",
      properties: {
        learnerTaskEvidence: {
          properties: {
            bySkill: {
              propertyNames: {
                not: { anyOf: [{ enum: [...ACADEMIC_SECTION_KEYS] }, { pattern: ACADEMIC_LEVEL_KEY_PATTERN.source }] },
              },
            },
          },
        },
      },
    },
    {
      $comment: "An SEL description is free text, never a bare number or percentage.",
      properties: {
        skills: { items: { properties: { description: { not: { type: "string", pattern: BARE_NUMBER_PATTERN } } } } },
      },
    },
  ];
}

/**
 * FamilyAcademicPlacementV2 rules. Zod-only: baselineArea follows the
 * subject key's alias (the Python twin restates discoveryAreaForSubject),
 * the point rule's bound ordering, and calibrationArtifact ≡ precision.artifact.
 */
function familyPlacementRules(): JsonObject[] {
  return [
    rule(
      "in_blueprint exactly when the placement belongs to a Discovery area.",
      at("baselineArea", NULL),
      at("baselineScope", { const: "out_of_blueprint" }),
      at("baselineScope", { const: "in_blueprint" }),
    ),
    rule(
      "An ELA placement names its subdomain; no other placement has one.",
      at("baselineArea", { const: "ela" }),
      { required: ["subdomain"] },
      { not: { required: ["subdomain"] } },
    ),
    rule("staleSince is present exactly when the evidence is stale.", at("evidence.stale", { const: true }), at("evidence.staleSince", STRING), at("evidence.staleSince", NULL)),
    rule(
      "The point rule: a point claim has a calibration artifact (test-only, or production once approved).",
      at("precision.kind", { const: "point" }),
      at("calibrationArtifact", { type: "object", anyOf: [at("scope", { const: "test_only" }), { required: ["approvedAt"] }] }),
    ),
    rule("calibration 'point' requires a point claim (1.0 consumers never show a point 2.0 would not).", at("calibration", { const: "point" }), at("precision.kind", { const: "point" })),
    rule("exactGradeEquivalent is nulled for band placements.", at("exactGradeEquivalent", STRING), at("calibration", { const: "point" })),
    { properties: { precision: { allOf: measurementClaimRules() } } },
  ];
}

const nonAcademicAreaNulls = at("academic", {
  properties: {
    state: { const: "not_applicable" },
    independentBand: NULL,
    supportedBand: NULL,
    instructionalBand: NULL,
    claimKind: NULL,
    assessedAt: NULL,
    sufficiency: NULL,
  },
});
const academicBands = (schema: JsonObject): JsonObject[] => [
  at("academic.independentBand", schema),
  at("academic.supportedBand", schema),
  at("academic.instructionalBand", schema),
];
const EVIDENCED_ACADEMIC = ["measured", "provisional", "legacy_uncalibrated"];

/**
 * SubjectInstructionalContext rules (mirrors `instructionalContextIssues`).
 * Zod-only: the fingerprint digest, missingEvidence ORDER, the access plan
 * restating operational/access facts (draft-07 cannot compare fields), and
 * `subjectRequested` resolving to the carried subject/area/subdomain
 * (`resolveDiscoverySubject` normalizes free spellings; the Python twin
 * restates it against the corpus' `subjectResolutions` table).
 */
function instructionalContextRules(): JsonObject[] {
  const state = (s: string) => at("academic.state", { const: s });
  const missingHas = (key: string) => at("missingEvidence", { contains: { const: key } });
  const missingLacks = (key: string) => at("missingEvidence", { not: { contains: { const: key } } });
  const sectionRules = (section: string, scope: JsonObject): JsonObject[] => [
    rule(`${section} not assessed is listed as missing.`, { allOf: [scope, state("not_assessed")] }, missingHas(section)),
    rule(`${section} with evidence is not listed as missing.`, { allOf: [scope, at("academic.state", { enum: ["measured", "provisional"] })] }, missingLacks(section)),
  ];
  return [
    rule("Revision id and profile version are both set or both null.", at("governedProfileRevisionId", NULL), at("profileVersion", NULL), at("profileVersion", { type: "integer" })),
    rule("Area math is subject math.", at("area", { const: "math" }), at("subjectCanonical", { const: "math" })),
    rule("Area speech is subject speech.", at("area", { const: "speech" }), at("subjectCanonical", { const: "speech" })),
    rule("Area sel is subject social (never social-studies).", at("area", { const: "sel" }), at("subjectCanonical", { const: "social" })),
    rule("A reading context is ELA reading.", at("subdomain", { const: "reading" }), { allOf: [at("area", { const: "ela" }), at("subjectCanonical", { const: "reading" })] }),
    rule("A writing context is ELA writing.", at("subdomain", { const: "writing" }), { allOf: [at("area", { const: "ela" }), at("subjectCanonical", { const: "writing" })] }),
    rule("An ELA umbrella context has no single canonical subject.", { allOf: [at("area", { const: "ela" }), at("subdomain", NULL)] }, at("subjectCanonical", NULL)),
    rule(
      "A subject outside the four areas is never a Discovery subject.",
      at("area", NULL),
      at("subjectCanonical", { not: { enum: ["math", "reading", "writing", "speech", "social"] } }),
    ),
    rule("Only Math/ELA contexts carry an academic block.", at("area", { not: { enum: ["math", "ela"] } }), nonAcademicAreaNulls),
    rule("A Math/ELA context is never not_applicable.", at("area", { enum: ["math", "ela"] }), at("academic.state", { not: { const: "not_applicable" } })),
    rule("measured: sufficient evidence, all bands, a range/band/point claim.", state("measured"), {
      allOf: [
        ...academicBands(STRING),
        at("academic.sufficiency", { const: "sufficient" }),
        at("academic.claimKind", { enum: ["point", "range", "policy_band"] }),
      ],
    }),
    rule("provisional: provisional evidence, all bands, a range/band claim.", state("provisional"), {
      allOf: [
        ...academicBands(STRING),
        at("academic.sufficiency", { const: "provisional" }),
        at("academic.claimKind", { enum: ["range", "policy_band"] }),
      ],
    }),
    rule("legacy_uncalibrated: stored bands, a legacy claim, no sufficiency record.", state("legacy_uncalibrated"), {
      allOf: [
        ...academicBands(STRING),
        at("academic.sufficiency", NULL),
        at("academic.claimKind", { const: "legacy_uncalibrated" }),
      ],
    }),
    rule("not_assessed: no bands, an unmeasured claim.", state("not_assessed"), {
      allOf: [
        ...academicBands(NULL),
        at("academic.claimKind", { const: "unmeasured" }),
        at("academic.sufficiency", { enum: ["not_assessed", "insufficient"] }),
      ],
    }),
    rule(
      "A delivery band has a source; none has no band.",
      at("operational.deliveryBandSource", { const: "none" }),
      at("operational.deliveryBand", NULL),
      at("operational.deliveryBand", STRING),
    ),
    rule(
      "subject_placement needs this subject's own evidenced placement.",
      at("operational.deliveryBandSource", { const: "subject_placement" }),
      {
        allOf: [
          at("academic.state", { enum: EVIDENCED_ACADEMIC }),
          { anyOf: [at("area", { const: "math" }), at("subdomain", STRING)] },
        ],
      },
    ),
    rule(
      "ela_evidenced_minimum is only for an evidenced ELA umbrella.",
      at("operational.deliveryBandSource", { const: "ela_evidenced_minimum" }),
      { allOf: [at("area", { const: "ela" }), at("subdomain", NULL), at("academic.state", { enum: EVIDENCED_ACADEMIC })] },
    ),
    rule("A not_assessed communication section is empty.", at("communication.state", { const: "not_assessed" }), {
      allOf: [at("communication.accessMode", NULL), at("communication.supports", { maxItems: 0 })],
    }),
    rule("A not_assessed SEL section is empty.", at("sel.state", { const: "not_assessed" }), {
      allOf: [at("sel.supports", { maxItems: 0 }), at("sel.strengths", { maxItems: 0 })],
    }),
    {
      $comment: "missingEvidence and response modes are unique (ORDER is Zod-only).",
      properties: { missingEvidence: { uniqueItems: true }, access: { properties: { responseModes: { uniqueItems: true } } } },
    },
    rule("Speech not assessed is listed as missing.", at("communication.state", { const: "not_assessed" }), missingHas("speech")),
    rule("Evidenced Speech is not listed as missing.", at("communication.state", { const: "evidenced" }), missingLacks("speech")),
    rule("SEL not assessed is listed as missing.", at("sel.state", { const: "not_assessed" }), missingHas("sel")),
    rule("Evidenced SEL is not listed as missing.", at("sel.state", { const: "evidenced" }), missingLacks("sel")),
    ...sectionRules("math", at("area", { const: "math" })),
    ...sectionRules("ela.reading", at("subdomain", { const: "reading" })),
    ...sectionRules("ela.writing", at("subdomain", { const: "writing" })),
  ];
}

REFINEMENTS.DiscoveryBundleCoverage = (definition) => ({ ...definition, allOf: discoveryBundleCoverageRules() });

REFINEMENTS.MeasurementClaim = (definition) => ({ ...definition, allOf: measurementClaimRules() });

/** Zod-only: area/subdomain follow the subject key's alias; a point needs SE + sufficient evidence (the latter is encoded). */
REFINEMENTS.SubjectMeasurement = (definition) => ({
  ...definition,
  allOf: [
    rule("An ELA measurement is per subdomain; no other measurement has one.", at("area", { const: "ela" }), { required: ["subdomain"] }, { not: { required: ["subdomain"] } }),
    rule("θ and SE exist only for an estimated basis.", at("basis", { not: { const: "estimated" } }), { allOf: [at("theta", NULL), at("standardError", NULL)] }),
    rule("An estimated basis carries θ.", at("basis", { const: "estimated" }), at("theta", { type: "number" })),
    rule("A point claim needs an estimated θ with SE and sufficient evidence.", at("claim.kind", { const: "point" }), {
      allOf: [at("basis", { const: "estimated" }), at("standardError", { type: "number" }), at("sufficiency.level", { const: "sufficient" })],
    }),
    { properties: { claim: { allOf: measurementClaimRules() } } },
  ],
});

REFINEMENTS.CommunicationProfile = (definition) => ({ ...definition, allOf: communicationProfileRules() });

REFINEMENTS.SelProfile = (definition) => ({ ...definition, allOf: selProfileRules() });

/** The draft-07 part of the family-view rules every 2.x view obeys. */
function familyViewRules(): JsonObject[] {
  return [
    { properties: { academicPlacements: { items: { allOf: familyPlacementRules() } } } },
    { properties: { discovery: { allOf: discoveryBundleCoverageRules() } } },
    { properties: { communicationProfile: { allOf: communicationProfileRules() } } },
    { properties: { selProfile: { allOf: selProfileRules() } } },
    rule(
      "A newer pending revision is counted among the newer non-governing revisions.",
      at("newerRevisions.newestPending", { type: "object" }),
      at("newerRevisions.newerNonGoverningCount", { minimum: 1 }),
    ),
  ];
}

/** Zod-only: unique placement subject keys and newerPendingRevision ≡ newerRevisions.newestPending. */
REFINEMENTS.FamilyLearningProfileView = (definition) => ({ ...definition, allOf: familyViewRules() });

/**
 * One placement-area row (mirrors `placementAreaSchema`): the area follows
 * the subject; reasons split Discovery / out-of-blueprint; the two
 * out-of-blueprint reasons fix the state and the placement key; Speech/SEL
 * rows never carry a key.
 */
function placementAreaRules(): JsonObject[] {
  const OUT_OF_BLUEPRINT = [...OUT_OF_BLUEPRINT_AREA_REASONS];
  return [
    ...SUBJECT_IDS.map((subject) => {
      const source = placementAreaSourceOf(subject);
      const area = source ? { const: source.area } : NULL;
      const subdomain = source?.subdomain
        ? { allOf: [at("subdomain", { const: source.subdomain })] }
        : { not: { required: ["subdomain"] } };
      return rule(`The ${subject} row's area follows its subject.`, at("subject", { const: subject }), {
        allOf: [at("discoveryArea", area), subdomain],
      });
    }),
    rule(
      "An out-of-blueprint row carries only its own reasons; a Discovery row a coverage reason.",
      at("discoveryArea", NULL),
      at("reason", { enum: OUT_OF_BLUEPRINT }),
      at("reason", { enum: [...COVERAGE_REASONS] }),
    ),
    rule("placement_evidence is a placed subject's evidence level.", at("reason", { const: "placement_evidence" }), {
      allOf: [at("state", { enum: ["sufficient", "provisional", "insufficient"] }), at("placementSubjectKey", STRING)],
    }),
    rule("no_placement_yet is not_started with no placement.", at("reason", { const: "no_placement_yet" }), {
      allOf: [at("state", { const: "not_started" }), at("placementSubjectKey", NULL)],
    }),
    rule(
      "An academic speech/sel placement is never a Speech or SEL result.",
      at("discoveryArea", { enum: ["speech", "sel"] }),
      at("placementSubjectKey", NULL),
    ),
  ];
}

/** Zod-only: one row per subject in SUBJECT_IDS order, and agreement with the view's discovery and placements. */
function placementAreasRules(): JsonObject[] {
  return [
    { properties: { areas: { items: { allOf: placementAreaRules() } } } },
    {
      $comment: "The Discovery subjects are always reported.",
      allOf: DISCOVERY_SUBJECT_IDS.map((subject) => at("areas", { contains: at("subject", { const: subject }) })),
    },
    rule("Without a served bank no subject is reported as no_placement_yet.", at("servedBank", NULL), {
      properties: { areas: { items: { properties: { reason: { not: { const: "no_placement_yet" } } } } } },
    }),
  ];
}

REFINEMENTS.PlacementAreas = (definition) => ({ ...definition, allOf: placementAreasRules() });

/** 2.1 = the 2.0 rules plus the placement-area rules (agreement with discovery/placements is Zod-only). */
REFINEMENTS.FamilyLearningProfileViewV2_1 = (definition) => ({
  ...definition,
  allOf: [...familyViewRules(), { properties: { placementAreas: { allOf: placementAreasRules() } } }],
});

const WITHHELD_ACADEMIC_LEVELS = {
  properties: { areas: { items: { properties: { classTarget: NULL, instructionalStart: NULL } } } },
};

REFINEMENTS.RoleScopedPlacementSummary = (definition) => ({
  ...definition,
  allOf: [
    { $comment: "Omitted groups are unique.", properties: { omitted: { uniqueItems: true } } },
    {
      $comment: "v1 (contract §7): independent_vs_supported, guardian_notes and evidence_provenance are withheld from every care-team role, so they are always listed.",
      allOf: CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS.map((group) => at("omitted", { contains: { const: group } })),
    },
    ...CARE_TEAM_ROLES.map((role) =>
      rule(`The echoed role is the proven audience (${role}).`, at("role", { const: role }), at("authorization.audience", { const: role })),
    ),
    rule(
      "Caregiver is supports-only in v1 (design 1j): academic_levels omitted, no class target or instructional start.",
      at("role", { const: "caregiver" }),
      { allOf: [at("omitted", { contains: { const: "academic_levels" } }), WITHHELD_ACADEMIC_LEVELS] },
    ),
    rule(
      "academic_levels is omitted, so no area carries a class target or instructional start.",
      at("omitted", { contains: { const: "academic_levels" } }),
      WITHHELD_ACADEMIC_LEVELS,
    ),
    rule(
      "communication_dimensions is omitted, so no dimension is present.",
      at("omitted", { contains: { const: "communication_dimensions" } }),
      { properties: { communication: { anyOf: [NULL, { properties: { dimensions: { maxItems: 0 } } }] } } },
    ),
  ],
});

REFINEMENTS.SubjectInstructionalContext = (definition) => ({ ...definition, allOf: instructionalContextRules() });

/**
 * AdultAlert rules (mirrors `adultAlertIssues` in learner-support.ts): a
 * safety concern carries a category and nothing else does, and an abuse
 * disclosure is never delivered to a parent or a co-learning adult (D14).
 * Zod-only: `communication.primary` in `expressive` and `access.primary` in
 * `inputs` on LearnerSupportProfile (draft-07 cannot relate two fields).
 */
function adultAlertRules(): JsonObject[] {
  return [
    rule(
      "A safety concern names its category; no other reason carries one.",
      at("reason", { const: "safety_concern" }),
      at("safetyCategory", { type: "string" }),
      at("safetyCategory", NULL),
    ),
    rule(
      "An abuse disclosure is never delivered to a parent or a co-learning adult.",
      at("safetyCategory", { const: "abuse_disclosure" }),
      {
        properties: {
          deliveredTo: {
            items: { properties: { role: { not: { enum: [...ABUSE_DISCLOSURE_EXCLUDED_ROLES] } } } },
          },
        },
      },
    ),
  ];
}

REFINEMENTS.AdultAlert = (definition) => ({ ...definition, allOf: adultAlertRules() });

/** Contract names that carry generator-level cross-field refinements. */
export const REFINED_CONTRACTS = Object.freeze(Object.keys(REFINEMENTS));

/**
 * Attach the cross-field refinements for `name` to a zod-to-json-schema
 * output of the form `{ $ref, definitions: { [name]: … } }`. Returns the
 * input untouched for contracts without refinements. Throws when the named
 * definition is missing — a refinement that silently attaches to nothing is
 * exactly the failure this module exists to prevent.
 */
export function applyCrossFieldRefinements<T extends JsonObject>(name: string, json: T): T {
  const refine = REFINEMENTS[name];
  if (!refine) return json;
  const definitions = json.definitions as Record<string, JsonObject> | undefined;
  if (!definitions || !definitions[name]) {
    throw new Error(`${name}: expected a named definition to attach cross-field refinements to`);
  }
  return { ...json, definitions: { ...definitions, [name]: refine(definitions[name]) } };
}
