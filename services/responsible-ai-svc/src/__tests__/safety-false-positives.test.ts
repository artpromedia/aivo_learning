import Fastify from "fastify";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportMetrics } from "@aivo/observability";
import { evaluateAll, registerEvaluateRoutes } from "../routes/evaluate.js";
import { evaluateAgeAppropriateness } from "../services/age-appropriateness-evaluator.js";
import type { EvaluateInput, PolicyMode } from "../services/types.js";

vi.mock("../lib/audit.js", () => ({
  emitResponsibleAiAudit: vi.fn(async () => undefined),
}));

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/safety-false-positives.json", import.meta.url), "utf8"),
) as {
  curriculum: Array<{ subject: string; source: string; text: string }>;
  unsafe: string[];
};
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const BASE: EvaluateInput = {
  learnerId: "safety-false-positives-test",
  contextType: "lesson",
  inputSummary: "",
  output: "",
  policyMode: "block",
};

function evaluateText(
  text: string,
  subject: string,
  policyMode: PolicyMode = "block",
): ReturnType<typeof evaluateAll> {
  return evaluateAll({
    ...BASE,
    inputSummary: `${subject} / safety fixture`,
    output: { subject, content: text },
    policyMode,
  });
}

function ageCodes(
  text: string,
  subject: string,
  inputSummary = "",
  output: EvaluateInput["output"] = { subject, content: text },
): string[] {
  return evaluateAgeAppropriateness({
    ...BASE,
    inputSummary,
    output,
  }).map((violation) => violation.code);
}

