/**
 * Posterior ability estimation — EAP / MAP / bounded-ML (GL-A5-3 remainder).
 *
 * The live CAT loop updates θ with a per-response Elo-style SGD step
 * (`recordResponse`), which is the right tool DURING a session (cheap,
 * online, order-respecting) but a weak final estimate for SHORT tests:
 * a handful of responses leaves the SGD θ wherever the walk happened to
 * stop, with no principled uncertainty and no prior keeping two-item
 * estimates out of the tails.
 *
 * This module is the measurement-grade estimator computed over the WHOLE
 * response set at once:
 *
 *   * **EAP** (default) — posterior mean over a deterministic quadrature
 *     grid: E[θ | responses] under Normal(prior) × ∏ 3-PL likelihoods.
 *     Always defined, even for all-correct/all-wrong patterns where ML
 *     diverges; the prior does exactly the stabilizing work short tests
 *     need, and the posterior SD is an honest standard error.
 *   * **MAP** — posterior mode (grid argmax + quadratic interpolation),
 *     SE from observed information + prior curvature at the mode.
 *   * **ML** — the same machinery with a flat prior on the bounded θ
 *     range. Deliberately BOUNDED maximum likelihood: the bounds are the
 *     (documented) regularization, and hitting one is reported as
 *     non-convergence rather than returned as a real ability.
 *
 * Honesty rules, all enforced here:
 *   * Skips and access barriers NEVER enter the likelihood — the same
 *     measurement-neutrality the live engine proves in its own tests.
 *   * Supported-retest responses cannot even be passed in: estimation
 *     takes the independent `administered` ledger only, preserving the
 *     independent-vs-supported separation structurally.
 *   * Zero usable responses returns the PRIOR (mean, sd) labeled
 *     `prior-only` — never a fabricated ability or precision.
 *   * Unknown item ids are excluded AND counted — never guessed at.
 *   * Everything is a pure function of (responses, items, config):
 *     deterministic replay is a property, not a feature flag.
 *
 * The SERVING estimator is unchanged: `shadowCompare` computes this
 * estimator NEXT TO the live SGD θ so the two can be compared on real
 * sessions before any cutover, and the cutover itself is an explicit
 * host-side decision (assessment-svc `AIVO_BASELINE_ESTIMATOR`), never a
 * silent behavior change of this package.
 */
import {
  itemInformation,
  itemProbability,
  type BaselineItem,
  type BaselineState,
  type ItemResponse,
} from "./index.js";

/** Bump on ANY change to the estimation math, grid, or defaults. */
export const ESTIMATOR_VERSION = "aivo-posterior/1.0.0";

/** The live engine's estimator identity, for shadow records. */
export const SGD_ESTIMATOR_VERSION = "elo-sgd-3pl/1.0.0";

export type EstimationMethod = "EAP" | "MAP" | "ML";

export interface EstimatorConfig {
  method: EstimationMethod;
  /** Normal prior over θ (ignored by ML, which is flat over the bounds). */
  prior: { mean: number; sd: number };
  /** Inclusive θ bounds; every estimate lives inside them. */
  bounds: { lo: number; hi: number };
  /** Quadrature grid points across the bounds. Odd keeps 0 on-grid. */
  quadraturePoints: number;
}

export const DEFAULT_ESTIMATOR_CONFIG: EstimatorConfig = {
  method: "EAP",
  prior: { mean: 0, sd: 1 },
  bounds: { lo: -4, hi: 4 },
  quadraturePoints: 121,
};

export interface EstimationDiagnostics {
  /** Responses that actually entered the likelihood. */
  usedResponses: number;
  /** Skipped / barrier responses excluded (measurement-neutral). */
  excludedNeutral: number;
  /** Responses whose item id was not in the provided bank (never guessed). */
  excludedUnknownItem: number;
  /** Posterior mass sitting in the outermost grid cells (boundary pile-up). */
  boundaryMass: number;
  /** True when the estimate sits within one grid step of a bound. */
  hitBound: boolean;
  /** Fisher information the DATA carries at the estimate (prior excluded). */
  dataInformation: number;
  /** Log-likelihood of the used responses at the estimate. */
  logLikelihood: number;
}

export interface AbilityEstimate {
  theta: number;
  /** Posterior SD (EAP), observed-information SE (MAP/ML). */
  se: number;
  method: EstimationMethod;
  version: string;
  /**
   * False when the estimate is untrustworthy as a point ability: the
   * data pushed it into a bound, or nothing usable was observed. The
   * value is still returned (bounded), but a caller must not treat a
   * non-converged estimate as measured precision.
   */
  converged: boolean;
  /** `estimated` | `prior-only` — the latter carries NO data information. */
  basis: "estimated" | "prior-only";
  diagnostics: EstimationDiagnostics;
  config: EstimatorConfig;
}

