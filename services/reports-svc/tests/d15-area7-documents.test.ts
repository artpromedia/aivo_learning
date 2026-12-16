import { describe, expect, it } from "vitest";
import {
  buildProgressReportFilename,
  renderReportHtml,
  REPORT_DOCUMENT_BRAND_NAME,
} from "../src/runners/pdf.js";

describe("D15 Area 7 (Documents): progress report HTML/PDF layout, D1 tokens, and Arabic/Hindi glyphs (MT-15, FA-6)", () => {
  it("uses D1 ink (#28233F), Inter, 'Aivo Learning' (never 'AIVO'), and accessible logo alt", () => {
    const html = renderReportHtml(
      "Progress Report",
      [{ key: "subject", label: "Subject" }, { key: "status", label: "Observation" }],
      [{ subject: "Math", status: "Did it alone" }],
      { logoUrl: "https://assets.aivolearning.com/email/aivo-logo-purple.png" },
    );
    expect(REPORT_DOCUMENT_BRAND_NAME).toBe("Aivo Learning");
    expect(html).toContain('<html lang="en" dir="ltr">');
    expect(html).toContain("#28233F");
    expect(html).toContain("'Inter'");
    expect(html).toContain("Aivo Learning");
    expect(html).toContain('alt="Aivo Learning"');
    expect(html).not.toContain("AIVO");
  });

  it("FA-6: renders real Arabic (RTL) and Hindi (Devanagari) glyphs without \\uXXXX escapes", () => {
    const ar = renderReportHtml(
      "تقرير التقدم",
      [{ key: "subject", label: "المادة" }, { key: "note", label: "الملاحظة" }],
      [{ subject: "الرياضيات", note: "أنجز النشاط بمفرده" }],
      { locale: "ar" },
    );
    expect(ar).toContain('<html lang="ar" dir="rtl">');
    expect(ar).toContain("Noto Sans Arabic");
    expect(ar).toContain("تقرير التقدم");
    expect(ar).toContain("أنجز النشاط بمفرده");
    expect(ar).not.toMatch(/\\u[0-9a-fA-F]{4}/);

    const hi = renderReportHtml(
      "प्रगति रिपोर्ट",
      [{ key: "subject", label: "विषय" }, { key: "note", label: "अवलोकन" }],
      [{ subject: "गणित", note: "अकेले पूरा किया" }],
      { locale: "hi" },
    );
    expect(hi).toContain('<html lang="hi" dir="ltr">');
    expect(hi).toContain("Noto Sans Devanagari");
    expect(hi).toContain("प्रगति रिपोर्ट");
    expect(hi).toContain("अकेले पूरा किया");
    expect(hi).not.toMatch(/\\u[0-9a-fA-F]{4}/);
  });

  it("IA-28: progress report filename is date-only and free of learner names", () => {
    expect(buildProgressReportFilename(new Date("2026-12-16T12:00:00Z"))).toBe("progress-2026-12-16.pdf");
  });
});
