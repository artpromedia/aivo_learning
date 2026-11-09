/**
 * Calibration (scale) artifacts and the measurement-claim resolver
 * (implementation contract §5.4, §5.8, §5.9; review finding B4).
 *
 * A reporting-scale value such as "Math 5.5" is a CLAIM about a learner,
 * and it is honest only when three things hold at once:
 *
 *   1. an immutable, versioned scale artifact exists that says what the
 *      scale MEANS, how θ maps onto it, at what resolution, for which bank /
 *      estimator / population, backed by which study and approval — and it
 *      validates: strictly monotone, finite knots whose values the
 *      resolution divides, inside its validity window, not withdrawn, digest
 *      recomputed and matching, never `test_only` in production, never an
 *      unapproved production artifact (`validateScaleArtifact`);
 *   2. the artifact APPLIES to this measurement (`isArtifactApplicable`);
 *   3. the estimate is precise enough: sufficient evidence, finite SE within
 *      the artifact's cap, not bound, inside the calibrated θ range.
 *
 * Otherwise the claim degrades — honestly and typed — to a `range` on the
 * artifact's scale, a `policy_band` label (the operational delivery policy's
 * neighbourhood: explicitly NOT a statistical interval and NOT a
 * measurement), or `unmeasured`. The claim is never clamped to enrollment:
 * only the operational band clamps (`projectOperationalBand`).
 *
 * The registry this replaces accepted any table with a non-empty
 * "validation" string. No production artifact ships; test-only fixtures
 * live under `__tests__/fixtures/*.test-only.json`. Hashing is injected
 * (`sha256Hex`) so this package stays platform-neutral; the digest is
 * always recomputed here from the canonical JSON, never trusted.
 */
import {
  CALIBRATION_ARTIFACT_SCOPES,
  MEASUREMENT_UNITS,
  discoveryAreaForSubject,
  type CalibrationArtifactRef,
  type CalibrationArtifactScope,
  type MeasurementClaim,
  type MeasurementUnit,
  type SubjectMeasurement,
} from "@aivo/aivo-intelligence-contracts";

import {
  GRADE_BANDS,
  canonicalSubjectKey,
  deliveryLevelFromTheta,
  gradeBandIndex,
  projectOperationalBand,
  type GradeBand,
} from "./delivery-level.js";
import { assessEvidenceSufficiency } from "./evidence-sufficiency.js";

/** Artifact document format; bump on any change to its shape or canonical JSON. */
export const SCALE_ARTIFACT_FORMAT = "measurement-scale-artifact/1";

/** Claim-resolver rules version; bump on any change to the point / range / band rules. */
export const MEASUREMENT_CLAIM_VERSION = "measurement-claim/1";

/**
 * Platform caps no artifact may loosen (the existing grade-precision gates,
 * kept): an artifact's own claim rules can only be stricter.
 */
export const MIN_ITEMS_FOR_EXACT_GRADE = 6;
export const MAX_SE_FOR_EXACT_GRADE = 0.35;

/* ------------------------------- Artifact ------------------------------ */

/** One knot of the monotone θ → reporting-scale map (linear between knots). */
export interface ScaleConversionKnot {
  theta: number;
  value: number;
}

export interface ScaleArtifactClaimRules {
  /** Largest logit SE a point may carry (≤ MAX_SE_FOR_EXACT_GRADE). */
  maxStandardError: number;
  /** Fewest independent items behind a point (≥ MIN_ITEMS_FOR_EXACT_GRADE). */
  minIndependentItems: number;
  /** Interval half-width in SEs for lower/upper (e.g. 1.96 for ~95%). */
  intervalZ: number;
}

export interface ScaleArtifactApplicabilityRules {
  bankId: string;
  bankVersion: string;
  /** The frozen bank version's sha256 content hash (`sha256:…`). */
  bankContentHash: string;
  /** Estimation kernel versions the calibration holds for. */
  kernelVersions: string[];
  /** Estimator versions (SGD / posterior) the calibration holds for. */
  estimatorVersions: string[];
  /** Enrolled-grade population the study covered (inclusive). */
  enrolledGrades: { min: GradeBand; max: GradeBand };
  /**
   * Content languages covered. null = the study did not name a language:
   * it covers the source language ("en") only. A measurement in any other
   * language needs an artifact that lists it — a θ-to-scale study is never
   * pooled across languages (K-T4).
   */
  contentLanguages: string[] | null;
}

