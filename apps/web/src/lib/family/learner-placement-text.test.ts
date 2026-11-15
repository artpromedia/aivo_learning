/** A learner's unknown age or grade is said as unknown, never printed as "Age 0" or an empty grade. */
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import { knownAge, knownGradeBand, learnerGradeLabel, learnerGradeText, unknownPlacementText } from "./learner-placement-text";

const copy = en.mobile.components.learnerMeta as unknown as Record<string, unknown>;
/** Resolves `mobile.components.learnerMeta` keys from the English catalog, as the surfaces' translator does. */
const tMeta = (key: string, values: Record<string, string | number> = {}) => {
  const template = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], copy);
  if (typeof template !== "string") throw new Error(`missing copy: mobile.components.learnerMeta.${key}`);
  return template.replace(/\{(\w+)\}/g, (_m, name: string) => String(values[name]));
};

describe("unknownPlacementText", () => {
  it("is null when the age and the grade band are both known: the surface prints its own sentence", () => {
    expect(unknownPlacementText(tMeta, { age: 9, gradeBand: "3-5" })).toBeNull();
    expect(unknownPlacementText(tMeta, { age: 5, gradeBand: "K" })).toBeNull();
  });

  it("says the placement is not available when the roster could not read it, whatever the placeholders hold", () => {
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "", placementUnavailable: true })).toBe("Age and grade not available right now");
    expect(unknownPlacementText(tMeta, { age: 7, gradeBand: "K-2", placementUnavailable: true })).toBe("Age and grade not available right now");
  });

  it("never prints an age of 0, a negative or a non-number", () => {
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "" })).toBe("Age not provided");
    expect(unknownPlacementText(tMeta, { age: -1, gradeBand: "" })).toBe("Age not provided");
    expect(unknownPlacementText(tMeta, { age: Number.NaN, gradeBand: "  " })).toBe("Age not provided");
    expect(unknownPlacementText(tMeta, { age: undefined as unknown as number, gradeBand: undefined as unknown as string })).toBe("Age not provided");
  });

  it("keeps the grade when only the age is unknown, worded once through the grade vocabulary", () => {
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "3-5" })).toBe("Age not provided · Grades 3–5");
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "K-2" })).toBe("Age not provided · Grades K–2");
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "PRE_K" })).toBe("Age not provided · Pre-K");
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "Grade 4" })).toBe("Age not provided · Grade 4");
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "Grade Grade 4" })).toBe("Age not provided · Grade 4");
  });

  it("states the age alone when there is no grade band", () => {
    expect(unknownPlacementText(tMeta, { age: 8, gradeBand: "" })).toBe("Age 8");
    // The no-grade sentinel is not a grade either.
    expect(unknownPlacementText(tMeta, { age: 8, gradeBand: "unspecified" })).toBe("Age 8");
  });

  it("with savedGrade, states the saved grade over the band", () => {
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "3-5", gradeLevel: "Grade 5" }, { savedGrade: true })).toBe(
      "Age not provided · Grade 5",
    );
    expect(unknownPlacementText(tMeta, { age: 0, gradeBand: "3-5", gradeLevel: "Grade 5" })).toBe("Age not provided · Grades 3–5");
  });

  it("never contains 'Age 0' or a dangling grade label", () => {
    for (const learner of [
      { age: 0, gradeBand: "" },
      { age: 0, gradeBand: "", placementUnavailable: true },
      { age: 0, gradeBand: "6-8" },
      { age: 11, gradeBand: "" },
    ]) {
      const text = unknownPlacementText(tMeta, learner)!;
      expect(text).not.toMatch(/Age 0\b/);
      expect(text).not.toMatch(/Grade\s*$/);
    }
  });
});

describe("knownAge / knownGradeBand", () => {
  it("answer null for placeholders and for a learner whose placement is unavailable", () => {
    expect(knownAge({ age: 0, gradeBand: "" })).toBeNull();
    expect(knownGradeBand({ age: 0, gradeBand: "" })).toBeNull();
    expect(knownAge({ age: 9, gradeBand: "3-5", placementUnavailable: true })).toBeNull();
    expect(knownGradeBand({ age: 9, gradeBand: "3-5", placementUnavailable: true })).toBeNull();
    expect(knownAge({ age: 9, gradeBand: "3-5" })).toBe(9);
    expect(knownGradeBand({ age: 9, gradeBand: " 3-5 " })).toBe("3-5");
  });
});

/**
 * Roster grade wording: the stored band reaches the parent roster cards, the
 * learner switcher and the settings list. Every spelling the platform stores
 * is worded through the shared vocabulary (grade-label.ts), never printed as
 * a code such as "3-5" or "PRE_K".
 */
describe("learnerGradeText", () => {
  it.each([
    ["K-2", "Grades K–2"],
    ["3-5", "Grades 3–5"],
    ["6-8", "Grades 6–8"],
    ["9-12", "Grades 9–12"],
    ["g35", "Grades 3–5"],
    ["Grade 4", "Grade 4"],
    ["Grade Grade 4", "Grade 4"],
    ["4", "Grade 4"],
    ["K", "Kindergarten"],
    ["PreK", "Pre-K"],
    ["Pre-K", "Pre-K"],
    ["PK", "Pre-K"],
    ["PRE_K", "Pre-K"],
    ["Pre K", "Pre-K"],
    ["Pre-Kindergarten", "Pre-K"],
    ["preschool", "Pre-K"],
    ["Transition", "Transition"],
  ])("words the stored band %j as %j", (gradeBand, text) => {
    expect(learnerGradeText(tMeta, { age: 9, gradeBand })).toBe(text);
  });

  it("is null for no grade, the sentinel and an unread placement", () => {
    expect(learnerGradeText(tMeta, { age: 9, gradeBand: "" })).toBeNull();
    expect(learnerGradeText(tMeta, { age: 9, gradeBand: "unspecified" })).toBeNull();
    expect(learnerGradeText(tMeta, { age: 9, gradeBand: "3-5", placementUnavailable: true })).toBeNull();
  });

  it("prefers a readable saved grade only when asked, and falls back to the band", () => {
    expect(learnerGradeLabel({ age: 9, gradeBand: "3-5", gradeLevel: "Grade 5" }, { savedGrade: true })).toEqual({
      key: "single",
      params: { grade: "5" },
    });
    expect(learnerGradeLabel({ age: 9, gradeBand: "3-5", gradeLevel: "Grade 5" })).toEqual({
      key: "range",
      params: { from: "3", to: "5" },
    });
    expect(learnerGradeLabel({ age: 9, gradeBand: "3-5", gradeLevel: "unspecified" }, { savedGrade: true })).toEqual({
      key: "range",
      params: { from: "3", to: "5" },
    });
    expect(learnerGradeLabel({ age: 9, gradeBand: "3-5", gradeLevel: "Grade 5", placementUnavailable: true }, { savedGrade: true })).toBeNull();
  });
});
