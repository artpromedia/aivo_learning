import { canonicalSubjectKey, normalizeGradeBand } from "@aivo/scoring";
import { learningRouteLog } from "../lib/route-log.js";
import {
  activeAppliedVariation,
  alignmentWithAppliedVariation,
  appliedVariationRecordedAt,
  completedLessonsSince,
  type ActiveAppliedVariation,
} from "./applied-variations.js";
import { resolveGradeTargets } from "./grade-target.js";
import {
  decideBaselineGate,
  fetchBaselineBankCoverage,
  placementFreeAlignment,
  readPlacementDeferralMarker,
  writePlacementDeferralMarker,
  type BaselineGateDecision,
} from "./placement-deferral.js";

export type AcademicPlacements = Record<
  string,
  { currentInstructionalLevel?: string | null; sufficiency?: { level?: string | null } | null } | undefined
>;

/**
 * Resolve the baseline and the brain alignment used to place a lesson.
 * The lesson planner applies the governing profile to this alignment once
 * it has read the approved revision. Offline reads skip marker writes.
 */
export async function resolveServedLessonPlacement(db: any, input: {
  learnerId: string;
  subject: string;
  mode: "lesson" | "homework";
  learner: { gradeLevel: string | null; curriculumAlignment: unknown };
  brainAlignment: unknown;
  baselineCompleted: boolean;
  recordMarker: boolean;
  now?: Date;
}): Promise<{
  baselineGate: BaselineGateDecision;
  alignment: Record<string, unknown>;
  appliedVariation: ActiveAppliedVariation | null;
}> {
  const { learner, learnerId, mode, subject, baselineCompleted } = input;
  const now = input.now ?? new Date();
  const baselineGate = decideBaselineGate({
    mode,
    baselineCompleted,
    enrolledGrade: learner.gradeLevel,
    coverage: mode === "lesson" && !baselineCompleted ? await fetchBaselineBankCoverage(learner.gradeLevel) : null,
    existingMarker: readPlacementDeferralMarker(learner.curriculumAlignment),
    now,
  });
  if (input.recordMarker) await recordPlacementMarker(db, learnerId, baselineGate);

  const storedAlignment = (input.brainAlignment ?? learner.curriculumAlignment ?? {}) as Record<string, unknown>;
  // The bank's live verdict controls the gate. A stale deferral on an
  // alignment row cannot override a completed or superseding baseline.
  const { placement_deferral: _priorDeferral, ...alignment } = storedAlignment;
  if (baselineGate.kind === "placement_deferred") {
    return {
      baselineGate,
      alignment: {
        ...placementFreeAlignment(alignment, baselineGate.marker),
        placement_deferral: baselineGate.marker,
      },
      appliedVariation: null,
    };
  }
  if (baselineGate.kind === "baseline_required") return { baselineGate, alignment, appliedVariation: null };

  const subjectKey = canonicalSubjectKey(subject);
  const recordedAt = appliedVariationRecordedAt(learner.curriculumAlignment, subjectKey);
  const appliedVariation = activeAppliedVariation(
    learner.curriculumAlignment,
    subjectKey,
    now,
    recordedAt ? await completedLessonsSince(db, learnerId, subject, recordedAt) : null,
  );
  return {
    baselineGate,
    alignment: alignmentWithAppliedVariation(alignment, appliedVariation),
    appliedVariation,
  };
}

async function recordPlacementMarker(db: any, learnerId: string, gate: BaselineGateDecision): Promise<void> {
  const marker = gate.markerWrite;
  if (!marker) return;
  try {
    if (await writePlacementDeferralMarker(db, learnerId, marker)) {
      learningRouteLog.logger.info(
        { event: "lesson_shell.placement_deferral", learnerId, status: marker.status, bankVersion: marker.bank?.version ?? null },
        "placement deferral marker written",
      );
    }
  } catch (err) {
    // A placement-free serve requires a durable deferral. The other marker
    // writes are bookkeeping and retry when the next lesson is prepared.
    if (gate.kind === "placement_deferred") throw err;
    learningRouteLog.logger.warn(
      { event: "lesson_shell.placement_deferral_write_failed", learnerId, status: marker.status, err },
      "placement deferral marker transition not written",
    );
  }
}

export function resolveServedGradeTargets(input: Parameters<typeof resolveGradeTargets>[0] & {
  academicPlacements?: AcademicPlacements | null;
}): ReturnType<typeof resolveGradeTargets> {
  return resolveGradeTargets({
    ...input,
    alignment: alignmentWithGovernedPlacements(input.alignment, input.academicPlacements),
  });
}

