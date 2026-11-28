/**
 * Typed K–8 math-load presentation bands (LJ WS1 / A-03).
 *
 * Readability alone (Flesch-Kincaid) does not control mathematical load: a
 * short sentence can still require 4-step signed-fraction arithmetic. This
 * module publishes the deterministic K–8 math-load table consumed by:
 *   - `services/learning-svc/src/services/grounding-gates.ts` (hard gate on
 *     both authored and generated math output), and
 *   - `services/ai-svc/src/ai_svc/routes/generate.py` (reads the companion
 *     `packages/content-pack/data/math-load-bands-k8.json` for prompt rules).
 */
export type MathLoadGrade = "K" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";

export interface MathLoadFractionPolicy {
  readonly allowed: boolean;
  readonly maxNumerator: number;
  readonly allowedDenominators: readonly number[];
  readonly mixedNumbersAllowed: boolean;
  readonly negativeFractionsAllowed: boolean;
}

export interface MathLoadDecimalPolicy {
  readonly allowed: boolean;
  readonly maxDecimalPlaces: number;
  readonly negativeAllowed: boolean;
}

export interface MathLoadProseGuidance {
  readonly maxFleschKincaid: number;
  readonly maxSentenceWords: number;
  readonly vocabularyRegister: string;
}

export interface MathLoadBand {
  readonly grade: MathLoadGrade;
  readonly gradeNumber: number;
  readonly maxOperand: number;
  readonly allowedFractions: MathLoadFractionPolicy;
  readonly decimals: MathLoadDecimalPolicy;
  readonly maxStepsPerProblem: number;
  readonly requiredRepresentation: readonly string[];
  readonly proseGuidance: MathLoadProseGuidance;
}

export const MATH_LOAD_BANDS: Readonly<Record<MathLoadGrade, MathLoadBand>> = {
  K: {
    grade: "K",
    gradeNumber: 0,
    maxOperand: 10,
    allowedFractions: {
      allowed: false,
      maxNumerator: 0,
      allowedDenominators: [],
      mixedNumbersAllowed: false,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: false, maxDecimalPlaces: 0, negativeAllowed: false },
    maxStepsPerProblem: 1,
    requiredRepresentation: ["counters", "ten_frame", "picture_groups"],
    proseGuidance: {
      maxFleschKincaid: 1.5,
      maxSentenceWords: 8,
      vocabularyRegister: "concrete everyday words, single-clause sentences",
    },
  },
  "1": {
    grade: "1",
    gradeNumber: 1,
    maxOperand: 20,
    allowedFractions: {
      allowed: true,
      maxNumerator: 1,
      allowedDenominators: [2, 4],
      mixedNumbersAllowed: false,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: false, maxDecimalPlaces: 0, negativeAllowed: false },
    maxStepsPerProblem: 1,
    requiredRepresentation: ["ten_frame", "number_path", "base_ten_blocks"],
    proseGuidance: {
      maxFleschKincaid: 2.5,
      maxSentenceWords: 10,
      vocabularyRegister: "everyday words, visual nouns, one action per sentence",
    },
  },
  "2": {
    grade: "2",
    gradeNumber: 2,
    maxOperand: 100,
    allowedFractions: {
      allowed: true,
      maxNumerator: 3,
      allowedDenominators: [2, 3, 4],
      mixedNumbersAllowed: false,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: false, maxDecimalPlaces: 0, negativeAllowed: false },
    maxStepsPerProblem: 2,
    requiredRepresentation: ["base_ten_blocks", "open_number_line", "equal_groups_array"],
    proseGuidance: {
      maxFleschKincaid: 3.5,
      maxSentenceWords: 12,
      vocabularyRegister: "short familiar sentences, define math terms inline",
    },
  },
  "3": {
    grade: "3",
    gradeNumber: 3,
    maxOperand: 1000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 8,
      allowedDenominators: [2, 3, 4, 6, 8],
      mixedNumbersAllowed: false,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: false, maxDecimalPlaces: 0, negativeAllowed: false },
    maxStepsPerProblem: 2,
    requiredRepresentation: ["area_model", "fraction_bar", "number_line"],
    proseGuidance: {
      maxFleschKincaid: 4.5,
      maxSentenceWords: 14,
      vocabularyRegister: "plain explanations, pair every new math word with a visual example",
    },
  },
  "4": {
    grade: "4",
    gradeNumber: 4,
    maxOperand: 10000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 12,
      allowedDenominators: [2, 3, 4, 5, 6, 8, 10, 12, 100],
      mixedNumbersAllowed: true,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: true, maxDecimalPlaces: 2, negativeAllowed: false },
    maxStepsPerProblem: 2,
    requiredRepresentation: ["area_model", "tape_diagram", "number_line"],
    proseGuidance: {
      maxFleschKincaid: 5.5,
      maxSentenceWords: 15,
      vocabularyRegister: "direct active voice, concrete contexts before symbols",
    },
  },
  "5": {
    grade: "5",
    gradeNumber: 5,
    maxOperand: 100000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 24,
      allowedDenominators: [2, 3, 4, 5, 6, 8, 10, 12, 16, 100],
      mixedNumbersAllowed: true,
      negativeFractionsAllowed: false,
    },
    decimals: { allowed: true, maxDecimalPlaces: 2, negativeAllowed: false },
    maxStepsPerProblem: 2,
    requiredRepresentation: ["ratio_table", "tape_diagram", "number_line", "area_model"],
    proseGuidance: {
      maxFleschKincaid: 6.5,
      maxSentenceWords: 16,
      vocabularyRegister: "clear everyday contexts, short step labels, no nested clauses",
    },
  },
  "6": {
    grade: "6",
    gradeNumber: 6,
    maxOperand: 1000000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 50,
      allowedDenominators: [2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25, 100],
      mixedNumbersAllowed: true,
      negativeFractionsAllowed: true,
    },
    decimals: { allowed: true, maxDecimalPlaces: 3, negativeAllowed: true },
    maxStepsPerProblem: 3,
    requiredRepresentation: ["ratio_table", "double_number_line", "tape_diagram", "coordinate_grid"],
    proseGuidance: {
      maxFleschKincaid: 7.5,
      maxSentenceWords: 18,
      vocabularyRegister: "middle-grades math vocabulary with brief in-context glosses",
    },
  },
  "7": {
    grade: "7",
    gradeNumber: 7,
    maxOperand: 1000000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 100,
      allowedDenominators: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 16, 20, 25, 50, 100],
      mixedNumbersAllowed: true,
      negativeFractionsAllowed: true,
    },
    decimals: { allowed: true, maxDecimalPlaces: 3, negativeAllowed: true },
    maxStepsPerProblem: 3,
    requiredRepresentation: ["ratio_table", "number_line", "balance_model", "coordinate_grid"],
    proseGuidance: {
      maxFleschKincaid: 8.5,
      maxSentenceWords: 20,
      vocabularyRegister: "grade-7 math vocabulary with explicit proportional and signed-number cues",
    },
  },
  "8": {
    grade: "8",
    gradeNumber: 8,
    maxOperand: 10000000,
    allowedFractions: {
      allowed: true,
      maxNumerator: 100,
      allowedDenominators: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 16, 20, 25, 50, 100],
      mixedNumbersAllowed: true,
      negativeFractionsAllowed: true,
    },
    decimals: { allowed: true, maxDecimalPlaces: 4, negativeAllowed: true },
    maxStepsPerProblem: 4,
    requiredRepresentation: ["coordinate_grid", "function_table", "balance_model", "geometric_diagram"],
    proseGuidance: {
      maxFleschKincaid: 9.5,
      maxSentenceWords: 22,
      vocabularyRegister: "grade-8 algebraic and geometric vocabulary with structured multi-step cues",
    },
  },
};

