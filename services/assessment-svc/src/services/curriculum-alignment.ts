/**
 * Baseline → curriculum-alignment delivery-level writer (adaptive-learning
 * E2E Sprint 2).
 *
 * When a baseline finalizes we know the learner's ability estimate (logit θ).
 * This module turns that into the `curriculum_alignment.delivery_level` /
 * `.grade_band` keys that learning-svc reads at lesson-generation time —
 * the join that used to be missing, leaving every learner's lessons
 * generated for a hardcoded "THIRD" grade.
 *
 * Split for testability (this service's tests are pure node:test, no DB):
 *   - `buildBaselineAlignmentPatch` — pure policy, fully unit-tested
 *   - `applyBaselineDeliveryLevel` — thin Drizzle writer that updates the
 *     learners row and enqueues a brain-svc inbox command that merges the
 *     placement into the latest brain_states row (brain-svc is the only
 *     brain_states writer), so an already-cloned brain picks it up
 *
 * SEL / Speech (four-area Discovery contract §1.2, critic N-C): an academic
 * θ never produces a delivery band for `social` (SEL) or `speech`. New
 * writes skip them, and a legacy `delivery_levels.social` / `.speech` band
 * written before that rule is IGNORED from now on: the merge below drops
 * those two keys (and their `delivery_levels_theta` twins) from the prior
 * alignment on the next write, so a Harmony / Echo lesson falls back to the
 * global delivery level instead of an academic band that was never a
 * Speech / SEL result. History is not rewritten — earlier brain_states /
 * audit rows keep what they recorded; only the live alignment stops carrying
 * the ignored keys.
 */
import { eq } from "drizzle-orm";
import { OWNER_COMMAND_TARGETS, enqueueOwnerCommand, learners } from "@aivo/db";
import {
  DELIVERY_POLICY_V2_VERSION,
  DELIVERY_POLICY_VERSION,
  assessEvidenceSufficiency,
  canonicalSubjectKey,
  deliveryLevelFromTheta,
  deliveryLevelsFromThetas,
  deliveryLevelsFromThetasV2,
  normalizeGradeBand,
  projectOperationalBandV2,
  resolveDeliveryPolicyVersion,
  type AuthoredGradeLadder,
  type GradeBand,
} from "@aivo/scoring";

/**
 * Canonical subject keys whose delivery band an academic θ must never set,
 * and whose LEGACY band a reader ignores (N-C): SEL (`social`) and Speech.
 */
export const IGNORED_DELIVERY_LEVEL_KEYS: ReadonlySet<string> = new Set(["social", "speech"]);

/**
 * BX02 item 1/4 & C5 — what one finalize knows about each tutor subject:
 *   sufficient         a θ-derived band meeting evidence sufficiency floors
 *                      (sufficient items, SE ≤ 0.5, ≥ 2 skills, converged,
 *                      not floor/ceiling bound);
 *   provisional        a band exists (high SE, single skill, bound-pinned,
 *                      placement probe, or legacy row without sufficiency);
 *   insufficient_items the bank holds items for the subject but too few (or
 *                      too little evidence) for a defensible placement — the
 *                      persisted band is the ENROLLED grade, honestly labelled
 *                      with a `delivery_levels_reason` distinguishing 0 answers
 *                      from 1..3 answers;
 *   not_measured       the bank holds no items for the subject at all — same
 *                      enrolled-grade band, same honest label;
 *   deferred           placement is deferred (no baseline for grade or section
 *                      deferred by adult / awaiting external evidence);
 *   observation        SEL/Speech evidence from governed observations (never
 *                      a θ, never a band in delivery_levels).
 * Consumers (the placements read, learning-svc's placement probe, grade-target)
 * tell the measured bands apart from the provisional / deferred / backfill
 * rows through `delivery_levels_status`, never by comparing band values.
 */
export const SUBJECT_PLACEMENT_STATUSES = [
  "sufficient",
  "provisional",
  "insufficient_items",
  "not_measured",
  "deferred",
  "observation",
] as const;
export type SubjectPlacementStatus = (typeof SUBJECT_PLACEMENT_STATUSES)[number];

/** The full academic tutor-subject placement vocabulary (canonical keys). */
export const ACADEMIC_PLACEMENT_SUBJECT_KEYS: readonly string[] = Object.freeze([
  "math",
  "reading",
  "writing",
  "science",
  "social-studies",
  "geography",
  "coding",
  "world-languages",
  "engineering",
  "executive-function",
  "life-skills",
  "art",
  "music",
  "physical-education",
]);

/**
 * What produced the PER-SUBJECT delivery levels (`delivery_levels_source`).
 * `baseline_theta` is the server-scored adaptive baseline;
 * `discovery_accuracy_logit` is the legacy client-counted Discovery chapter
 * route (contract §5.10), labelled so its output is never mistaken for
 * kernel output.
 *
 * The GLOBAL `delivery_level_source` is NOT this label: it stays
 * `GLOBAL_DELIVERY_LEVEL_SOURCE` for every θ-derived writer, because
 * identity-svc `alignmentAfterGradeChange` reads exactly that value as "a
 * measured θ is recorded — re-project it against the new grade" and resets
 * anything else to the enrolled grade. The producer of the global θ is told
 * apart by `delivery_level_estimator` instead.
 */
export type DeliveryLevelSource = "baseline_theta" | "discovery_accuracy_logit";

