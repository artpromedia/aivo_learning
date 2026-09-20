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
