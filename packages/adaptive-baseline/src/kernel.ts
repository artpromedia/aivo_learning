/**
 * The one versioned IRT estimation kernel (implementation contract §3, §5.1).
 *
 * Before this module the SAME evidence was scored three different ways: the
 * live run walked θ with a 3-PL SGD step (`recordResponse`), the per-subject
 * recomputation (`estimateSubjectThetas`) replayed a 2-PL step that ignored
 * the authored guessing parameter, and the calibration replay
 * (`replayThetaTrajectory`) did the same. Review finding B3: with six
 * alternating answers at b=1/a=1.2, raising c from 0 to 0.25 moved the
 * global θ from ≈0.509 to ≈0.066 while the subject θ stayed at 0.5.
 *
 * Now every path runs through `sgdStep` — the live update, lifted verbatim —
 * and per-subject estimation runs the configured mode on EACH canonical
 * subject's own evidence:
 *
 *   * authored a / b / c are honoured (3-PL, guessing included);
 *   * a subject never borrows another subject's evidence — no global θ, no
 *     average, no fallback value is copied into it;
 *   * below `minItems` a subject is reported (`basis: "insufficient"`,
 *     θ null), never silently omitted and never given a fabricated value;
 *   * `mode: "posterior"` really runs the posterior estimator on the
 *     subject's responses, and falls back to SGD — with the reason recorded
 *     — exactly when the serving path does (prior-only / not converged);
 *   * skips, access barriers and unknown items never enter an estimate
 *     (`pairsFromAdministered`), and supported-retest answers cannot: they
 *     are only COUNTED per subject (`supportedCount`);
 *   * `floorBound` / `ceilingBound` describe the evidence (no correct / no
 *     incorrect answer, the serving clamp, the posterior's own bound) —
 *     never where a seed-shrunk θ sits relative to the items served.
 *
 * Seeds are unchanged (contract §5.2): `priorTheta` defaults to 0, which is
 * what every subject replay has always started from. The kernel stays pure
 * and deterministic — identical inputs give byte-identical outputs. The
 * pre-kernel 2-PL subject value survives only as a frozen shadow
 * (`legacySubjectThetas2pl`, contract §5.1).
 */
import type { EstimationMode, SubjectMeasurement } from "@aivo/aivo-intelligence-contracts";

import {
  DEFAULT_DISCRIMINATION,
  SUBJECT_THETA_MIN_ITEMS,
  guessingOf,
  itemInformation,
  itemProbability,
  type BaselineItem,
  type BaselineState,
  type ItemResponse,
  type SupportedRetestRecord,
} from "./index.js";
import {
  SGD_ESTIMATOR_VERSION,
  estimateAbility,
  pairsFromAdministered,
  type EstimatorConfig,
  type ScoredPair,
} from "./estimation.js";

/** Bump on ANY change to the SGD step, the per-subject rules or their defaults. */
export const ESTIMATION_KERNEL_VERSION = "aivo-irt-kernel/1.0.0";

/** Standard learning rate for the SGD θ update. */
const K = 0.4;

/**
 * One SGD θ update — the live engine's step, lifted verbatim from
 * `recordResponse` (which now calls it), so a replay and the live run
 * produce byte-identical values. Returns the next θ and the Fisher
 * information the item carried at the θ it was served at.
 */
export function sgdStep(
  theta: number,
  item: BaselineItem,
  correct: boolean,
): { theta: number; information: number } {
  const a = item.discrimination ?? DEFAULT_DISCRIMINATION;
  const c = guessingOf(item);
  const p = itemProbability(theta, item);
  const y = correct ? 1 : 0;
  // Stochastic-gradient θ update. The 3-PL log-likelihood gradient wrt θ is
  //   a·((p − c)/(1 − c))·((correct − p)/p)
  // which collapses to the 2-PL a·(correct − p) when c = 0. The correction
  // matters most where it should (GL-A5-3): a correct answer on a highly
  // guessable item moves θ LESS, because guessing already explains part of
  // it — the engine no longer credits a lucky guess as ability.
  const gradient =
    c === 0 || p <= 0 ? a * (y - p) : a * ((p - c) / (1 - c)) * ((y - p) / p);
  const nextTheta = theta + K * gradient;
  const information = itemInformation(theta, item);
  return { theta: nextTheta, information };
}

export interface SgdReplay {
  theta: number;
  /** Σ Fisher information along the walk — the live engine's `infoSum`. */
  infoSum: number;
  /** θ BEFORE each scored response, in order (the calibration feed). */
  trajectory: Array<{ itemId: string; correct: boolean; thetaBefore: number }>;
}

