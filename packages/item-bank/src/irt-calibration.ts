/**
 * Maximum-likelihood IRT item calibration, diagnostics, and anchor linking
 * (K12-7; assessment-bank-v3 field calibration pipeline).
 *
 * Uses the EXACT serving 3-PL / 2-PL response probability function from
 * `@aivo/adaptive-baseline`:
 *
 *     P(theta) = c + (1 - c) / (1 + exp(-a * (theta - b)))
 *
 * where `c = 0` gives the 2-PL model (`field_calibrated_2pl`) and `c > 0`
 * fixes guessing at the item's choice guessing floor (`field_calibrated_3pl`,
 * e.g. 0.2 for 4-choice MC).
 *
 * Honesty & guardrails:
 *   - Enforces `minSampleSize` (default 30 usable responses); items with
 *     fewer non-skipped, non-barrier, finite-theta responses are refused and
 *     returned in `insufficient`, never assigned MLE parameters.
 *   - Standard errors `(seA, seB)` come from the inverse observed Fisher
 *     information matrix at the MLE (or `1 / sqrt(I_bb)` when `a` is held).
 *   - Computes Wright/Masters-style weighted (infit) and unweighted (outfit)
 *     mean-square fit statistics and emits explicit `FitFlag`s for boundary
 *     hits, high SE, low discrimination, and infit/outfit misfit.
 *   - Provides Mean/Sigma anchor linking (`linkScaleMeanSigma`) to place newly
 *     calibrated items onto the serving reference scale using common anchor
 *     items.
 */

export const IRT_CALIBRATION_PIPELINE_VERSION = "irt-mle-calibration/1.0.0";
export const DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE = 30;

export interface IrtObservation {
  itemKey: string;
  theta: number;
  correct: boolean;
  /** Skips and access barriers never enter item parameter estimation. */
  skipped?: boolean;
  accessBarrier?: boolean;
}

export interface IrtCalibrationTarget {
  itemKey: string;
  /** Fixed guessing parameter (0 for 2-PL / CR; typically 0.2 for 4-choice MC). */
  c?: number;
  /** Optional starting point (defaults to a=1.0, b=0.0). */
  initialA?: number;
  initialB?: number;
}

export type FitFlag =
  | "boundary_hit"
  | "high_se_b"
  | "high_se_a"
  | "low_discrimination"
  | "misfit_infit"
  | "misfit_outfit"
  | "non_converged";

export interface MleFitOptions {
  /** Minimum usable responses before fitting is allowed. Default: 30. */
  minSampleSize?: number;
  /** Inclusive difficulty bounds. Default: [-6, 6]. */
  bBounds?: { lo: number; hi: number };
  /** Inclusive discrimination bounds. Default: [0.25, 3.5]. */
  aBounds?: { lo: number; hi: number };
  /** Whether to also fit `a` (2-PL/fixed-c 3-PL) or hold `a` fixed (Rasch-like). Default: true. */
  estimateDiscrimination?: boolean;
  /** Max Newton-Raphson iterations. Default: 60. */
  maxIterations?: number;
  /** Convergence tolerance on step norm. Default: 1e-6. */
  tolerance?: number;
}

export interface FittedIrtItem {
  itemKey: string;
  calibrationMethod: "field_calibrated_2pl" | "field_calibrated_3pl";
  calibrationSampleSize: number;
  irt: { a: number; b: number; c: number };
  seA: number | null;
  seB: number;
  infit: number;
  outfit: number;
  logLikelihood: number;
  iterations: number;
  converged: boolean;
  fitFlags: FitFlag[];
}

export interface InsufficientCalibrationItem {
  itemKey: string;
  observedResponses: number;
  excludedNeutral: number;
  minSampleSize: number;
  reason: "below_min_sample_size";
}

export interface BankMleCalibrationResult {
  pipelineVersion: string;
  minSampleSize: number;
  fitted: FittedIrtItem[];
  insufficient: InsufficientCalibrationItem[];
}

export interface AnchorItemPair {
  itemKey: string;
  /** Parameter on the reference/target scale. */
  referenceA: number;
  referenceB: number;
  /** Parameter estimated on the new/calibration batch scale. */
  estimatedA: number;
  estimatedB: number;
}

export interface MeanSigmaLinkResult {
  /** Linear scale constants: theta_ref = slope * theta_new + intercept; b_ref = slope * b_est + intercept; a_ref = a_est / slope. */
  slope: number;
  intercept: number;
  anchorCount: number;
  anchorRmsdB: number;
}