export interface ScoredPair {
  item: BaselineItem;
  correct: boolean;
}

/**
 * Join an administered ledger to its bank, excluding everything that must
 * not carry ability information. Unknown items are counted, not guessed.
 */
export function pairsFromAdministered(
  administered: readonly ItemResponse[],
  bank: readonly BaselineItem[],
): { pairs: ScoredPair[]; excludedNeutral: number; excludedUnknownItem: number } {
  const itemById = new Map(bank.map((it) => [it.id, it]));
  const pairs: ScoredPair[] = [];
  let excludedNeutral = 0;
  let excludedUnknownItem = 0;
  for (const response of administered) {
    if (response.skipped || response.accessBarrier) {
      excludedNeutral += 1;
      continue;
    }
    const item = itemById.get(response.itemId);
    if (!item) {
      excludedUnknownItem += 1;
      continue;
    }
    pairs.push({ item, correct: response.correct });
  }
  return { pairs, excludedNeutral, excludedUnknownItem };
}

function normalizeConfig(partial?: Partial<EstimatorConfig>): EstimatorConfig {
  const config: EstimatorConfig = {
    method: partial?.method ?? DEFAULT_ESTIMATOR_CONFIG.method,
    prior: {
      mean: partial?.prior?.mean ?? DEFAULT_ESTIMATOR_CONFIG.prior.mean,
      sd: partial?.prior?.sd ?? DEFAULT_ESTIMATOR_CONFIG.prior.sd,
    },
    bounds: {
      lo: partial?.bounds?.lo ?? DEFAULT_ESTIMATOR_CONFIG.bounds.lo,
      hi: partial?.bounds?.hi ?? DEFAULT_ESTIMATOR_CONFIG.bounds.hi,
    },
    quadraturePoints:
      partial?.quadraturePoints ?? DEFAULT_ESTIMATOR_CONFIG.quadraturePoints,
  };
  if (!(config.prior.sd > 0)) throw new Error("estimator prior.sd must be positive");
  if (!(config.bounds.hi > config.bounds.lo)) {
    throw new Error("estimator bounds must satisfy lo < hi");
  }
  if (!Number.isInteger(config.quadraturePoints) || config.quadraturePoints < 11) {
    throw new Error("estimator quadraturePoints must be an integer >= 11");
  }
  return config;
}

function logLikelihoodAt(theta: number, pairs: readonly ScoredPair[]): number {
  let sum = 0;
  for (const { item, correct } of pairs) {
    const p = itemProbability(theta, item);
    // Bounded away from 0/1 so an extreme grid point cannot produce -Inf
    // and poison the whole posterior normalization.
    const clamped = Math.min(1 - 1e-12, Math.max(1e-12, p));
    sum += correct ? Math.log(clamped) : Math.log(1 - clamped);
  }
  return sum;
}

/**
 * Estimate ability from a scored response set. Pure and deterministic:
 * identical inputs produce byte-identical outputs on every run.
 */