/** The global `delivery_level_source` every θ-derived placement writes (see above). */
export const GLOBAL_DELIVERY_LEVEL_SOURCE = "baseline_theta" as const;

/** `delivery_levels` / `delivery_levels_theta` without the ignored SEL / Speech keys. */
function withoutIgnoredKeys(value: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (!IGNORED_DELIVERY_LEVEL_KEYS.has(canonicalSubjectKey(key) ?? key)) out[key] = v;
  }
  return out;
}

export interface AlignmentPatch {
  /** The merged curriculum_alignment object to persist. */
  alignment: Record<string, unknown>;
  gradeBand: GradeBand;
  deliveryLevel: GradeBand;
  /** Per-subject bands written this pass (canonical keys), if any. */
  deliveryLevels?: Record<string, GradeBand>;
}

export type AlignmentPatchResult =
  | { ok: true; patch: AlignmentPatch }
  | { ok: false; reason: "grade_band_unresolvable"; rawGradeLevel: string | null };

/** The PreK interim placement's `measured_band_extended` / `delivery_level_source` value. */
export const PREK_INTERIM_SOURCE = "prek_observational_interim" as const;
export const PREK_MEASURED_BAND = "PRE_K" as const;

/**
 * K1: recorded on the alignment when a school-grade finalize replaces the
 * PreK observational interim. The `prek_observation_*` keys stay beside it
 * as history; `measured_band_extended` becomes the resolved grade band.
 */
export interface PrekTransitionRecord {
  at: string;
  from: typeof PREK_INTERIM_SOURCE;
  prek_observation_statuses: Record<string, string>;
}

/**
 * Pure placement policy: merge grade_band + θ-derived delivery_level into the
 * learner's existing curriculum_alignment. Grade band comes from the existing
 * alignment when present (it is the enrolled-grade source of truth once set),
 * else from the learner's free-form gradeLevel column. When neither parses,
 * returns a typed failure — the caller logs it; nothing is defaulted.
 */
