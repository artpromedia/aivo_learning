/**
 * Adaptive-profile writer (Correction Initiative §2/§4) — turns a finalized
 * baseline run into a VERSIONED row in `learner_adaptive_profiles`, the
 * canonical multidimensional profile every downstream planner reads.
 *
 * Three-concept separation, enforced at composition time:
 *
 *   targetGrade                — ALWAYS the enrolled band. A low θ changes
 *                                where instruction STARTS, never where it
 *                                AIMS. Nothing in this file can lower it.
 *   currentIndependentLevel    — the θ→band placement from the INDEPENDENT
 *                                run (supported answers never touched θ).
 *   currentSupportedLevel      — one band above independent when the
 *                                teach-prompt-retest pass showed the support
 *                                prompt unlocked the missed items
 *                                (supportBoost), clamped to the target band.
 *
 * The writer is append-only: every revision inserts profileVersion + 1 and
 * the previous row keeps its evidence forever. It records ONLY what the
 * baseline can honestly measure — response-mode needs, AAC, sensory
 * accommodations are adult-sourced facts that arrive via brain_states, so
 * they default here to the least-assuming values and are never inferred
 * from a placement score.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { learnerAdaptiveProfiles } from "@aivo/db";
import {
  canonicalSubjectKey,
  deliveryLevelFromTheta,
  gradeBandIndex,
  normalizeGradeBand,
  resolveGradePrecision,
  GRADE_BANDS,
  type GradeBand,
} from "@aivo/scoring";
import {
  SUBJECT_THETA_MIN_ITEMS,
  type BaselineResult,
  type SupportedRetestSummary,
} from "@aivo/adaptive-baseline";

export const PROFILE_WRITER_VERSION = "adaptive-profile-writer/1";

/** DomainPlacement (@aivo/pedagogy shape — kept structural to avoid a dep). */
export interface ComposedDomainPlacement {
  targetGrade: string;
  currentInstructionalLevel: string;
  currentIndependentLevel: string;
  currentSupportedLevel: string;
  confidence: number;
  evidenceSources: string[];
  lastUpdatedAt: string;
  /**
   * WS5 grade precision — what the measurement may honestly CLAIM about the
   * independent level: "point" only under a validated, applicable scale
   * artifact + finite SE + sufficient evidence (resolveGradePrecision);
   * otherwise "band" with the honest band label ("3-5"). Clients render the
   * band as a band, never as a grade. Null only when nothing was measured —
   * never an enrollment-centred band; placements composed here carry a θ.
   */
  calibration: "point" | "band";
  bandLabel: string | null;
  /** Set only when calibration === "point". */
  exactGradeEquivalent: string | null;
  precisionReason: string;
  precisionMethod: string;
  cutScoreVersion: string | null;
}

export interface ComposeProfileInput {
  learnerId: string;
  tenantId: string;
  /** Raw enrolled grade as stored on the learner row (normalized inside). */
  enrolledGradeRaw: string | null;
  result: BaselineResult;
  subjectThetas: Record<string, number>;
  retestSummaries: Record<string, SupportedRetestSummary>;
  subjectItemCounts: Record<string, number>;
  /** Independent-run reading-difficulty flag carried on the session state. */
  readingDifficulty: boolean;
  /**
   * The learner's OWN access choices from the pre-run access check, carried on
   * the session state. Learner self-report is first-party evidence about how
   * the learner prefers to respond — it is not a placement signal and never
   * touches theta. Absent (learner skipped the check) → the neutral defaults
   * below stand, and adult/therapist evidence still refines them in synthesis.
   */
  accessPreferences?: {
    responseMode?: "touch" | "keyboard" | "speech" | "partner";
    readAloud?: "always" | "onRequest" | "off";
  };
  /**
   * Adult/official access evidence loaded server-side at start (approved
   * profile revision + finalised IEP accommodations) and carried on the
   * session. This is the legitimate source for adult-sourced access facts —
   * unlike θ, from which they must never be inferred. `sources` cites the
   * exact rows so the composed provenance is auditable.
   */
  accessContext?: {
    requiresReadAloud: boolean;
    requiresAAC: boolean;
    responseMode: string | null;
    sources: {
      profileRevisionId: string | null;
      profileVersion: number | null;
      iepProfileIds: string[];
    };
  };
  /** ISO timestamp for this revision (injected for determinism in tests). */
  now: string;
  /**
   * Measurement-method provenance (WS5), persisted as first-class columns:
   * how the placements were measured and which calibrated bank measured
   * them. Optional so existing callers/tests stay valid; absent = null
   * columns (truthfully unknown), never invented.
   */
  assessmentMethod?: string | null;
  calibrationVersion?: string | null;
}