/** The authored source language: the only language an artifact with `contentLanguages: null` covers. */
export const SCALE_SOURCE_CONTENT_LANGUAGE = "en";

export interface ScaleArtifactMethod {
  kind: string;
  sampleSize: number | null;
  studyRefs: string[];
}

export interface ScaleArtifactApproval {
  approvedBy: string;
  approvedAt: string;
  approvalRefs: string[];
}

export interface MeasurementScaleArtifact {
  format: typeof SCALE_ARTIFACT_FORMAT;
  artifactId: string;
  key: string;
  version: string;
  scope: CalibrationArtifactScope;
  /** Canonical academic subject key (`canonicalSubjectKey`): math / reading / writing. */
  subjectKey: string;
  unit: MeasurementUnit;
  /** What a value on this scale means (e.g. what 5.5 is — not "halfway through grade 5"). */
  meaning: string;
  /** Reporting granularity: 0.5 ⇒ halves allowed; every knot value is a multiple. */
  resolution: number;
  conversion: ScaleConversionKnot[];
  claimRules: ScaleArtifactClaimRules;
  applicability: ScaleArtifactApplicabilityRules;
  method: ScaleArtifactMethod;
  validFrom: string;
  validTo: string | null;
  /** Required for `production`. */
  approval: ScaleArtifactApproval | null;
  /** The only mutable facts (outside the digest). */
  withdrawnAt: string | null;
  withdrawnReason: string | null;
  /** `sha256:<hex>` over `canonicalScaleArtifactJson`. */
  digest: string;
}

declare const validatedScaleArtifact: unique symbol;

/** An artifact that passed `validateScaleArtifact` (deep-frozen). Nothing else can back a claim. */
export type ValidatedScaleArtifact = Readonly<MeasurementScaleArtifact> & {
  readonly [validatedScaleArtifact]: true;
};

export interface ScaleArtifactValidationContext {
  now: Date;
  /** Production / staging: refuse `test_only` artifacts. */
  production: boolean;
  /** sha256 of a UTF-8 string, as lowercase hex (e.g. node:crypto). */
  sha256Hex: (text: string) => string;
}

export type ScaleArtifactValidation =
  | { ok: true; artifact: ValidatedScaleArtifact }
  | { ok: false; errors: string[] };

/** Fields outside the digest: the digest itself and the withdrawal facts. */
const DIGEST_EXCLUDED_FIELDS: ReadonlySet<string> = new Set(["digest", "withdrawnAt", "withdrawnReason"]);

const SHA256_DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/** Tolerance for "the resolution divides the value" (5.5 / 0.5 = 11). */
const RESOLUTION_EPSILON = 1e-9;

function canonicalValue(value: unknown, path: string): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`canonicalScaleArtifactJson: non-finite number at ${path}`);
    return value;
  }
  if (Array.isArray(value)) return value.map((v, i) => canonicalValue(v, `${path}[${i}]`));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as object).sort()) {
      out[key] = canonicalValue((value as Record<string, unknown>)[key], `${path}.${key}`);
    }
    return out;
  }
  throw new Error(`canonicalScaleArtifactJson: unsupported ${typeof value} at ${path}`);
}

/**
 * The canonical JSON the digest covers: every field except `digest`,
 * `withdrawnAt` and `withdrawnReason`, keys sorted at every depth, arrays in
 * order, no whitespace. Throws on values JSON cannot represent exactly.
 */
export function canonicalScaleArtifactJson(artifact: Readonly<Record<string, unknown>>): string {
  const payload: Record<string, unknown> = {};
  for (const key of Object.keys(artifact)) {
    if (!DIGEST_EXCLUDED_FIELDS.has(key)) payload[key] = artifact[key];
  }
  return JSON.stringify(canonicalValue(payload, "$"));
}

