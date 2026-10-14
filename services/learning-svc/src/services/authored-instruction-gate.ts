import { contentInstructionKey, type LessonInstructionContract } from "@aivo/aivo-intelligence-contracts";
import { conformLessonToInstruction, type LessonTemplate } from "@aivo/lesson-shell";
import { digest } from "./lesson-content-identity.js";
import { extractCitedSourceChunks, runGroundingGates } from "./grounding-gates.js";
import type { CurriculumGroundingBundle } from "./curriculum-grounding-client.js";
import type { GroundingReceipt } from "./grounding-receipt.js";

export function authoredArtifactHash(template: LessonTemplate): string {
  const { instructionEvidence: _evidence, ...artifact } = template;
  return digest(artifact);
}

/** Authored evidence is supplied by authoring/review, never minted by selection. */
export function verifyAuthoredInstruction(template: LessonTemplate, c: LessonInstructionContract, bundle: CurriculumGroundingBundle): GroundingReceipt | null {
  const e = template.instructionEvidence;
  const receipt = e?.receipt as GroundingReceipt | undefined;
  const review = e?.review as Record<string, unknown> | undefined;
  const conformed = conformLessonToInstruction(template, c);
  if (!conformed || digest(conformed) !== digest(template) || !receipt || !review || e?.instructionKey !== contentInstructionKey(c) ||
    e.sourceBundleHash !== digest(bundle) || receipt.servedArtifactHash !== authoredArtifactHash(template) ||
    receipt.origin !== "authored" || !receipt.operatorReviewRef || receipt.hardFailure ||
    receipt.curriculumVersionId !== c.scope.curriculum.versionId || receipt.objectiveId !== c.scope.curriculum.objectiveId ||
    receipt.unitId !== c.scope.curriculum.unitId || receipt.curriculumSource !== bundle.sourceId ||
    digest(receipt.standardRefs) !== digest(c.scope.curriculum.standardCodes) ||
    digest(receipt.sourceDigests) !== digest(Object.fromEntries(bundle.chunks.map(x => [x.sourceId, x.contentHash]))) ||
    review.artifactHash !== receipt.servedArtifactHash || review.version !== "authored-instruction-review/1" ||
    review.sourceBundleHash !== digest(bundle) || review.reviewRef !== receipt.operatorReviewRef ||
    !["objective", "subject", "source", "access", "language", "answers"].every(k =>
      (review.verdicts as Record<string, unknown> | undefined)?.[k] === "pass")) return null;
  const checks = runGroundingGates({ lesson: template.lesson, target: { skillCode: c.target.skillId, standardCode: c.target.standardCode },
    servedSkillCode: template.skillCode, pinnedSources: bundle.chunks,
    citedSourceChunkIds: extractCitedSourceChunks(e), requestedReadingDemand: c.access.readingDemand });
  if (checks.hardFailure || checks.verdicts.some(v => ["source-integrity", "answer-key-structure", "exact-target"].includes(v.validatorKey) && v.verdict !== "pass") ||
    digest(checks.verdicts) !== digest(receipt.validatorVerdicts)) return null;
  return receipt;
}