/** Serving 3-PL response probability function: P(theta; a, b, c). */
export function irtProbability(theta: number, a: number, b: number, c = 0): number {
  const z = a * (theta - b);
  const clampedZ = Math.max(-35, Math.min(35, z));
  const twoPl = 1 / (1 + Math.exp(-clampedZ));
  return c + (1 - c) * twoPl;
}

function twoPlLogistic(theta: number, a: number, b: number): number {
  const z = Math.max(-35, Math.min(35, a * (theta - b)));
  return 1 / (1 + Math.exp(-z));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function evaluateLogLikelihoodAndDerivatives(
  obs: readonly { theta: number; y: number }[],
  a: number,
  b: number,
  c: number,
): { ll: number; gradA: number; gradB: number; infoAA: number; infoAB: number; infoBB: number } {
  let ll = 0;
  let gradA = 0;
  let gradB = 0;
  let infoAA = 0;
  let infoAB = 0;
  let infoBB = 0;
  const oneMinusC = 1 - c;

  for (const { theta, y } of obs) {
    const pStar = twoPlLogistic(theta, a, b);
    const p = Math.min(1 - 1e-12, Math.max(1e-12, c + oneMinusC * pStar));
    const q = 1 - p;
    ll += y * Math.log(p) + (1 - y) * Math.log(q);

    // dP/dz where z = a * (theta - b): (1 - c) * pStar * (1 - pStar)
    // Convenient score weights under 3-PL:
    //   d log L / dz = (y - P) * (P* * (1 - P*) * (1 - c)) / (P * (1 - P))
    const dPdz = oneMinusC * pStar * (1 - pStar);
    const pq = Math.max(1e-12, p * q);
    const ratio = dPdz / pq;
    const diff = theta - b;

    // Score vector wrt (a, b):
    // dz/da = (theta - b), dz/db = -a
    gradA += (y - p) * ratio * diff;
    gradB += (y - p) * ratio * (-a);

    // Expected Fisher information at (a, b):
    // I(z, z) = (dP/dz)^2 / (P * (1 - P))
    const izz = (dPdz * dPdz) / pq;
    infoAA += izz * diff * diff;
    infoAB += izz * diff * (-a);
    infoBB += izz * a * a;
  }
  return { ll, gradA, gradB, infoAA, infoAB, infoBB };
}

function computeFitStats(
  obs: readonly { theta: number; y: number }[],
  a: number,
  b: number,
  c: number,
): { infit: number; outfit: number } {
  let sumZ2 = 0;
  let sumWZ2 = 0;
  let sumW = 0;
  for (const { theta, y } of obs) {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, irtProbability(theta, a, b, c)));
    const w = p * (1 - p);
    const residual = y - p;
    const z2 = (residual * residual) / w;
    sumZ2 += z2;
    sumWZ2 += w * z2;
    sumW += w;
  }
  const n = obs.length;
  return {
    infit: sumW > 0 ? Math.round((sumWZ2 / sumW) * 1000) / 1000 : 1,
    outfit: n > 0 ? Math.round((sumZ2 / n) * 1000) / 1000 : 1,
  };
}

/**
 * Fit one item's `(a, b)` parameters by bounded Fisher-scoring MLE against
 * known learner `theta` values. Enforces `minSampleSize` (default 30).
 */
