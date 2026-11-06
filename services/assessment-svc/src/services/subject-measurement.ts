/**
 * Per-subject measurement records (implementation contract §2.2, §4, §5) —
 * the server-side `SubjectMeasurement` a baseline finalize persists for every
 * academic subject the kernel saw, built ONLY from the shared APIs:
 *
 *   estimate      @aivo/adaptive-baseline `estimateSubjects` (the kernel)
 *   sufficiency   @aivo/scoring `assessEvidenceSufficiency`
 *   claim         @aivo/scoring `resolveMeasurementClaimDetail` with the
 *                 PINNED artifact for the subject (scale-artifacts.ts), or
 *                 none → policy band
 *   operational   @aivo/scoring `projectOperationalBand` (delivery-policy/1)
 *                 + the delivery-policy/2 shadow for authored-ladder banks
 *   1.0 fields    @aivo/scoring `resolveGradePrecision` (grade-precision 2.0
 *                 adapter) — calibration / bandLabel / exactGradeEquivalent in
 *                 the 1.0 vocabulary, from the same estimate and artifact
 *
 * Scope rules (contract §1.1–1.2):
 *   - SEL (`social`) and Speech (`speech`) are NEVER measured here: no record,
 *     no placement, no operational band. Their evidence belongs to their own
 *     sections (contract §2.3), never to an academic θ.
 *   - math / reading / writing are the Discovery blueprint's academic
 *     subjects (`in_blueprint`); any other academic subject a legacy run
 *     administered (science, social studies) keeps its placement for lesson
 *     delivery but is `out_of_blueprint` — never counted toward coverage.
 *   - A subject the kernel could not estimate (below the item floor, or no
 *     independent evidence) is still REPORTED — sufficiency + an `unmeasured`
 *     claim — but carries `operational: null`: there is no θ to project, and
 *     the enrolled band is never substituted for one (contract §1.6).
 *
 * θ and SE live on these records (server-side, persisted in
 * learner_profiles.subject_estimates and on the revision's placements); no
 * family wire carries them. Pure: no I/O, no clock beyond `now`.
 */
import {
  discoveryAreaForSubject,
  type EstimationMode,
  type MeasurementClaim,
  type MeasurementSeedSource,
  type SubjectMeasurement,
} from "@aivo/aivo-intelligence-contracts";
import { ESTIMATOR_VERSION, SGD_ESTIMATOR_VERSION, type SubjectEstimate } from "@aivo/adaptive-baseline";
import {
  BASELINE_CORE_V2_GRADE_LADDER,
  assessEvidenceSufficiency,
  canonicalSubjectKey,
  projectOperationalBand,
  projectOperationalBandShadowV2,
  resolveGradePrecision,
  resolveMeasurementClaimDetail,
  type AuthoredGradeLadder,
  type GradeBand,
  type GradePrecisionResult,
  type ValidatedScaleArtifact,
} from "@aivo/scoring";
import type { SubjectRetestEvidence } from "./adaptive-baseline-runner.js";

/** Canonical keys of the subjects the academic IRT path never measures (SEL, Speech). */
export const NON_ACADEMIC_BASELINE_SUBJECTS: ReadonlySet<string> = new Set(["social", "speech"]);

/**
 * True when a subject (any spelling) may carry an academic θ, placement,
 * delivery band or mastery seed. SEL and Speech never may (contract §1.2).
 */
export function isAcademicPlacementSubject(subject: string | null | undefined): boolean {
  const key = canonicalSubjectKey(subject ?? null);
  return key !== null && !NON_ACADEMIC_BASELINE_SUBJECTS.has(key);
}

/**
 * A compat `subject_thetas` map (raw keys) without its SEL / Speech entries —
 * the rule every `learner_profiles.subject_thetas` writer applies (contract
 * §1.2), so no reader (brain-svc's per-family lookup, learning-svc) ever
 * receives an academic θ for SEL or Speech. Keys that do not canonicalise are
 * kept: this removes SEL / Speech, it does not re-validate the producer's keys.
 */
export function withoutNonAcademicSubjectThetas(thetas: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [rawSubject, theta] of Object.entries(thetas)) {
    const key = canonicalSubjectKey(rawSubject);
    if (key === null || !NON_ACADEMIC_BASELINE_SUBJECTS.has(key)) out[rawSubject] = theta;
  }
  return out;
}

export type BaselineScope = "in_blueprint" | "out_of_blueprint";

