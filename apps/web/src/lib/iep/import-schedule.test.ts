import { describe, expect, it } from "vitest";
import { documentedWeeklyMinutes, reviewedDate, suggestedReviewDate } from "./import-schedule";

describe("reviewed IEP import schedules", () => {
  it.each([
    ["Speech-language therapy 60 min/week", 60],
    ["Resource support: 2 sessions per week, 25 minutes per session", 50],
    ["Speech 12.5 minutes per session twice weekly", 25],
    ["OT 30 mins 3x/week", 90],
    ["Reading intervention 45 minutes weekly", 45],
  ])("uses the documented weekly dose in %s", (source, total) => {
    expect(documentedWeeklyMinutes(String(source))).toBe(total);
  });

  it.each([
    "Speech 20–30 minutes/week", "Speech 30 to 45 minutes weekly",
    "PT 30 minutes 1–2 sessions per week", "PT 30 mins once or twice a week",
    "Up to 30 min/week", "Consultation approximately 30 minutes weekly",
    "30 minutes every other week", "30 minutes daily", "30 min monthly",
    "OT 30 minutes twice a week, plus monthly consultation",
    "Speech 30 min/week or as needed", "2 sessions of 30 minutes per week",
    "Speech 2.5 sessions per week, 20 minutes", "PT 30 mins 2 sessions weekly, once a week in summer",
    "30 minutes a week and 15 minutes a week", "0 minutes/week", "10100 min/week",
  ])("requires human review for %s", (source) => {
    expect(documentedWeeklyMinutes(source)).toBeNull();
  });

  it("uses a single, valid, unambiguous review date", () => {
    expect(reviewedDate("2028-02-29")).toBe("2028-02-29");
    expect(reviewedDate("2027-02-29")).toBeNull();
    expect(suggestedReviewDate("Previous review date: 2026-03-05\nNext review date: 2027-03-05")).toBe("2027-03-05");
    expect(suggestedReviewDate("Annual review date: 2027-04-08 or 2027-04-12")).toBe("");
    expect(suggestedReviewDate("Tentative annual review: 2027-04-08")).toBe("");
    expect(suggestedReviewDate("Review date: 2027-04-08\nNext review: 2027-04-12")).toBe("");
  });
});