export const MATH_LOAD_BAND_ORDER: readonly MathLoadGrade[] = ["K", "1", "2", "3", "4", "5", "6", "7", "8"];

/**
 * Resolve any grade label ("K", "5", "g5", "grade-5", "3-5", "6-8") to its
 * K–8 math-load band. For multi-grade spans ("3-5"), picks the upper grade so
 * callers can compare against the delivery ceiling.
 */
export function getMathLoadBand(gradeInput: string | number): MathLoadBand | null {
  if (typeof gradeInput === "number") {
    if (!Number.isInteger(gradeInput) || gradeInput < 0 || gradeInput > 8) return null;
    return MATH_LOAD_BANDS[gradeInput === 0 ? "K" : (String(gradeInput) as MathLoadGrade)];
  }
  const normalized = gradeInput.trim().toUpperCase().replace(/^GRADE[\s_-]*/, "").replace(/^G/, "");
  if (normalized === "K" || normalized === "0") return MATH_LOAD_BANDS.K;
  if (normalized in MATH_LOAD_BANDS) return MATH_LOAD_BANDS[normalized as MathLoadGrade];
  if (normalized === "K-2") return MATH_LOAD_BANDS["2"];
  if (normalized === "3-5") return MATH_LOAD_BANDS["5"];
  if (normalized === "6-8") return MATH_LOAD_BANDS["8"];
  return null;
}

export interface MathLoadCheckInput {
  /** Problem text (extracted from lesson steps or activity prompt). */
  text: string;
  /** Number of computational/reasoning steps required to solve the item. */
  stepCount?: number;
  /** Visual/concrete representations present on the lesson/item. */
  representations?: readonly string[];
}

export interface MathLoadViolation {
  code:
    | "operand_exceeds_band"
    | "fraction_not_allowed"
    | "fraction_denominator_disallowed"
    | "fraction_numerator_exceeds_band"
    | "negative_fraction_disallowed"
    | "decimal_not_allowed"
    | "decimal_places_exceed_band"
    | "negative_decimal_disallowed"
    | "steps_exceed_band"
    | "missing_required_representation";
  detail: string;
}

