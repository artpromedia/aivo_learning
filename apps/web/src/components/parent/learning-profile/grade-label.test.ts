/**
 * grade-label (C4): the learning-profile grade values resolve into the shared
 * learner-meta grade vocabulary; the "unspecified" sentinel is absence.
 */
import { describe, expect, it } from "vitest";
import enMessages from "../../../../messages/en.json";
import { gradeLabelText, profileGradeLabel, profileGradeText } from "./grade-label";

const grade = (enMessages as unknown as { mobile: { components: { learnerMeta: { grade: Record<string, string> } } } }).mobile
  .components.learnerMeta.grade;
const tMeta = (key: string, values?: Record<string, string | number>) => {
  const leaf = key.replace(/^grade\./, "");
  const raw = grade[leaf];
  if (typeof raw !== "string" || !key.startsWith("grade.")) throw new Error(`Missing i18n key: ${key}`);
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(values?.[name] ?? `{${name}}`));
};

describe("profileGradeLabel", () => {
  it.each([null, undefined, "", "   ", "unspecified", "UNSPECIFIED", " unknown ", "Grade unspecified"])(
    "treats %j as no grade on file",
    (raw) => {
      expect(profileGradeLabel(raw)).toBeNull();
    },
  );

  it.each([
    ["3-5", { key: "range", params: { from: "3", to: "5" } }],
    ["3–5", { key: "range", params: { from: "3", to: "5" } }],
    ["Grades 9-12", { key: "range", params: { from: "9", to: "12" } }],
    ["g35", { key: "range", params: { from: "3", to: "5" } }],
    ["4", { key: "single", params: { grade: "4" } }],
    [4, { key: "single", params: { grade: "4" } }],
    ["Grade Grade 4", { key: "single", params: { grade: "4" } }],
    ["5th", { key: "single", params: { grade: "5" } }],
    ["K", { key: "kindergarten" }],
    ["k2", { key: "kToTwo" }],
    ["PreK", { key: "preK" }],
    ["pk", { key: "preK" }],
    ["PRE_K", { key: "preK" }],
    ["Pre K", { key: "preK" }],
    ["Pre-Kindergarten", { key: "preK" }],
    ["preschool", { key: "preK" }],
    ["tk", { key: "single", params: { grade: "TK" } }],
    ["Transition", { key: "asIs", text: "Transition" }],
  ] as const)("%j resolves to %j", (raw, label) => {
    expect(profileGradeLabel(raw)).toEqual(label);
  });
});

describe("profileGradeText", () => {
  it("words a band, a single grade and the sentinel", () => {
    expect(profileGradeText(tMeta, "3-5", "Not set")).toBe("Grades 3–5");
    expect(profileGradeText(tMeta, "Grade 7", "Not set")).toBe("Grade 7");
    expect(profileGradeText(tMeta, "unspecified", "Not set")).toBe("Not set");
    expect(gradeLabelText(tMeta, { key: "preK" })).toBe("Pre-K");
    expect(profileGradeText(tMeta, "PRE_K", "Not set")).toBe("Pre-K");
  });
});
