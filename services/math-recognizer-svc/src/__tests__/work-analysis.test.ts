import { describe, expect, it } from "vitest";
import {
  analyseWork,
  selectWorkMisconception,
  WORK_ANALYSIS_CATALOGUE,
  WORK_ANALYSIS_CONTRACT,
} from "../services/work-analysis.js";

interface WorkAnalysisExample {
  name: string;
  lines: string[];
  statuses: Array<"follows" | "does_not_follow" | "unchecked">;
  firstBreakIndex: number | null;
  checks?: Array<{
    index: number;
    status: "follows" | "does_not_follow" | "unchecked";
    reason?: string;
    code?: string | null;
    certainty?: string;
    feedbackKey?: string;
  }>;
}

const examples: WorkAnalysisExample[] = [
  {
    name: "equivalent fractions follow",
    lines: ["1/4 + 2/4", "3/4"],
    statuses: ["follows", "follows"],
    firstBreakIndex: null,
  },
  {
    name: "added denominators between lines",
    lines: ["1/4 + 2/4", "3/8"],
    statuses: ["follows", "does_not_follow"],
    firstBreakIndex: 1,
    checks: [
      {
        index: 1,
        status: "does_not_follow",
        reason: "not_equivalent_to_previous",
        code: "added_denominators",
        certainty: "certain",
        feedbackKey: "work.fractions.add_numerators_only",
      },
    ],
  },
  {
    name: "false fraction equality",
    lines: ["1/4 + 2/4 = 3/8"],
    statuses: ["does_not_follow"],
    firstBreakIndex: 0,
    checks: [
      {
        index: 0,
        status: "does_not_follow",
        reason: "false_statement",
        code: "added_denominators",
        certainty: "certain",
        feedbackKey: "work.fractions.add_numerators_only",
      },
    ],
  },
  {
    name: "sign error",
    lines: ["3/4 - 1", "1/4"],
    statuses: ["follows", "does_not_follow"],
    firstBreakIndex: 1,
    checks: [
      {
        index: 1,
        status: "does_not_follow",
        code: "sign_error",
        certainty: "likely",
        feedbackKey: "work.check_sign",
      },
    ],
  },
  {
    name: "reciprocal",
    lines: ["2/3 * 3", "1/2"],
    statuses: ["follows", "does_not_follow"],
    firstBreakIndex: 1,
    checks: [
      {
        index: 1,
        status: "does_not_follow",
        code: "reciprocal",
        certainty: "likely",
        feedbackKey: "work.check_which_number_on_top",
      },
    ],
  },
  {
    name: "place value",
    lines: ["0.3 + 0.2", "5"],
    statuses: ["follows", "does_not_follow"],
    firstBreakIndex: 1,
    checks: [
      {
        index: 1,
        status: "does_not_follow",
        code: "place_value",
        certainty: "likely",
        feedbackKey: "work.check_place_value",
      },
    ],
  },
  {
    name: "unclassified break gets general feedback",
    lines: ["1/4 + 2/4", "7/9"],
    statuses: ["follows", "does_not_follow"],
    firstBreakIndex: 1,
    checks: [
      {
        index: 1,
        status: "does_not_follow",
        code: null,
        feedbackKey: "work.check_this_step",
      },
    ],
  },
  {
    name: "mixed number stays outside grammar",
    lines: ["1 2/3 + 1/3", "2"],
    statuses: ["unchecked", "unchecked"],
    firstBreakIndex: null,
    checks: [
      { index: 0, status: "unchecked", reason: "outside_grammar" },
      { index: 1, status: "unchecked" },
    ],
  },
  {
    name: "function stays unchecked",
    lines: ["sqrt(4)"],
    statuses: ["unchecked"],
    firstBreakIndex: null,
    checks: [
      { index: 0, status: "unchecked", reason: "outside_grammar" },
    ],
  },
  {
    name: "assumed multiplication stays unchecked",
    lines: ["8 x 4", "32"],
    statuses: ["unchecked", "unchecked"],
    firstBreakIndex: null,
    checks: [
      { index: 0, status: "unchecked", reason: "ambiguous_reading" },
      { index: 1, status: "unchecked", reason: "ambiguous_reading" },
    ],
  },
];

describe("analyseWork", () => {
  it.each(examples)("$name", (example) => {
    const result = analyseWork(example.lines);
    expect(result.contract).toBe(WORK_ANALYSIS_CONTRACT);
    expect(result.catalogue).toBe(WORK_ANALYSIS_CATALOGUE.id);
    expect(result.lines.map((line) => line.status)).toEqual(example.statuses);
    expect(result.firstBreakIndex).toBe(example.firstBreakIndex);
    for (const check of example.checks ?? []) {
      const line = result.lines[check.index];
      expect(line.status).toBe(check.status);
      if (check.reason !== undefined) expect(line.reason).toBe(check.reason);
      if (check.code !== undefined) {
        expect(line.misconception?.code ?? null).toBe(check.code);
      }
      if (check.certainty !== undefined) {
        expect(line.misconception?.certainty).toBe(check.certainty);
      }
      if (check.feedbackKey !== undefined) {
        expect(line.feedbackKey).toBe(check.feedbackKey);
      }
    }
  });

  it("does not expose numeric values from the input", () => {
    const lines = [
      "987654321/12345 + 864209753/12345",
      "1851860074/12345",
    ];
    const output = JSON.stringify(analyseWork(lines));
    for (const value of ["987654321", "12345", "864209753", "1851860074"]) {
      expect(output).not.toContain(value);
    }
  });

  it("does not select between two matching misconception rules", () => {
    expect(
      selectWorkMisconception({
        sourceExpression: "1/2 + 2/3",
        intendedValue: "-3/5",
        writtenValue: "3/5",
      }),
    ).toBeNull();
  });
});
