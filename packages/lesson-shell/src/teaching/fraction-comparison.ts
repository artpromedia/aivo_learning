/**
 * teaching-program/v1 — relational fraction comparison & interest-based
 * equal-whole wall construction semantic models (CCSS 4.NF.A.2, `u.math.ccss.4-nf-a-2`).
 *
 * Pure and dependency-free so server validators, adaptive planners, and web/native
 * renderers all derive geometry, accessible descriptions, and rubric checks from
 * the exact same underlying numeric state.
 */

export const COMPARISON_REPRESENTATIONS = [
  "area_circle",
  "strip",
  "number_line",
  "brick_wall",
] as const;
export type ComparisonRepresentation = (typeof COMPARISON_REPRESENTATIONS)[number];

export type ComparisonRelation = ">" | "<" | "=";

export interface FractionOperand {
  id: string;
  label: string;
  numerator: number;
  denominator: number;
  /** Relative size of the whole; both operands in a comparison MUST match. */
  wholeSize: number;
}

export interface FractionComparisonModel {
  model: "fraction_comparison";
  objectiveId: string;
  left: FractionOperand;
  right: FractionOperand;
  representation: ComparisonRepresentation;
  /** True during independent check / summative: withholds worked solution from accessible text. */
  independentCheck?: boolean;
  /** Optional interest context (e.g. "brick_building", "garden_paths", "neutral"). */
  contextTheme?: string;
}

export interface FractionComparisonInvariantIssue {
  code:
    | "unequal_wholes"
    | "invalid_denominator"
    | "invalid_numerator"
    | "invalid_whole_size"
    | "duplicate_pair"
    | "leaked_answer_in_independent_check";
  message: string;
}

export type JustificationKind =
  | "common_denominator"
  | "benchmark_distance_to_one"
  | "same_numerator_larger_parts"
  | "larger_numerator_only"
  | "larger_denominator_only"
  | "unsupported";

export interface ComparisonResponseInput {
  relation: ComparisonRelation;
  justification: JustificationKind;
  assisted?: boolean;
}

export interface ComparisonEvaluationResult {
  verdict: "valid" | "wrong_relation" | "right_relation_unsupported_reason";
  expectedRelation: ComparisonRelation;
  countsTowardIndependentMastery: boolean;
  remediationCode:
    | null
    | "compare_equal_parts"
    | "numerator_only_misconception"
    | "denominator_only_misconception"
    | "justification_required";
}

export interface AdaptiveComparisonProfileInput {
  recentNumeratorOnlyError: boolean;
  independentUnitFractionMastery: boolean;
  preferredRepresentation?: ComparisonRepresentation | null;
  segmentedDirectionsRequired?: boolean;
}

export interface AdaptiveComparisonPlan {
  objectiveId: string;
  representation: ComparisonRepresentation;
  segmentedDirections: boolean;
  promptStyle: "equal_parts_scaffold" | "benchmark_justification";
}

const EPS = 1e-9;

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function lcm(a: number, b: number): number {
  if (a <= 0 || b <= 0) return 0;
  return Math.abs(a * b) / gcd(a, b);
}

/** Exact mathematical relation between left and right operands using cross-multiplication. */
export function exactFractionRelation(
  left: Pick<FractionOperand, "numerator" | "denominator">,
  right: Pick<FractionOperand, "numerator" | "denominator">,
): ComparisonRelation {
  const lhs = left.numerator * right.denominator;
  const rhs = right.numerator * left.denominator;
  if (lhs > rhs) return ">";
  if (lhs < rhs) return "<";
  return "=";
}

/** Equivalent equal-part representation sharing one common denominator. */
export function commonDenominatorParts(model: Pick<FractionComparisonModel, "left" | "right">): {
  denominator: number;
  leftNumerator: number;
  rightNumerator: number;
} {
  const denominator = lcm(model.left.denominator, model.right.denominator);
  return {
    denominator,
    leftNumerator: model.left.numerator * (denominator / model.left.denominator),
    rightNumerator: model.right.numerator * (denominator / model.right.denominator),
  };
}

/**
 * Generates an accessible text description from the exact numeric model.
 * During `independentCheck`, the description gives full equal access to the
 * stimulus while withholding the worked relation and common-denominator answer.
 */
export function accessibleComparisonDescription(
  model: FractionComparisonModel,
  options?: { showEqualParts?: boolean },
): string {
  const { left, right } = model;
  const showEqualParts = Boolean(options?.showEqualParts) && !model.independentCheck;
  const base =
    `${left.label} shows ${left.numerator} of ${left.denominator} equal parts of one whole. ` +
    `${right.label} shows ${right.numerator} of ${right.denominator} equal parts of the same-size whole.`;
  if (!showEqualParts) return base;
  const eq = commonDenominatorParts(model);
  return (
    `${base} Cut into equal parts of ${eq.denominator}, ` +
    `${left.label} has ${eq.leftNumerator} of ${eq.denominator} and ` +
    `${right.label} has ${eq.rightNumerator} of ${eq.denominator}.`
  );
}