export interface ComposedProfileRow {
  tenantId: string;
  learnerId: string;
  enrolledGrade: string;
  targetCurriculumGrade: string;
  academicPlacements: Record<string, ComposedDomainPlacement>;
  accessProfile: Record<string, unknown>;
  cognitiveProfile: Record<string, unknown>;
  accommodations: unknown[];
  prerequisiteGaps: unknown[];
  evidenceProvenance: Array<{ source: string; detail: string; at: string }>;
  revisionReason: string;
  assessmentMethod: string | null;
  calibrationVersion: string | null;
  effectiveAt: Date;
}

/**
 * Evidence-volume → confidence. `SUBJECT_THETA_MIN_ITEMS` (4) independent
 * items is the floor for a trustworthy subject θ, so confidence ramps
 * linearly from 0.25 there to 1.0 at twice that volume.
 */
export function placementConfidence(itemCount: number): number {
  if (itemCount < SUBJECT_THETA_MIN_ITEMS) return 0.25;
  const span = SUBJECT_THETA_MIN_ITEMS; // 4 → 8 items maps 0.25 → 1.0
  const t = Math.min(1, (itemCount - SUBJECT_THETA_MIN_ITEMS) / span);
  return Math.round((0.25 + t * 0.75) * 100) / 100;
}

/** One band above `band`, clamped to `ceiling` (the target band). */
function bandAbove(band: GradeBand, ceiling: GradeBand): GradeBand {
  const idx = Math.min(gradeBandIndex(ceiling), gradeBandIndex(band) + 1);
  return GRADE_BANDS[idx] as GradeBand;
}

/** Compose one subject's DomainPlacement. Exported for direct testing. */
export function composeDomainPlacement(input: {
  subjectKey: string;
  theta: number;
  enrolledBand: GradeBand;
  retest: SupportedRetestSummary | undefined;
  itemCount: number;
  now: string;
}): ComposedDomainPlacement {
  const independent = deliveryLevelFromTheta(input.theta, input.enrolledBand);
  const boost = input.retest?.supportBoost === true;
  // Dynamic-assessment reading: the support prompt unlocking the ZPD-frontier
  // misses means the NEXT band up is reachable with scaffolds in place.
  const supported = boost ? bandAbove(independent, input.enrolledBand) : independent;
  const evidenceSources = ["baseline_adaptive"];
  if (input.retest && input.retest.attempted > 0) evidenceSources.push("supported_retest");
  // What the measurement may CLAIM about the independent level (WS5): a
  // point only under validated cut scores + evidence floor; else a band.
  const precision = resolveGradePrecision({
    subjectKey: input.subjectKey,
    theta: input.theta,
    independentItemCount: input.itemCount,
    enrolledBand: input.enrolledBand,
  });
  return {
    targetGrade: input.enrolledBand,
    // Instruction happens at the frontier: with a demonstrated boost that is
    // the supported band; without one it is the independent band.
    currentInstructionalLevel: supported,
    currentIndependentLevel: independent,
    currentSupportedLevel: supported,
    confidence: placementConfidence(input.itemCount),
    evidenceSources,
    lastUpdatedAt: input.now,
    calibration: precision.calibration,
    bandLabel: precision.bandLabel,
    exactGradeEquivalent: precision.exactGrade,
    precisionReason: precision.reason,
    precisionMethod: precision.method,
    cutScoreVersion: precision.cutScoreVersion,
  };
}