/** `sha256:<hex>` of the canonical JSON — what `digest` must equal. */
export function computeScaleArtifactDigest(
  artifact: Readonly<Record<string, unknown>>,
  sha256Hex: (text: string) => string,
): string {
  return `sha256:${sha256Hex(canonicalScaleArtifactJson(artifact))}`;
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function nonEmpty(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isoInstant(v: unknown): number | null {
  if (typeof v !== "string" || !ISO_INSTANT_RE.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

function nonEmptyStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every(nonEmpty);
}

function isGradeBand(v: unknown): v is GradeBand {
  return typeof v === "string" && (GRADE_BANDS as readonly string[]).includes(v);
}

function dividesBy(value: number, resolution: number): boolean {
  const steps = value / resolution;
  return Math.abs(steps - Math.round(steps)) <= RESOLUTION_EPSILON;
}

function unknownKeys(o: Obj, allowed: readonly string[], where: string, errors: string[]): void {
  for (const key of Object.keys(o)) if (!allowed.includes(key)) errors.push(`unknown_field:${where}${key}`);
}

const ARTIFACT_KEYS = [
  "format",
  "artifactId",
  "key",
  "version",
  "scope",
  "subjectKey",
  "unit",
  "meaning",
  "resolution",
  "conversion",
  "claimRules",
  "applicability",
  "method",
  "validFrom",
  "validTo",
  "approval",
  "withdrawnAt",
  "withdrawnReason",
  "digest",
] as const;

/** True for the academic subjects a grade-scale artifact may exist for (math, reading, writing). */
function isAcademicSubject(subjectKey: string): boolean {
  const assignment = discoveryAreaForSubject(subjectKey);
  if (!assignment) return false;
  // Speech / SEL use their own measures — never a grade scale (contract §1.2).
  return assignment.area === "math" || (assignment.area === "ela" && assignment.subdomain !== undefined);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const v of Object.values(value as object)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/**
 * Validate an artifact as loaded (DB row / JSON). Collects every error;
 * returns a deep-frozen, branded copy only when there are none. Callers
 * FAIL CLOSED on `ok: false`: no artifact ⇒ band output, never a crash.
 */
export function validateScaleArtifact(input: unknown, ctx: ScaleArtifactValidationContext): ScaleArtifactValidation {
  const errors: string[] = [];
  if (!isObj(input)) return { ok: false, errors: ["not_an_object"] };
  const a = input;
  unknownKeys(a, ARTIFACT_KEYS, "", errors);

  if (a.format !== SCALE_ARTIFACT_FORMAT) errors.push("format");
  for (const field of ["artifactId", "key", "version", "meaning"] as const) {
    if (!nonEmpty(a[field])) errors.push(`field:${field}`);
  }
  if (!(CALIBRATION_ARTIFACT_SCOPES as readonly unknown[]).includes(a.scope)) errors.push("field:scope");
  if (!(MEASUREMENT_UNITS as readonly unknown[]).includes(a.unit)) errors.push("field:unit");

  if (!nonEmpty(a.subjectKey)) {
    errors.push("field:subjectKey");
  } else if (canonicalSubjectKey(a.subjectKey) !== a.subjectKey) {
    errors.push("subject_not_canonical");
  } else if (!isAcademicSubject(a.subjectKey)) {
    errors.push("subject_not_academic");
  }

  const resolution = a.resolution;
  const resolutionOk = finite(resolution) && resolution > 0;
  if (!resolutionOk) errors.push("field:resolution");

  if (!Array.isArray(a.conversion) || a.conversion.length < 2) {
    errors.push("conversion_too_short");
  } else {
    let prev: ScaleConversionKnot | null = null;
    for (let i = 0; i < a.conversion.length; i++) {
      const knot: unknown = a.conversion[i];
      if (!isObj(knot) || !finite(knot.theta) || !finite(knot.value)) {
        errors.push(`conversion_knot_not_finite:${i}`);
        prev = null;
        continue;
      }
      unknownKeys(knot, ["theta", "value"], `conversion[${i}].`, errors);
      const current: ScaleConversionKnot = { theta: knot.theta, value: knot.value };
      if (prev && !(current.theta > prev.theta && current.value > prev.value)) {
        errors.push(`conversion_not_strictly_increasing:${i}`);
      }
      if (resolutionOk && !dividesBy(current.value, resolution)) errors.push(`resolution_does_not_divide:${i}`);
      prev = current;
    }
  }

  if (!isObj(a.claimRules)) {
    errors.push("field:claimRules");
  } else {
    const r = a.claimRules;
    unknownKeys(r, ["maxStandardError", "minIndependentItems", "intervalZ"], "claimRules.", errors);
    if (!(finite(r.maxStandardError) && r.maxStandardError > 0)) errors.push("field:claimRules.maxStandardError");
    else if (r.maxStandardError > MAX_SE_FOR_EXACT_GRADE) errors.push("claim_max_se_above_platform_cap");
    if (!(Number.isInteger(r.minIndependentItems) && (r.minIndependentItems as number) >= 1)) {
      errors.push("field:claimRules.minIndependentItems");
    } else if ((r.minIndependentItems as number) < MIN_ITEMS_FOR_EXACT_GRADE) {
      errors.push("claim_min_items_below_platform_floor");
    }
    if (!(finite(r.intervalZ) && r.intervalZ > 0)) errors.push("field:claimRules.intervalZ");
  }

  if (!isObj(a.applicability)) {
    errors.push("field:applicability");
  } else {
    const ap = a.applicability;
    unknownKeys(
      ap,
      [
        "bankId",
        "bankVersion",
        "bankContentHash",
        "kernelVersions",
        "estimatorVersions",
        "enrolledGrades",
        "contentLanguages",
      ],
      "applicability.",
      errors,
    );
    if (!nonEmpty(ap.bankId)) errors.push("field:applicability.bankId");
    if (!nonEmpty(ap.bankVersion)) errors.push("field:applicability.bankVersion");
    if (typeof ap.bankContentHash !== "string" || !SHA256_DIGEST_RE.test(ap.bankContentHash)) {
      errors.push("field:applicability.bankContentHash");
    }
    if (!nonEmptyStrings(ap.kernelVersions)) errors.push("field:applicability.kernelVersions");
    if (!nonEmptyStrings(ap.estimatorVersions)) errors.push("field:applicability.estimatorVersions");
    const grades = ap.enrolledGrades;
    if (!isObj(grades) || !isGradeBand(grades.min) || !isGradeBand(grades.max)) {
      errors.push("field:applicability.enrolledGrades");
    } else {
      unknownKeys(grades, ["min", "max"], "applicability.enrolledGrades.", errors);
      if (gradeBandIndex(grades.min) > gradeBandIndex(grades.max)) errors.push("enrolled_grades_inverted");
    }
    if (ap.contentLanguages !== null && !nonEmptyStrings(ap.contentLanguages)) {
      errors.push("field:applicability.contentLanguages");
    }
  }

  if (!isObj(a.method)) {
    errors.push("field:method");
  } else {
    const m = a.method;
    unknownKeys(m, ["kind", "sampleSize", "studyRefs"], "method.", errors);
    if (!nonEmpty(m.kind)) errors.push("field:method.kind");
    if (!(m.sampleSize === null || (Number.isInteger(m.sampleSize) && (m.sampleSize as number) >= 0))) {
      errors.push("field:method.sampleSize");
    }
    if (!(Array.isArray(m.studyRefs) && m.studyRefs.every(nonEmpty))) errors.push("field:method.studyRefs");
  }

  const validFrom = isoInstant(a.validFrom);
  const validTo = a.validTo === null ? null : isoInstant(a.validTo);
  if (validFrom === null) errors.push("field:validFrom");
  if (a.validTo !== null && validTo === null) errors.push("field:validTo");
  if (validFrom !== null && validTo !== null && !(validTo > validFrom)) errors.push("validity_window_inverted");
  const now = ctx.now.getTime();
  if (validFrom !== null && now < validFrom) errors.push("not_yet_valid");
  if (validTo !== null && now >= validTo) errors.push("expired");

  if (a.approval !== null) {
    const ap = a.approval;
    if (!isObj(ap)) {
      errors.push("field:approval");
    } else {
      unknownKeys(ap, ["approvedBy", "approvedAt", "approvalRefs"], "approval.", errors);
      if (!nonEmpty(ap.approvedBy)) errors.push("field:approval.approvedBy");
      if (isoInstant(ap.approvedAt) === null) errors.push("field:approval.approvedAt");
      if (!nonEmptyStrings(ap.approvalRefs)) errors.push("field:approval.approvalRefs");
    }
  }
  if (a.scope === "production" && a.approval === null) errors.push("production_unapproved");
  if (a.scope === "test_only" && ctx.production) errors.push("test_only_in_production");

  if (a.withdrawnAt !== null) errors.push("withdrawn");
  if (a.withdrawnReason !== null && !nonEmpty(a.withdrawnReason)) errors.push("field:withdrawnReason");

  if (typeof a.digest !== "string" || !SHA256_DIGEST_RE.test(a.digest)) {
    errors.push("field:digest");
  } else {
    let computed: string | null = null;
    try {
      computed = computeScaleArtifactDigest(a, ctx.sha256Hex);
    } catch {
      errors.push("digest_uncomputable");
    }
    if (computed !== null && computed !== a.digest) errors.push("digest_mismatch");
  }

  if (errors.length > 0) return { ok: false, errors };
  // Validated ⇒ JSON-exact (finite numbers, strings, arrays, objects, null).
  const copy = JSON.parse(JSON.stringify(a)) as MeasurementScaleArtifact;
  return { ok: true, artifact: deepFreeze(copy) as ValidatedScaleArtifact };
}

/* ---------------------------- Applicability ---------------------------- */

/** The facts of ONE measurement an artifact must cover. */
export interface ScaleArtifactApplicabilityContext {
  subjectKey: string;
  enrolledBand: GradeBand;
  bankId: string;
  bankVersion: string;
  bankContentHash: string | null;
  kernelVersion: string | null;
  estimatorVersion: string | null;
  contentLanguage: string | null;
  now: Date;
}

/** Every reason the artifact does not apply (empty ⇒ applicable). */
export function scaleArtifactApplicabilityProblems(
  artifact: ValidatedScaleArtifact,
  ctx: ScaleArtifactApplicabilityContext,
): string[] {
  const problems: string[] = [];
  const rules = artifact.applicability;
  if (canonicalSubjectKey(ctx.subjectKey) !== artifact.subjectKey) problems.push("subject_mismatch");
  if (ctx.bankId !== rules.bankId || ctx.bankVersion !== rules.bankVersion) problems.push("bank_mismatch");
  if (ctx.bankContentHash === null) problems.push("bank_content_hash_unknown");
  else if (ctx.bankContentHash !== rules.bankContentHash) problems.push("bank_content_hash_mismatch");
  if (ctx.kernelVersion === null || !rules.kernelVersions.includes(ctx.kernelVersion)) {
    problems.push("kernel_version_not_covered");
  }
  if (ctx.estimatorVersion === null || !rules.estimatorVersions.includes(ctx.estimatorVersion)) {
    problems.push("estimator_version_not_covered");
  }
  const enrolled = gradeBandIndex(ctx.enrolledBand);
  if (enrolled < gradeBandIndex(rules.enrolledGrades.min) || enrolled > gradeBandIndex(rules.enrolledGrades.max)) {
    problems.push("enrolled_grade_outside_population");
  }
  const languages = rules.contentLanguages;
  if (languages !== null && (ctx.contentLanguage === null || !languages.includes(ctx.contentLanguage))) {
    problems.push("content_language_not_covered");
  } else if (languages === null && ctx.contentLanguage !== null && ctx.contentLanguage !== SCALE_SOURCE_CONTENT_LANGUAGE) {
    // K-T4: an artifact that names no language was studied in the source
    // language; it never lends that study to a measurement in another.
    problems.push("content_language_not_covered");
  }
  const now = ctx.now.getTime();
  if (now < Date.parse(artifact.validFrom)) problems.push("not_yet_valid");
  if (artifact.validTo !== null && now >= Date.parse(artifact.validTo)) problems.push("expired");
  if (artifact.withdrawnAt !== null) problems.push("withdrawn");
  return problems;
}

export function isArtifactApplicable(
  artifact: ValidatedScaleArtifact,
  ctx: ScaleArtifactApplicabilityContext,
): boolean {
  return scaleArtifactApplicabilityProblems(artifact, ctx).length === 0;
}

/* --------------------------- Measurement claim ------------------------- */

/** Closed claim reasons (machine codes; copy lives in i18n catalogs). */
export const MEASUREMENT_CLAIM_REASONS = [
  "calibrated",
  "no_evidence",
  "insufficient_evidence",
  "no_artifact",
  "artifact_not_applicable",
  "no_standard_error",
  "floor_bound",
  "ceiling_bound",
  "outside_scale_range",
  "not_converged",
  "below_artifact_min_items",
  "se_too_wide",
  "evidence_provisional",
  "evidence_insufficient",
  "evidence_not_assessed",
] as const;
export type MeasurementClaimReason = (typeof MEASUREMENT_CLAIM_REASONS)[number];

/** The estimate facts the resolver reads (a kernel `SubjectEstimate` fits). */
export type ClaimEstimate = Pick<
  SubjectMeasurement,
  | "subjectKey"
  | "basis"
  | "theta"
  | "standardError"
  | "independentCount"
  | "distinctSkills"
  | "floorBound"
  | "ceilingBound"
  | "converged"
> & {
  /** Checked against the artifact's coverage; absent ⇒ not applicable. */
  kernelVersion?: string | null;
  estimatorVersion?: string | null;
};

export interface MeasurementClaimInput {
  estimate: ClaimEstimate;
  /** A validated artifact for this subject, or null when none is pinned / it failed validation. */
  artifact: ValidatedScaleArtifact | null;
  /** The measurement's bank / language / clock facts; absent ⇒ an artifact cannot apply. */
  context?: Pick<
    ScaleArtifactApplicabilityContext,
    "bankId" | "bankVersion" | "bankContentHash" | "contentLanguage" | "now"
  > | null;
  /** Anchors the policy band and the artifact's population check — never clamps the claim. */
  enrolledBand: GradeBand;
}

function clampIndex(i: number): number {
  return Math.max(0, Math.min(GRADE_BANDS.length - 1, i));
}

/**
 * The family-learning-profile/1.0 band (WS5): ±1 grade around the
 * delivery-policy/1 band, within [K, enrolled]. Kept ONLY for the 1.0 fields
 * (`resolveGradePrecision` → `bandLabel`, `bandMin`, `bandMax`), whose
 * writers and readers are unchanged until the 2.0 wire replaces them. It is
 * capped at enrollment, so it is never a measurement claim's label — the
 * claim uses `policyBandClaimLabel`.
 */
export function operationalPolicyBand(
  theta: number,
  enrolledBand: GradeBand,
): { min: GradeBand; max: GradeBand; label: string } {
  const centerIdx = gradeBandIndex(deliveryLevelFromTheta(theta, enrolledBand));
  const min = GRADE_BANDS[clampIndex(centerIdx - 1)] as GradeBand;
  const max = GRADE_BANDS[Math.min(clampIndex(centerIdx + 1), gradeBandIndex(enrolledBand))] as GradeBand;
  return { min, max, label: min === max ? min : `${min}-${max}` };
}

/** A label plus the sides it leaves open-ended (`≤` / `≥`). */
export interface OpenEndedLabel {
  label: string;
  openLower: boolean;
  openUpper: boolean;
}

/**
 * The `policy_band` CLAIM label (contract §5.4: the measurement record is
 * never clamped to enrollment): the same ±1 neighbourhood around the
 * delivery-policy/1 band, but NEVER capped at the enrolled band. A side is
 * left open-ended when the policy cannot see past it — its open top class
 * (θ ≥ 0.4 reads "on grade" however far above; `clampedAtTarget`), its open
 * bottom class or the K floor (`clampedAtFloor`) — or when the estimate is
 * floor / ceiling bound on that side. Still a policy label: no numbers, not
 * a statistical interval.
 *
 *   θ = +100, enrolled 7 → "≥6"     θ = −100, enrolled 12 → "≤10"
 *   θ = −0.5, enrolled 6 → "3-5"    (the WS5 label wherever it was not capped)
 */
export function policyBandClaimLabel(
  theta: number,
  enrolledBand: GradeBand,
  bound: Pick<ClaimEstimate, "floorBound" | "ceilingBound">,
): OpenEndedLabel {
  const projection = projectOperationalBand(theta, enrolledBand);
  const centerIdx = gradeBandIndex(projection.band);
  const openLower = projection.clampedAtFloor || bound.floorBound;
  const openUpper = projection.clampedAtTarget || bound.ceilingBound;
  const min = GRADE_BANDS[clampIndex(centerIdx - 1)] as GradeBand;
  const max = GRADE_BANDS[clampIndex(centerIdx + 1)] as GradeBand;
  let label: string;
  if (openLower && openUpper) {
    // Nothing pins either side: the whole grade scale, said as such.
    label = `${GRADE_BANDS[0]}-${GRADE_BANDS[GRADE_BANDS.length - 1]}`;
  } else if (openLower) {
    label = `≤${max}`;
  } else if (openUpper) {
    label = `≥${min}`;
  } else {
    label = min === max ? min : `${min}-${max}`;
  }
  return { label, openLower, openUpper };
}

/** Piecewise-linear θ → value over the knots; θ must lie within them. */
function convert(theta: number, knots: readonly ScaleConversionKnot[]): number {
  for (let i = 1; i < knots.length; i++) {
    const hi = knots[i]!;
    if (theta <= hi.theta) {
      const lo = knots[i - 1]!;
      return lo.value + ((theta - lo.theta) / (hi.theta - lo.theta)) * (hi.value - lo.value);
    }
  }
  return knots[knots.length - 1]!.value;
}

/** Snap to the resolution grid; `mode` floors / ceils outward for bounds. */
function snap(value: number, resolution: number, mode: "floor" | "round" | "ceil"): number {
  const steps = value / resolution;
  const k =
    mode === "floor"
      ? Math.floor(steps + RESOLUTION_EPSILON)
      : mode === "ceil"
        ? Math.ceil(steps - RESOLUTION_EPSILON)
        : Math.round(steps);
  // Strip binary noise (3 × 0.1 = 0.30000000000000004) without moving off
  // the grid, and never emit -0 (ceil(-ε) is -0).
  const snapped = Math.round(k * resolution * 1e9) / 1e9;
  return snapped === 0 ? 0 : snapped;
}

function artifactRef(a: ValidatedScaleArtifact): CalibrationArtifactRef {
  return {
    artifactId: a.artifactId,
    key: a.key,
    version: a.version,
    digest: a.digest,
    scope: a.scope,
    ...(a.approval ? { approvedAt: a.approval.approvedAt } : {}),
  };
}

function rangeLabel(lower: number, upper: number, lowerOpen: boolean, upperOpen: boolean): string {
  if (lowerOpen && !upperOpen) return `≤${upper}`;
  if (upperOpen && !lowerOpen) return `≥${lower}`;
  return lower === upper ? `${lower}` : `${lower}-${upper}`;
}

/** A claim plus the sides its label leaves open-ended (projections need them). */
export interface MeasurementClaimResolution extends Omit<OpenEndedLabel, "label"> {
  claim: MeasurementClaim;
}

/**
 * What the measurement may honestly claim for one subject (contract §2.2,
 * §5). Pure; never throws on missing data.
 *
 *   θ null / not estimated          → `unmeasured`
 *   no artifact / not applicable /
 *   no finite SE                    → `policy_band` (the operational
 *                                     policy's neighbourhood label,
 *                                     `policyBandClaimLabel`)
 *   artifact applies, point fails   → `range` on the artifact's scale
 *   everything holds                → `point`, snapped to the resolution
 *
 * A point needs: sufficient evidence (`assessEvidenceSufficiency`), no
 * floor / ceiling bound, convergence, n ≥ the artifact's minimum, finite
 * SE ≤ the artifact's cap, and θ ± z·SE inside the calibrated θ range.
 * Nothing here is clamped to enrollment. A side the evidence cannot pin (a
 * floor / ceiling bound, the policy's open classes, a range leaving the
 * calibrated θ range) is labelled open-ended (≤ / ≥), and a bound estimate
 * says so in `reason` on every path — `policy_band` included.
 */
export function resolveMeasurementClaim(input: MeasurementClaimInput): MeasurementClaim {
  return resolveMeasurementClaimDetail(input).claim;
}

/** `resolveMeasurementClaim`, plus which sides of the claim are open-ended. */
export function resolveMeasurementClaimDetail(input: MeasurementClaimInput): MeasurementClaimResolution {
  const { estimate, artifact, enrolledBand } = input;
  const theta = estimate.theta;
  const base = { storedPolicyLevel: null } as const;

  if (estimate.basis !== "estimated" || theta === null || !Number.isFinite(theta)) {
    return {
      claim: {
        ...base,
        kind: "unmeasured",
        value: null,
        lower: null,
        upper: null,
        resolution: null,
        unit: null,
        bandLabel: null,
        reason: estimate.basis === "insufficient" ? "insufficient_evidence" : "no_evidence",
        artifact: null,
      },
      openLower: false,
      openUpper: false,
    };
  }

  // A bound estimate is the learner-facing limitation whatever else is
  // missing; the claim's kind / `artifact: null` still say no scale backs it.
  const boundReason: MeasurementClaimReason | null = estimate.floorBound
    ? "floor_bound"
    : estimate.ceilingBound
      ? "ceiling_bound"
      : null;
  const policyBand = (reason: MeasurementClaimReason): MeasurementClaimResolution => {
    const { label, openLower, openUpper } = policyBandClaimLabel(theta, enrolledBand, estimate);
    return {
      claim: {
        ...base,
        kind: "policy_band",
        value: null,
        lower: null,
        upper: null,
        resolution: null,
        unit: null,
        bandLabel: label,
        reason: boundReason ?? reason,
        artifact: null,
      },
      openLower,
      openUpper,
    };
  };

  if (!artifact) return policyBand("no_artifact");
  const context = input.context ?? null;
  if (
    context === null ||
    !isArtifactApplicable(artifact, {
      ...context,
      subjectKey: estimate.subjectKey,
      enrolledBand,
      kernelVersion: estimate.kernelVersion ?? null,
      estimatorVersion: estimate.estimatorVersion ?? null,
    })
  ) {
    return policyBand("artifact_not_applicable");
  }
  const se = estimate.standardError;
  if (se === null || !Number.isFinite(se) || se < 0) return policyBand("no_standard_error");

  const knots = artifact.conversion;
  const thetaMin = knots[0]!.theta;
  const thetaMax = knots[knots.length - 1]!.theta;
  const z = artifact.claimRules.intervalZ;
  const lo = theta - z * se;
  const hi = theta + z * se;
  // Open-ended where the interval leaves the calibrated θ range, or where
  // the evidence cannot pin that side at all (a bound estimate): the range
  // then runs to the scale's end on that side.
  const openLower = lo < thetaMin || estimate.floorBound;
  const openUpper = hi > thetaMax || estimate.ceilingBound;
  const clampTheta = (t: number) => Math.min(thetaMax, Math.max(thetaMin, t));
  const lower = snap(convert(openLower ? thetaMin : clampTheta(lo), knots), artifact.resolution, "floor");
  const upper = snap(convert(openUpper ? thetaMax : clampTheta(hi), knots), artifact.resolution, "ceil");
  const scaled = {
    ...base,
    resolution: artifact.resolution,
    unit: artifact.unit,
    artifact: artifactRef(artifact),
  };
  const range = (reason: MeasurementClaimReason): MeasurementClaimResolution => ({
    claim: {
      ...scaled,
      kind: "range",
      value: null,
      lower,
      upper,
      bandLabel: rangeLabel(lower, upper, openLower, openUpper),
      reason,
    },
    openLower,
    openUpper,
  });

  if (boundReason) return range(boundReason);
  if (openLower || openUpper) return range("outside_scale_range");
  if (!estimate.converged) return range("not_converged");
  if (estimate.independentCount < artifact.claimRules.minIndependentItems) return range("below_artifact_min_items");
  if (se > artifact.claimRules.maxStandardError) return range("se_too_wide");
  const sufficiency = assessEvidenceSufficiency(estimate);
  if (sufficiency.level !== "sufficient") return range(`evidence_${sufficiency.level}`);

  const value = snap(convert(theta, knots), artifact.resolution, "round");
  return {
    claim: {
      ...scaled,
      kind: "point",
      value,
      lower: Math.min(lower, value),
      upper: Math.max(upper, value),
      bandLabel: rangeLabel(Math.min(lower, value), Math.max(upper, value), false, false),
      reason: "calibrated",
    },
    openLower: false,
    openUpper: false,
  };
}
