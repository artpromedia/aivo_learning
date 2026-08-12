/**
 * All-Tutors Agentic Program — run_engineering_calc executor tests.
 *
 * The calculator must do REAL unit algebra over [m, kg, s] (kg times
 * m/s^2 renders as N), refuse + / - across non-identical dimensions
 * naming both units, refuse division by zero, cap tokens and exponents,
 * and stamp every success with the "not a physical test" note. It is
 * deterministic and reads nothing from ctx.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  runEngineeringCalc,
  RUN_ENGINEERING_CALC_SCHEMA,
} from "../src/agent/domain/engineering-calc.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const OBSERVATION: LessonObservation = {
  beatIndex: 4,
  totalBeats: 8,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
  prompt: "A 2 kg cart accelerates at 3 m/s^2. What net force acts on it?",
  learnerResponse: "6 newtons?",
  isCorrect: false,
  skillId: "sci.k12.phys.force.1",
};

const CTX: DomainToolContext = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  observation: OBSERVATION,
};

const NOTE = "bounded symbolic calculation — not a physical test or simulation";

interface CalcResult {
  error?: string;
  value?: number;
  unit?: string | null;
  dimension?: string | null;
  assumptions?: string[];
  note?: string;
}

const calc = (args: Record<string, unknown>): CalcResult =>
  runEngineeringCalc(args, CTX) as CalcResult;

describe("run_engineering_calc schema", () => {
  it("advertises a strict object schema with its bounds in the description", () => {
    assert.equal((RUN_ENGINEERING_CALC_SCHEMA.parameters as { type: string }).type, "object");
    assert.equal(RUN_ENGINEERING_CALC_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(RUN_ENGINEERING_CALC_SCHEMA.parameters.required, ["expression"]);
    assert.match(RUN_ENGINEERING_CALC_SCHEMA.description, /400/);
    assert.match(RUN_ENGINEERING_CALC_SCHEMA.description, /100 tokens/);
    assert.match(RUN_ENGINEERING_CALC_SCHEMA.description, /\[-4, 4\]/);
    assert.match(RUN_ENGINEERING_CALC_SCHEMA.description, /never a physical test/i);
    const props = RUN_ENGINEERING_CALC_SCHEMA.parameters.properties as Record<
      string,
      Record<string, unknown>
    >;
    const unitEnum = (
      (props.variables.items as Record<string, unknown>).properties as Record<
        string,
        { enum?: string[] }
      >
    ).unit.enum;
    assert.ok(unitEnum?.includes("N") && unitEnum.includes("m/s^2") && unitEnum.includes("cm"));
  });
});

describe("run_engineering_calc unit algebra", () => {
  it("computes F = m*a from kg and m/s^2 and renders the force as N", () => {
    const result = calc({
      expression: "m * a",
      variables: [
        { name: "m", value: 2, unit: "kg" },
        { name: "a", value: 3, unit: "m/s^2" },
      ],
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 6);
    assert.equal(result.unit, "N");
    assert.equal(result.dimension, "kg*m/s^2");
    assert.equal(result.note, NOTE);
    assert.deepEqual(result.assumptions, []);
  });

  it("scales cm to base SI at binding time (500 cm over 2 s is 2.5 m/s)", () => {
    const result = calc({
      expression: "d / t",
      variables: [
        { name: "d", value: 500, unit: "cm" },
        { name: "t", value: 2, unit: "s" },
      ],
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 2.5);
    assert.equal(result.unit, "m/s");
    assert.equal(result.dimension, "m/s");
  });

  it("renders derived dimensions canonically when they match exactly (J, W, Pa)", () => {
    const cases: Array<{
      expression: string;
      variables: Record<string, unknown>[];
      value: number;
      unit: string;
      dimension: string;
    }> = [
      {
        expression: "F * d",
        variables: [
          { name: "F", value: 10, unit: "N" },
          { name: "d", value: 2, unit: "m" },
        ],
        value: 20,
        unit: "J",
        dimension: "kg*m^2/s^2",
      },
      {
        expression: "E / t",
        variables: [
          { name: "E", value: 20, unit: "J" },
          { name: "t", value: 4, unit: "s" },
        ],
        value: 5,
        unit: "W",
        dimension: "kg*m^2/s^3",
      },
      {
        expression: "F / L^2",
        variables: [
          { name: "F", value: 12, unit: "N" },
          { name: "L", value: 2, unit: "m" },
        ],
        value: 3,
        unit: "Pa",
        dimension: "kg/(m*s^2)",
      },
    ];
    for (const c of cases) {
      const result = calc({ expression: c.expression, variables: c.variables });
      assert.equal(result.error, undefined, `${c.expression}: ${result.error}`);
      assert.equal(result.value, c.value);
      assert.equal(result.unit, c.unit);
      assert.equal(result.dimension, c.dimension);
    }
  });

  it("falls back to base rendering when no derived symbol matches (momentum)", () => {
    const result = calc({
      expression: "mass * v",
      variables: [
        { name: "mass", value: 2, unit: "kg" },
        { name: "v", value: 3, unit: "m/s" },
      ],
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 6);
    assert.equal(result.unit, "kg*m/s");
    assert.equal(result.dimension, "kg*m/s");
  });

  it("allows + across identical dimensions even when bound in scaled units", () => {
    const result = calc({
      expression: "a + b",
      variables: [
        { name: "a", value: 1, unit: "m" },
        { name: "b", value: 100, unit: "cm" },
      ],
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 2);
    assert.equal(result.unit, "m");
  });

  it("tracks negative exponents into an inverse unit (x^-2 on metres)", () => {
    const result = calc({
      expression: "x^-2",
      variables: [{ name: "x", value: 2, unit: "m" }],
    });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 0.25);
    assert.equal(result.unit, "1/m^2");
    assert.equal(result.dimension, "1/m^2");
  });
});

describe("run_engineering_calc plain arithmetic", () => {
  it("evaluates dimensionless arithmetic with null unit and dimension", () => {
    const result = calc({ expression: "2 + 3 * 4" });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 14);
    assert.equal(result.unit, null);
    assert.equal(result.dimension, null);
    assert.equal(result.note, NOTE);
  });

  it("rounds the value to 6 significant digits", () => {
    const result = calc({ expression: "10 / 3" });
    assert.equal(result.error, undefined);
    assert.equal(result.value, 3.33333);
  });

  it("honours precedence, parentheses, and unary minus", () => {
    assert.equal(calc({ expression: "-(2 + 3) * 2" }).value, -10);
    assert.equal(calc({ expression: "2 * -3" }).value, -6);
    assert.equal(calc({ expression: "(-3)^2" }).value, 9);
    assert.equal(calc({ expression: "2^3" }).value, 8);
  });

  it("is deterministic: identical calls give identical results", () => {
    const args = {
      expression: "m * a / 7",
      variables: [
        { name: "m", value: 2.31, unit: "kg" },
        { name: "a", value: 9.81, unit: "m/s^2" },
      ],
      assumptions: ["g taken as 9.81 m/s^2"],
    };
    assert.deepEqual(calc(args), calc(args));
  });
});

describe("run_engineering_calc honesty invariants", () => {
  it("stamps every success with the not-a-simulation note", () => {
    for (const expression of ["1 + 1", "2^2", "0 - 4"]) {
      assert.equal(calc({ expression }).note, NOTE);
    }
  });

  it("echoes assumptions back, clipped to 200 chars each", () => {
    const long = "x".repeat(250);
    const result = calc({
      expression: "1 + 1",
      assumptions: ["ignoring air resistance", long],
    });
    assert.equal(result.error, undefined);
    assert.deepEqual(result.assumptions, ["ignoring air resistance", "x".repeat(200)]);
  });

  it("refuses a unit mismatch on + naming both units, with no fabricated value", () => {
    const result = calc({
      expression: "x + t",
      variables: [
        { name: "x", value: 2, unit: "kg" },
        { name: "t", value: 3, unit: "s" },
      ],
    });
    assert.match(result.error ?? "", /unit mismatch/);
    assert.match(result.error ?? "", /"kg"/);
    assert.match(result.error ?? "", /"s"/);
    assert.equal(result.value, undefined);
    assert.equal(result.note, undefined);
  });

  it("refuses a unit mismatch on - between a quantity and a bare number", () => {
    const result = calc({
      expression: "x - 1",
      variables: [{ name: "x", value: 2, unit: "m" }],
    });
    assert.match(result.error ?? "", /unit mismatch/);
    assert.match(result.error ?? "", /"m"/);
    assert.match(result.error ?? "", /dimensionless/);
  });

  it("refuses division by zero, literal or via a variable", () => {
    assert.match(calc({ expression: "1 / 0" }).error ?? "", /division by zero/);
    const result = calc({
      expression: "x / t",
      variables: [
        { name: "x", value: 5, unit: "m" },
        { name: "t", value: 0, unit: "s" },
      ],
    });
    assert.match(result.error ?? "", /division by zero/);
    assert.match(calc({ expression: "0^-1" }).error ?? "", /division by zero/);
  });

  it("refuses an unknown variable instead of guessing a value", () => {
    const result = calc({ expression: "q * 2" });
    assert.match(result.error ?? "", /unknown variable "q"/);
  });

  it("refuses an unknown unit and names the supported table", () => {
    const result = calc({
      expression: "x",
      variables: [{ name: "x", value: 1, unit: "furlong" }],
    });
    assert.match(result.error ?? "", /unknown unit "furlong"/);
    assert.match(result.error ?? "", /kg/);
    assert.match(result.error ?? "", /m\/s\^2/);
  });
});

describe("run_engineering_calc bounds", () => {
  it("refuses an expression over 400 chars", () => {
    const result = calc({ expression: "1+".repeat(201) });
    assert.match(result.error ?? "", /expression too long/);
    assert.match(result.error ?? "", /400/);
  });

  it("refuses an expression over 100 tokens even under the char cap", () => {
    const expression = `1${"+1".repeat(50)}`; // 101 tokens, 101 chars
    const result = calc({ expression });
    assert.match(result.error ?? "", /expression too long: 101 tokens \(max 100\)/);
  });

  it("refuses ^ exponents outside integer literals in [-4, 4]", () => {
    for (const expression of ["2^5", "2^-5", "2^2.5", "2^3^2", "2^(1+1)"]) {
      const result = calc({ expression });
      assert.match(
        result.error ?? "",
        /exponent of \^ must be an integer literal between -4 and 4/,
        expression,
      );
    }
    const nonLiteral = calc({
      expression: "2^n",
      variables: [{ name: "n", value: 2 }],
    });
    assert.match(nonLiteral.error ?? "", /integer literal/);
  });

  it("accepts the exponent boundary values -4 and 4", () => {
    assert.equal(calc({ expression: "2^4" }).value, 16);
    assert.equal(calc({ expression: "2^-4" }).value, 0.0625);
    assert.equal(calc({ expression: "2^(-4)" }).value, 0.0625);
  });

  it("refuses more than 12 variables and more than 6 assumptions", () => {
    const variables = Array.from({ length: 13 }, (_, i) => ({
      name: String.fromCharCode(97 + i),
      value: 1,
    }));
    assert.match(calc({ expression: "a", variables }).error ?? "", /too many variables: 13/);
    const assumptions = Array.from({ length: 7 }, (_, i) => `assumption ${i}`);
    assert.match(calc({ expression: "1", assumptions }).error ?? "", /too many assumptions: 7/);
  });

  it("refuses a non-finite result instead of returning it", () => {
    const result = calc({
      expression: "x * x * x * x",
      variables: [{ name: "x", value: 1e100 }],
    });
    assert.match(result.error ?? "", /non-finite/);
    assert.equal(result.value, undefined);
  });
});

describe("run_engineering_calc input validation", () => {
  it("refuses missing, empty, or non-string expressions", () => {
    for (const expression of [undefined, "", "   ", 42, ["1+1"]]) {
      const result = calc({ expression });
      assert.match(result.error ?? "", /expression is required/);
    }
  });

  it("refuses function calls by name", () => {
    const result = calc({
      expression: "sin(x)",
      variables: [{ name: "x", value: 1 }],
    });
    assert.match(result.error ?? "", /function calls are not supported/);
    assert.match(result.error ?? "", /sin/);
  });

  it("refuses implicit multiplication instead of guessing", () => {
    assert.match(calc({ expression: "2 x" }).error ?? "", /missing operator/);
    assert.match(calc({ expression: "(2)(3)" }).error ?? "", /missing operator/);
  });

  it("refuses strings and any character outside the calculator alphabet", () => {
    for (const expression of ['2 + "a"', "a = b", "x!", "2 % 3"]) {
      assert.match(calc({ expression }).error ?? "", /unsupported character/, expression);
    }
  });

  it("refuses malformed variable bindings honestly", () => {
    const bad: Array<{ variables: unknown; want: RegExp }> = [
      { variables: "kg", want: /variables must be an array/ },
      { variables: [null], want: /must be an object/ },
      { variables: [{ name: "x1", value: 1 }], want: /invalid variable name "x1"/ },
      { variables: [{ name: "x".repeat(17), value: 1 }], want: /invalid variable name/ },
      { variables: [{ name: "x", value: "3" }], want: /finite numeric value/ },
      { variables: [{ name: "x", value: Number.NaN }], want: /finite numeric value/ },
      {
        variables: [
          { name: "x", value: 1 },
          { name: "x", value: 2 },
        ],
        want: /duplicate variable "x"/,
      },
    ];
    for (const c of bad) {
      assert.match(calc({ expression: "x", variables: c.variables }).error ?? "", c.want);
    }
  });

  it("refuses malformed assumptions honestly", () => {
    assert.match(
      calc({ expression: "1", assumptions: "steady state" }).error ?? "",
      /assumptions must be an array of strings/,
    );
    assert.match(
      calc({ expression: "1", assumptions: [42] }).error ?? "",
      /assumptions must be an array of strings/,
    );
  });

  it("never throws on hostile arguments — every failure is { error }", () => {
    const hostile: Record<string, unknown>[] = [
      {},
      { expression: "(((" },
      { expression: ")" },
      { expression: "* 2" },
      { expression: "2 +" },
      { expression: "2 2" },
      { expression: "()" },
      { expression: " " },
      { expression: "1", variables: [{}] },
      { expression: "1", assumptions: {} },
    ];
    for (const args of hostile) {
      assert.doesNotThrow(() => {
        const result = calc(args);
        assert.ok(
          typeof result.error === "string" && result.error.length > 0,
          `expected an error for ${JSON.stringify(args)}`,
        );
        assert.equal(result.value, undefined);
      });
    }
  });
});