/** Validates mathematical & assessment invariants for any fraction comparison proposal. */
export function checkFractionComparisonModel(
  model: FractionComparisonModel,
  options?: {
    customAccessibleText?: string;
    priorComparison?: Pick<FractionComparisonModel, "left" | "right">;
  },
): FractionComparisonInvariantIssue[] {
  const issues: FractionComparisonInvariantIssue[] = [];
  for (const op of [model.left, model.right]) {
    if (!(op.wholeSize > 0)) {
      issues.push({ code: "invalid_whole_size", message: `${op.label} wholeSize must be positive` });
    }
    if (!Number.isInteger(op.denominator) || op.denominator <= 0) {
      issues.push({ code: "invalid_denominator", message: `${op.label} denominator must be a positive integer` });
    }
    if (!Number.isInteger(op.numerator) || op.numerator < 0 || op.numerator > op.denominator) {
      issues.push({
        code: "invalid_numerator",
        message: `${op.label} numerator must be an integer between 0 and ${op.denominator}`,
      });
    }
  }
  if (Math.abs(model.left.wholeSize - model.right.wholeSize) > EPS) {
    issues.push({
      code: "unequal_wholes",
      message: "Both wholes in a fraction comparison must share the exact same scale",
    });
  }
  if (options?.priorComparison) {
    const sameOrder =
      options.priorComparison.left.numerator === model.left.numerator &&
      options.priorComparison.left.denominator === model.left.denominator &&
      options.priorComparison.right.numerator === model.right.numerator &&
      options.priorComparison.right.denominator === model.right.denominator;
    if (sameOrder) {
      issues.push({
        code: "duplicate_pair",
        message: "A fresh transfer or check item must not reuse the exact worked fraction pair",
      });
    }
  }
  if (model.independentCheck && options?.customAccessibleText) {
    const text = options.customAccessibleText.toLowerCase();
    const leaked = /\b(is greater than|is less than|is more than|answer is|equals\s+\d+\s+of)\b/.test(text);
    if (leaked) {
      issues.push({
        code: "leaked_answer_in_independent_check",
        message: "Independent-check accessible description must not leak the worked comparison answer",
      });
    }
  }
  return issues;
}

/**
 * Authoritative rubric check separating wrong relations from right relations
 * backed by unsupported or misconception-driven reasoning.
 */
export function evaluateFractionComparisonResponse(
  model: {
    left: Pick<FractionOperand, "numerator" | "denominator">;
    right: Pick<FractionOperand, "numerator" | "denominator">;
  },
  response: ComparisonResponseInput,
): ComparisonEvaluationResult {
  const expectedRelation = exactFractionRelation(model.left, model.right);
  if (response.relation !== expectedRelation) {
    return {
      verdict: "wrong_relation",
      expectedRelation,
      countsTowardIndependentMastery: false,
      remediationCode:
        response.justification === "larger_numerator_only"
          ? "numerator_only_misconception"
          : response.justification === "larger_denominator_only"
            ? "denominator_only_misconception"
            : "compare_equal_parts",
    };
  }
  const validJustifications: readonly JustificationKind[] = [
    "common_denominator",
    "benchmark_distance_to_one",
    "same_numerator_larger_parts",
  ];
  if (!validJustifications.includes(response.justification)) {
    return {
      verdict: "right_relation_unsupported_reason",
      expectedRelation,
      countsTowardIndependentMastery: false,
      remediationCode:
        response.justification === "larger_numerator_only"
          ? "numerator_only_misconception"
          : response.justification === "larger_denominator_only"
            ? "denominator_only_misconception"
            : "justification_required",
    };
  }
  return {
    verdict: "valid",
    expectedRelation,
    countsTowardIndependentMastery: !response.assisted,
    remediationCode: null,
  };
}

/**
 * Deterministic profile-to-representation selector for paired same-grade learners
 * targeting the exact same objective (`u.math.ccss.4-nf-a-2`).
 */
export function selectFractionComparisonPlan(
  objectiveId: string,
  profile: AdaptiveComparisonProfileInput,
): AdaptiveComparisonPlan {
  if (profile.preferredRepresentation && COMPARISON_REPRESENTATIONS.includes(profile.preferredRepresentation)) {
    return {
      objectiveId,
      representation: profile.preferredRepresentation,
      segmentedDirections: Boolean(profile.segmentedDirectionsRequired || profile.recentNumeratorOnlyError),
      promptStyle: profile.independentUnitFractionMastery && !profile.recentNumeratorOnlyError
        ? "benchmark_justification"
        : "equal_parts_scaffold",
    };
  }
  if (profile.recentNumeratorOnlyError) {
    return {
      objectiveId,
      representation: "strip",
      segmentedDirections: true,
      promptStyle: "equal_parts_scaffold",
    };
  }
  if (profile.independentUnitFractionMastery) {
    return {
      objectiveId,
      representation: "number_line",
      segmentedDirections: Boolean(profile.segmentedDirectionsRequired),
      promptStyle: "benchmark_justification",
    };
  }
  return {
    objectiveId,
    representation: "area_circle",
    segmentedDirections: Boolean(profile.segmentedDirectionsRequired),
    promptStyle: "equal_parts_scaffold",
  };
}

