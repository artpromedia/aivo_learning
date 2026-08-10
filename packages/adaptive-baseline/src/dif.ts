/**
 * Differential Item Functioning (DIF) + field-test promotion (GL-A5-6).
 *
 * An item exhibits DIF when examinees of the SAME ability but different
 * subgroups have different odds of answering it correctly — a fairness
 * defect a raw difficulty never reveals. This implements the standard
 * Mantel-Haenszel DIF procedure (the ETS operational method) and the
 * field-test → operational promotion gate that uses it, so items are
 * promoted on evidence, never on a hunch.
 *
 * The math is exact and dependency-free:
 *   α_MH  = Σ(aₖdₖ/nₖ) / Σ(bₖcₖ/nₖ)      common odds ratio
 *   D-DIF = −2.35·ln(α_MH)                ETS delta scale
 *   χ²_MH = (|Σ(aₖ−E[aₖ])| − ½)² / ΣVar   Mantel-Haenszel chi-square
 * where each stratum k matches examinees on total score, a/b = reference
 * correct/incorrect, c/d = focal correct/incorrect.
 *
 * ETS category (the operational rule):
 *   A  negligible — |D-DIF| < 1.0, or χ² not significant
 *   C  large      — |D-DIF| ≥ 1.5 AND χ² significant
 *   B  otherwise
 */

/** One examinee's response to the item under study. */
export interface DifResponse {
  /** "reference" (majority) vs "focal" (studied) subgroup. */
  group: "reference" | "focal";
  /** Matched-ability stratum key (typically total-score band). */
  stratum: number;
  correct: boolean;
}

export type DifCategory = "A" | "B" | "C";

export interface DifResult {
  /** Mantel-Haenszel common odds ratio (1 = no DIF). */
  oddsRatio: number;
  /**
   * ETS D-DIF on the delta scale. Sign follows the ETS convention:
   * NEGATIVE means the item favors the reference group (disadvantages the
   * focal group); POSITIVE means it favors the focal group.
   */
  dDif: number;
  /** Mantel-Haenszel chi-square (1 df). */
  chiSquare: number;
  /** χ² significant at α = 0.05 (critical value 3.841, 1 df). */
  significant: boolean;
  category: DifCategory;
  /** Strata that contributed (both groups present with variation). */
  usableStrata: number;
}

const CHI2_CRIT_05 = 3.841; // 1 df, α = 0.05

interface StratumCounts {
  a: number; // reference correct
  b: number; // reference incorrect
  c: number; // focal correct
  d: number; // focal incorrect
}

function tallyStrata(responses: DifResponse[]): Map<number, StratumCounts> {
  const strata = new Map<number, StratumCounts>();
  for (const r of responses) {
    const s = strata.get(r.stratum) ?? { a: 0, b: 0, c: 0, d: 0 };
    if (r.group === "reference") {
      if (r.correct) s.a++;
      else s.b++;
    } else if (r.correct) s.c++;
    else s.d++;
    strata.set(r.stratum, s);
  }
  return strata;
}

/**
 * Mantel-Haenszel DIF for one item. Strata with only one group, or with no
 * total variation, contribute nothing (their odds-ratio term is 0/0).
 */
export function mantelHaenszelDif(responses: DifResponse[]): DifResult {
  const strata = tallyStrata(responses);
  let numOr = 0;
  let denOr = 0;
  let sumA = 0;
  let sumE = 0;
  let sumVar = 0;
  let usableStrata = 0;

  for (const { a, b, c, d } of strata.values()) {
    const n = a + b + c + d;
    if (n < 2) continue;
    const refTotal = a + b;
    const focalTotal = c + d;
    const correctTotal = a + c;
    const incorrectTotal = b + d;
    // A stratum with a whole group absent, or no correct/incorrect variation,
    // carries no matched-comparison information.
    if (refTotal === 0 || focalTotal === 0) continue;
    if (correctTotal === 0 || incorrectTotal === 0) continue;
    usableStrata++;
    numOr += (a * d) / n;
    denOr += (b * c) / n;
    sumA += a;
    sumE += (refTotal * correctTotal) / n;
    sumVar +=
      (refTotal * focalTotal * correctTotal * incorrectTotal) / (n * n * (n - 1));
  }

  const oddsRatio = denOr > 0 ? numOr / denOr : 1;
  const dDif = oddsRatio > 0 ? -2.35 * Math.log(oddsRatio) : 0;
  const chiSquare =
    sumVar > 0 ? Math.pow(Math.abs(sumA - sumE) - 0.5, 2) / sumVar : 0;
  const significant = chiSquare > CHI2_CRIT_05;

  let category: DifCategory = "A";
  if (Math.abs(dDif) >= 1.5 && significant) category = "C";
  else if (Math.abs(dDif) >= 1.0 && significant) category = "B";

  return { oddsRatio, dDif, chiSquare, significant, category, usableStrata };
}

/* --------------------- Field-test → promotion gate --------------------- */

export interface FieldTestItemStats {
  itemId: string;
  /** Total field-test responses collected. */
  responseCount: number;
  /** Proportion correct (classical p-value). */
  pValue: number;
  /** Point-biserial discrimination (item-total correlation). */
  pointBiserial: number;
  dif: DifResult;
}

export interface PromotionThresholds {
  minResponses: number;
  /** Reject items nobody or everybody gets right (no information). */
  minPValue: number;
  maxPValue: number;
  /** Discrimination floor — a non-discriminating item measures nothing. */
  minPointBiserial: number;
}

export const DEFAULT_PROMOTION_THRESHOLDS: PromotionThresholds = {
  minResponses: 200,
  minPValue: 0.1,
  maxPValue: 0.95,
  minPointBiserial: 0.15,
};

export type PromotionDecision = "promote" | "review" | "reject";

export interface PromotionResult {
  itemId: string;
  decision: PromotionDecision;
  reasons: string[];
}

/**
 * Field-test → operational decision. Insufficient data or a fairness/quality
 * failure never silently promotes:
 *   reject  — category-C DIF (a fairness defect), or a hard quality floor
 *             breached with enough data to trust the estimate;
 *   review  — not enough responses to decide, or category-B DIF (human eyes);
 *   promote — enough data, quality floors met, DIF negligible.
 */
export function fieldTestPromotion(
  stats: FieldTestItemStats,
  thresholds: PromotionThresholds = DEFAULT_PROMOTION_THRESHOLDS,
): PromotionResult {
  const reasons: string[] = [];

  // A confirmed fairness defect is disqualifying regardless of data volume.
  if (stats.dif.category === "C") {
    return {
      itemId: stats.itemId,
      decision: "reject",
      reasons: [`dif-category-C (D-DIF ${stats.dif.dDif.toFixed(2)})`],
    };
  }

  if (stats.responseCount < thresholds.minResponses) {
    return {
      itemId: stats.itemId,
      decision: "review",
      reasons: [`insufficient-responses:${stats.responseCount}<${thresholds.minResponses}`],
    };
  }

  if (stats.pValue < thresholds.minPValue) reasons.push("too-hard");
  if (stats.pValue > thresholds.maxPValue) reasons.push("too-easy");
  if (stats.pointBiserial < thresholds.minPointBiserial) reasons.push("low-discrimination");
  if (reasons.length > 0) {
    return { itemId: stats.itemId, decision: "reject", reasons };
  }

  if (stats.dif.category === "B") {
    return {
      itemId: stats.itemId,
      decision: "review",
      reasons: [`dif-category-B (D-DIF ${stats.dif.dDif.toFixed(2)})`],
    };
  }

  return { itemId: stats.itemId, decision: "promote", reasons: ["passes-all-gates"] };
}
