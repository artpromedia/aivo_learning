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
 *     learners row AND the learner's latest brain_states row (so an already
 *     -cloned brain picks up the placement without waiting for a re-clone)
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
import { eq, sql } from "drizzle-orm";
import { learners, brainStates } from "@aivo/db";
import {
  DELIVERY_POLICY_V2_VERSION,
  DELIVERY_POLICY_VERSION,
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
 * BX02 item 1/4 — what one finalize knows about each tutor subject:
 *   placed             a θ-derived band exists (this run or carried forward);
 *   insufficient_items the bank holds items for the subject but too few (or
 *                      too little evidence) for a defensible placement — the
 *                      persisted band is the ENROLLED grade, honestly labelled;
 *   not_measured       the bank holds no items for the subject at all — same
 *                      enrolled-grade band, same honest label;
 *   observation        SEL/Speech evidence from governed observations (never
 *                      a θ, never a band in delivery_levels).
 * Consumers (the placements read, learning-svc's placement probe) tell the
 * measured bands apart from the enrolled-grade backfills through
 * `delivery_levels_status`, never by comparing band values.
 */
export const SUBJECT_PLACEMENT_STATUSES = [
  "placed",
  "insufficient_items",
  "not_measured",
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
   * BX02 item 1/4 — per-subject placement statuses. When present, EVERY
   * academic tutor subject gets an entry in `delivery_levels` (measured band,
   * or the enrolled grade for insufficient_items / not_measured) plus its
   * status in `delivery_levels_status`; SEL/Speech get a status only.
   *   bankSubjectItemCounts  canonical key → items the serving snapshot holds;
   *   placementFloor         items a defensible per-subject placement needs;
   *   observationSubjects    canonical SEL/Speech keys with governed evidence.
   * Absent (legacy callers) → no status machinery, byte-identical output.
   */
  placement?: {
    bankSubjectItemCounts: Record<string, number>;
    placementFloor: number;
    observationSubjects?: readonly string[];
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
  // the flag decides which one SERVES; the other is recorded as the shadow.
  const ladder = opts.ladder ?? null;
  const policy = ladder ? resolveDeliveryPolicyVersion(opts.env ?? process.env) : 1;
  const v1Band = deliveryLevelFromTheta(opts.theta, gradeBand);
  const v2Band = ladder ? projectOperationalBandV2(opts.theta, gradeBand, ladder).band : null;
  const deliveryLevel = policy === 2 && v2Band !== null ? v2Band : v1Band;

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
    delivery_level_policy: policy === 2 ? DELIVERY_POLICY_V2_VERSION : DELIVERY_POLICY_VERSION,
    // Cutover data (contract §5.3): the band the OTHER policy would serve.
    ...(ladder && v2Band !== null
      ? {
          delivery_level_shadow: policy === 2 ? v1Band : v2Band,
          delivery_level_shadow_policy: policy === 2 ? DELIVERY_POLICY_VERSION : DELIVERY_POLICY_V2_VERSION,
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
      policy === 2 && ladder
        ? deliveryLevelsFromThetasV2(academicThetas, gradeBand, ladder)
        : deliveryLevelsFromThetas(academicThetas, gradeBand);
    // Cutover data: the per-subject bands the OTHER policy would serve.
    const shadowLevels = ladder
      ? policy === 2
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
      // The operational policy the bands were projected with (contract §5.3).
      alignment.delivery_levels_policy =
        policy === 2 && ladder ? DELIVERY_POLICY_V2_VERSION : DELIVERY_POLICY_VERSION;
      alignment.delivery_levels_updated_at = now;
      alignment.delivery_levels_estimator = opts.subjectEstimator ?? opts.estimator ?? null;
      if (shadowLevels && Object.keys(shadowLevels).length > 0) {
        alignment.delivery_levels_shadow = shadowLevels;
        alignment.delivery_levels_shadow_policy =
          policy === 2 ? DELIVERY_POLICY_VERSION : DELIVERY_POLICY_V2_VERSION;
      }
    }
  }

  // BX02 item 1/4 — per-subject placement statuses: every academic tutor
  // subject answers with a band AND an honest status; SEL/Speech answer with
  // observation/not_measured (status only, never a band — contract §1.2).
  if (opts.placement) {
    const priorStatuses =
      base.delivery_levels_status && typeof base.delivery_levels_status === "object"
        ? ({ ...(base.delivery_levels_status as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const levelsNow =
      alignment.delivery_levels && typeof alignment.delivery_levels === "object"
        ? ({ ...(alignment.delivery_levels as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const statuses: Record<string, SubjectPlacementStatus> = {};
    const measuredNow = new Set(Object.keys(deliveryLevels ?? {}));
    for (const key of ACADEMIC_PLACEMENT_SUBJECT_KEYS) {
      const measuredBefore =
        priorStatuses[key] === "placed" && typeof levelsNow[key] === "string";
      if (measuredNow.has(key) || measuredBefore) {
        statuses[key] = "placed";
        continue;
      }
      const count = opts.placement.bankSubjectItemCounts[key] ?? 0;
      statuses[key] = count > 0 ? "insufficient_items" : "not_measured";
      // The honest backfill: the subject is served at the enrolled grade and
      // SAYS SO (status), so a tutor is never silently blocked — and the
      // lesson shell's placement probe knows to find the real level.
      if (typeof levelsNow[key] !== "string") levelsNow[key] = gradeBand;
    }
    const observed = new Set(opts.placement.observationSubjects ?? []);
    for (const key of IGNORED_DELIVERY_LEVEL_KEYS) {
      statuses[key] = observed.has(key) ? "observation" : "not_measured";
    }
    alignment.delivery_levels = levelsNow;
    alignment.delivery_levels_status = { ...priorStatuses, ...statuses };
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
    /** BX02 item 1/4 — see buildBaselineAlignmentPatch. */
    placement?: {
      bankSubjectItemCounts: Record<string, number>;
      placementFloor: number;
      observationSubjects?: readonly string[];
    };
  },
): Promise<AlignmentPatchResult | { ok: false; reason: "learner_not_found" | "write_failed" }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  try {
    const [learner] = await db
      .select({
        id: learners.id,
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

    // Patch the LATEST brain state in place so learning-svc (which reads the
    // brain context, not the learners row) sees the placement immediately —
    // without this, a learner whose brain was cloned before the baseline
    // would keep generating at the stale (empty) alignment until a re-clone.
    await db
      .update(brainStates)
      .set({ curriculumAlignment: result.patch.alignment, updatedAt: new Date() })
      .where(
        eq(
          brainStates.id,
          sql`(SELECT id FROM brain_states WHERE learner_id = ${opts.learnerId} ORDER BY version DESC, created_at DESC LIMIT 1)`,
        ),
      );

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