/** Replay scored pairs through `sgdStep` from `priorTheta` (default 0). */
export function replaySgd(
  pairs: readonly ScoredPair[],
  opts: { priorTheta?: number | null } = {},
): SgdReplay {
  let theta = opts.priorTheta ?? 0;
  if (!Number.isFinite(theta)) {
    // A non-finite seed is a caller bug, not a learner signal — fail loudly
    // rather than poisoning every estimate downstream.
    throw new Error(`replaySgd: priorTheta must be finite, got ${theta}`);
  }
  let infoSum = 0;
  const trajectory: SgdReplay["trajectory"] = [];
  for (const { item, correct } of pairs) {
    trajectory.push({ itemId: item.id, correct, thetaBefore: theta });
    const step = sgdStep(theta, item, correct);
    theta = step.theta;
    infoSum += step.information;
  }
  return { theta, infoSum, trajectory };
}

export type KernelMode = EstimationMode;

/** Why `mode: "posterior"` fell back to SGD — the serving path's own codes. */
export type KernelFallbackReason = "posterior_prior_only" | "posterior_not_converged";

export interface KernelOptions {
  /** `AIVO_BASELINE_ESTIMATOR` — "sgd" (default serving path) or "posterior". */
  mode: KernelMode;
  /** SGD start for every subject. Default 0 — the seed is unchanged (contract §5.2). */
  priorTheta?: number | null;
  /** Posterior estimator config (defaults: DEFAULT_ESTIMATOR_CONFIG). */
  posterior?: Partial<EstimatorConfig>;
  /** Independent scored responses a subject needs before it is estimated. */
  minItems?: number;
  /**
   * Bank `subjectId` → the key estimates are grouped by (callers pass
   * `@aivo/scoring` `canonicalSubjectKey`). Null ⇒ the item carries no
   * subject evidence (it still counted toward the global θ, live).
   */
  keyOf: (subjectId: string) => string | null;
  /**
   * The supported-retest ledger. COUNTED per subject (`supportedCount`),
   * never estimated: supported success is not independent evidence.
   */
  supported?: readonly SupportedRetestRecord[];
  /**
   * The serving path's |b| clamp (assessment-svc `MAX_ABS_DIFFICULTY`): no
   * servable item is easier than −clamp or harder than +clamp, so an
   * estimate at or beyond it cannot be pinned any further and is marked
   * `floorBound` / `ceilingBound` (contract §5.5). Absent ⇒ only the
   * response pattern and the estimator's own bounds decide.
   */
  servingDifficultyClamp?: number | null;
}

/**
 * One subject's kernel output: the estimation fields of the contract's
 * `SubjectMeasurement`, plus the versions that produced them. Sufficiency,
 * the claim and the operational projection are layered on by @aivo/scoring.
 */
export type SubjectEstimate = Pick<
  SubjectMeasurement,
  | "subjectKey"
  | "basis"
  | "mode"
  | "fallbackReason"
  | "theta"
  | "standardError"
  | "information"
  | "independentCount"
  | "supportedCount"
  | "distinctSkills"
  | "floorBound"
  | "ceilingBound"
  | "converged"
> & {
  kernelVersion: typeof ESTIMATION_KERNEL_VERSION;
  /** The estimator whose θ this is (after any fallback); null when not estimated. */
  estimatorVersion: string | null;
};

interface SubjectEvidence {
  pairs: ScoredPair[];
  supportedCount: number;
}

/**
 * Per-subject estimates, keyed by `opts.keyOf(item.subjectId)`, in order of
 * each subject's first administered item. Every subject with ANY
 * administered item appears — including one whose only servings were
 * skipped / barrier-confounded (`basis: "prior_only"`, zero evidence).
 */