/**
 * Compose the full profile row. Pure — no DB, no clock. Returns null when
 * the enrolled grade cannot be resolved to a band: an unanchored placement
 * would have to invent a target grade, and the target is the one field this
 * pipeline is never allowed to guess.
 */
export function composeAdaptiveProfileRow(input: ComposeProfileInput): ComposedProfileRow | null {
  const enrolledBand = normalizeGradeBand(input.enrolledGradeRaw);
  if (!enrolledBand) return null;

  const academicPlacements: Record<string, ComposedDomainPlacement> = {};
  for (const [rawKey, theta] of Object.entries(input.subjectThetas)) {
    const key = canonicalSubjectKey(rawKey) ?? rawKey;
    academicPlacements[key] = composeDomainPlacement({
      subjectKey: key,
      theta,
      enrolledBand,
      retest: input.retestSummaries[key],
      itemCount: input.subjectItemCounts[key] ?? 0,
      now: input.now,
    });
  }

  const profile = input.result.profile;
  const globalIndependent = deliveryLevelFromTheta(input.result.finalTheta, enrolledBand);
  const readingPlacement = academicPlacements["reading"];

  // Baseline-derived access facts ONLY — and only facts the baseline can
  // honestly measure (ADR 0009 §4). Latency IS valid telemetry, so the
  // processing-time multiplier stays. What was REMOVED as invalid inference:
  //   • subject→modality "fit" driving visualSupportLevel (a math chapter
  //     says nothing about visual processing);
  //   • frustrationTolerance narrowing choiceCountMax (accuracy is not
  //     frustration);
  //   • attentionRunLength shrinking chunk size / minting an endurance figure
  //     (run position is not an attention measurement).
  // Those dimensions start at neutral defaults here; adult/therapist/official
  // EVIDENCE refines them in the synthesized revision (profile-synthesizer),
  // each with citations. Response-mode/AAC/sensory needs are adult-sourced —
  // asserting them from a placement score would be diagnosis-by-θ.
  // The learner's own access check answers, when they made them. This is
  // self-report, not a θ-derived assertion, so it may set the response/audio
  // dimensions directly; everything else stays neutral for synthesis to refine.
  //
  // Adult/official context (accessContext — approved revision + finalised IEP)
  // is the other legitimate source: it may ADD supports (read-aloud, AAC) and
  // supply a response mode when the learner did not choose one. Precedence for
  // responseMode: learner self-report > adult record > neutral default —
  // self-advocacy wins over the file.
  const prefs = input.accessPreferences;
  const ctx = input.accessContext;
  const wantsReadAloud = prefs?.readAloud === "always" || ctx?.requiresReadAloud === true;
  const accessProfile = {
    readingAccessLevel: readingPlacement?.currentIndependentLevel ?? globalIndependent,
    languageComplexityLevel: globalIndependent,
    visualSupportLevel: "light",
    audioSupportRequired: input.readingDifficulty || wantsReadAloud,
    responseMode: prefs?.responseMode ?? ctx?.responseMode ?? "touch",
    choiceCountMax: 4,
    instructionChunkSize: "medium",
    processingTimeMultiplier:
      profile.processingSpeedMs > 20_000 ? 1.5 : profile.processingSpeedMs > 12_000 ? 1.25 : 1,
    requiresReadAloud: input.readingDifficulty || wantsReadAloud,
    requiresVisualSchedule: false,
    requiresSensoryBreaks: false,
    // Adult/official evidence only (approved revision or finalised IEP) —
    // NEVER inferred from θ or from the learner's partner response-mode choice.
    requiresAAC: ctx?.requiresAAC === true,
    reducedMotion: false,
  };

  const cognitiveProfile = {
    // Neutral default — the baseline cannot honestly measure attention
    // endurance; adult evidence refines this via synthesis, with citations.
    attentionEnduranceMinutes: 15,
    workingMemorySupport: "none",
    taskInitiationSupport: "none",
    cognitiveFlexibilitySupport: "none",
    frustrationTriggers: [],
    calmingStrategies: [],
    motivationThemes: [],
    specialInterests: [],
  };

  const retestAttempts = Object.values(input.retestSummaries).reduce(
    (n, s) => n + s.attempted,
    0,
  );
  const evidenceProvenance: ComposedProfileRow["evidenceProvenance"] = [
    {
      source: "baseline",
      detail: `adaptive baseline: ${input.result.itemsAdministered} independent items, θ=${input.result.finalTheta.toFixed(2)} (${PROFILE_WRITER_VERSION})`,
      at: input.now,
    },
  ];
  if (retestAttempts > 0) {
    evidenceProvenance.push({
      source: "baseline",
      detail: `dynamic assessment: ${retestAttempts} supported-retest items (θ untouched)`,
      at: input.now,
    });
  }
  // Cite the exact adult/official rows that shaped the access profile, so a
  // reviewer can trace every access fact to its source instead of trusting a
  // boolean.
  if (ctx?.sources.profileRevisionId) {
    evidenceProvenance.push({
      source: "approved_profile_revision",
      detail: `access context from approved revision ${ctx.sources.profileRevisionId} (v${ctx.sources.profileVersion})`,
      at: input.now,
    });
  }
  for (const iepId of ctx?.sources.iepProfileIds ?? []) {
    evidenceProvenance.push({
      source: "iep_profile",
      detail: `access accommodations from finalised IEP ${iepId}`,
      at: input.now,
    });
  }

  return {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    enrolledGrade: enrolledBand,
    targetCurriculumGrade: enrolledBand,
    academicPlacements,
    accessProfile,
    cognitiveProfile,
    accommodations: [],
    prerequisiteGaps: [],
    evidenceProvenance,
    revisionReason: "baseline",
    assessmentMethod: input.assessmentMethod ?? null,
    calibrationVersion: input.calibrationVersion ?? null,
    effectiveAt: new Date(input.now),
  };
}

