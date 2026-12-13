import {
  normalizeMathText,
  verifyLines,
  VERIFIER_IDENTITY,
  type VerificationVerdict,
} from "./verification.js";

export const WORK_ANALYSIS_CONTRACT = "work-analysis/1";

export const WORK_ANALYSIS_CATALOGUE = {
  id: "fractions-3-5",
  gradeBand: "4.NF pilot",
  codes: {
    added_denominators: {
      code: "added_denominators",
      maxCertainty: "certain",
      feedbackKey: "work.fractions.add_numerators_only",
    },
    sign_error: {
      code: "sign_error",
      maxCertainty: "likely",
      feedbackKey: "work.check_sign",
    },
    reciprocal: {
      code: "reciprocal",
      maxCertainty: "likely",
      feedbackKey: "work.check_which_number_on_top",
    },
    place_value: {
      code: "place_value",
      maxCertainty: "likely",
      feedbackKey: "work.check_place_value",
    },
  },
} as const;

type MisconceptionCode = keyof typeof WORK_ANALYSIS_CATALOGUE.codes;
type Certainty = "certain" | "likely";
type Rational = { numerator: bigint; denominator: bigint };

export interface WorkMisconception {
  code: MisconceptionCode;
  certainty: Certainty;
}

export interface WorkMisconceptionSelection {
  sourceExpression: string;
  intendedValue?: string;
  writtenValue?: string;
}

type WorkLineStatus = "follows" | "does_not_follow" | "unchecked";
type WorkLineReason =
  | "outside_grammar"
  | "ambiguous_reading"
  | "invalid_expression"
  | "false_statement"
  | "cannot_check_chain"
  | "not_equivalent_to_previous"
  | "previous_unchecked"
  | "cannot_relate";

export interface WorkAnalysisLine {
  index: number;
  status: WorkLineStatus;
  reason?: WorkLineReason;
  misconception: WorkMisconception | null;
  feedbackKey?: string;
}

export interface WorkAnalysis {
  contract: typeof WORK_ANALYSIS_CONTRACT;
  catalogue: typeof WORK_ANALYSIS_CATALOGUE.id;
  verifier: typeof VERIFIER_IDENTITY;
  firstBreakIndex: number | null;
  lines: WorkAnalysisLine[];
}

function rational(numerator: bigint, denominator: bigint): Rational | null {
  if (denominator === 0n) return null;
  const sign = denominator < 0n ? -1n : 1n;
  let a = numerator < 0n ? -numerator : numerator;
  let b = denominator < 0n ? -denominator : denominator;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  const divisor = a === 0n ? 1n : a;
  return {
    numerator: (numerator * sign) / divisor,
    denominator: (denominator * sign) / divisor,
  };
}

function parseRational(value: string | undefined): Rational | null {
  if (!value) return null;
  const match = value.match(/^(-?\d+)(?:\/(-?\d+))?$/);
  if (!match) return null;
  return rational(BigInt(match[1]), BigInt(match[2] ?? "1"));
}

function sameRational(left: Rational, right: Rational): boolean {
  return (
    left.numerator === right.numerator &&
    left.denominator === right.denominator
  );
}

function addedDenominatorsValue(sourceExpression: string): Rational | null {
  const normalized = normalizeMathText(sourceExpression).normalizedText;
  const match = normalized.match(
    /^(-?\d+)\s*\/\s*(-?\d+)\s*\+\s*(-?\d+)\s*\/\s*(-?\d+)$/,
  );
  if (!match) return null;
  const a = BigInt(match[1]);
  const b = BigInt(match[2]);
  const c = BigInt(match[3]);
  const d = BigInt(match[4]);
  if (b === 0n || d === 0n) return null;
  return rational(a + c, b + d);
}

export function selectWorkMisconception(
  input: WorkMisconceptionSelection,
): WorkMisconception | null {
  const intended = parseRational(input.intendedValue);
  const written = parseRational(input.writtenValue);
  if (!intended || !written) return null;

  const candidates: WorkMisconception[] = [];
  const naiveFractionSum = addedDenominatorsValue(input.sourceExpression);
  if (naiveFractionSum && sameRational(written, naiveFractionSum)) {
    candidates.push({ code: "added_denominators", certainty: "certain" });
  }

  const zero = rational(0n, 1n)!;
  if (
    !sameRational(intended, zero) &&
    sameRational(written, rational(-intended.numerator, intended.denominator)!)
  ) {
    candidates.push({ code: "sign_error", certainty: "likely" });
  }

  const one = rational(1n, 1n)!;
  const negativeOne = rational(-1n, 1n)!;
  if (
    !sameRational(intended, zero) &&
    !sameRational(intended, one) &&
    !sameRational(intended, negativeOne) &&
    sameRational(written, rational(intended.denominator, intended.numerator)!)
  ) {
    candidates.push({ code: "reciprocal", certainty: "likely" });
  }

  if (!sameRational(intended, zero)) {
    const tenTimes = rational(intended.numerator * 10n, intended.denominator)!;
    const oneTenth = rational(intended.numerator, intended.denominator * 10n)!;
    if (sameRational(written, tenTimes) || sameRational(written, oneTenth)) {
      candidates.push({ code: "place_value", certainty: "likely" });
    }
  }

  return candidates.length === 1 ? candidates[0] : null;
}