export function estimateSubjects(
  state: Pick<BaselineState, "administered">,
  bank: readonly BaselineItem[],
  opts: KernelOptions,
): Record<string, SubjectEstimate> {
  const minItems = opts.minItems ?? SUBJECT_THETA_MIN_ITEMS;
  const clamp = opts.servingDifficultyClamp ?? null;
  if (clamp !== null && !(Number.isFinite(clamp) && clamp > 0)) {
    // A caller bug, not a learner signal — never silently drop the check.
    throw new Error(`estimateSubjects: servingDifficultyClamp must be a positive finite number, got ${clamp}`);
  }
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const keyFor = (itemId: string): string | null => {
    const subject = itemById.get(itemId)?.subjectId;
    return subject ? opts.keyOf(subject) : null;
  };

  // Every subject with an administered item is registered in first-serving
  // order — including one whose servings were all skipped or barrier-
  // confounded, so "no evidence" is a visible state, never an omission.
  const bySubject = new Map<string, SubjectEvidence>();
  const evidenceFor = (key: string): SubjectEvidence => {
    let evidence = bySubject.get(key);
    if (!evidence) {
      evidence = { pairs: [], supportedCount: 0 };
      bySubject.set(key, evidence);
    }
    return evidence;
  };
  for (const response of state.administered) {
    const key = keyFor(response.itemId);
    if (key) evidenceFor(key);
  }
  // The single exclusion rule every estimator shares: skips, barriers and
  // unknown items carry no ability information.
  for (const pair of pairsFromAdministered(state.administered, bank).pairs) {
    const key = keyFor(pair.item.id);
    if (key) evidenceFor(key).pairs.push(pair);
  }
  for (const record of opts.supported ?? []) {
    const key = keyFor(record.itemId);
    if (key) evidenceFor(key).supportedCount += 1;
  }

  const out: Record<string, SubjectEstimate> = {};
  for (const [subjectKey, evidence] of bySubject) {
    out[subjectKey] = estimateOneSubject(subjectKey, evidence, minItems, opts);
  }
  return out;
}

function estimateOneSubject(
  subjectKey: string,
  { pairs, supportedCount }: SubjectEvidence,
  minItems: number,
  opts: KernelOptions,
): SubjectEstimate {
  const independentCount = pairs.length;
  const distinctSkills = new Set(pairs.map((p) => p.item.skillId.toLowerCase())).size;
  const common = {
    subjectKey,
    independentCount,
    supportedCount,
    distinctSkills,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
  } as const;

  if (independentCount === 0 || independentCount < minItems) {
    // Too little evidence to place anyone on: say so, carry no θ. Zero
    // independent responses is never an estimate, whatever `minItems` says —
    // the seed is not evidence.
    return {
      ...common,
      basis: independentCount === 0 ? "prior_only" : "insufficient",
      mode: opts.mode,
      theta: null,
      standardError: null,
      information: null,
      floorBound: false,
      ceilingBound: false,
      converged: false,
      estimatorVersion: null,
    };
  }

  const anyCorrect = pairs.some((p) => p.correct);
  const anyIncorrect = pairs.some((p) => !p.correct);
  const clamp = opts.servingDifficultyClamp ?? null;
  // Set when the posterior piled up against one of its own bounds.
  let pinned: "floor" | "ceiling" | null = null;
  // Bound flags: the evidence cannot pin the estimate on that side — nothing
  // was answered correctly (resp. incorrectly), the estimate sits at or
  // beyond the serving clamp, or the posterior ran into its bound. They
  // describe the EVIDENCE, never where a seed- or prior-shrunk θ happens to
  // sit relative to the items served: a short SGD walk from seed 0 lagging
  // below on-level items is imprecise (its SE says so), not floor-bound.
  const bounds = (theta: number) => ({
    floorBound: !anyCorrect || pinned === "floor" || (clamp !== null && theta <= -clamp),
    ceilingBound: !anyIncorrect || pinned === "ceiling" || (clamp !== null && theta >= clamp),
  });

  let fallbackReason: KernelFallbackReason | undefined;
  if (opts.mode === "posterior") {
    const posterior = estimateAbility(pairs, opts.posterior);
    if (posterior.basis !== "estimated") {
      fallbackReason = "posterior_prior_only";
    } else if (!posterior.converged) {
      fallbackReason = "posterior_not_converged";
      // Non-convergence IS the estimate hitting a bound; the side it hit is
      // the side the evidence could not pin.
      const { lo, hi } = posterior.config.bounds;
      pinned = posterior.theta - lo <= hi - posterior.theta ? "floor" : "ceiling";
    } else {
      return {
        ...common,
        basis: "estimated",
        mode: "posterior",
        theta: posterior.theta,
        standardError: posterior.se,
        information: posterior.diagnostics.dataInformation,
        ...bounds(posterior.theta),
        converged: true,
        estimatorVersion: posterior.version,
      };
    }
  }

  const sgd = replaySgd(pairs, { priorTheta: opts.priorTheta });
  return {
    ...common,
    basis: "estimated",
    mode: "sgd",
    ...(fallbackReason ? { fallbackReason } : {}),
    theta: sgd.theta,
    standardError: sgd.infoSum > 0 ? 1 / Math.sqrt(sgd.infoSum) : null,
    information: sgd.infoSum,
    ...bounds(sgd.theta),
    // An all-correct / all-incorrect pattern has no interior likelihood
    // maximum: the walk merely stopped somewhere, it did not converge.
    converged: anyCorrect && anyIncorrect,
    estimatorVersion: SGD_ESTIMATOR_VERSION,
  };
}