// ── Interest-based equal-whole wall construction (e.g. bricks / garden paths) ──

export interface WallPiecePlacement {
  id: string;
  units: number;
  /** Input modality is recorded for accessibility auditing only, never for scoring. */
  inputMethod: "mouse" | "touch" | "pen" | "keyboard" | "switch";
}

export interface FractionWallSideState {
  id: string;
  label: string;
  targetNumerator: number;
  targetDenominator: number;
  pieces: readonly WallPiecePlacement[];
}

export interface FractionWallConstructionState {
  objectiveId: string;
  contextTheme: "brick_building" | "garden_paths" | "neutral";
  /** Equal number of whole units for both frames (e.g. 12 studs or 8 stepping stones). */
  frameUnits: number;
  left: FractionWallSideState;
  right: FractionWallSideState;
}

export function wallOccupiedUnits(side: Pick<FractionWallSideState, "pieces">): number {
  return side.pieces.reduce((sum, piece) => sum + piece.units, 0);
}

export function targetUnitsForWall(frameUnits: number, numerator: number, denominator: number): number | null {
  if (!Number.isInteger(frameUnits) || frameUnits <= 0 || !Number.isInteger(denominator) || denominator <= 0) {
    return null;
  }
  if ((frameUnits * numerator) % denominator !== 0) return null;
  return (frameUnits * numerator) / denominator;
}

export function placeWallPiece(
  state: FractionWallConstructionState,
  sideKey: "left" | "right",
  piece: WallPiecePlacement,
): FractionWallConstructionState {
  if (!Number.isInteger(piece.units) || piece.units <= 0) return state;
  const side = state[sideKey];
  if (wallOccupiedUnits(side) + piece.units > state.frameUnits) return state;
  return {
    ...state,
    [sideKey]: {
      ...side,
      pieces: [...side.pieces, piece],
    },
  };
}

export function undoWallPiece(
  state: FractionWallConstructionState,
  sideKey: "left" | "right",
): FractionWallConstructionState {
  const side = state[sideKey];
  if (side.pieces.length === 0) return state;
  return {
    ...state,
    [sideKey]: {
      ...side,
      pieces: side.pieces.slice(0, -1),
    },
  };
}

export function clearWallSide(
  state: FractionWallConstructionState,
  sideKey: "left" | "right",
): FractionWallConstructionState {
  return {
    ...state,
    [sideKey]: {
      ...state[sideKey],
      pieces: [],
    },
  };
}

export interface WallConstructionEvaluation {
  leftCorrect: boolean;
  rightCorrect: boolean;
  bothBuilt: boolean;
  leftOccupied: number;
  rightOccupied: number;
  leftExpected: number | null;
  rightExpected: number | null;
  comparison: ComparisonEvaluationResult | null;
}

/**
 * Evaluates a constructed fraction wall purely from semantic occupied units and
 * the learner's comparison + justification (clicks, drag distance, and input
 * modality are irrelevant to correctness).
 */
export function evaluateWallConstruction(
  state: FractionWallConstructionState,
  response?: ComparisonResponseInput,
): WallConstructionEvaluation {
  const leftOccupied = wallOccupiedUnits(state.left);
  const rightOccupied = wallOccupiedUnits(state.right);
  const leftExpected = targetUnitsForWall(state.frameUnits, state.left.targetNumerator, state.left.targetDenominator);
  const rightExpected = targetUnitsForWall(state.frameUnits, state.right.targetNumerator, state.right.targetDenominator);
  const leftCorrect = leftExpected !== null && leftOccupied === leftExpected;
  const rightCorrect = rightExpected !== null && rightOccupied === rightExpected;
  const bothBuilt = leftCorrect && rightCorrect;
  const comparison = response
    ? evaluateFractionComparisonResponse(
        {
          left: { numerator: state.left.targetNumerator, denominator: state.left.targetDenominator },
          right: { numerator: state.right.targetNumerator, denominator: state.right.targetDenominator },
        },
        response,
      )
    : null;
  return {
    leftCorrect,
    rightCorrect,
    bothBuilt,
    leftOccupied,
    rightOccupied,
    leftExpected,
    rightExpected,
    comparison,
  };
}
