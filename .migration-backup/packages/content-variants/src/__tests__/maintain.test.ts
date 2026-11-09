import { describe, expect, it } from "vitest";
import { extractLessonUnit, type LessonTemplateSource } from "../server/extract.js";
import { markStale, reviewWrites } from "../server/maintain.js";
import { CONTENT_VARIANTS_SCHEMA, type VariantFile } from "../types.js";
import { NOVA_LESSON, OPTIONS, machineDraft, reviewedVariant } from "./fixtures.js";

const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const units = new Map([[nova.unitId, nova]]);

function file(fields: VariantFile["units"][string]["fields"], locale = "es"): VariantFile {
  return { schema: CONTENT_VARIANTS_SCHEMA, locale, domain: "lessons", shard: "nova", units: { [nova.unitId]: { fields } } };
}

describe("markStale", () => {
  it("lowers only variants whose English changed, and changes nothing but the status", () => {
    const current = machineDraft("Comparar fracciones", NOVA_LESSON.lesson.title);
    const oldReviewed = reviewedVariant("Por qué", "An older why");
    const input = file({ "lesson.title": current, "lesson.why": oldReviewed });
    const snapshot = JSON.stringify(input);
    const { file: out, changes } = markStale(input, units);
    expect(changes).toEqual([{ unitId: nova.unitId, path: "lesson.why", from: "reviewed" }]);
    expect(out.units[nova.unitId].fields["lesson.title"]).toBe(current);
    expect(out.units[nova.unitId].fields["lesson.why"]).toEqual({ ...oldReviewed, status: "stale" });
    // The reviewer is kept as history and never set or cleared here.
    expect(out.units[nova.unitId].fields["lesson.why"].reviewer).toBe(oldReviewed.reviewer);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("never raises a status and leaves orphans for the validator", () => {
    const stale = { ...machineDraft("x", "older"), status: "stale" as const };
    const orphan = machineDraft("x", "y");
    const { changes, file: out } = markStale(file({ "lesson.title": stale, "lesson.removed": orphan }), units);
    expect(changes).toEqual([]);
    expect(out.units[nova.unitId].fields["lesson.title"].status).toBe("stale");
    expect(out.units[nova.unitId].fields["lesson.removed"]).toBe(orphan);
  });
});

describe("reviewWrites", () => {
  const draft = machineDraft("Comparar fracciones", NOVA_LESSON.lesson.title);

  it("is empty for a pipeline run that only adds and replaces machine drafts or marks stale", () => {
    const staleReviewed = reviewedVariant("Por qué", "An older why", { status: "stale" });
    const before = [file({ "lesson.title": draft, "lesson.why": staleReviewed, "lesson.byEnd": reviewedVariant("a", "b") })];
    const after = [
      file({
        "lesson.title": { ...draft, status: "stale" },
        // A stale reviewed text re-drafted: its reviewer is cleared, never set.
        "lesson.why": machineDraft("Comparar ayuda", NOVA_LESSON.lesson.why),
        "lesson.byEnd": { ...reviewedVariant("a", "b"), status: "stale" },
        "lesson.nextUp": machineDraft("Fracciones en la recta", NOVA_LESSON.lesson.nextUp),
      }),
    ];
    expect(reviewWrites(before, after)).toEqual([]);
  });

  it("catches a variant that became reviewed, or whose reviewer changed", () => {
    const before = [file({ "lesson.title": draft, "lesson.why": reviewedVariant("a", "b") })];
    const after = [
      file({
        "lesson.title": reviewedVariant("Comparar fracciones", NOVA_LESSON.lesson.title),
        "lesson.why": reviewedVariant("a", "b", { reviewer: "someone-else@example.test" }),
        "lesson.byEnd": reviewedVariant("c", "d"),
      }),
    ];
    expect(reviewWrites(before, after).map((w) => [w.path, w.detail])).toEqual([
      ["lesson.title", "status became reviewed (was machine_draft)"],
      ["lesson.why", "reviewer or reviewedAt set"],
      ["lesson.byEnd", "status became reviewed (was absent)"],
    ]);
  });
});