/** The raw bank `subjectId` as the grouping key (the legacy key space). */
function rawSubjectKey(subjectId: string): string | null {
  return subjectId.length > 0 ? subjectId : null;
}

/**
 * Per-subject ability estimates in the legacy compat shape: keyed by the RAW
 * bank `subjectId` and rounded to 0.1 like `thetaPlacement` — the shape
 * `learner_profiles.subject_thetas`, lesson-shell and brain-svc read.
 *
 * Runs on the kernel, so it now honours authored guessing (B3) and the
 * requested mode. Subjects below `minItems` are omitted here (this shape
 * has no way to say "insufficient"); `estimateSubjects` reports them.
 */
export function estimateSubjectThetas(
  state: Pick<BaselineState, "administered">,
  bank: readonly BaselineItem[],
  opts: {
    minItems?: number;
    priorTheta?: number | null;
    mode?: KernelMode;
    posterior?: Partial<EstimatorConfig>;
  } = {},
): Record<string, number> {
  const estimates = estimateSubjects(state, bank, {
    mode: opts.mode ?? "sgd",
    priorTheta: opts.priorTheta,
    posterior: opts.posterior,
    minItems: opts.minItems,
    keyOf: rawSubjectKey,
  });
  const out: Record<string, number> = {};
  for (const [subject, estimate] of Object.entries(estimates)) {
    if (estimate.basis !== "estimated" || estimate.theta === null) continue;
    out[subject] = Math.round(estimate.theta * 10) / 10;
  }
  return out;
}

/**
 * SHADOW ONLY — never served. The pre-kernel per-subject value, frozen
 * verbatim: a sequential 2-PL replay from θ₀ = 0 (K = 0.4) that IGNORES the
 * authored guessing parameter (review finding B3), grouped by the raw bank
 * `subjectId`, 0.1-rounded, subjects below `minItems` omitted.
 *
 * Contract §5.1: guessing-aware subject θ moves new placements, and "the
 * legacy 2-PL subject value stays in estimatorShadow for comparison" — this
 * is that value (assessment-svc `finalizeServerSession`). Do not "fix" it:
 * its whole purpose is to reproduce what the old routine served.
 */
export function legacySubjectThetas2pl(
  state: Pick<BaselineState, "administered">,
  bank: readonly BaselineItem[],
  opts: { minItems?: number } = {},
): Record<string, number> {
  const minItems = opts.minItems ?? SUBJECT_THETA_MIN_ITEMS;
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const perSubject = new Map<string, { theta: number; n: number }>();
  for (const response of state.administered) {
    if (response.skipped) continue; // skips carry zero ability information
    const item = itemById.get(response.itemId);
    const subject = item?.subjectId;
    if (!item || !subject) continue;
    const cur = perSubject.get(subject) ?? { theta: 0, n: 0 };
    const a = item.discrimination ?? DEFAULT_DISCRIMINATION;
    const p = 1 / (1 + Math.exp(-a * (cur.theta - item.difficulty)));
    cur.theta = cur.theta + K * a * ((response.correct ? 1 : 0) - p);
    cur.n += 1;
    perSubject.set(subject, cur);
  }
  const out: Record<string, number> = {};
  for (const [subject, { theta, n }] of perSubject) {
    if (n < minItems) continue;
    out[subject] = Math.round(theta * 10) / 10;
  }
  return out;
}

/**
 * Replay a session's administered responses through the SAME `sgdStep` the
 * live run used, yielding the learner's θ *before* each answer. This is the
 * calibration feed: item-difficulty calibration (`@aivo/item-bank`
 * `calibrateDifficulties`) needs the ability estimate at serve time. With
 * the run's own seed (`priorTheta`) the replay reconstructs the live walk
 * exactly; skips, barriers and items that drifted out of the bank are
 * skipped (never guessed), as they were live.
 */
export function replayThetaTrajectory(
  administered: readonly ItemResponse[],
  bank: readonly BaselineItem[],
  opts: { priorTheta?: number } = {},
): Array<{ itemId: string; correct: boolean; thetaBefore: number }> {
  const { pairs } = pairsFromAdministered(administered, bank);
  return replaySgd(pairs, { priorTheta: opts.priorTheta }).trajectory;
}
