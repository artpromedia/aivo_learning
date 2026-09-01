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
import { AIVO_MODEL_FAMILY, TRAFFIC_STAGES } from "./model-plane.js";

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
    ],
  }),
};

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
