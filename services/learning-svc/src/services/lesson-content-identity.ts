import { createHash } from "node:crypto";
import { contentInstructionKey } from "@aivo/aivo-intelligence-contracts";
import type { LeveledCell } from "./lesson-script-generator.js";
import { LESSON_PROMPT_VERSION, MODEL_POLICY_VERSION, LESSON_SCHEMA_VERSION } from "./lesson-script-versions.js";
import { GROUNDING_GATES_VERSION } from "./grounding-gates.js";

export const LESSON_EVALUATOR_VERSION = "instruction-evaluation/1";
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
export function digest(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonical(value)).digest("hex")}`;
}
export function executionPins() {
  return { model: process.env.AIVO_LESSON_MODEL_DIGEST ?? null, evaluator: process.env.AIVO_LESSON_EVALUATOR_DIGEST ?? null,
    prompt: LESSON_PROMPT_VERSION, schema: LESSON_SCHEMA_VERSION, modelPolicy: MODEL_POLICY_VERSION,
    evaluatorVersion: LESSON_EVALUATOR_VERSION, grounding: GROUNDING_GATES_VERSION };
}
export function generationInputs(cell: LeveledCell) {
  const c = cell.instructionContract;
  return { subject: cell.subject, topic: `${cell.topic} (skill ${cell.skillCode})`, gradeTarget: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel, functioningLevel: cell.functioningLevel,
    brainContext: { ...cell.brainContext, ...(c ? { required_instruction_key: contentInstructionKey(c) } : {}) },
    contentType: "LESSON_SHELL", currentMastery: cell.currentMastery, masteryTrend: cell.masteryTrend,
    curriculumContext: c ? { instructionKey: contentInstructionKey(c), curriculum: c.scope.curriculum,
      requiredSources: c.scope.requiredSources, target: c.target, objectives: c.objectives,
      instructionLanguage: c.scope.instructionLanguage, targetLanguage: c.scope.targetLanguage,
      access: c.access, scaffold: c.scaffold, independentChecks: c.independentChecks, measurement: c.measurement,
      qualification: c.scope.qualification, bundle: cell.groundingBundle, execution: executionPins() } : null };
}
export function contentCacheIdentity(cell: LeveledCell) {
  return { version: "content-cache/2", instructionKey: cell.instructionContract ? contentInstructionKey(cell.instructionContract) : null,
    tenantId: cell.instructionContract?.tenantId ?? null, learnerId: cell.instructionContract?.learnerId ?? null,
    profileRevision: cell.instructionContract?.scope.profileRevision ?? null,
    consent: cell.instructionContract?.scope.consent ?? null,
    generationInputs: generationInputs(cell), difficultyBand: cell.difficultyBand, execution: executionPins() };
}
export const contentCacheKey = (cell: LeveledCell) => digest(contentCacheIdentity(cell));

export function validIndependentEvaluation(raw: unknown, cell: LeveledCell, payload: unknown): boolean {
  if (!cell.instructionContract) return true;
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Record<string, unknown>;
  const pins = executionPins();
  return !!pins.model && !!pins.evaluator && p.version === LESSON_EVALUATOR_VERSION &&
    p.instructionKey === contentInstructionKey(cell.instructionContract) && p.artifactHash === digest(payload) &&
    p.contextHash === digest(generationInputs(cell).curriculumContext) &&
    p.modelDigest === pins.model && p.evaluatorDigest === pins.evaluator && !!p.generationReceiptId && !!p.evaluationReceiptId &&
    ["objective", "subject", "source", "access", "language", "answers"].every(k =>
      (p.verdicts as Record<string, unknown> | undefined)?.[k] === "pass");
}