/**
 * The alignment the planner actually resolves grade targets from: the stored
 * `curriculum_alignment` with the approved governing revision's per-subject
 * `academicPlacements` laid over its delivery levels (a whole-band
 * `currentInstructionalLevel` becomes that subject's delivery band, status
 * `placed`). Returns the input untouched when nothing is overlaid.
 *
 * Exported (K12-7, trace drift D-3) so the `/tutors` readiness projection
 * resolves the SAME band as `/prepare`: before this was shared, a learner
 * whose approved revision placed math at grade 3 was shown the grade-6 next
 * lesson on the hub and served the grade-3 lesson.
 */
export function alignmentWithGovernedPlacements(
  alignment: unknown,
  academicPlacements: AcademicPlacements | null | undefined,
): unknown {
  if (!alignment && (!academicPlacements || typeof academicPlacements !== "object")) return alignment;
  const baseAlignment =
    alignment && typeof alignment === "object"
      ? ({ ...(alignment as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const baseLevels =
    baseAlignment.delivery_levels && typeof baseAlignment.delivery_levels === "object"
      ? ({ ...(baseAlignment.delivery_levels as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  const baseStatuses =
    baseAlignment.delivery_levels_status && typeof baseAlignment.delivery_levels_status === "object"
      ? ({ ...(baseAlignment.delivery_levels_status as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  let overlaid = false;
  const sources =
    baseAlignment.delivery_levels_source_by_subject &&
    typeof baseAlignment.delivery_levels_source_by_subject === "object"
      ? ({ ...(baseAlignment.delivery_levels_source_by_subject as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  // G4 subject isolation: Math/ELA Discovery never places unmeasured subjects
  // (Science, Social Studies, etc.). Strip any cross-subject discovery source
  // back to enrolled-grade / not_measured before overlaying governed placements.
  const enrolledBand = normalizeGradeBand(
    typeof baseAlignment.grade_band === "string" ? baseAlignment.grade_band : null,
  );
  const globalBaselineBand = normalizeGradeBand(
    typeof baseAlignment.delivery_level === "string"
      ? baseAlignment.delivery_level
      : typeof baseAlignment.delivery_band === "string"
        ? baseAlignment.delivery_band
        : null,
  );
  const alignSource =
    typeof baseAlignment.source === "string" ? baseAlignment.source.toLowerCase() : "";
  if (
    enrolledBand &&
    globalBaselineBand &&
    (alignSource === "baseline" || alignSource === "discovery")
  ) {
    if (!baseAlignment.delivery_level) {
      baseAlignment.delivery_level = globalBaselineBand;
      overlaid = true;
    }
    for (const unmeasuredSubj of [
      "science",
      "social_studies",
      "sel",
      "speech",
      "executive_function",
      "life_skills",
    ]) {
      if (!baseLevels[unmeasuredSubj]) {
        baseLevels[unmeasuredSubj] = enrolledBand;
        baseStatuses[unmeasuredSubj] = "not_measured";
        overlaid = true;
      }
    }
  }
  for (const [subjKey, src] of Object.entries(sources)) {
    if (typeof src !== "string") continue;
    const normSrc = src.toLowerCase();
    const foreignMathOrElaDiscovery =
      (normSrc.includes("math") && subjKey !== "math") ||
      ((normSrc.includes("ela") || normSrc.includes("reading")) &&
        subjKey !== "ela" &&
        subjKey !== "reading" &&
        subjKey !== "writing");
    if (foreignMathOrElaDiscovery) {
      if (enrolledBand) {
        baseLevels[subjKey] = enrolledBand;
      } else {
        delete baseLevels[subjKey];
      }
      baseStatuses[subjKey] = "not_measured";
      delete sources[subjKey];
      overlaid = true;
    }
  }
  if (academicPlacements && typeof academicPlacements === "object") {
    for (const [rawKey, placement] of Object.entries(academicPlacements)) {
      const key = canonicalSubjectKey(rawKey) ?? rawKey;
      const rawLevel = placement?.currentInstructionalLevel;
      if (typeof rawLevel !== "string" || rawLevel.includes(".")) continue;
      const band = normalizeGradeBand(rawLevel);
      if (!band) continue;
      const prevBand = baseLevels[key];
      const prevStatus = baseStatuses[key];
      baseLevels[key] = band;
      baseStatuses[key] =
        placement?.sufficiency?.level === "provisional"
          ? "provisional"
          : prevStatus === "provisional" && prevBand === band
            ? "provisional"
            : "sufficient";
      overlaid = true;
    }
  }
  if (!overlaid) return alignment;
  baseAlignment.delivery_levels = baseLevels;
  baseAlignment.delivery_levels_status = baseStatuses;
  baseAlignment.delivery_levels_source_by_subject = sources;
  return baseAlignment;
}
