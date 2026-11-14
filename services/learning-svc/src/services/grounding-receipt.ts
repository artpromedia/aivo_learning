/**
 * GroundingReceipt — the durable proof object bound to every generated
 * (and, cheaply, authored/fallback) lesson serve (Workstream 8).
 *
 * LOCAL MIRROR: `@aivo/aivo-intelligence-contracts` does not yet ship a
 * GroundingReceipt/ValidatorVerdict shape (this workstream's ownership is
 * services/learning-svc + services/curriculum-svc only; packages/** lands
 * in a parallel contracts workstream). This type mirrors the shape agreed
 * in the Day-One packet (Workstream 8 §"Grounding receipt") field-for-field
 * so the orchestrator can flip callers onto the real contract type with no
 * shape change — only an import swap.
 *
 * TODO(contract-import): @aivo/aivo-intelligence-contracts — replace this
 * local `GroundingReceipt`/`ValidatorVerdict` with the shared contract
 * export once it lands, and register GROUNDING_GATES_VERSION /
 * GROUNDING_RECEIPT_VERSION in POLICY_VERSION_REGISTRY.
 *
 * PERSISTENCE NOTE: packages/db (schema + migrations) is out of this
 * workstream's ownership too, so this receipt is NOT a new table/column —
 * it is nested inside the EXISTING `generated_lesson_scripts.quality_log`
 * / `lesson_sessions.quality_gate_result` jsonb columns learning-svc
 * already writes on every serve (see lesson-script-generator.ts `save()`
 * and lesson-shell.ts's session insert). A future migration can promote it
 * to first-class columns without changing this shape.
 */
import type { ValidatorVerdict } from "./grounding-gates.js";
import { semanticAlignmentOf, type SemanticAlignment } from "./objective-alignment-gate.js";

export const GROUNDING_RECEIPT_VERSION = "grounding-receipt/1";

export type ContentOrigin = "authored" | "generated" | "fallback";

/** TODO(contract-import): @aivo/aivo-intelligence-contracts GroundingReceipt. */
export interface GroundingReceipt {
  receiptVersion: string;
  /** curriculum-svc's snapshot-content-hash version id, when reachable. */
  curriculumSource: string | null;
  curriculumVersionId: string | null;
  unitId: string | null;
  objectiveId: string | null;
  standardRefs: string[];
  skillRefs: string[];
  contentPackId: string | null;
  sourceChunkIds: string[];
  /** sourceId -> digest, for every chunk actually cited by the artifact. */
  sourceDigests: Record<string, string>;
  /** sha256:<hex> over the exact served artifact. */
  servedArtifactHash: string;
  /** Licensing/allowed-use posture, when known; null = honestly unknown. */
  rightsPosture: string | null;
  gradeTarget: string | null;
  readingDemand: string | null;
  modelVersion: string | null;
  promptVersion: string | null;
  policyVersion: string | null;
  validatorVerdicts: ValidatorVerdict[];
  /**
   * SG13: what the objective-alignment gate established about the CONTENT —
   * `consistent` (lexically the requested concept), `mismatch` (a different
   * concept; always a hard failure) or `unverified` (the check could not
   * decide or did not run). Matching ids alone are `unverified`; consumers
   * must never present `unverified` as verified alignment.
   */
  semanticAlignment: SemanticAlignment;
  origin: ContentOrigin;
  operatorReviewRef: string | null;
  /** True when the receipt records at least one HARD-gate failure. A
   * receipt with hardFailure=true is never attached to a serve. */
  hardFailure: boolean;
  generatedAt: string;
  /** Devin WS1: digest of the LessonInstructionContract this serve was bound to. */
  instructionContractDigest: string | null;
  /**
   * R04: present ONLY on a cache hit — proves the words were generated
   * earlier under the SAME grounding bundle, and names when. A receipt
   * never implies cached words were generated against the current request.
   */
  cacheProvenance: {
    cachedScriptId: string | null;
    generatedAt: string | null;
    groundingKey: string;
    contractDigestAtGeneration: string | null;
    verifiedAgainstCurrentContract: boolean;
  } | null;
}

export interface BuildGroundingReceiptInput {
  curriculumSource: string | null;
  curriculumVersionId: string | null;
  unitId?: string | null;
  objectiveId?: string | null;
  standardRefs?: string[];
  skillRefs: string[];
  contentPackId?: string | null;
  sourceChunkIds: string[];
  sourceDigests: Record<string, string>;
  servedArtifactHash: string;
  rightsPosture?: string | null;
  gradeTarget: string | null;
  readingDemand: string | null;
  modelVersion: string | null;
  promptVersion: string | null;
  policyVersion: string | null;
  validatorVerdicts: ValidatorVerdict[];
  origin: ContentOrigin;
  operatorReviewRef?: string | null;
  hardFailure: boolean;
  now?: Date;
  instructionContractDigest?: string | null;
  cacheProvenance?: GroundingReceipt["cacheProvenance"];
}

export function buildGroundingReceipt(input: BuildGroundingReceiptInput): GroundingReceipt {
  return {
    receiptVersion: GROUNDING_RECEIPT_VERSION,
    curriculumSource: input.curriculumSource,
    curriculumVersionId: input.curriculumVersionId,
    unitId: input.unitId ?? null,
    objectiveId: input.objectiveId ?? null,
    standardRefs: input.standardRefs ?? [],
    skillRefs: input.skillRefs,
    contentPackId: input.contentPackId ?? null,
    sourceChunkIds: input.sourceChunkIds,
    sourceDigests: input.sourceDigests,
    servedArtifactHash: input.servedArtifactHash,
    rightsPosture: input.rightsPosture ?? null,
    gradeTarget: input.gradeTarget,
    readingDemand: input.readingDemand,
    modelVersion: input.modelVersion,
    promptVersion: input.promptVersion,
    policyVersion: input.policyVersion,
    validatorVerdicts: input.validatorVerdicts,
    semanticAlignment: semanticAlignmentOf(input.validatorVerdicts),
    origin: input.origin,
    operatorReviewRef: input.operatorReviewRef ?? null,
    hardFailure: input.hardFailure,
    generatedAt: (input.now ?? new Date()).toISOString(),
    instructionContractDigest: input.instructionContractDigest ?? null,
    cacheProvenance: input.cacheProvenance ?? null,
  };
}