function isAmbiguous(entry: {
  basedOnAssumedReading?: boolean;
  linkToPrevious?: VerificationVerdict;
  internalChain?: VerificationVerdict[];
}): boolean {
  return Boolean(
    entry.basedOnAssumedReading ||
      entry.linkToPrevious?.basedOnAssumedReading ||
      entry.internalChain?.some((verdict) => verdict.basedOnAssumedReading),
  );
}

function classification(
  entry: ReturnType<typeof verifyLines>["steps"][number],
): { status: WorkLineStatus; reason?: WorkLineReason } {
  if (entry.parse === "unsupported") {
    return { status: "unchecked", reason: "outside_grammar" };
  }
  if (isAmbiguous(entry)) {
    return { status: "unchecked", reason: "ambiguous_reading" };
  }
  if (entry.parse === "invalid") {
    return { status: "does_not_follow", reason: "invalid_expression" };
  }
  const internalChain = entry.internalChain ?? [];
  if (internalChain.some((verdict) => verdict.status === "not-equivalent")) {
    return { status: "does_not_follow", reason: "false_statement" };
  }
  if (internalChain.some((verdict) => verdict.status === "invalid")) {
    return { status: "does_not_follow", reason: "invalid_expression" };
  }
  if (
    internalChain.some(
      (verdict) =>
        verdict.status === "unsupported" ||
        verdict.status === "not-enough-evidence",
    )
  ) {
    return { status: "unchecked", reason: "cannot_check_chain" };
  }
  if (!entry.linkToPrevious) return { status: "follows" };

  switch (entry.linkToPrevious.status) {
    case "equivalent":
      return { status: "follows" };
    case "not-equivalent":
      return {
        status: "does_not_follow",
        reason: "not_equivalent_to_previous",
      };
    case "invalid":
      return { status: "unchecked", reason: "previous_unchecked" };
    case "unsupported":
    case "not-enough-evidence":
      return { status: "unchecked", reason: "cannot_relate" };
  }
}

function misconceptionForLine(
  lineIndex: number,
  reason: WorkLineReason | undefined,
  steps: ReturnType<typeof verifyLines>["steps"],
): WorkMisconception | null {
  const entry = steps[lineIndex];
  if (reason === "not_equivalent_to_previous") {
    const link = entry.linkToPrevious!;
    return selectWorkMisconception({
      sourceExpression: steps[lineIndex - 1]?.text ?? "",
      intendedValue: link.leftValue,
      writtenValue: link.rightValue,
    });
  }
  if (reason === "false_statement") {
    const internalIndex = entry.internalChain!.findIndex(
      (verdict) => verdict.status === "not-equivalent",
    );
    const link = entry.internalChain![internalIndex];
    const leftSegment = entry.text.split("=").map((segment) => segment.trim())[
      internalIndex
    ] ?? "";
    return selectWorkMisconception({
      sourceExpression: leftSegment,
      intendedValue: link.leftValue,
      writtenValue: link.rightValue,
    });
  }
  return null;
}

export function analyseWork(lines: string[]): WorkAnalysis {
  const verification = verifyLines(lines);
  const outputLines = verification.steps.map((entry) => {
    const result = classification(entry);
    const misconception =
      result.status === "does_not_follow"
        ? misconceptionForLine(entry.index, result.reason, verification.steps)
        : null;
    const feedbackKey =
      result.status === "unchecked"
        ? undefined
        : misconception
          ? WORK_ANALYSIS_CATALOGUE.codes[misconception.code].feedbackKey
          : result.status === "does_not_follow"
            ? "work.check_this_step"
            : undefined;

    return {
      index: entry.index,
      status: result.status,
      ...(result.reason ? { reason: result.reason } : {}),
      misconception,
      ...(feedbackKey ? { feedbackKey } : {}),
    };
  });
  const firstBreakIndex =
    outputLines.find((line) => line.status === "does_not_follow")?.index ?? null;
  return {
    contract: WORK_ANALYSIS_CONTRACT,
    catalogue: WORK_ANALYSIS_CATALOGUE.id,
    verifier: VERIFIER_IDENTITY,
    firstBreakIndex,
    lines: outputLines,
  };
}
