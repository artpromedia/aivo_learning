/**
 * EL1 (special-needs DV16): a notice in a language other than English is not
 * issued while its translation is not_required or pending, and the family
 * progress-report document uses headings in the report's language.
 */
import { describe, expect, it } from "vitest";
import { isEnglish, noticeTranslationIssue } from "../notices.js";
import { renderReportDocument, reportHeadings } from "../progress-report-delivery.js";

describe("notice translation gate", () => {
  it("English notices need no translation", () => {
    expect(isEnglish("en")).toBe(true);
    expect(isEnglish("en-US")).toBe(true);
    expect(noticeTranslationIssue("en", "not_required")).toBeNull();
  });

  it.each(["not_required", "pending", null])("a Spanish notice with translation %s is refused", (translation) => {
    expect(noticeTranslationIssue("es", translation)).toBe(`notice-translation-missing:es:${translation ?? "none"}`);
  });

  it.each(["machine_translated", "human_reviewed"])("a Spanish notice with translation %s may be issued", (translation) => {
    expect(noticeTranslationIssue("es", translation)).toBeNull();
  });

  it("a not-feasible translation passes only with the team's recorded reason (DB-15)", () => {
    expect(noticeTranslationIssue("so", "not_feasible", "No qualified Somali translator; oral interpretation arranged.")).toBeNull();
    expect(noticeTranslationIssue("so", "not_feasible", "  ")).toBe("notice-translation-missing:so:not_feasible");
    expect(noticeTranslationIssue("so", "not_feasible")).toBe("notice-translation-missing:so:not_feasible");
  });
});

describe("progress report headings", () => {
  const copy = (language: string) =>
    ({
      id: "r1", learnerId: "l", planId: "p", language, contentHash: "h",
      reportingPeriod: { start: "2026-01-01", end: "2026-03-01", label: "Q1" },
      goals: [{ goalId: "g", statement: "Lee 90 palabras", domain: "x", status: "on_track", progress: "p", narrative: "n", evidenceCount: 2 }],
      services: [{ serviceType: "Habla", prescribedFrequencyCount: 2, prescribedFrequencyPeriod: "semana", prescribedSessionMinutes: 30, deliveredSessions: 7, missedSessions: 1, deliveredMinutes: 210 }],
      delivery: { noticeId: null, state: "issued", method: null, releasedAt: "2026-03-02", deliveredAt: null, viewedAt: null, acknowledgedAt: null, acknowledgedBy: null },
    }) as never;

  it("renders Spanish headings for a Spanish report", () => {
    const html = renderReportDocument(copy("es-US"));
    expect(html).toContain('<html lang="es-US">');
    expect(html).toContain("Informe de progreso: Q1");
    expect(html).toContain("Progreso hacia las metas anuales");
    expect(html).toContain("Servicios durante este período");
    expect(html).not.toContain("Progress toward annual goals");
  });

  it("keeps English headings for English and for languages without reviewed headings", () => {
    expect(renderReportDocument(copy("en"))).toContain("Progress toward annual goals");
    expect(reportHeadings("vi")).toBe(reportHeadings("en"));
  });
});
