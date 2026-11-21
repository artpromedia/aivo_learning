import { describe, expect, it } from "vitest";
import {
  accessibleComparisonDescription,
  checkFractionComparisonModel,
  clearWallSide,
  commonDenominatorParts,
  evaluateFractionComparisonResponse,
  evaluateWallConstruction,
  exactFractionRelation,
  placeWallPiece,
  selectFractionComparisonPlan,
  undoWallPiece,
  type FractionComparisonModel,
  type FractionWallConstructionState,
} from "../src/teaching/fraction-comparison.js";

const GRADE_4_OBJECTIVE = "u.math.ccss.4-nf-a-2";

const WORKED_PIZZA_MODEL: FractionComparisonModel = {
  model: "fraction_comparison",
  objectiveId: GRADE_4_OBJECTIVE,
  left: { id: "a", label: "Pizza A", numerator: 3, denominator: 4, wholeSize: 1 },
  right: { id: "b", label: "Pizza B", numerator: 2, denominator: 3, wholeSize: 1 },
  representation: "area_circle",
};

const FRESH_CHECK_MODEL: FractionComparisonModel = {
  model: "fraction_comparison",
  objectiveId: GRADE_4_OBJECTIVE,
  left: { id: "a", label: "Fraction A", numerator: 5, denominator: 8, wholeSize: 1 },
  right: { id: "b", label: "Fraction B", numerator: 3, denominator: 4, wholeSize: 1 },
  representation: "strip",
  independentCheck: true,
};

