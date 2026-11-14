/**
 * The shared learner meta line (ParentHome roster cards, LearnerDetail
 * header) never states an age or a grade nobody knows. A learner whose
 * placement the roster could not read is said to be unavailable, which is a
 * different fact from "the parent has not given an age".
 */
import en from "@messages/en.json";
import { learnerMetaLine } from "@mobile/learnerMeta";
import type { TFn } from "@mobile/i18n";

const copy = en.mobile.components.learnerMeta as unknown as Record<string, unknown>;
const t = ((key: string, vals: Record<string, unknown> = {}) => {
  const template = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], copy);
  if (typeof template !== "string") throw new Error(`missing copy: mobile.components.learnerMeta.${key}`);
  return template.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals[name]));
}) as unknown as TFn;

test("a learner whose placement could not be read is said to be unavailable, not given an age or a grade", () => {
  expect(learnerMetaLine(t, { age: 0, gradeBand: "", streakDays: 0, placementUnavailable: true })).toBe(
    "Age and grade not available right now · 0-day streak",
  );
  // Whatever the placeholders hold, they are not printed.
  expect(learnerMetaLine(t, { age: 7, gradeBand: "3-5", placementUnavailable: true })).toBe("Age and grade not available right now");
});

test("the existing rules are unchanged for every other learner", () => {
  expect(learnerMetaLine(t, { age: 9, gradeBand: "3-5", streakDays: 4 })).toBe("Age 9 · Grades 3–5 · 4-day streak");
  expect(learnerMetaLine(t, { age: 0, gradeBand: "Grade 4" })).toBe("Age not provided · Grade 4");
  expect(learnerMetaLine(t, { age: 0, gradeBand: "" })).toBe("Age not provided");
  expect(learnerMetaLine(t, { age: 8, gradeBand: null, placementUnavailable: false })).toBe("Age 8");
});

test("no line ever reads 'Age 0'", () => {
  for (const learner of [
    { age: 0, gradeBand: "" },
    { age: 0, gradeBand: "", placementUnavailable: true },
    { age: 0, gradeBand: "K" },
    { age: null, gradeBand: null },
  ]) {
    expect(learnerMetaLine(t, learner)).not.toMatch(/Age 0\b/);
  }
});
