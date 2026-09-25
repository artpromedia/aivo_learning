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
 *   currentSupportedLevel      — EQUAL to independent unless the
 *                                supported-retest pass recorded at least
 *                                SUPPORTED_LEVEL_MIN_HELPED helped successes
 *                                whose median difficulty projects (delivery-
 *                                policy/1) to a HIGHER band — then that band,
 *                                capped at the target. No automatic one-band
 *                                boost (contract §5.6): a supported success
 *                                never becomes a whole-grade gain by rule.
 *
 * Every measured placement also carries its server-side measurement record
 * (`measurement`: the contracts `SubjectMeasurement`, θ/SE included — never a
 * family wire), the honest claim, the operational projection, the evidence
 * sufficiency (which replaces the retired item-count `confidence`, now null),
 * the supported evidence, and WHEN it was measured (`assessedAt` — the
 * baseline run's own completion, never refreshed by an adult action).
 * SEL (`social`) and Speech never get an academic placement; science /
 * social-studies placements stay for lesson delivery, tagged
 * `baselineScope: "out_of_blueprint"`.
 *
 * Carry-forward (P03): a subject the prior GOVERNING revision placed but this
 * run did not measure is copied verbatim into the new revision, marked
 * `source: "carried_forward"` with the revision it came from and its ORIGINAL
 * assessedAt — so lessons (which keep that subject's prior delivery band) and
 * the profile agree, and old evidence is never presented as new.
 *
 * The writer is append-only: every revision inserts profileVersion + 1 and
 * the previous row keeps its evidence forever. It records ONLY what the
 * baseline can honestly measure — response-mode needs, AAC, sensory
 * accommodations are adult-sourced facts that arrive via brain_states, so
 * they default here to the least-assuming values and are never inferred
 * from a placement score.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { learnerAdaptiveProfiles, selectGoverningRevision } from "@aivo/db";
import type {
  CommunicationProfile,
  DiscoveryBundleCoverage,
  MeasurementClaim,
  SelProfile,
  SubjectMeasurement,
  SupportedEvidence,
} from "@aivo/aivo-intelligence-contracts";
import {
  deliveryLevelFromTheta,
  gradeBandIndex,
  normalizeGradeBand,
  projectOperationalBand,
  GRADE_BANDS,
  type GradeBand,
} from "@aivo/scoring";
import type { BaselineResult, SupportedRetestSummary } from "@aivo/adaptive-baseline";
import {
  isAcademicPlacementSubject,
  type BaselineScope,
  type MeasuredSubject,
} from "./subject-measurement.js";

/** 2: measurement records on placements, no automatic boost, confidence null, carry-forward. */
export const PROFILE_WRITER_VERSION = "adaptive-profile-writer/2";

/**
 * The supported-level rule (contract §5.6, §9 Q3 — provisional pending the
 * assessment owner's sign-off): supported rises above independent only on at
 * least this many helped successes whose median difficulty projects higher.
 */
export const SUPPORTED_LEVEL_MIN_HELPED = 2;
export const SUPPORTED_LEVEL_POLICY_VERSION = "supported-level/1";

/** DomainPlacement (@aivo/pedagogy shape — kept structural to avoid a dep). */
export interface ComposedDomainPlacement {
  targetGrade: string;
  currentInstructionalLevel: string;
  currentIndependentLevel: string;
  currentSupportedLevel: string;
  /**
   * @deprecated The item-count ramp is not an uncertainty (review B5); null
   * on every new row — `evidenceSufficiency` replaces it (contract §5.7).
   */
  confidence: null;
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
  /** SERVER-SIDE measurement record (θ / SE included); family wires never carry it. */
  measurement: SubjectMeasurement;
  /** What the measurement may honestly claim (contract §2.2). */
  claim: MeasurementClaim;
  /** The delivery-policy/1 projection (+ policy/2 shadow) the independent level came from. */
  operational: SubjectMeasurement["operational"];
  evidenceSufficiency: SubjectMeasurement["sufficiency"];
  supportedEvidence: SupportedEvidence;
  /** Independent (θ-evidence) items behind the placement. */
  independentItemCount: number;
  /** When the evidence was collected: the baseline run's completion (ISO), or null when unknown. */
  assessedAt: string | null;
  source: "baseline";
  baselineScope: BaselineScope;
}

export interface ComposeProfileInput {
  learnerId: string;
  tenantId: string;
  /** Raw enrolled grade as stored on the learner row (normalized inside). */
  enrolledGradeRaw: string | null;
  result: BaselineResult;
  /**
   * Per-canonical-subject measurement records (baseline-session
   * `subjectMeasurements`). Only subjects with an estimated θ are placed;
   * SEL / Speech are never placed even if a caller passes them.
   */
  subjectMeasurements: Record<string, MeasuredSubject>;
  retestSummaries: Record<string, SupportedRetestSummary>;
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
  /**
   * Measurement provenance (migration 0296). `assessedAt` is the session's
   * completion — every measured placement is stamped with it; absent ⇒ null
   * (truthfully unknown), never the write time.
   */
  assessedAt?: string | null;
  assessmentStartedAt?: string | null;
  sourceBaselineSessionId?: string | null;
  estimatorVersion?: string | null;
  measurementLineage?: Record<string, unknown> | null;
  /**
   * The bundle's four-area coverage (contracts `DiscoveryBundleCoverage`,
   * migration 0296 column, exactly four areas) — persisted on the revision so
   * the family view reports the truth of what Discovery covered. Absent ⇒ null
   * (a legacy / non-Discovery finalize), and the family view falls back to the
   * contracts' legacy inference rule.
   */
  discoveryCoverage?: DiscoveryBundleCoverage | null;
  /**
   * The governed MEASURED Speech / SEL sections (migration 0300), composed by
   * the Speech/SEL producer from governed evidence and validated against the
   * contracts zod schemas before this call. Absent / null ⇒ no governed section
   * (the column stays NULL and the reader shows the typed pending state) —
   * never a fabricated section (contract §1.6, §2.3).
   */
  speechProfile?: CommunicationProfile | null;
  selProfile?: SelProfile | null;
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
  assessedAt: Date | null;
  assessmentStartedAt: Date | null;
  sourceBaselineSessionId: string | null;
  estimatorVersion: string | null;
  measurementLineage: Record<string, unknown> | null;
  discoveryCoverage: DiscoveryBundleCoverage | null;
  /** Governed MEASURED Speech / SEL sections (migration 0300); null = none. */
  speechProfile: CommunicationProfile | null;
  selProfile: SelProfile | null;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The supported level (contract §5.6): independent, unless at least
 * SUPPORTED_LEVEL_MIN_HELPED items were answered correctly WITH support and
 * the median of their difficulties projects — through the same operational
 * policy as the independent level — to a higher band. Capped at the target
 * (the enrolled band). Exported for testing.
 */
export function supportedLevelFor(input: {
  independent: GradeBand;
  enrolledBand: GradeBand;
  helpedDifficulties: readonly number[];
}): GradeBand {
  const finite = input.helpedDifficulties.filter((b) => Number.isFinite(b));
  if (finite.length < SUPPORTED_LEVEL_MIN_HELPED) return input.independent;
  const projected = projectOperationalBand(median(finite), input.enrolledBand).band;
  const capped = Math.min(gradeBandIndex(projected), gradeBandIndex(input.enrolledBand));
  return capped > gradeBandIndex(input.independent) ? (GRADE_BANDS[capped] as GradeBand) : input.independent;
}

/**
 * Compose one subject's DomainPlacement from its measurement record.
 * Returns null when the subject has no estimated θ (nothing to place — its
 * record still reports it) or is not an academic placement subject (SEL /
 * Speech). Exported for direct testing.
 */
export function composeDomainPlacement(input: {
  measured: MeasuredSubject;
  enrolledBand: GradeBand;
  retest: SupportedRetestSummary | undefined;
  now: string;
  assessedAt: string | null;
}): ComposedDomainPlacement | null {
  const { record, gradePrecision } = input.measured;
  if (!isAcademicPlacementSubject(record.subjectKey)) return null;
  if (record.basis !== "estimated" || record.operational === null || gradePrecision === null) return null;
  const measurement = record as SubjectMeasurement;
  const independent = measurement.operational.band as GradeBand;
  const supported = supportedLevelFor({
    independent,
    enrolledBand: input.enrolledBand,
    helpedDifficulties: input.measured.helpedDifficulties,
  });
  const evidenceSources = ["baseline_adaptive"];
  if (input.retest && input.retest.attempted > 0) evidenceSources.push("supported_retest");
  return {
    targetGrade: input.enrolledBand,
    // Instruction happens at the frontier: the supported band when the
    // evidence earned one, else the independent band.
    currentInstructionalLevel: supported,
    currentIndependentLevel: independent,
    currentSupportedLevel: supported,
    confidence: null,
    evidenceSources,
    lastUpdatedAt: input.now,
    // 1.0 fields through the grade-precision 2.0 adapter (same estimate,
    // same artifact as `claim`), in the 1.0 vocabulary 1.0 readers expect.
    calibration: gradePrecision.calibration,
    bandLabel: gradePrecision.bandLabel,
    exactGradeEquivalent: gradePrecision.exactGrade,
    precisionReason: gradePrecision.reason,
    precisionMethod: gradePrecision.method,
    cutScoreVersion: gradePrecision.cutScoreVersion,
    measurement,
    claim: measurement.claim,
    operational: measurement.operational,
    evidenceSufficiency: measurement.sufficiency,
    supportedEvidence: measurement.supportedEvidence,
    independentItemCount: measurement.independentCount,
    assessedAt: input.assessedAt,
    source: "baseline",
    baselineScope: input.measured.baselineScope,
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

  const assessedAt = input.assessedAt ?? null;
  const academicPlacements: Record<string, ComposedDomainPlacement> = {};
  for (const [key, measured] of Object.entries(input.subjectMeasurements)) {
    const placement = composeDomainPlacement({
      measured,
      enrolledBand,
      retest: input.retestSummaries[key],
      now: input.now,
      assessedAt,
    });
    if (placement) academicPlacements[key] = placement;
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
    assessedAt: assessedAt ? new Date(assessedAt) : null,
    assessmentStartedAt: input.assessmentStartedAt ? new Date(input.assessmentStartedAt) : null,
    sourceBaselineSessionId: input.sourceBaselineSessionId ?? null,
    estimatorVersion: input.estimatorVersion ?? null,
    measurementLineage: input.measurementLineage ?? null,
    discoveryCoverage: input.discoveryCoverage ?? null,
    speechProfile: input.speechProfile ?? null,
    selProfile: input.selProfile ?? null,
  };
}

/** A prior revision's placements, as the carry-forward reads them. */
export interface PriorGoverningRevision {
  id: string;
  academicPlacements: unknown;
  assessedAt: Date | string | null;
  measuredFromRevisionId?: string | null;
  accessProfile?: unknown;
}

function isoOrNull(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

/**
 * Carry forward what this run did not re-measure (P03): every subject the
 * prior governing revision placed that `placements` lacks is copied VERBATIM,
 * marked `source: "carried_forward"`, with `carriedFromRevisionId` (the
 * revision it was first carried from, else the baseline revision a synthesis
 * / recommendation revision was measured from, else the prior revision
 * itself) and its ORIGINAL `assessedAt` (the placement's own, else the prior
 * revision's; null when unknown — never this run's date).
 *
 * An ADULT decision is not a measurement: a placement whose own source is
 * neither `baseline` nor `carried_forward` (e.g. a parent-approved
 * recommendation's `parent_approved_recommendation`, which changed its
 * instructional level) is credited to the revision that RECORDED that
 * decision — `carriedFromRevisionId` is the prior revision itself, never the
 * baseline it was measured from — and keeps its own source as
 * `carriedSource`. Carried again later, both are kept as they are. Never carried:
 * SEL / Speech keys (no academic placement exists for them any more) and
 * non-subject keys (the legacy `all` pseudo-placement is an instructional
 * override, not a subject). Pure.
 */
export function carryForwardPlacements(
  placements: Readonly<Record<string, unknown>>,
  prior: PriorGoverningRevision | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...placements };
  if (!prior || !prior.academicPlacements || typeof prior.academicPlacements !== "object") return out;
  const priorAssessedAt = isoOrNull(prior.assessedAt);
  for (const [key, placement] of Object.entries(prior.academicPlacements as Record<string, unknown>)) {
    if (key in out || key === "all" || !isAcademicPlacementSubject(key)) continue;
    if (!placement || typeof placement !== "object") continue;
    const p = placement as Record<string, unknown>;
    const ownSource = typeof p.source === "string" ? p.source : null;
    const adultDecision = ownSource !== null && ownSource !== "baseline" && ownSource !== "carried_forward";
    out[key] = {
      ...p,
      source: "carried_forward",
      ...(adultDecision ? { carriedSource: ownSource } : {}),
      carriedFromRevisionId: adultDecision
        ? prior.id
        : (typeof p.carriedFromRevisionId === "string" && p.carriedFromRevisionId) ||
          prior.measuredFromRevisionId ||
          prior.id,
      assessedAt: typeof p.assessedAt === "string" ? p.assessedAt : priorAssessedAt,
    };
  }
  return out;
}

/**
 * A new baseline RETIRES the prior governing revision's subject-less
 * instructional override (P03-W5): `accessProfile.instructionalOverride`
 * (recommendation-svc's global delivery change), or a legacy base's `all`
 * pseudo-placement. The override was a decision against the OLD measurement;
 * the new revision's access profile is composed fresh, and the finalize's
 * curriculum alignment likewise replaces the learner's global delivery level
 * with the measured one — carrying the override on the revision alone would
 * make the profile and lesson delivery disagree. Subject overrides follow
 * the subject: kept (carried) when the subject was not re-measured, replaced
 * when it was. The retirement is never silent: this returns the provenance
 * entry that cites the revision (and recommendation) whose override ended,
 * or null when the prior revision held none. Pure.
 */
export function retiredInstructionalOverrideProvenance(
  prior: PriorGoverningRevision | null,
  at: string,
): { source: string; detail: string; at: string } | null {
  if (!prior) return null;
  const access = prior.accessProfile;
  const current =
    access && typeof access === "object" && !Array.isArray(access)
      ? (access as Record<string, unknown>).instructionalOverride
      : undefined;
  const placements =
    prior.academicPlacements && typeof prior.academicPlacements === "object"
      ? (prior.academicPlacements as Record<string, unknown>)
      : {};
  const legacyAll = placements["all"];
  let override: Record<string, unknown> | null = null;
  if (current && typeof current === "object" && !Array.isArray(current)) {
    override = current as Record<string, unknown>;
  } else if (legacyAll && typeof legacyAll === "object" && !Array.isArray(legacyAll)) {
    const all = legacyAll as Record<string, unknown>;
    override = { instructionalLevel: all.currentInstructionalLevel ?? null, source: all.source ?? null, recommendationId: null };
  }
  if (!override) return null;
  const recommendationId = typeof override.recommendationId === "string" ? override.recommendationId : null;
  return {
    source: "baseline",
    detail:
      `instructional override retired by this baseline: level ${String(override.instructionalLevel ?? "unknown")} ` +
      `(${String(override.source ?? "unknown source")}) from revision ${prior.id}` +
      (recommendationId ? `, recommendation ${recommendationId}` : ""),
    at,
  };
}

/**
 * Take the revision writers' shared per-learner lock
 * (`pg_advisory_xact_lock(hashtext('adaptive_profile:'||learnerId))` — the
 * evidence synthesis and recommendation-svc's apply take the same key).
 * Transaction-scoped and re-entrant, so a caller that already holds it may
 * take it again.
 *
 * LOCK ORDER: every revision writer takes this lock BEFORE any learner-scoped
 * row lock (learner_profiles, learners). recommendation-svc's apply takes it
 * first and then updates learner_profiles / learners; a writer that locked one
 * of those rows first and only then waited here would close a deadlock cycle
 * with it. The baseline finalizer therefore takes it right after its session
 * row lock, before its first learner-scoped write.
 */
export async function lockLearnerRevisionWriters(db: any, learnerId: string): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`adaptive_profile:${learnerId}`}))`);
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
  // runs this inside its atomic finalize tx, where it already holds it —
  // re-taking it is a no-op).
  await lockLearnerRevisionWriters(db, row.learnerId);
  // Carry-forward reads the GOVERNING revision under the lock, so no
  // concurrent revision writer can move it between this read and the insert.
  const prior = await selectGoverningRevision(db, { tenantId: row.tenantId, learnerId: row.learnerId });
  const academicPlacements = carryForwardPlacements(row.academicPlacements, prior);
  const retired = retiredInstructionalOverrideProvenance(prior, row.effectiveAt.toISOString());
  const evidenceProvenance = retired ? [...row.evidenceProvenance, retired] : row.evidenceProvenance;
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
    .values({ ...row, academicPlacements, evidenceProvenance, profileVersion })
    .returning({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion });
  return inserted;
}

/**
 * A stored revision as the raw review surfaces send it
 * (GET …/profile/revisions/latest, GET /api/baseline/:learnerId/adaptive-profile):
 * the row as stored — notes and provenance included, those surfaces' purpose
 * (contract §7) — minus what is server-side only: the revision's
 * `measurementLineage` (migration 0296: kernel, estimator, sufficiency and
 * bank lineage) and each placement's `measurement` record (the contracts
 * SubjectMeasurement, θ / SE included — contract §2.2). Everything a reader
 * needs from the measurement travels beside it on the placement (claim,
 * operational band, sufficiency, supported evidence, counts, assessedAt).
 */
export function rawRevisionWire<T extends Record<string, unknown>>(row: T): Omit<T, "measurementLineage"> {
  const { measurementLineage: _serverSideOnly, ...wire } = row;
  const placements = (wire as Record<string, unknown>).academicPlacements;
  if (!placements || typeof placements !== "object" || Array.isArray(placements)) return wire;
  const stripped: Record<string, unknown> = {};
  for (const [key, placement] of Object.entries(placements as Record<string, unknown>)) {
    if (placement && typeof placement === "object" && !Array.isArray(placement) && "measurement" in placement) {
      const { measurement: _serverSideMeasurement, ...rest } = placement as Record<string, unknown>;
      stripped[key] = rest;
    } else {
      stripped[key] = placement;
    }
  }
  return { ...wire, academicPlacements: stripped } as Omit<T, "measurementLineage">;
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