export function fitSingleItemMle(
  target: IrtCalibrationTarget,
  observations: readonly IrtObservation[],
  options: MleFitOptions = {},
): { fitted: FittedIrtItem } | { insufficient: InsufficientCalibrationItem } {
  const minSampleSize = options.minSampleSize ?? DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE;
  const bBounds = options.bBounds ?? { lo: -6, hi: 6 };
  const aBounds = options.aBounds ?? { lo: 0.25, hi: 3.5 };
  const estimateA = options.estimateDiscrimination ?? true;
  const maxIterations = options.maxIterations ?? 60;
  const tolerance = options.tolerance ?? 1e-6;
  const c = target.c ?? 0;
  if (!(c >= 0 && c < 1)) throw new Error(`${target.itemKey}: c must be in [0, 1)`);
  if (!Number.isInteger(minSampleSize) || minSampleSize < 1) {
    throw new Error(`minSampleSize must be a positive integer`);
  }

  const usable: Array<{ theta: number; y: number }> = [];
  let excludedNeutral = 0;
  for (const r of observations) {
    if (r.itemKey !== target.itemKey) continue;
    if (r.skipped || r.accessBarrier) {
      excludedNeutral += 1;
      continue;
    }
    if (!Number.isFinite(r.theta)) continue;
    usable.push({ theta: r.theta, y: r.correct ? 1 : 0 });
  }

  if (usable.length < minSampleSize) {
    return {
      insufficient: {
        itemKey: target.itemKey,
        observedResponses: usable.length,
        excludedNeutral,
        minSampleSize,
        reason: "below_min_sample_size",
      },
    };
  }

  let a = clamp(target.initialA ?? 1.0, aBounds.lo, aBounds.hi);
  // Start b at mean theta if no initial guess was given, avoiding flat tails
  const meanTheta = usable.reduce((s, o) => s + o.theta, 0) / usable.length;
  let b = clamp(target.initialB ?? meanTheta, bBounds.lo, bBounds.hi);

  let converged = false;
  let iterations = 0;
  let lastEval = evaluateLogLikelihoodAndDerivatives(usable, a, b, c);

  for (let iter = 1; iter <= maxIterations; iter += 1) {
    iterations = iter;
    let da = 0;
    let db = 0;
    if (estimateA) {
      // Ridge regularization when Fisher matrix is near-singular (e.g. separable data)
      const ridge = 1e-4;
      const iAA = lastEval.infoAA + ridge;
      const iBB = lastEval.infoBB + ridge;
      const iAB = lastEval.infoAB;
      const det = iAA * iBB - iAB * iAB;
      if (det > 1e-12) {
        da = (iBB * lastEval.gradA - iAB * lastEval.gradB) / det;
        db = (-iAB * lastEval.gradA + iAA * lastEval.gradB) / det;
      } else {
        db = lastEval.gradB / Math.max(1e-4, lastEval.infoBB);
      }
    } else {
      db = lastEval.gradB / Math.max(1e-4, lastEval.infoBB);
    }

    // Backtracking line search so log-likelihood is monotone inside bounds
    let stepScale = 1.0;
    const maxStepA = clamp(da, -0.5, 0.5);
    const maxStepB = clamp(db, -1.0, 1.0);
    let accepted = false;
    let nextA = a;
    let nextB = b;
    let nextEval = lastEval;

    for (let ls = 0; ls < 12; ls += 1) {
      const candA = estimateA ? clamp(a + stepScale * maxStepA, aBounds.lo, aBounds.hi) : a;
      const candB = clamp(b + stepScale * maxStepB, bBounds.lo, bBounds.hi);
      const ev = evaluateLogLikelihoodAndDerivatives(usable, candA, candB, c);
      if (ev.ll >= lastEval.ll - 1e-10) {
        nextA = candA;
        nextB = candB;
        nextEval = ev;
        accepted = true;
        break;
      }
      stepScale *= 0.5;
    }

    const delta = Math.hypot(nextA - a, nextB - b);
    a = nextA;
    b = nextB;
    lastEval = nextEval;
    if (!accepted || delta < tolerance) {
      converged = delta < tolerance;
      break;
    }
  }

  // Standard errors from observed Fisher information at MLE
  let seA: number | null = null;
  let seB = Number.POSITIVE_INFINITY;
  if (estimateA) {
    const det = lastEval.infoAA * lastEval.infoBB - lastEval.infoAB * lastEval.infoAB;
    if (det > 1e-9 && lastEval.infoAA > 0 && lastEval.infoBB > 0) {
      seA = Math.sqrt(Math.max(0, lastEval.infoBB / det));
      seB = Math.sqrt(Math.max(0, lastEval.infoAA / det));
    }
  } else if (lastEval.infoBB > 1e-9) {
    seB = 1 / Math.sqrt(lastEval.infoBB);
  }

  const { infit, outfit } = computeFitStats(usable, a, b, c);
  const fitFlags: FitFlag[] = [];
  if (
    Math.abs(b - bBounds.lo) < 1e-3 ||
    Math.abs(b - bBounds.hi) < 1e-3 ||
    (estimateA && (Math.abs(a - aBounds.lo) < 1e-3 || Math.abs(a - aBounds.hi) < 1e-3))
  ) {
    fitFlags.push("boundary_hit");
  }
  if (!converged) fitFlags.push("non_converged");
  if (!Number.isFinite(seB) || seB > 0.75) fitFlags.push("high_se_b");
  if (estimateA && (seA === null || !Number.isFinite(seA) || seA > 0.75)) fitFlags.push("high_se_a");
  if (a < 0.4) fitFlags.push("low_discrimination");
  if (infit < 0.6 || infit > 1.4) fitFlags.push("misfit_infit");
  if (outfit < 0.5 || outfit > 1.6) fitFlags.push("misfit_outfit");

  const roundedA = Math.round(a * 1000) / 1000;
  const roundedB = Math.round(b * 1000) / 1000;
  const roundedSeA = seA !== null && Number.isFinite(seA) ? Math.round(seA * 1000) / 1000 : null;
  const roundedSeB = Number.isFinite(seB) ? Math.round(seB * 1000) / 1000 : 99.999;

  return {
    fitted: {
      itemKey: target.itemKey,
      calibrationMethod: c > 0 ? "field_calibrated_3pl" : "field_calibrated_2pl",
      calibrationSampleSize: usable.length,
      irt: { a: roundedA, b: roundedB, c },
      seA: roundedSeA,
      seB: roundedSeB,
      infit,
      outfit,
      logLikelihood: Math.round(lastEval.ll * 1000) / 1000,
      iterations,
      converged,
      fitFlags,
    },
  };
}