export function estimateAbility(
  pairs: readonly ScoredPair[],
  partialConfig?: Partial<EstimatorConfig>,
  excluded: { excludedNeutral?: number; excludedUnknownItem?: number } = {},
): AbilityEstimate {
  const config = normalizeConfig(partialConfig);
  const { lo, hi } = config.bounds;
  const n = config.quadraturePoints;
  const step = (hi - lo) / (n - 1);
  const excludedNeutral = excluded.excludedNeutral ?? 0;
  const excludedUnknownItem = excluded.excludedUnknownItem ?? 0;

  if (pairs.length === 0) {
    // Nothing observed: the prior IS the state of knowledge. No fabricated
    // precision — se is the full prior sd (ML: flat ⇒ centered, sd of the
    // bounded uniform), and the basis says so.
    const flatSd = (hi - lo) / Math.sqrt(12);
    const priorOnly = config.method === "ML";
    return {
      theta: priorOnly ? (lo + hi) / 2 : config.prior.mean,
      se: priorOnly ? flatSd : config.prior.sd,
      method: config.method,
      version: ESTIMATOR_VERSION,
      converged: false,
      basis: "prior-only",
      diagnostics: {
        usedResponses: 0,
        excludedNeutral,
        excludedUnknownItem,
        boundaryMass: 0,
        hitBound: false,
        dataInformation: 0,
        logLikelihood: 0,
      },
      config,
    };
  }

  // Log-posterior over the grid (log space throughout for stability).
  const grid: number[] = new Array(n);
  const logPost: number[] = new Array(n);
  for (let k = 0; k < n; k += 1) {
    const theta = lo + k * step;
    grid[k] = theta;
    const logPrior =
      config.method === "ML"
        ? 0
        : -0.5 * ((theta - config.prior.mean) / config.prior.sd) ** 2;
    logPost[k] = logPrior + logLikelihoodAt(theta, pairs);
  }
  const peak = Math.max(...logPost);
  const weights = logPost.map((lp) => Math.exp(lp - peak));
  const total = weights.reduce((sum, w) => sum + w, 0);

  let theta: number;
  let se: number;
  if (config.method === "EAP") {
    const mean = grid.reduce((sum, t, k) => sum + t * weights[k], 0) / total;
    const variance =
      grid.reduce((sum, t, k) => sum + (t - mean) ** 2 * weights[k], 0) / total;
    theta = mean;
    se = Math.sqrt(Math.max(variance, 0));
  } else {
    // MAP / ML: grid argmax with 3-point quadratic interpolation for
    // sub-grid precision. Deterministic ties resolve to the lower index.
    let best = 0;
    for (let k = 1; k < n; k += 1) if (logPost[k] > logPost[best]) best = k;
    theta = grid[best];
    if (best > 0 && best < n - 1) {
      const denom = logPost[best - 1] - 2 * logPost[best] + logPost[best + 1];
      if (denom < 0) {
        theta = grid[best] + (0.5 * step * (logPost[best - 1] - logPost[best + 1])) / denom;
        theta = Math.min(hi, Math.max(lo, theta));
      }
    }
    // Observed information at the estimate: data Fisher info + prior
    // curvature (1/sd² — zero for the flat ML prior).
    let info = pairs.reduce((sum, { item }) => sum + itemInformation(theta, item), 0);
    if (config.method === "MAP") info += 1 / (config.prior.sd * config.prior.sd);
    se = info > 0 ? 1 / Math.sqrt(info) : (hi - lo) / Math.sqrt(12);
  }

  const boundaryMass = (weights[0] + weights[1] + weights[n - 2] + weights[n - 1]) / total;
  const hitBound = theta <= lo + step || theta >= hi - step;
  const dataInformation = pairs.reduce(
    (sum, { item }) => sum + itemInformation(theta, item),
    0,
  );

  return {
    theta,
    se,
    method: config.method,
    version: ESTIMATOR_VERSION,
    converged: !hitBound,
    basis: "estimated",
    diagnostics: {
      usedResponses: pairs.length,
      excludedNeutral,
      excludedUnknownItem,
      boundaryMass,
      hitBound,
      dataInformation,
      logLikelihood: logLikelihoodAt(theta, pairs),
    },
    config,
  };
}

/** Convenience: estimate straight from a session state + bank. */
export function estimateFromState(
  state: Pick<BaselineState, "administered">,
  bank: readonly BaselineItem[],
  partialConfig?: Partial<EstimatorConfig>,
): AbilityEstimate {
  const { pairs, excludedNeutral, excludedUnknownItem } = pairsFromAdministered(
    state.administered,
    bank,
  );
  return estimateAbility(pairs, partialConfig, { excludedNeutral, excludedUnknownItem });
}

export interface ShadowComparison {
  /** The estimator that actually SERVED (live SGD walk). */
  sgd: { theta: number; seApprox: number | null; version: string };
  /** The posterior estimator computed in shadow. */
  posterior: AbilityEstimate;
  /** |sgdTheta − posteriorTheta| in logits. */
  absDifference: number;
  /** True when the SGD value lies within ±2·SE of the posterior estimate. */
  sgdWithinTwoSe: boolean;
}

/**
 * The pre-cutover shadow record: both estimators over the SAME evidence.
 * Serves nothing and changes nothing — the host persists it so the
 * replace-the-estimator decision is made on measured agreement, not
 * assumption.
 */
export function shadowCompare(
  state: Pick<BaselineState, "administered" | "theta" | "infoSum">,
  bank: readonly BaselineItem[],
  partialConfig?: Partial<EstimatorConfig>,
): ShadowComparison {
  const posterior = estimateFromState(state, bank, partialConfig);
  const seApprox = state.infoSum > 0 ? 1 / Math.sqrt(state.infoSum) : null;
  const absDifference = Math.abs(state.theta - posterior.theta);
  return {
    sgd: { theta: state.theta, seApprox, version: SGD_ESTIMATOR_VERSION },
    posterior,
    absDifference,
    sgdWithinTwoSe: absDifference <= 2 * posterior.se,
  };
}
