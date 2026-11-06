import { describe, expect, it } from "vitest";
import { dobFieldOrder, dobMonthNames, isFarFromSuggestion, readDob, suggestionChoices } from "../dob";

const TODAY = "2026-11-05";

describe("dobFieldOrder", () => {
  it("follows the locale's date order", () => {
    expect(dobFieldOrder("en")).toEqual(["month", "day", "year"]);
    expect(dobFieldOrder("fr")).toEqual(["day", "month", "year"]);
    expect(dobFieldOrder("de")).toEqual(["day", "month", "year"]);
    expect(dobFieldOrder("ja")).toEqual(["year", "month", "day"]);
  });
  it("falls back to month, day, year for an unknown locale", () => {
    expect(dobFieldOrder("not a locale")).toEqual(["month", "day", "year"]);
  });
});

describe("dobMonthNames", () => {
  it("names twelve months in the locale", () => {
    expect(dobMonthNames("en")[0]).toBe("January");
    expect(dobMonthNames("es")[11]).toBe("diciembre");
    expect(dobMonthNames("en")).toHaveLength(12);
  });
});

describe("readDob", () => {
  it("is empty, then incomplete, until every field is filled", () => {
    expect(readDob({ day: "", month: "", year: "" }, TODAY)).toEqual({ kind: "empty" });
    expect(readDob({ day: "4", month: "6", year: "" }, TODAY)).toEqual({ kind: "incomplete" });
    expect(readDob({ day: "4", month: "6", year: "201" }, TODAY)).toEqual({ kind: "incomplete" });
  });
  it("composes the calendar date without a time-zone shift", () => {
    expect(readDob({ day: "4", month: "6", year: "2018" }, TODAY)).toEqual({ kind: "ok", dateOfBirth: "2018-06-04", ageYears: 8 });
  });
  it("rejects a day that does not exist, a future date and out-of-range ages", () => {
    expect(readDob({ day: "31", month: "2", year: "2018" }, TODAY)).toEqual({ kind: "invalid", detail: "not_a_date" });
    expect(readDob({ day: "29", month: "2", year: "2019" }, TODAY)).toEqual({ kind: "invalid", detail: "not_a_date" });
    expect(readDob({ day: "1", month: "1", year: "2027" }, TODAY)).toEqual({ kind: "invalid", detail: "in_future" });
    expect(readDob({ day: "1", month: "1", year: "2025" }, TODAY)).toEqual({ kind: "invalid", detail: "too_young" });
    expect(readDob({ day: "1", month: "1", year: "1990" }, TODAY)).toEqual({ kind: "invalid", detail: "too_old" });
    expect(readDob({ day: "x", month: "1", year: "2018" }, TODAY)).toEqual({ kind: "invalid", detail: "not_a_date" });
  });
  it("accepts a leap-day birthday", () => {
    expect(readDob({ day: "29", month: "2", year: "2020" }, TODAY)).toMatchObject({ kind: "ok", dateOfBirth: "2020-02-29" });
  });
});

describe("suggestion helpers", () => {
  it("lists the suggested grade first and drops non-grade alternatives", () => {
    expect(suggestionChoices({ suggestedGrade: "3", alternatives: ["2"] })).toEqual(["3", "2"]);
    expect(suggestionChoices({ suggestedGrade: "12", alternatives: ["transition"] })).toEqual(["12"]);
  });
  it("flags a choice more than one grade away", () => {
    expect(isFarFromSuggestion("4", "3")).toBe(false);
    expect(isFarFromSuggestion("5", "3")).toBe(true);
    expect(isFarFromSuggestion("PreK", "1")).toBe(true);
    expect(isFarFromSuggestion("", "3")).toBe(false);
  });
});