/**
 * Fit all items in `targets` against `observations`, separating items meeting
 * `minSampleSize` from items refused due to insufficient data.
 */
export function fitBankItemsMle(
  targets: readonly IrtCalibrationTarget[],
  observations: readonly IrtObservation[],
  options: MleFitOptions = {},
): BankMleCalibrationResult {
  const minSampleSize = options.minSampleSize ?? DEFAULT_MIN_CALIBRATION_SAMPLE_SIZE;
  const byItem = new Map<string, IrtObservation[]>();
  for (const obs of observations) {
    let list = byItem.get(obs.itemKey);
    if (!list) {
      list = [];
      byItem.set(obs.itemKey, list);
    }
    list.push(obs);
  }

  const fitted: FittedIrtItem[] = [];
  const insufficient: InsufficientCalibrationItem[] = [];
  for (const target of targets) {
    const itemObs = byItem.get(target.itemKey) ?? [];
    const res = fitSingleItemMle(target, itemObs, { ...options, minSampleSize });
    if ("fitted" in res) fitted.push(res.fitted);
    else insufficient.push(res.insufficient);
  }

  return {
    pipelineVersion: IRT_CALIBRATION_PIPELINE_VERSION,
    minSampleSize,
    fitted,
    insufficient,
  };
}

/**
 * Mean/Sigma anchor linking (Marco, 1977 / Kolen & Brennan) from common anchor
 * items calibrated on both the reference scale and a new batch scale:
 *
 *     slope (A)     = SD(b_ref) / SD(b_est)
 *     intercept (B) = mean(b_ref) - A * mean(b_est)
 *     b_linked      = A * b_est + B
 *     a_linked      = a_est / A
 *
 * Requires at least 2 anchor items with non-zero variance in `estimatedB`.
 */
export function linkScaleMeanSigma(anchors: readonly AnchorItemPair[]): MeanSigmaLinkResult {
  if (anchors.length < 2) {
    throw new Error(`linkScaleMeanSigma requires at least 2 anchor items (got ${anchors.length})`);
  }
  const n = anchors.length;
  const meanRef = anchors.reduce((s, p) => s + p.referenceB, 0) / n;
  const meanEst = anchors.reduce((s, p) => s + p.estimatedB, 0) / n;
  const varRef = anchors.reduce((s, p) => s + (p.referenceB - meanRef) ** 2, 0) / n;
  const varEst = anchors.reduce((s, p) => s + (p.estimatedB - meanEst) ** 2, 0) / n;
  if (!(varEst > 1e-8) || !(varRef > 1e-8)) {
    throw new Error("linkScaleMeanSigma requires anchors spanning distinct difficulty levels");
  }
  const slope = Math.sqrt(varRef) / Math.sqrt(varEst);
  const intercept = meanRef - slope * meanEst;
  const rmsd = Math.sqrt(
    anchors.reduce((s, p) => s + (slope * p.estimatedB + intercept - p.referenceB) ** 2, 0) / n,
  );
  return {
    slope: Math.round(slope * 10000) / 10000,
    intercept: Math.round(intercept * 10000) / 10000,
    anchorCount: n,
    anchorRmsdB: Math.round(rmsd * 10000) / 10000,
  };
}

export function applyScaleLink(
  irt: { a: number; b: number; c: number },
  link: MeanSigmaLinkResult,
): { a: number; b: number; c: number } {
  return {
    a: Math.round((irt.a / link.slope) * 1000) / 1000,
    b: Math.round((link.slope * irt.b + link.intercept) * 1000) / 1000,
    c: irt.c,
  };
}