/** math / reading / writing are the Discovery blueprint; every other academic subject is outside it. */
export function baselineScopeFor(subjectKey: string): BaselineScope {
  const area = discoveryAreaForSubject(subjectKey)?.area;
  return area === "math" || area === "ela" ? "in_blueprint" : "out_of_blueprint";
}

/**
 * The bank whose item-parameter scale IS an authored grade ladder, for the
 * delivery-policy/2 shadow (contract §9 P02-K3): baseline-core v2's items are
 * authored on `b = (grade − 4)·0.55`. Any other bank (the dev seed, an
 * LLM-generated pool, a future field-calibrated version) gets no shadow —
 * a ladder is never assumed.
 */
export function authoredGradeLadderFor(bankId: string, bankVersion: string): Readonly<AuthoredGradeLadder> | null {
  return bankId === "baseline-core" && /^v?2\./.test(bankVersion) ? BASELINE_CORE_V2_GRADE_LADDER : null;
}

/** Seed of the per-subject estimate: unchanged (0) — contract §5.2. */
export const SUBJECT_ESTIMATE_SEED = 0;
export const SUBJECT_ESTIMATE_SEED_SOURCE: MeasurementSeedSource = "none";

/**
 * A subject the kernel could not estimate: the SubjectMeasurement facts it
 * does have, with no operational band (there is no θ to project).
 */
export type UnestimatedSubjectRecord = Omit<SubjectMeasurement, "operational"> & { operational: null };

/** What learner_profiles.subject_estimates stores per canonical subject. */
export type PersistedSubjectEstimate = SubjectMeasurement | UnestimatedSubjectRecord;

export interface MeasuredSubject {
  record: PersistedSubjectEstimate;
  /** The 1.0 projection of the same claim; null when the subject has no θ (no placement). */
  gradePrecision: GradePrecisionResult | null;
  /** The artifact the claim was resolved against (validated + pinned), if any. */
  artifact: ValidatedScaleArtifact | null;
  /** Difficulties of the items answered correctly with support (supported-level rule input). */
  helpedDifficulties: number[];
  baselineScope: BaselineScope;
}

export interface MeasurementBankFacts {
  bankId: string;
  bankVersion: string;
  bankContentHash: string | null;
  contentLanguage: string | null;
  /**
   * K-T4: the language each canonical subject's items were served in
   * (`measuredInLanguageBySubject`). A subject absent here was measured in
   * `contentLanguage`. Recorded on the lineage and used for the scale
   * artifact's language rule, so a study in one language never lends a
   * claim to a measurement in another.
   */
  measuredInLanguageBySubject?: Readonly<Record<string, string>>;
}

export interface BuildSubjectMeasurementsInput {
  /** Kernel output keyed by CANONICAL subject key. */
  estimates: Readonly<Record<string, SubjectEstimate>>;
  retestEvidence: Readonly<Record<string, SubjectRetestEvidence>>;
  enrolledBand: GradeBand;
  /** Pinned, validated artifacts by canonical subject key. */
  artifacts: ReadonlyMap<string, ValidatedScaleArtifact>;
  bank: MeasurementBankFacts;
  /** The configured estimator mode (`AIVO_BASELINE_ESTIMATOR`). */
  mode: EstimationMode;
  now: Date;
}

function estimatorVersionFor(estimate: SubjectEstimate, mode: EstimationMode): string {
  // An unestimated subject has no estimator of its own: record the one that
  // would have estimated it under the configured mode.
  return estimate.estimatorVersion ?? (mode === "posterior" ? ESTIMATOR_VERSION : SGD_ESTIMATOR_VERSION);
}

/**
 * Build one measurement record per academic subject the kernel reported
 * (SEL / Speech dropped). Keys are the kernel's canonical keys, in its order.
 */