export interface MathLoadCheckResult {
  passed: boolean;
  band: MathLoadBand;
  violations: MathLoadViolation[];
}

/**
 * Deterministically check a math item/lesson against a K–8 math-load band.
 * Designed for direct use in `learning-svc` grounding gates (A-03).
 */
export function checkMathLoadAgainstBand(
  input: MathLoadCheckInput,
  gradeInput: string | number,
): MathLoadCheckResult {
  const band = getMathLoadBand(gradeInput);
  if (!band) {
    throw new Error(`Unsupported math-load grade "${String(gradeInput)}"; expected K–8`);
  }
  const violations: MathLoadViolation[] = [];
  const text = input.text;

  // 1. Fractions (e.g. 3/4, -2/7)
  const fractionRe = /(^|[^\w.])(-?\d+)\s*\/\s*(\d+)(?=$|[^\w.])/g;
  for (const match of text.matchAll(fractionRe)) {
    const rawNum = Number(match[2]);
    const den = Number(match[3]);
    if (!band.allowedFractions.allowed) {
      violations.push({
        code: "fraction_not_allowed",
        detail: `Fraction ${rawNum}/${den} is not allowed in grade ${band.grade}.`,
      });
      continue;
    }
    if (rawNum < 0 && !band.allowedFractions.negativeFractionsAllowed) {
      violations.push({
        code: "negative_fraction_disallowed",
        detail: `Negative fraction ${rawNum}/${den} is disallowed in grade ${band.grade}.`,
      });
    }
    if (Math.abs(rawNum) > band.allowedFractions.maxNumerator) {
      violations.push({
        code: "fraction_numerator_exceeds_band",
        detail: `Numerator ${Math.abs(rawNum)} exceeds grade ${band.grade} max (${band.allowedFractions.maxNumerator}).`,
      });
    }
    if (!band.allowedFractions.allowedDenominators.includes(den)) {
      violations.push({
        code: "fraction_denominator_disallowed",
        detail: `Denominator ${den} is outside grade ${band.grade} allowed denominators.`,
      });
    }
  }

  // 2. Decimals (e.g. 12.345, -0.5)
  const decimalRe = /(^|[^\w.])(-?\d+)\.(\d+)(?=$|[^\w.])/g;
  for (const match of text.matchAll(decimalRe)) {
    const whole = Number(match[2]);
    const fracPart = match[3] ?? "";
    if (!band.decimals.allowed) {
      violations.push({
        code: "decimal_not_allowed",
        detail: `Decimal ${match[2]}.${fracPart} is not allowed in grade ${band.grade}.`,
      });
      continue;
    }
    if (whole < 0 && !band.decimals.negativeAllowed) {
      violations.push({
        code: "negative_decimal_disallowed",
        detail: `Negative decimal ${match[2]}.${fracPart} is disallowed in grade ${band.grade}.`,
      });
    }
    if (fracPart.length > band.decimals.maxDecimalPlaces) {
      violations.push({
        code: "decimal_places_exceed_band",
        detail: `Decimal ${match[2]}.${fracPart} has ${fracPart.length} places; grade ${band.grade} max is ${band.decimals.maxDecimalPlaces}.`,
      });
    }
  }

  // 3. Whole-number operands (ignoring years like 2026 only when > band.maxOperand? No: check raw integers)
  const stripped = text.replace(fractionRe, " ").replace(decimalRe, " ");
  const intRe = /\b\d+(?:,\d{3})*\b/g;
  for (const match of stripped.matchAll(intRe)) {
    const val = Number(match[0].replace(/,/g, ""));
    if (Number.isFinite(val) && val > band.maxOperand) {
      violations.push({
        code: "operand_exceeds_band",
        detail: `Operand ${val} exceeds grade ${band.grade} maxOperand (${band.maxOperand}).`,
      });
    }
  }

  // 4. Multi-step count
  if (typeof input.stepCount === "number" && input.stepCount > band.maxStepsPerProblem) {
    violations.push({
      code: "steps_exceed_band",
      detail: `Problem requires ${input.stepCount} steps; grade ${band.grade} max is ${band.maxStepsPerProblem}.`,
    });
  }

  // 5. Required representation check (when caller supplies representations)
  if (input.representations !== undefined) {
    const normalizedReps = new Set(input.representations.map((r) => r.trim().toLowerCase()));
    const hasRequired = band.requiredRepresentation.some((req) => normalizedReps.has(req));
    if (!hasRequired) {
      violations.push({
        code: "missing_required_representation",
        detail: `Grade ${band.grade} requires at least one of [${band.requiredRepresentation.join(", ")}].`,
      });
    }
  }

  return {
    passed: violations.length === 0,
    band,
    violations,
  };
}