export function buildBaselineAlignmentPatch(opts: {
  currentAlignment: unknown;
  gradeLevel: string | null | undefined;
  theta: number;
  /**
   * Per-subject θ estimates (Wave C, G1), keyed however the assessor
   * produced them — keys are canonicalised here via
   * `deliveryLevelsFromThetas`. Subjects measured this run OVERWRITE
   * their prior band; subjects not re-measured keep their existing
   * `delivery_levels` entry (a math-only re-baseline must not wipe the
   * reading placement). SEL / Speech keys never produce a band.
   */
  subjectThetas?: Record<string, number> | null;
  now?: Date;
  /**
   * Who produced the per-subject θs (`delivery_levels_source`; default
   * `baseline_theta`, the server-scored baseline). The global
   * `delivery_level_source` is always `GLOBAL_DELIVERY_LEVEL_SOURCE`.
   */
  source?: DeliveryLevelSource;
  /**
   * The estimator behind the GLOBAL `theta` (`delivery_level_estimator`).
   * Always written next to `delivery_level_source` — null when the caller
   * does not know it — so a later write never inherits an earlier writer's
   * label beside its own θ.
   */
  estimator?: string | null;
  /**
   * The estimator behind `subjectThetas` (`delivery_levels_estimator`),
   * when it differs from the global θ's — the adaptive finalizer serves
   * the global θ with one estimator (which may fall back) and measures
   * subjects with the configured per-subject mode. Defaults to `estimator`.
   * Always written (null when unknown) whenever per-subject bands are.
   */
  subjectEstimator?: string | null;
  /**
   * BX02 item 7 — the bank's authored grade ladder, when the θs came from a
   * ladder bank (baseline-core v2). With a ladder present, BOTH policies'
   * bands are recorded on every write (cutover data, contract §5.3), and
   * `AIVO_DELIVERY_POLICY=2` makes delivery-policy/2 the SERVED bands
   * (enrollment-relative, uncapped below grade, floor K). No ladder → v1
   * serves, nothing is shadowed (a ladder is never assumed).
   */
  ladder?: Readonly<AuthoredGradeLadder> | null;
  /** Env override for tests; defaults to process.env. */
  env?: Record<string, string | undefined>;
  /**
   * D-05 / D2 parent-only placement consent: when true (set by baseline
   * finalization), delivery-policy/2 bands are recorded as shadow
   * recommendations with `delivery_level_v2_pending_consent: true` and are NOT
   * served until a parent approves the D2 placement recommendation.
   */
  holdPolicyV2ForConsent?: boolean;
  /**
   * BX02 item 1/4 & C5 — per-subject placement statuses. When present, EVERY
   * academic tutor subject gets an entry in `delivery_levels` (measured band,
   * or the enrolled grade for insufficient_items / not_measured / deferred)
   * plus its status in `delivery_levels_status` and reason in
   * `delivery_levels_reason`; SEL/Speech get a status only.
   * Absent (legacy callers) → no status machinery, byte-identical output.
   */
  placement?: {
    bankSubjectItemCounts: Record<string, number>;
    placementFloor: number;
    observationSubjects?: readonly string[];
    subjectSufficiency?: Record<
      string,
      { level?: string; reasons?: readonly string[]; independentCount?: number }
    >;
    subjectDetails?: Record<
      string,
      { state?: string; reason?: string | null; itemsIndependent?: number }
    >;
  };
}): AlignmentPatchResult {
  const base: Record<string, unknown> =
    opts.currentAlignment && typeof opts.currentAlignment === "object"
      ? { ...(opts.currentAlignment as Record<string, unknown>) }
      : {};
  // N-C: a legacy SEL / Speech academic band is ignored from here on — never
  // merged forward, whatever this write measures.
  if (base.delivery_levels && typeof base.delivery_levels === "object") {
    base.delivery_levels = withoutIgnoredKeys(base.delivery_levels);
  }
  if (base.delivery_levels_theta && typeof base.delivery_levels_theta === "object") {
    base.delivery_levels_theta = withoutIgnoredKeys(base.delivery_levels_theta);
  }
  const source: DeliveryLevelSource = opts.source ?? "baseline_theta";
  const gradeBand =
    normalizeGradeBand(typeof base.grade_band === "string" ? base.grade_band : null) ??
    normalizeGradeBand(opts.gradeLevel);
  if (!gradeBand) {
    return {
      ok: false,
      reason: "grade_band_unresolvable",
      rawGradeLevel: opts.gradeLevel ?? null,
    };
  }
  // BX02 item 7: with a ladder bank, both policies' global bands are known —
  // the flag decides which one SERVES unless holdPolicyV2ForConsent holds
  // delivery-policy/2 in shadow pending D2 parent consent (D-05).
  const ladder = opts.ladder ?? null;
  const policy = ladder ? resolveDeliveryPolicyVersion(opts.env ?? process.env) : 1;
  const holdV2ForConsent = opts.holdPolicyV2ForConsent === true && policy === 2 && ladder !== null;
  const servePolicy = holdV2ForConsent ? 1 : policy;
  const v1Band = deliveryLevelFromTheta(opts.theta, gradeBand);
  const v2Band = ladder ? projectOperationalBandV2(opts.theta, gradeBand, ladder).band : null;
  const deliveryLevel = servePolicy === 2 && v2Band !== null ? v2Band : v1Band;

  const now = (opts.now ?? new Date()).toISOString();
  // K1: a learner who came up from the PreK observational interim is now
  // measured at a school grade — the extended band follows, and the
  // transition is recorded so `learnerIsPrek` reads false from here on
  // (adult PreK observations recorded later leave the alignment alone).
  const prekTransition: PrekTransitionRecord | null =
    base.measured_band_extended === PREK_MEASURED_BAND
      ? {
          at: now,
          from: PREK_INTERIM_SOURCE,
          prek_observation_statuses:
            base.prek_observation_status && typeof base.prek_observation_status === "object"
              ? { ...(base.prek_observation_status as Record<string, string>) }
              : {},
        }
      : null;
  const alignment: Record<string, unknown> = {
    ...base,
    grade_band: gradeBand,
    ...(prekTransition ? { measured_band_extended: gradeBand, prek_transition: prekTransition } : {}),
    delivery_level: deliveryLevel,
    // Never `source`: identity-svc keeps a measured placement across a grade
    // change only for this value (the estimator key names the producer).
    delivery_level_source: GLOBAL_DELIVERY_LEVEL_SOURCE,
    delivery_level_theta: opts.theta,
    delivery_level_updated_at: now,
    delivery_level_estimator: opts.estimator ?? null,
    delivery_level_policy: servePolicy === 2 ? DELIVERY_POLICY_V2_VERSION : DELIVERY_POLICY_VERSION,
    // Cutover data (contract §5.3): the band the OTHER policy would serve.
    ...(ladder && v2Band !== null
      ? {
          delivery_level_shadow: servePolicy === 2 ? v1Band : v2Band,
          delivery_level_shadow_policy:
            servePolicy === 2 ? DELIVERY_POLICY_VERSION : DELIVERY_POLICY_V2_VERSION,
          ...(holdV2ForConsent ? { delivery_level_v2_pending_consent: true } : {}),
        }
      : {}),
  };

  // Academic subjects only: an SEL / Speech θ never becomes a band.
  const academicThetas: Record<string, number> = {};
  for (const [rawSubject, theta] of Object.entries(opts.subjectThetas ?? {})) {
    const key = canonicalSubjectKey(rawSubject);
    if (key && !IGNORED_DELIVERY_LEVEL_KEYS.has(key)) academicThetas[rawSubject] = theta;
  }
  let deliveryLevels: Record<string, GradeBand> | undefined;
  if (Object.keys(academicThetas).length > 0) {
    deliveryLevels =
      servePolicy === 2 && ladder
        ? deliveryLevelsFromThetasV2(academicThetas, gradeBand, ladder)
        : deliveryLevelsFromThetas(academicThetas, gradeBand);
    // Cutover data: the per-subject bands the OTHER policy would serve.
    const shadowLevels = ladder
      ? servePolicy === 2
        ? deliveryLevelsFromThetas(academicThetas, gradeBand)
        : deliveryLevelsFromThetasV2(academicThetas, gradeBand, ladder)
      : null;
    if (Object.keys(deliveryLevels).length > 0) {
      const existingLevels =
        base.delivery_levels && typeof base.delivery_levels === "object"
          ? (base.delivery_levels as Record<string, unknown>)
          : {};
      const existingThetas =
        base.delivery_levels_theta && typeof base.delivery_levels_theta === "object"
          ? (base.delivery_levels_theta as Record<string, unknown>)
          : {};
      const canonicalThetas: Record<string, number> = {};
      for (const [key] of Object.entries(deliveryLevels)) {
        // deliveryLevelsFromThetas canonicalised the keys; re-derive the
        // matching θ map with the same keys for the audit trail.
        canonicalThetas[key] = Number.NaN;
      }
      // Single pass to align θs with their canonical keys.
      for (const [rawSubject, theta] of Object.entries(academicThetas)) {
        const bands = deliveryLevelsFromThetas({ [rawSubject]: theta }, gradeBand);
        const key = Object.keys(bands)[0];
        if (key) canonicalThetas[key] = theta;
      }
      alignment.delivery_levels = { ...existingLevels, ...deliveryLevels };
      alignment.delivery_levels_theta = { ...existingThetas, ...canonicalThetas };
      alignment.delivery_levels_source = source;
      // A previous approval or probe describes the old band, even when the
      // new projection happens to be identical. The consent reader checks
      // these sources per subject, so preserve only untouched attributions.
      const priorSources = base.delivery_levels_source_by_subject;
      if (priorSources && typeof priorSources === "object" && !Array.isArray(priorSources)) {
        const sources = { ...(priorSources as Record<string, unknown>) };
        for (const key of Object.keys(deliveryLevels)) sources[key] = source;
        alignment.delivery_levels_source_by_subject = sources;
      }
      // The operational policy the bands were projected with (contract §5.3).
      alignment.delivery_levels_policy =
        servePolicy === 2 && ladder ? DELIVERY_POLICY_V2_VERSION : DELIVERY_POLICY_VERSION;
      alignment.delivery_levels_updated_at = now;
      alignment.delivery_levels_estimator = opts.subjectEstimator ?? opts.estimator ?? null;
      if (shadowLevels && Object.keys(shadowLevels).length > 0) {
        alignment.delivery_levels_shadow = shadowLevels;
        alignment.delivery_levels_shadow_policy =
          servePolicy === 2 ? DELIVERY_POLICY_VERSION : DELIVERY_POLICY_V2_VERSION;
        if (holdV2ForConsent) {
          alignment.delivery_levels_v2_pending_consent = true;
        }
      }
    }
  }

  // BX02 item 1/4 & C5 — per-subject placement statuses: every academic tutor
  // subject answers with a band AND an honest status (`sufficient`,
  // `provisional`, `insufficient_items` with reason, `not_measured`, or
  // `deferred`); SEL/Speech answer with `observation` / `deferred` /
  // `not_measured` (status only, never a band — contract §1.2).
  if (opts.placement) {
    const priorStatuses =
      base.delivery_levels_status && typeof base.delivery_levels_status === "object"
        ? ({ ...(base.delivery_levels_status as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const priorReasons =
      base.delivery_levels_reason && typeof base.delivery_levels_reason === "object"
        ? ({ ...(base.delivery_levels_reason as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const sourceBySubject =
      base.delivery_levels_source_by_subject && typeof base.delivery_levels_source_by_subject === "object"
        ? (base.delivery_levels_source_by_subject as Record<string, unknown>)
        : {};
    const levelsNow =
      alignment.delivery_levels && typeof alignment.delivery_levels === "object"
        ? ({ ...(alignment.delivery_levels as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const statuses: Record<string, SubjectPlacementStatus> = {};
    const reasons: Record<string, string | null> = {};
    const measuredNow = new Set(Object.keys(deliveryLevels ?? {}));
    const sufficiencyMap = opts.placement.subjectSufficiency ?? {};
    const detailsMap = opts.placement.subjectDetails ?? {};
    for (const key of ACADEMIC_PLACEMENT_SUBJECT_KEYS) {
      const suf = sufficiencyMap[key];
      const detail = detailsMap[key];
      if (measuredNow.has(key)) {
        if (suf?.level === "provisional") {
          statuses[key] = "provisional";
          reasons[key] = suf.reasons?.[0] ?? "provisional";
        } else {
          statuses[key] = "sufficient";
          reasons[key] = null;
        }
        continue;
      }
      const measuredBefore =
        (priorStatuses[key] === "sufficient" ||
          priorStatuses[key] === "provisional" ||
          priorStatuses[key] === "placed") &&
        typeof levelsNow[key] === "string";
      if (measuredBefore) {
        if (sourceBySubject[key] === "placement_probe" || priorStatuses[key] === "provisional") {
          statuses[key] = "provisional";
          reasons[key] =
            typeof priorReasons[key] === "string"
              ? (priorReasons[key] as string)
              : sourceBySubject[key] === "placement_probe"
                ? "placement_probe"
                : "provisional";
        } else if (suf?.level === "provisional") {
          statuses[key] = "provisional";
          reasons[key] = suf.reasons?.[0] ?? "provisional";
        } else {
          statuses[key] = "sufficient";
          reasons[key] = null;
        }
        continue;
      }
      if (detail?.state === "deferred") {
        statuses[key] = "deferred";
        reasons[key] = detail.reason ?? "deferred_by_adult";
        if (typeof levelsNow[key] !== "string") levelsNow[key] = gradeBand;
        continue;
      }
      const count = opts.placement.bankSubjectItemCounts[key] ?? 0;
      if (count > 0) {
        statuses[key] = "insufficient_items";
        const zeroIndependent =
          detail?.itemsIndependent === 0 ||
          suf?.level === "not_assessed" ||
          suf?.independentCount === 0;
        reasons[key] = zeroIndependent
          ? (detail?.state === "insufficient" && detail.reason ? detail.reason : null) ??
            "no_independent_evidence"
          : suf?.reasons?.[0] ?? "below_min_items";
      } else {
        statuses[key] = "not_measured";
        reasons[key] = detail?.reason ?? "no_items_in_bank";
      }
      // The honest backfill: the subject is served at the enrolled grade and
      // SAYS SO (status), so a tutor is never silently blocked — and the
      // lesson shell's placement probe knows to find the real level.
      if (typeof levelsNow[key] !== "string") levelsNow[key] = gradeBand;
    }
    const observed = new Set(opts.placement.observationSubjects ?? []);
    for (const key of IGNORED_DELIVERY_LEVEL_KEYS) {
      const detail = detailsMap[key];
      if (observed.has(key)) {
        statuses[key] = "observation";
        reasons[key] = null;
      } else if (detail?.state === "deferred") {
        statuses[key] = "deferred";
        reasons[key] = detail.reason ?? "deferred_by_adult";
      } else {
        statuses[key] = "not_measured";
        reasons[key] = detail?.reason ?? null;
      }
    }
    alignment.delivery_levels = levelsNow;
    alignment.delivery_levels_status = { ...priorStatuses, ...statuses };
    alignment.delivery_levels_reason = { ...priorReasons, ...reasons };
    alignment.delivery_levels_floor = opts.placement.placementFloor;
  }

  return {
    ok: true,
    patch: { gradeBand, deliveryLevel, deliveryLevels, alignment },
  };
}

/** Minimal logger surface (fastify's req.log / app.log both satisfy it). */
interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

/**
 * Structural slice of the Drizzle handle the writer needs. The services in
 * this repo pass `(app as any).db`, so this keeps the seam explicit without
 * importing the full NodePgDatabase type.
 */
interface DbLike {
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

/**
 * Persist the θ-derived placement onto the learner AND their latest brain
 * state. Never throws — baseline finalization must not fail because the
 * placement write hit an edge; callers already treat profile persistence as
 * non-fatal and this follows the same contract (errors are logged).
 */
/**
 * PREK INTERIM OBSERVATIONAL PLACEMENT (BD-3 item 5; the full play-based PreK
 * discovery is BD-5). Nothing was MEASURED, so nothing fakes a θ: delivery
 * runs at K — the explicit, named K-12 projection of PRE_K
 * (`deliveryBandForExtended`) — every academic subject carries the honest
 * `not_measured` status (the lesson shell's placement probe then finds the
 * real level in the first lessons, exactly as for any unmeasured subject),
 * and the extended PRE_K band is recorded so nothing pretends the child is a
 * kindergartner. Pure; exported for tests.
 *
 * B07: when PreK observation evidence exists (`prek_observation_evidence`,
 * the K12-5 four-state ladder), the patch ALSO carries the derived
 * per-subject PreK status under the additive `prek_observation_*` keys —
 * `not_measured` | `emerging` | `observed_independent`, keyed by the PreK
 * universe subject token. That status is never a band and never changes
 * `delivery_levels*` (still `not_measured` everywhere: no θ exists); it is
 * the honest answer to "what has this child been seen to do". Without
 * evidence every subject stays `not_measured`.
 */
export function buildPrekObservationalAlignmentPatch(opts: {
  currentAlignment: unknown;
  now?: Date;
  /** B07: derived PreK observation statuses (subject token → status) and the evidence count behind them. */
  prekObservation?: { statuses: Record<string, string>; evidenceCount: number } | null;
}): AlignmentPatch {
  const base: Record<string, unknown> =
    opts.currentAlignment && typeof opts.currentAlignment === "object"
      ? { ...(opts.currentAlignment as Record<string, unknown>) }
      : {};
  const now = (opts.now ?? new Date()).toISOString();
  const gradeBand: GradeBand = "K";
  const statuses: Record<string, SubjectPlacementStatus> = {};
  const levels: Record<string, GradeBand> = {};
  for (const key of ACADEMIC_PLACEMENT_SUBJECT_KEYS) {
    statuses[key] = "not_measured";
    levels[key] = gradeBand;
  }
  for (const key of IGNORED_DELIVERY_LEVEL_KEYS) statuses[key] = "not_measured";
  const alignment: Record<string, unknown> = {
    ...base,
    grade_band: gradeBand,
    // The honest extended record: the learner's own band is PRE_K; K is only
    // the delivery projection (deliveryBandForExtended).
    measured_band_extended: "PRE_K",
    delivery_level: gradeBand,
    // NOT baseline_theta: identity-svc keeps a measured placement across a
    // grade change only for that value — an observational PreK placement
    // should reset to the enrolled grade when the child is promoted.
    delivery_level_source: "prek_observational_interim",
    delivery_level_updated_at: now,
    delivery_levels: {
      ...(base.delivery_levels && typeof base.delivery_levels === "object"
        ? (base.delivery_levels as Record<string, unknown>)
        : {}),
      ...levels,
    },
    delivery_levels_status: statuses,
    delivery_levels_source: "prek_observational_interim",
    delivery_levels_updated_at: now,
  };
  if (opts.prekObservation) {
    // B07: additive, never a band. Keys mirror
    // `applyPrekObservationStatusToAlignment` (prek-observation-evidence.ts).
    alignment.prek_observation_status = { ...opts.prekObservation.statuses };
    alignment.prek_observation_evidence_count = opts.prekObservation.evidenceCount;
    alignment.prek_observation_status_source = "prek_observation_evidence_v1";
    alignment.prek_observation_status_updated_at = now;
  }
  return { alignment, gradeBand, deliveryLevel: gradeBand, deliveryLevels: levels };
}

/**
 * J4 — the observational placement for a PRE_SYMBOLIC learner at any grade.
 * No scored item is served, so no subject is measured: delivery is the
 * enrolled grade, every academic subject `not_measured`, labelled
 * `pre_symbolic_observational` (never `baseline_theta`). The team's
 * observations, not a θ, inform the level from here.
 */
export function buildPreSymbolicObservationalAlignmentPatch(opts: {
  currentAlignment: unknown;
  enrolledBand: GradeBand;
  now?: Date;
}): AlignmentPatch {
  const base: Record<string, unknown> =
    opts.currentAlignment && typeof opts.currentAlignment === "object"
      ? { ...(opts.currentAlignment as Record<string, unknown>) }
      : {};
  const now = (opts.now ?? new Date()).toISOString();
  const gradeBand = opts.enrolledBand;
  const statuses: Record<string, SubjectPlacementStatus> = {};
  const levels: Record<string, GradeBand> = {};
  for (const key of ACADEMIC_PLACEMENT_SUBJECT_KEYS) {
    statuses[key] = "not_measured";
    levels[key] = gradeBand;
  }
  for (const key of IGNORED_DELIVERY_LEVEL_KEYS) statuses[key] = "not_measured";
  const source = "pre_symbolic_observational";
  const alignment: Record<string, unknown> = {
    ...base,
    grade_band: gradeBand,
    delivery_level: gradeBand,
    delivery_level_source: source,
    delivery_level_updated_at: now,
    delivery_levels: {
      ...(base.delivery_levels && typeof base.delivery_levels === "object"
        ? (base.delivery_levels as Record<string, unknown>)
        : {}),
      ...levels,
    },
    delivery_levels_status: statuses,
    delivery_levels_source: source,
    delivery_levels_updated_at: now,
    observational_placement: { pathway: "pre_symbolic", recordedAt: now },
  };
  return { alignment, gradeBand, deliveryLevel: gradeBand, deliveryLevels: levels };
}

export async function applyBaselineDeliveryLevel(
  dbLike: DbLike,
  log: LogLike,
  opts: {
    learnerId: string;
    theta: number;
    subjectThetas?: Record<string, number> | null;
    source?: DeliveryLevelSource;
    estimator?: string | null;
    subjectEstimator?: string | null;
    /** BX02 item 7 — see buildBaselineAlignmentPatch. */
    ladder?: Readonly<AuthoredGradeLadder> | null;
    env?: Record<string, string | undefined>;
    /** D-05 / D2 parent-only placement consent — see buildBaselineAlignmentPatch. */
    holdPolicyV2ForConsent?: boolean;
    /** BX02 item 1/4 & C5 — see buildBaselineAlignmentPatch. */
    placement?: {
      bankSubjectItemCounts: Record<string, number>;
      placementFloor: number;
      observationSubjects?: readonly string[];
      subjectSufficiency?: Record<
        string,
        { level?: string; reasons?: readonly string[]; independentCount?: number }
      >;
      subjectDetails?: Record<
        string,
        { state?: string; reason?: string | null; itemsIndependent?: number }
      >;
    };
  },
): Promise<AlignmentPatchResult | { ok: false; reason: "learner_not_found" | "write_failed" }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  try {
    const [learner] = await db
      .select({
        id: learners.id,
        tenantId: learners.tenantId,
        gradeLevel: learners.gradeLevel,
        curriculumAlignment: learners.curriculumAlignment,
      })
      .from(learners)
      .where(eq(learners.id, opts.learnerId))
      .limit(1);
    if (!learner) {
      log.warn(
        { event: "curriculum_alignment.learner_not_found", learnerId: opts.learnerId },
        "[curriculum-alignment] learner not found; placement not written",
      );
      return { ok: false, reason: "learner_not_found" };
    }

    const result = buildBaselineAlignmentPatch({
      currentAlignment: learner.curriculumAlignment,
      gradeLevel: learner.gradeLevel,
      theta: opts.theta,
      subjectThetas: opts.subjectThetas,
      source: opts.source,
      estimator: opts.estimator,
      subjectEstimator: opts.subjectEstimator,
      ladder: opts.ladder,
      env: opts.env,
      holdPolicyV2ForConsent: opts.holdPolicyV2ForConsent,
      placement: opts.placement,
    });
    if (!result.ok) {
      log.warn(
        {
          event: "curriculum_alignment.grade_band_unresolvable",
          learnerId: opts.learnerId,
          rawGradeLevel: result.rawGradeLevel,
        },
        "[curriculum-alignment] enrolled grade band unresolvable; placement not written",
      );
      return result;
    }

    await db
      .update(learners)
      .set({ curriculumAlignment: result.patch.alignment, updatedAt: new Date() })
      .where(eq(learners.id, opts.learnerId));

    // learning-svc reads the brain context, so the latest brain state needs
    // the placement too; brain-svc (the single writer, J4.2) applies it from
    // its inbox.
    const observedAt = new Date();
    await enqueueOwnerCommand(db, {
      target: OWNER_COMMAND_TARGETS.brainStateCommands,
      commandType: "brain.recommendation_effect.apply",
      tenantId: learner.tenantId,
      learnerId: opts.learnerId,
      sourceService: "assessment-svc",
      observedAt,
      payload: {
        recommendationType: "baseline_delivery_level",
        effects: [{ kind: "merge", field: "curriculumAlignment", patch: result.patch.alignment }],
      },
      idempotencyKey: `baseline_delivery_level:${opts.learnerId}:${observedAt.getTime()}`,
    });

    log.info(
      {
        event: "curriculum_alignment.delivery_level_set",
        learnerId: opts.learnerId,
        gradeBand: result.patch.gradeBand,
        deliveryLevel: result.patch.deliveryLevel,
        deliveryLevels: result.patch.deliveryLevels ?? null,
        theta: opts.theta,
      },
      "[curriculum-alignment] baseline placement persisted",
    );
    return result;
  } catch (err) {
    log.warn(
      {
        event: "curriculum_alignment.write_failed",
        learnerId: opts.learnerId,
        err: err instanceof Error ? err.message : String(err),
      },
      "[curriculum-alignment] placement write failed (non-fatal)",
    );
    return { ok: false, reason: "write_failed" };
  }
}

export interface StoredSubjectEstimateLike {
  basis?: string;
  standardError?: number | null;
  independentCount?: number;
  supportedCount?: number;
  floorBound?: boolean;
  ceilingBound?: boolean;
  converged?: boolean;
  distinctSkills?: number;
  sufficiency?: { level?: string; reasons?: readonly string[] } | null;
}

export interface SubjectCoverageDetail {
  state?: string;
  reason?: string | null;
  itemsIndependent?: number;
}

/** Extract per-canonical-subject coverage details from a DiscoveryBundleCoverage object. */
export function placementDetailsFromCoverage(
  coverage: unknown,
): Record<string, SubjectCoverageDetail> {
  const out: Record<string, SubjectCoverageDetail> = {};
  if (!coverage || typeof coverage !== "object") return out;
  const areas = (coverage as { areas?: unknown }).areas;
  if (!Array.isArray(areas)) return out;
  for (const area of areas as Array<Record<string, unknown>>) {
    const key = area?.key;
    if (key === "math") {
      out.math = {
        state: typeof area.state === "string" ? area.state : undefined,
        reason: typeof area.reason === "string" ? area.reason : null,
        itemsIndependent: typeof area.itemsIndependent === "number" ? area.itemsIndependent : undefined,
      };
    } else if (key === "ela" && Array.isArray(area.subdomains)) {
      for (const sub of area.subdomains as Array<Record<string, unknown>>) {
        if (sub?.key === "reading" || sub?.key === "writing") {
          out[sub.key] = {
            state: typeof sub.state === "string" ? sub.state : undefined,
            reason: typeof sub.reason === "string" ? sub.reason : null,
            itemsIndependent: typeof sub.itemsIndependent === "number" ? sub.itemsIndependent : undefined,
          };
        }
      }
    } else if (key === "sel") {
      out.social = {
        state: typeof area.state === "string" ? area.state : undefined,
        reason: typeof area.reason === "string" ? area.reason : null,
        itemsIndependent: typeof area.itemsIndependent === "number" ? area.itemsIndependent : undefined,
      };
    } else if (key === "speech") {
      out.speech = {
        state: typeof area.state === "string" ? area.state : undefined,
        reason: typeof area.reason === "string" ? area.reason : null,
        itemsIndependent: typeof area.itemsIndependent === "number" ? area.itemsIndependent : undefined,
      };
    }
  }
  return out;
}

function sufficiencyOfEstimate(
  est: StoredSubjectEstimateLike | undefined,
): { level: string; reasons: readonly string[] } | null {
  if (!est) return null;
  if (est.sufficiency && typeof est.sufficiency.level === "string") {
    return {
      level: est.sufficiency.level,
      reasons: Array.isArray(est.sufficiency.reasons) ? est.sufficiency.reasons : [],
    };
  }
  if (typeof est.converged === "boolean" && typeof est.distinctSkills === "number") {
    return assessEvidenceSufficiency({
      basis:
        est.basis === "estimated" || est.basis === "insufficient" || est.basis === "prior_only"
          ? est.basis
          : "insufficient",
      independentCount: est.independentCount ?? 0,
      standardError: est.standardError ?? null,
      floorBound: Boolean(est.floorBound),
      ceilingBound: Boolean(est.ceilingBound),
      converged: est.converged,
      distinctSkills: est.distinctSkills,
    });
  }
  const ind = est.independentCount ?? 0;
  if (est.basis === "prior_only" || ind === 0) {
    return { level: "not_assessed", reasons: ["no_independent_evidence"] };
  }
  if (est.basis !== "estimated" || ind < 4) {
    return { level: "insufficient", reasons: ["below_min_items"] };
  }
  if (est.standardError === null || est.standardError === undefined || !Number.isFinite(est.standardError)) {
    return { level: "provisional", reasons: ["no_standard_error"] };
  }
  if (est.standardError > 0.5) {
    return { level: "provisional", reasons: ["se_above_stop"] };
  }
  return { level: "sufficient", reasons: [] };
}

/**
 * C5 — Derive the authoritative placement status and machine reason from the
 * stored measurement record (`subject_estimates`), deferral marker, Discovery
 * coverage, and alignment status without requiring a second database migration.
 */
export function derivePlacementStatusAndReason(opts: {
  subjectKey: string;
  nonAcademic: boolean;
  alignment: Record<string, unknown>;
  estimate?: StoredSubjectEstimateLike;
  coverageDetail?: SubjectCoverageDetail;
  baselineCompletedAt?: Date | string | null;
}): { status: SubjectPlacementStatus; reason: string | null } {
  const { subjectKey, nonAcademic, alignment, estimate, coverageDetail, baselineCompletedAt } = opts;
  const statuses =
    alignment.delivery_levels_status && typeof alignment.delivery_levels_status === "object"
      ? (alignment.delivery_levels_status as Record<string, unknown>)
      : {};
  const alignmentReasons =
    alignment.delivery_levels_reason && typeof alignment.delivery_levels_reason === "object"
      ? (alignment.delivery_levels_reason as Record<string, unknown>)
      : {};
  const levels =
    alignment.delivery_levels && typeof alignment.delivery_levels === "object"
      ? (alignment.delivery_levels as Record<string, unknown>)
      : {};
  const sourceBySubject =
    alignment.delivery_levels_source_by_subject &&
    typeof alignment.delivery_levels_source_by_subject === "object"
      ? (alignment.delivery_levels_source_by_subject as Record<string, unknown>)
      : {};
  const stored = typeof statuses[subjectKey] === "string" ? (statuses[subjectKey] as string) : null;
  const storedReason =
    typeof alignmentReasons[subjectKey] === "string" ? (alignmentReasons[subjectKey] as string) : null;

  if (nonAcademic) {
    if (stored === "observation") return { status: "observation", reason: storedReason ?? null };
    if (stored === "deferred" || coverageDetail?.state === "deferred") {
      return {
        status: "deferred",
        reason: storedReason ?? coverageDetail?.reason ?? "deferred_by_adult",
      };
    }
    return {
      status: "not_measured",
      reason: storedReason ?? coverageDetail?.reason ?? null,
    };
  }

  const probeSource = sourceBySubject[subjectKey] === "placement_probe";
  if (probeSource) {
    return { status: "provisional", reason: storedReason ?? "placement_probe" };
  }

  const deferralRaw =
    alignment.placement_deferral && typeof alignment.placement_deferral === "object"
      ? (alignment.placement_deferral as Record<string, unknown>)
      : null;
  const deferralActive =
    deferralRaw &&
    (deferralRaw.status === "deferred" || deferralRaw.status === "baseline_due") &&
    !baselineCompletedAt;
  const deferralReason =
    deferralRaw && typeof deferralRaw.reason === "string"
      ? deferralRaw.reason
      : "bank_cannot_measure_grade";

  if (stored === "deferred") {
    return {
      status: "deferred",
      reason: storedReason ?? coverageDetail?.reason ?? deferralReason,
    };
  }
  if (coverageDetail?.state === "deferred") {
    return {
      status: "deferred",
      reason: coverageDetail.reason ?? "deferred_by_adult",
    };
  }
  if (
    deferralActive &&
    stored !== "sufficient" &&
    stored !== "provisional" &&
    stored !== "placed"
  ) {
    return { status: "deferred", reason: deferralReason };
  }

  const suf = sufficiencyOfEstimate(estimate);
  if (stored === "sufficient") {
    if (suf?.level === "provisional") {
      return { status: "provisional", reason: suf.reasons[0] ?? storedReason ?? "provisional" };
    }
    return { status: "sufficient", reason: null };
  }
  if (stored === "provisional") {
    return { status: "provisional", reason: storedReason ?? suf?.reasons[0] ?? "provisional" };
  }
  if (stored === "placed") {
    if (suf?.level === "sufficient") return { status: "sufficient", reason: null };
    if (suf?.level === "provisional") {
      return { status: "provisional", reason: suf.reasons[0] ?? "provisional" };
    }
    if (suf?.level === "insufficient" || suf?.level === "not_assessed") {
      return { status: "insufficient_items", reason: suf.reasons[0] ?? "below_min_items" };
    }
    return { status: "provisional", reason: "no_measurement_record" };
  }
  if (stored === "insufficient_items" || (!stored && estimate && estimate.basis !== "estimated")) {
    const ind = estimate?.independentCount ?? coverageDetail?.itemsIndependent ?? 0;
    if (ind === 0) {
      return {
        status: "insufficient_items",
        reason:
          storedReason ??
          (coverageDetail?.state === "insufficient" ? coverageDetail.reason : null) ??
          "no_independent_evidence",
      };
    }
    return {
      status: "insufficient_items",
      reason: storedReason ?? suf?.reasons[0] ?? "below_min_items",
    };
  }
  if (stored === "not_measured") {
    return {
      status: "not_measured",
      reason: storedReason ?? coverageDetail?.reason ?? "no_items_in_bank",
    };
  }

  // No status stored (pre-BX02 rows): derive honestly from levels + estimate + coverage.
  if (typeof levels[subjectKey] === "string") {
    if (suf?.level === "sufficient") return { status: "sufficient", reason: null };
    if (suf?.level === "provisional") {
      return { status: "provisional", reason: suf.reasons[0] ?? "provisional" };
    }
    return { status: "provisional", reason: "no_measurement_record" };
  }
  if (coverageDetail?.state === "insufficient") {
    return {
      status: "insufficient_items",
      reason: coverageDetail.reason ?? "no_independent_evidence",
    };
  }
  if (suf && (suf.level === "insufficient" || suf.level === "not_assessed")) {
    return { status: "insufficient_items", reason: suf.reasons[0] ?? "no_independent_evidence" };
  }
  return {
    status: "not_measured",
    reason: coverageDetail?.reason ?? "no_items_in_bank",
  };
}