export function buildSubjectMeasurements(input: BuildSubjectMeasurementsInput): Record<string, MeasuredSubject> {
  const out: Record<string, MeasuredSubject> = {};
  const ladder = authoredGradeLadderFor(input.bank.bankId, input.bank.bankVersion);
  const context = {
    bankId: input.bank.bankId,
    bankVersion: input.bank.bankVersion,
    bankContentHash: input.bank.bankContentHash,
    contentLanguage: input.bank.contentLanguage,
    now: input.now,
  };
  for (const [subjectKey, estimate] of Object.entries(input.estimates)) {
    if (!isAcademicPlacementSubject(subjectKey)) continue;
    const measuredInLanguage = input.bank.measuredInLanguageBySubject?.[subjectKey] ?? input.bank.contentLanguage;
    const assignment = discoveryAreaForSubject(subjectKey);
    const area = assignment && (assignment.area === "math" || assignment.area === "ela") ? assignment.area : null;
    const subdomain = area === "ela" ? assignment?.subdomain : undefined;
    const artifact = input.artifacts.get(subjectKey) ?? null;
    const retest = input.retestEvidence[subjectKey];
    const estimatorVersion = estimatorVersionFor(estimate, input.mode);

    const sufficiency = assessEvidenceSufficiency(estimate);
    const claimInput = {
      estimate: {
        subjectKey,
        basis: estimate.basis,
        theta: estimate.theta,
        standardError: estimate.standardError,
        independentCount: estimate.independentCount,
        distinctSkills: estimate.distinctSkills,
        floorBound: estimate.floorBound,
        ceilingBound: estimate.ceilingBound,
        converged: estimate.converged,
        kernelVersion: estimate.kernelVersion,
        estimatorVersion: estimate.estimatorVersion,
      },
      artifact,
      context: { ...context, contentLanguage: measuredInLanguage },
      enrolledBand: input.enrolledBand,
    };
    const claim: MeasurementClaim = resolveMeasurementClaimDetail(claimInput).claim;

    const theta = estimate.basis === "estimated" && estimate.theta !== null ? estimate.theta : null;
    let operational: SubjectMeasurement["operational"] | null = null;
    let gradePrecision: GradePrecisionResult | null = null;
    if (theta !== null) {
      const projection = projectOperationalBand(theta, input.enrolledBand);
      operational = {
        band: projection.band,
        policyVersion: projection.policyVersion,
        clampedAtTarget: projection.clampedAtTarget,
        clampedAtFloor: projection.clampedAtFloor,
        ...(ladder
          ? (() => {
              const shadow = projectOperationalBandShadowV2(theta, input.enrolledBand, ladder);
              return { shadow: { policyVersion: shadow.policyVersion, band: shadow.band } };
            })()
          : {}),
      };
      gradePrecision = resolveGradePrecision({
        subjectKey,
        theta,
        independentItemCount: estimate.independentCount,
        enrolledBand: input.enrolledBand,
        standardError: estimate.standardError,
        distinctSkills: estimate.distinctSkills,
        floorBound: estimate.floorBound,
        ceilingBound: estimate.ceilingBound,
        converged: estimate.converged,
        kernelVersion: estimate.kernelVersion,
        estimatorVersion: estimate.estimatorVersion,
        artifact,
        context,
      });
    }

    const common = {
      subjectKey,
      area,
      ...(subdomain ? { subdomain } : {}),
      basis: estimate.basis,
      mode: estimate.mode,
      ...(estimate.fallbackReason ? { fallbackReason: estimate.fallbackReason } : {}),
      theta: estimate.theta,
      standardError: estimate.standardError,
      information: estimate.information,
      independentCount: estimate.independentCount,
      supportedCount: estimate.supportedCount,
      distinctSkills: estimate.distinctSkills,
      floorBound: estimate.floorBound,
      ceilingBound: estimate.ceilingBound,
      converged: estimate.converged,
      sufficiency: { level: sufficiency.level, reasons: [...sufficiency.reasons], version: sufficiency.version },
      claim,
      supportedEvidence: {
        attempted: retest?.attempted ?? 0,
        helped: retest?.helped ?? 0,
        promptTypes: [...(retest?.promptTypes ?? [])],
        conditionKeys: [...(retest?.conditionKeys ?? [])],
      },
      lineage: {
        kernelVersion: estimate.kernelVersion,
        estimatorVersion,
        sufficiencyVersion: sufficiency.version,
        bankId: input.bank.bankId,
        bankVersion: input.bank.bankVersion,
        bankContentHash: input.bank.bankContentHash,
        seed: SUBJECT_ESTIMATE_SEED,
        seedSource: SUBJECT_ESTIMATE_SEED_SOURCE,
        ...(measuredInLanguage ? { measuredInLanguage } : {}),
      },
    };
    const record: PersistedSubjectEstimate = operational ? { ...common, operational } : { ...common, operational: null };
    out[subjectKey] = {
      record,
      gradePrecision,
      artifact,
      helpedDifficulties: [...(retest?.helpedDifficulties ?? [])],
      baselineScope: baselineScopeFor(subjectKey),
    };
  }
  return out;
}