describe("fraction comparison semantic model & invariants (CCSS 4.NF.A.2)", () => {
  it("computes exact equal-part partitions for worked 3/4 vs 2/3 and fresh 5/8 vs 3/4", () => {
    expect(exactFractionRelation(WORKED_PIZZA_MODEL.left, WORKED_PIZZA_MODEL.right)).toBe(">");
    expect(commonDenominatorParts(WORKED_PIZZA_MODEL)).toEqual({
      denominator: 12,
      leftNumerator: 9,
      rightNumerator: 8,
    });

    expect(exactFractionRelation(FRESH_CHECK_MODEL.left, FRESH_CHECK_MODEL.right)).toBe("<");
    expect(commonDenominatorParts(FRESH_CHECK_MODEL)).toEqual({
      denominator: 8,
      leftNumerator: 5,
      rightNumerator: 6,
    });
  });

  it("derives accessible text from the same numeric model and withholds worked solutions during independent checks", () => {
    const workedText = accessibleComparisonDescription(WORKED_PIZZA_MODEL, { showEqualParts: true });
    expect(workedText).toContain("9 of 12");
    expect(workedText).toContain("8 of 12");

    const checkText = accessibleComparisonDescription(FRESH_CHECK_MODEL, { showEqualParts: true });
    expect(checkText).toContain("5 of 8");
    expect(checkText).toContain("3 of 4");
    expect(checkText).not.toContain("6 of 8");
  });

  it("rejects invalid proposals: unequal wholes, invalid fractions, duplicate transfer pairs, and leaked check answers", () => {
    const unequalWholes: FractionComparisonModel = {
      ...WORKED_PIZZA_MODEL,
      right: { ...WORKED_PIZZA_MODEL.right, wholeSize: 1.25 },
    };
    expect(checkFractionComparisonModel(unequalWholes).map((i) => i.code)).toContain("unequal_wholes");

    const duplicateFresh = checkFractionComparisonModel(WORKED_PIZZA_MODEL, {
      priorComparison: WORKED_PIZZA_MODEL,
    });
    expect(duplicateFresh.map((i) => i.code)).toContain("duplicate_pair");

    const leakedCheck = checkFractionComparisonModel(FRESH_CHECK_MODEL, {
      customAccessibleText: "Fraction A is less than Fraction B because 6 of 8 is more.",
    });
    expect(leakedCheck.map((i) => i.code)).toContain("leaked_answer_in_independent_check");
  });

  it("selects distinct representations for paired Grade 4 learners targeting the exact same objective", () => {
    const learnerA = selectFractionComparisonPlan(GRADE_4_OBJECTIVE, {
      recentNumeratorOnlyError: true,
      independentUnitFractionMastery: false,
      segmentedDirectionsRequired: true,
    });
    const learnerB = selectFractionComparisonPlan(GRADE_4_OBJECTIVE, {
      recentNumeratorOnlyError: false,
      independentUnitFractionMastery: true,
    });

    expect(learnerA.objectiveId).toBe(GRADE_4_OBJECTIVE);
    expect(learnerB.objectiveId).toBe(GRADE_4_OBJECTIVE);
    expect(learnerA.representation).toBe("strip");
    expect(learnerA.segmentedDirections).toBe(true);
    expect(learnerB.representation).toBe("number_line");
    expect(learnerB.promptStyle).toBe("benchmark_justification");
  });

  it("separates wrong relation from right relation with unsupported reasoning and tracks assisted vs independent credit", () => {
    const wrongRel = evaluateFractionComparisonResponse(FRESH_CHECK_MODEL, {
      relation: ">",
      justification: "larger_numerator_only",
    });
    expect(wrongRel.verdict).toBe("wrong_relation");
    expect(wrongRel.remediationCode).toBe("numerator_only_misconception");
    expect(wrongRel.countsTowardIndependentMastery).toBe(false);

    const rightRelWrongReason = evaluateFractionComparisonResponse(FRESH_CHECK_MODEL, {
      relation: "<",
      justification: "larger_numerator_only",
    });
    expect(rightRelWrongReason.verdict).toBe("right_relation_unsupported_reason");
    expect(rightRelWrongReason.countsTowardIndependentMastery).toBe(false);

    const assistedValid = evaluateFractionComparisonResponse(FRESH_CHECK_MODEL, {
      relation: "<",
      justification: "common_denominator",
      assisted: true,
    });
    expect(assistedValid.verdict).toBe("valid");
    expect(assistedValid.countsTowardIndependentMastery).toBe(false);

    const independentValid = evaluateFractionComparisonResponse(FRESH_CHECK_MODEL, {
      relation: "<",
      justification: "benchmark_distance_to_one",
      assisted: false,
    });
    expect(independentValid.verdict).toBe("valid");
    expect(independentValid.countsTowardIndependentMastery).toBe(true);
  });

  it("supports interest-based brick wall construction, undo, keyboard/switch parity, and transfer to garden paths", () => {
    let brickWall: FractionWallConstructionState = {
      objectiveId: GRADE_4_OBJECTIVE,
      contextTheme: "brick_building",
      frameUnits: 12,
      left: { id: "wall-a", label: "Wall A (3/4)", targetNumerator: 3, targetDenominator: 4, pieces: [] },
      right: { id: "wall-b", label: "Wall B (2/3)", targetNumerator: 2, targetDenominator: 3, pieces: [] },
    };

    // Place with keyboard and switch; test undo and boundary guard (cannot exceed 12 studs)
    brickWall = placeWallPiece(brickWall, "left", { id: "p1", units: 6, inputMethod: "keyboard" });
    brickWall = placeWallPiece(brickWall, "left", { id: "p2", units: 4, inputMethod: "switch" });
    brickWall = undoWallPiece(brickWall, "left");
    brickWall = placeWallPiece(brickWall, "left", { id: "p3", units: 3, inputMethod: "switch" });

    brickWall = placeWallPiece(brickWall, "right", { id: "p4", units: 4, inputMethod: "touch" });
    brickWall = placeWallPiece(brickWall, "right", { id: "p5", units: 4, inputMethod: "mouse" });
    // Overflow piece (8 + 6 > 12) is rejected cleanly
    brickWall = placeWallPiece(brickWall, "right", { id: "p6", units: 6, inputMethod: "mouse" });

    const withBadReason = evaluateWallConstruction(brickWall, {
      relation: ">",
      justification: "unsupported",
    });
    expect(withBadReason.bothBuilt).toBe(true);
    expect(withBadReason.leftOccupied).toBe(9);
    expect(withBadReason.rightOccupied).toBe(8);
    expect(withBadReason.comparison?.verdict).toBe("right_relation_unsupported_reason");

    const withValidReason = evaluateWallConstruction(brickWall, {
      relation: ">",
      justification: "common_denominator",
    });
    expect(withValidReason.comparison?.verdict).toBe("valid");
    expect(withValidReason.comparison?.countsTowardIndependentMastery).toBe(true);

    // Clear resets only that side cleanly
    const cleared = clearWallSide(brickWall, "left");
    expect(cleared.left.pieces).toHaveLength(0);
    expect(cleared.right.pieces).toHaveLength(2);

    // Transfer to fresh garden-path setting (8-stone frame: 5/8 vs 3/4)
    let gardenPath: FractionWallConstructionState = {
      objectiveId: GRADE_4_OBJECTIVE,
      contextTheme: "garden_paths",
      frameUnits: 8,
      left: { id: "path-a", label: "Path A (5/8)", targetNumerator: 5, targetDenominator: 8, pieces: [] },
      right: { id: "path-b", label: "Path B (3/4)", targetNumerator: 3, targetDenominator: 4, pieces: [] },
    };
    gardenPath = placeWallPiece(gardenPath, "left", { id: "g1", units: 5, inputMethod: "keyboard" });
    gardenPath = placeWallPiece(gardenPath, "right", { id: "g2", units: 6, inputMethod: "keyboard" });

    const transferEval = evaluateWallConstruction(gardenPath, {
      relation: "<",
      justification: "common_denominator",
    });
    expect(transferEval.bothBuilt).toBe(true);
    expect(transferEval.comparison?.verdict).toBe("valid");
  });
});
