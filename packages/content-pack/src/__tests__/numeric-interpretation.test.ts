import { describe, expect, it } from "vitest";
import { interpretNumeric } from "../numeric-interpretation.js";

describe("N1 whole-response numeric interpretation (T01/T02)", () => {
  it("never truncates a numeric prefix or fraction into a count", () => {
    for (const raw of ["3cats", "3.9", "", " ", "3/1", "NaN", "Infinity"])
      expect(interpretNumeric(raw, "count").status, raw).not.toBe("valid");
    expect(interpretNumeric("٣", "count")).toMatchObject({
      status: "valid",
      value: 3,
      raw: "٣",
    });
    expect(interpretNumeric("−0", "count")).toMatchObject({
      status: "valid",
      value: 0,
    });
  });
  it("binds separators to the item grammar, never a guessed locale", () => {
    expect(interpretNumeric("1,234", "range").status).toBe("ambiguous");
    expect(
      interpretNumeric("3,5", "range", { version: "numeric/v1", decimal: "," })
        .value,
    ).toBe(3.5);
    expect(
      interpretNumeric("٣٫٥", "range", { version: "numeric/v1", decimal: "٫" })
        .value,
    ).toBe(3.5);
    expect(
      interpretNumeric("1,234", "range", {
        version: "numeric/v1",
        decimal: ".",
        grouping: ",",
      }).value,
    ).toBe(1234);
    expect(
      interpretNumeric("12,34", "range", {
        version: "numeric/v1",
        decimal: ".",
        grouping: ",",
      }).status,
    ).toBe("invalid");
    expect(
      interpretNumeric("1 234,5", "range", {
        version: "numeric/v1",
        decimal: ",",
        grouping: "space",
      }).value,
    ).toBe(1234.5);
  });
  it("enables fractions, exponents and unit conversions only explicitly", () => {
    expect(
      interpretNumeric("1/2", "range", {
        version: "numeric/v1",
        decimal: ".",
        fraction: true,
      }).value,
    ).toBe(0.5);
    expect(
      interpretNumeric("1/0", "range", {
        version: "numeric/v1",
        decimal: ".",
        fraction: true,
      }).status,
    ).toBe("invalid");
    expect(
      interpretNumeric("1e999", "range", {
        version: "numeric/v1",
        decimal: ".",
        exponent: true,
      }).status,
    ).toBe("unsupported");
    expect(
      interpretNumeric("1e-999", "range", {
        version: "numeric/v1",
        decimal: ".",
        exponent: true,
      }).status,
    ).toBe("unsupported");
    expect(interpretNumeric("9007199254740993", "count").status).toBe(
      "unsupported",
    );
    expect(
      interpretNumeric("50%", "range", {
        version: "numeric/v1",
        decimal: ".",
        percent: true,
      }).value,
    ).toBe(0.5);
    expect(
      interpretNumeric("50 cm", "range", {
        version: "numeric/v1",
        decimal: ".",
        canonicalUnit: "m",
        units: [{ label: "cm", multiplier: 0.01 }],
      }),
    ).toMatchObject({ value: 0.5, unit: "m" });
  });
});

it("does not silently round a response beyond the declared decimal precision", () => {
  expect(interpretNumeric("1.00000000000000000001", "range").status).toBe(
    "unsupported",
  );
});
