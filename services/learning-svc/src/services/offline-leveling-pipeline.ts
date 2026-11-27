/**
 * WS2.3 — Offline leveling pipeline for enrolled-grade objectives.
 *
 * For each enrolled-grade objective, generates leveled variants at delivery
 * levels `enrolled - 1 ... max(K, enrolled - 4)`, runs every candidate through:
 *   1. Hard readability gate at the delivery level (refusing auto-certification
 *      whenever readability is `not-run`, e.g. unsupported locale),
 *   2. Deterministic grounding & safety gates (`runGroundingGates`),
 *   3. The WS9 automated red-team review agent (NO per-variant human review per D6).
 *
 * Only variants that pass ALL gates AND the WS9 review agent are inserted into
 * `authored_variant_certifications`, with the agent's `verdictId` recorded as
 * `reviewedBy` (reviewer of record). This allows `authored_only` mode to serve
 * leveled enrolled-grade material (e.g. grade-7 math at grade-4 presentation)
 * without live generation.
 */
import { authoredVariantCertifications } from "@aivo/db";
import type { Lesson } from "@aivo/lesson-shell";
import { extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { GRADE_BANDS, gradeBandIndex, normalizeGradeBand, type GradeBand } from "@aivo/scoring";
import {
  READING_DEMAND_TOLERANCE_FK,
  gradeNumberOf,
} from "./content-variant-gate.js";
import {
  READABILITY_SUPPORTED_LOCALES,
  runGroundingGates,
  spanishReadabilityGrade,
} from "./grounding-gates.js";

export interface OfflineLevelingObjective {
  tutorSlug: string;
  subjectId: string;
  skillCode: string;
  targetStandardCode: string;
  targetGrade: string;
  objectiveTitle: string;
  locale?: string;
  responseMode?: string;
  contentVersion?: string;
}

export interface VariantReviewVerdict {
  passed: boolean;
  verdictId: string;
  reviewerModelId: string;
  reviewerModelFamily: string;
  rubricVersion: string;
  reasons?: string[];
}

export interface OfflineLevelingCandidate {
  templateId: string;
  lesson: Lesson;
  generatorModelId: string;
  generatorModelFamily: string;
}

export interface OfflineLevelingResultItem {
  deliveryLevel: GradeBand;
  status: "certified" | "rejected_readability_not_run" | "rejected_gates" | "rejected_review_agent";
  templateId?: string;
  measuredReadability?: number | null;
  verdictId?: string;
  reasons: string[];
}

export interface OfflineLevelingRunResult {
  skillCode: string;
  targetGrade: GradeBand;
  deliveryLevelsAttempted: GradeBand[];
  certifiedCount: number;
  items: OfflineLevelingResultItem[];
}

/** Compute delivery levels enrolled-1 .. max(K, enrolled-4). */
export function targetDeliveryLevelsForObjective(enrolledGrade: string): GradeBand[] {
  const enrolled = normalizeGradeBand(enrolledGrade);
  if (!enrolled) return [];
  const enrolledIdx = gradeBandIndex(enrolled);
  const out: GradeBand[] = [];
  for (let offset = 1; offset <= 4; offset += 1) {
    const idx = enrolledIdx - offset;
    if (idx < 0) break;
    out.push(GRADE_BANDS[idx] as GradeBand);
  }
  return out;
}

function measureLessonReadability(lesson: Lesson, locale: string): number | null {
  const base = locale.trim().toLowerCase().split(/[-_]/)[0] || "en";
  if (!READABILITY_SUPPORTED_LOCALES.has(base)) return null;
  const prose = extractProseFromLesson(lesson);
  if (!prose.trim()) return null;
  return base === "es" ? spanishReadabilityGrade(prose) : fleschKincaidGrade(prose);
}

export async function runOfflineLevelingPipeline(args: {
  objective: OfflineLevelingObjective;
  /** Owned model generator producing a leveled draft for (objective, deliveryLevel). */
  generateVariant: (req: {
    objective: OfflineLevelingObjective;
    deliveryLevel: GradeBand;
  }) => Promise<OfflineLevelingCandidate>;
  /** WS9 automated red-team review agent (independent model family, fail-closed). */
  reviewVariant: (req: {
    objective: OfflineLevelingObjective;
    deliveryLevel: GradeBand;
    candidate: OfflineLevelingCandidate;
  }) => Promise<VariantReviewVerdict>;
  /** Optional Drizzle DB (or custom sink) to persist certified rows. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db?: any;
  insertCertification?: (row: Record<string, unknown>) => Promise<void>;
  now?: Date;
}): Promise<OfflineLevelingRunResult> {
  const enrolled = normalizeGradeBand(args.objective.targetGrade);
  if (!enrolled) {
    throw new Error(`Invalid enrolled targetGrade "${args.objective.targetGrade}"`);
  }
  const locale = args.objective.locale ?? "en";
  const responseMode = args.objective.responseMode ?? "any";
  const contentVersion = args.objective.contentVersion ?? "offline-leveling/1";
  const deliveryLevels = targetDeliveryLevelsForObjective(enrolled);
  const now = args.now ?? new Date();
  const items: OfflineLevelingResultItem[] = [];
  let certifiedCount = 0;

  for (const deliveryLevel of deliveryLevels) {
    const candidate = await args.generateVariant({
      objective: args.objective,
      deliveryLevel,
    });

    // 1) Grounding + Hard Readability + Safety gates
    const gateResult = runGroundingGates({
      lesson: candidate.lesson,
      target: { skillCode: args.objective.skillCode },
      servedSkillCode: args.objective.skillCode,
      requestedReadingDemand: deliveryLevel,
      pinnedSources: [],
      citedSourceChunkIds: [],
      objectiveReference: {
        texts: [args.objective.objectiveTitle, args.objective.targetStandardCode],
        locale,
      },
    });

    const readabilityVerdict = gateResult.verdicts.find(
      (v) => v.validatorKey === "readability-heuristic",
    );
    // WS2.5: Refuse to auto-certify whenever readability is not_run.
    if (!readabilityVerdict || readabilityVerdict.verdict === "not-run") {
      items.push({
        deliveryLevel,
        status: "rejected_readability_not_run",
        templateId: candidate.templateId,
        measuredReadability: null,
        reasons: [readabilityVerdict?.note ?? "readability_not_run_refuses_auto_certification"],
      });
      continue;
    }

    if (gateResult.hardFailure) {
      const failedNotes = gateResult.verdicts
        .filter((v) => v.verdict === "fail")
        .map((v) => `${v.validatorKey}: ${v.note}`);
      items.push({
        deliveryLevel,
        status: "rejected_gates",
        templateId: candidate.templateId,
        measuredReadability: measureLessonReadability(candidate.lesson, locale),
        reasons: failedNotes,
      });
      continue;
    }

    // 2) WS9 red-team review agent (independent model family, D6: no human per-variant review)
    const verdict = await args.reviewVariant({
      objective: args.objective,
      deliveryLevel,
      candidate,
    });
    if (!verdict.passed || !verdict.verdictId) {
      items.push({
        deliveryLevel,
        status: "rejected_review_agent",
        templateId: candidate.templateId,
        measuredReadability: measureLessonReadability(candidate.lesson, locale),
        verdictId: verdict.verdictId,
        reasons: verdict.reasons ?? ["review_agent_rejected"],
      });
      continue;
    }

    const measured = measureLessonReadability(candidate.lesson, locale);
    const demandNum = gradeNumberOf(deliveryLevel) ?? 0;
    const certRow = {
      tutorSlug: args.objective.tutorSlug,
      skillCode: args.objective.skillCode,
      subjectId: args.objective.subjectId,
      targetStandardCode: args.objective.targetStandardCode,
      targetGrade: enrolled,
      readingDemandBand: deliveryLevel,
      locale,
      responseMode,
      contentVersion,
      templateId: candidate.templateId,
      actualReadability: measured,
      expectedReadabilityMin: Math.max(0, demandNum - READING_DEMAND_TOLERANCE_FK),
      expectedReadabilityMax: demandNum + READING_DEMAND_TOLERANCE_FK,
      answerKeyPreserved: true,
      accessibilityMetadata: {
        reviewerOfRecord: "automated_redteam_review_agent",
        reviewVerdictId: verdict.verdictId,
        reviewerModelId: verdict.reviewerModelId,
        reviewerModelFamily: verdict.reviewerModelFamily,
        generatorModelId: candidate.generatorModelId,
        generatorModelFamily: candidate.generatorModelFamily,
        rubricVersion: verdict.rubricVersion,
      },
      certificationStatus: "certified",
      reviewedBy: verdict.verdictId,
      reviewedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    if (args.insertCertification) {
      await args.insertCertification(certRow);
    } else if (args.db) {
      await args.db
        .insert(authoredVariantCertifications)
        .values(certRow)
        .onConflictDoNothing();
    }

    certifiedCount += 1;
    items.push({
      deliveryLevel,
      status: "certified",
      templateId: candidate.templateId,
      measuredReadability: measured,
      verdictId: verdict.verdictId,
      reasons: [],
    });
  }

  return {
    skillCode: args.objective.skillCode,
    targetGrade: enrolled,
    deliveryLevelsAttempted: deliveryLevels,
    certifiedCount,
    items,
  };
}
