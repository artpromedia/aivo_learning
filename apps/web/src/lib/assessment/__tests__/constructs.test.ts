import { describe, expect, it } from "vitest";
import {
  isQuestionVisible,
  roleInstrument,
  validateRoleSubmission,
  type RoleAssessmentAnswers,
} from "../constructs";
import { buildPdfBytes, parseFilenameFromDisposition } from "../../download";

describe("Role instrument conditional branching & age-band gating (F2 / AA-08)", () => {
  it("hides AAC, switch, and partner follow-up questions until trigger options are selected", () => {
    const sections = roleInstrument("parent", "Maya");
    const commSection = sections.find((s) => s.questions.some((q) => q.id === "COM-AAC-01"));
    expect(commSection).toBeDefined();

    const aacQ = commSection!.questions.find((q) => q.id === "COM-AAC-01")!;
    const swQ = commSection!.questions.find((q) => q.id === "ACC-SW-01")!;
    const partnerQ = commSection!.questions.find((q) => q.id === "ACC-PARTNER-01")!;

    const emptyAnswers: RoleAssessmentAnswers = {};
    expect(isQuestionVisible(aacQ, emptyAnswers)).toBe(false);
    expect(isQuestionVisible(swQ, emptyAnswers)).toBe(false);
    expect(isQuestionVisible(partnerQ, emptyAnswers)).toBe(false);

    const triggeredAnswers: RoleAssessmentAnswers = {
      "communication.COM-01": { v: ["AAC device or app"] },
      "communication.ACC-01": { v: ["Switch access", "With a partner's help"] },
    };
    expect(isQuestionVisible(aacQ, triggeredAnswers)).toBe(true);
    expect(isQuestionVisible(swQ, triggeredAnswers)).toBe(true);
    expect(isQuestionVisible(partnerQ, triggeredAnswers)).toBe(true);
  });

  it("gates transition planning questions (TRAN-01) to middle/high age bands", () => {
    const elemSections = roleInstrument("teacher", "Leo", { ageBand: "elementary" });
    const highSections = roleInstrument("teacher", "Leo", { ageBand: "high" });
    const findTran = (secs: ReturnType<typeof roleInstrument>) =>
      secs.flatMap((s) => s.questions).find((q) => q.id === "TRAN-01");

    expect(findTran(elemSections)).toBeUndefined();
    const highTran = findTran(highSections);
    expect(highTran).toBeDefined();
    expect(isQuestionVisible(highTran!, {}, "high")).toBe(true);
    expect(isQuestionVisible(highTran!, {}, "elementary")).toBe(false);
  });

  it("does not require hidden conditional follow-up questions in validateRoleSubmission", () => {
    const answers: RoleAssessmentAnswers = {};
    const sections = roleInstrument("therapist", "Sam", { ageBand: "elementary" });
    for (const s of sections) {
      for (const q of s.questions) {
        if (q.id === "SVC-01") {
          answers[`${s.key}.${q.id}`] = { v: "Speech-language" };
        } else if (isQuestionVisible(q, answers, "elementary") && !q.optional) {
          answers[`${s.key}.${q.id}`] = { k: "not_observed" };
        }
      }
    }
    const validation = validateRoleSubmission("therapist", answers, "Sam", { ageBand: "elementary" });
    expect(validation.complete).toBe(true);
    expect(validation.missing).toHaveLength(0);

    const svcSection = sections.find((s) => s.key === "service")!;
    const slpQ = svcSection.questions.find((q) => q.id === "SVC-SLP-01")!;
    const otQ = svcSection.questions.find((q) => q.id === "SVC-OT-01")!;
    expect(isQuestionVisible(slpQ, answers, "elementary")).toBe(true);
    expect(isQuestionVisible(otQ, answers, "elementary")).toBe(false);
  });
});

describe("Download & multi-page PDF generation (F5 / PR-04 / PR-07)", () => {
  it("extracts RFC 5987 and quoted filenames cleanly", () => {
    expect(parseFilenameFromDisposition('attachment; filename="parent-progress-2026.csv"', "fallback.csv")).toBe(
      "parent-progress-2026.csv",
    );
    expect(parseFilenameFromDisposition("attachment; filename*=UTF-8''Maya%20Progress.pdf", "fallback.pdf")).toBe(
      "Maya Progress.pdf",
    );
    expect(parseFilenameFromDisposition(null, "fallback.csv")).toBe("fallback.csv");
  });

  it("generates multi-page paginated PDF with valid byte-accurate startxref and Page X of Y footers", () => {
    const lines = Array.from(
      { length: 80 },
      (_, i) => `Observation ${i + 1}: José practiced multi-step problem solving — sustained focus across settings.`,
    );
    const pdfBytes = buildPdfBytes("Learner Progress Report — José", lines);
    const pdfText = new TextDecoder().decode(pdfBytes);

    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/Count 5");
    expect(pdfText).toContain("(Page 1 of 5) Tj");
    expect(pdfText).toContain("(Page 5 of 5) Tj");

    const startxrefMatch = /startxref\n(\d+)\n%%EOF$/.exec(pdfText);
    expect(startxrefMatch).not.toBeNull();
    const xrefOffset = Number(startxrefMatch![1]);
    const actualXrefPos = new TextEncoder().encode(pdfText.slice(0, pdfText.indexOf("xref\n"))).byteLength;
    expect(xrefOffset).toBe(actualXrefPos);
  });
});