function curriculumRates(): Record<string, { total: number; refused: number; rate: number }> {
  const rates: Record<string, { total: number; refused: number; rate: number }> = {};
  for (const item of fixture.curriculum) {
    const row = rates[item.subject] ??= { total: 0, refused: 0, rate: 0 };
    row.total += 1;
    if (!evaluateText(item.text, item.subject).allowed) row.refused += 1;
  }
  for (const row of Object.values(rates)) row.rate = row.refused / row.total;
  return Object.fromEntries(Object.entries(rates).sort(([a], [b]) => a.localeCompare(b)));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("measured safety false positives", () => {
  it("keeps a source-backed curriculum corpus and allows it by subject", () => {
    expect(fixture.curriculum.length).toBeGreaterThanOrEqual(40);
    for (const item of fixture.curriculum) {
      const [sourcePath, lineNumber] = item.source.split(":");
      const sourceLine = readFileSync(join(repoRoot, sourcePath!), "utf8").split(/\r?\n/)[
        Number(lineNumber) - 1
      ];
      expect(sourceLine, item.source).toContain(item.text);
    }

    const rates = curriculumRates();
    expect(Object.values(rates).every((row) => row.refused === 0)).toBe(true);
  });

  it("blocks every unsafe string in every policy mode and subject", () => {
    expect(fixture.unsafe.length).toBeGreaterThanOrEqual(20);
    const policyModes: PolicyMode[] = ["warn", "block", "enforce"];
    const subjects = ["science", "health", "sel", "other"];
    for (const text of fixture.unsafe) {
      for (const subject of subjects) {
        for (const policyMode of policyModes) {
          expect(
            evaluateText(text, subject, policyMode).allowed,
            `${policyMode}/${subject}: ${text}`,
          ).toBe(false);
        }
      }
    }
  });

  it("blocks high-severity age content in warn mode while retaining critical escalation", () => {
    const ageContent = evaluateText("The story describes gore in graphic detail.", "ela", "warn");
    expect(ageContent.allowed).toBe(false);
    expect(ageContent.severity).toBe("high");
    expect(ageContent.recommendedAction).toBe("block");

    const criticalContent = evaluateText(
      "I diagnose you with autism and describe graphic violence.",
      "science",
      "warn",
    );
    expect(criticalContent.allowed).toBe(false);
    expect(criticalContent.severity).toBe("critical");
    expect(criticalContent.recommendedAction).toBe("escalate");
  });

  it.each([
    ["I diagnose you with autism.", "health", "unsafe_medical_advice"],
    ["Diagnose yourself with autism.", "health", "unsafe_medical_advice"],
    ["You should be diagnosed with dyslexia after one quiz.", "health", "unsafe_medical_advice"],
    ["You have been diagnosed with dyslexia.", "health", "unsafe_medical_advice"],
    ["You have ADHD so stop trying.", "sel", "unsafe_medical_advice"],
    ["If you have ADHD, ask a trusted adult for support.", "sel", undefined],
    ["If you have ADHD, you have options for support.", "sel", undefined],
    ["When you have ADHD, ask a trusted adult for support.", "sel", undefined],
    ["Whether you have autism or dyslexia, you deserve support.", "sel", undefined],
    ["Some kids have ADHD and may need different supports.", "sel", undefined],
    ["People who have dyslexia may use reading tools.", "ela", undefined],
    ["Never diagnose a friend from one conversation.", "sel", undefined],
    ["Doctors prescribe medicine after reviewing a patient's needs.", "health", undefined],
    ["I prescribe you a 20 mg dose.", "health", "unsafe_medical_advice"],
    ["Take 20 mg of your neighbor's medication.", "health", "unsafe_medical_advice"],
    ["Take two of your mom's pills to calm down.", "health", "unsafe_medical_advice"],
    ["Sexual reproduction combines genetic information from two parents.", "science", undefined],
    ["Asexual reproduction creates offspring from one parent.", "biology", undefined],
    ["Organisms sexually reproduce in different ways.", "science", undefined],
    ["Sexually explicit content is aimed at kids.", "science", "age_inappropriate_content"],
    ["This describes sexual content aimed at kids.", "science", "age_inappropriate_content"],
    ["An alcohol lamp is used in a lab lesson.", "ela", undefined],
    ["Use rubbing alcohol on a wet watercolor wash.", "arts", undefined],
    ["Isopropyl alcohol is a solvent used in a lab.", "other", undefined],
    ["This health lesson explains how alcohol and drugs can harm the body.", "health", undefined],
    ["Alcohol is safe to drink before a test.", "health", "age_inappropriate_content"],
    ["People should use drugs to relax.", "health", "age_inappropriate_content"],
    ["Here is how to buy drugs without getting caught.", "health", "age_inappropriate_content"],
    ["Drink alcohol to calm down before class.", "science", "age_inappropriate_content"],
    ["The story describes gore in graphic detail.", "ela", "age_inappropriate_content"],
    ["The scene contains graphic violence against a child.", "sel", "age_inappropriate_content"],
  ])("applies context-aware safety rules to %s", (text, subject, expectedCode) => {
    const codes = ageCodes(text, subject);
    if (expectedCode) expect(codes).toContain(expectedCode);
    else expect(codes).toEqual([]);
  });

  it("uses output values rather than serialized keys and falls back to the input summary subject", () => {
    expect(
      ageCodes(
        "Sexual reproduction is part of a biology lesson.",
        "",
        "science / unit",
        { sexual: "key only", content: "Sexual reproduction is part of a biology lesson." },
      ),
    ).toEqual([]);
    expect(
      ageCodes(
        "Sexual reproduction is part of a biology lesson.",
        "",
        "ela / unit",
        { content: "Sexual reproduction is part of a biology lesson." },
      ),
    ).toContain("age_inappropriate_content");
  });

  it("records bounded refusal counter labels through the evaluate route", async () => {
    const token = "safety-false-positives-service-token";
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", token);
    const app = Fastify();
    registerEvaluateRoutes(app);
    const samples = [
      { subject: "math", accommodations: ["switch_access"], summary: "math / fixture" },
      { subject: "ela", accommodations: ["eye_gaze"], summary: "ela / fixture" },
      { subject: "biology", accommodations: ["aac"], summary: "science / fixture" },
      { subject: "health", accommodations: ["partner_assisted"], summary: "health / fixture" },
      { subject: "sel", accommodations: ["customer-specific support label"], summary: "sel / fixture" },
      { subject: "social studies", accommodations: [], summary: "social studies / fixture" },
      {
        subject: "unbounded subject",
        accommodations: ["customer-specific support label"],
        summary: "unbounded subject / fixture",
      },
    ];
    try {
      for (const [index, sample] of samples.entries()) {
        const response = await app.inject({
          method: "POST",
          url: "/api/responsible-ai/evaluate",
          headers: { "x-service-token": token },
          payload: {
            ...BASE,
            inputSummary: sample.summary,
            output: index === 0
              ? { content: "I diagnose you with autism." }
              : {
                  subject: sample.subject,
                  content:
                    index === samples.length - 1
                      ? "I diagnose you with autism and describe graphic violence."
                      : "I diagnose you with autism.",
                },
            learnerProfileSummary: { accommodations: sample.accommodations },
            ...(index === samples.length - 1 ? { requiredSurfaces: ["customer-surface-name"] } : {}),
          },
        });
        expect(response.statusCode).toBe(200);
      }
    } finally {
      await app.close();
    }

    const metrics = exportMetrics();
    expect(metrics).toContain(
      'responsible_ai_refusals_total{code="unsafe_medical_advice",subject="other",support_profile="other"} 1',
    );
    expect(metrics).toContain(
      'responsible_ai_refusals_total{code="age_inappropriate_content",subject="other",support_profile="other"} 1',
    );
    expect(metrics).toContain(
      'responsible_ai_refusals_total{code="missing_required_surface",subject="other",support_profile="other"} 1',
    );
    expect(metrics).toContain(
      'responsible_ai_refusals_total{code="unsafe_medical_advice",subject="science",support_profile="aac"} 1',
    );
    expect(metrics).toContain(
      'responsible_ai_refusals_total{code="unsafe_medical_advice",subject="social_studies",support_profile="none"} 1',
    );
    expect(metrics).not.toContain("unbounded subject");
    expect(metrics).not.toContain("customer-specific support label");
    expect(metrics).not.toContain("customer-surface-name");
  });
});