/**
 * Append the next profile revision (profileVersion = latest + 1). Append-only
 * by construction — nothing here updates or deletes a previous version.
 */
export async function writeAdaptiveProfile(db: any, row: ComposedProfileRow): Promise<{ id: string; profileVersion: number }> {
  // Serialize concurrent revision writers for this learner: the version is
  // allocated read-modify-write, so without the advisory lock two writers in
  // separate transactions could both read v(N) and both insert v(N+1). The
  // xact-scoped lock releases with the caller's transaction (the finalizer
  // runs this inside its atomic finalize tx).
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${row.learnerId}`}))`,
  );
  const [latest] = await db
    .select({ profileVersion: learnerAdaptiveProfiles.profileVersion })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.learnerId, row.learnerId),
        eq(learnerAdaptiveProfiles.tenantId, row.tenantId),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  const profileVersion = (latest?.profileVersion ?? 0) + 1;
  const [inserted] = await db
    .insert(learnerAdaptiveProfiles)
    .values({ ...row, profileVersion })
    .returning({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion });
  return inserted;
}

/**
 * A stored revision as the raw review surfaces send it
 * (GET …/profile/revisions/latest, GET /api/baseline/:learnerId/adaptive-profile):
 * the row as stored — notes and provenance included, those surfaces' purpose
 * (contract §7) — minus the server-side-only `measurementLineage` (migration
 * 0296: kernel, estimator, sufficiency and bank lineage of the measurement),
 * so the Phase 3 writer's lineage never reaches a wire by default.
 */
export function rawRevisionWire<T extends Record<string, unknown>>(row: T): Omit<T, "measurementLineage"> {
  const { measurementLineage: _serverSideOnly, ...wire } = row;
  return wire;
}

/** Latest profile revision for a learner (tenant-scoped), or null. */
export async function readLatestAdaptiveProfile(db: any, args: { learnerId: string; tenantId: string }) {
  const [row] = await db
    .select()
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.learnerId, args.learnerId),
        eq(learnerAdaptiveProfiles.tenantId, args.tenantId),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return row ?? null;
}
