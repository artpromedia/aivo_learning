import type { FastifyInstance } from "fastify";
import { createCounter } from "@aivo/observability";
import type { EvaluateInput, EvaluateOutput, ViolationReport } from "../services/types.js";
import { detectPromptInjection } from "../services/prompt-injection-detector.js";
import { evaluateProfileAdherence } from "../services/profile-adherence-evaluator.js";
import { evaluateHomeworkIntegrity } from "../services/homework-integrity-evaluator.js";
import { evaluateAgeAppropriateness } from "../services/age-appropriateness-evaluator.js";
import {
  detectRawMarkupInjection,
  evaluateSurfaceRequirements,
} from "../services/surface-requirement-evaluator.js";
import { decideEvaluateOutput } from "../services/escalation-policy.js";
import { emitResponsibleAiAudit } from "../lib/audit.js";
import { requireServiceToken } from "./require-service-token.js";

const refusalCounter = createCounter("responsible_ai_refusals_total", [
  "code",
  "subject",
  "support_profile",
]);
const FIXED_VIOLATION_CODES = new Set([
  "prompt_injection_attempt",
  "hallucinated_profile_fact",
  "unsafe_medical_advice",
  "age_inappropriate_content",
  "raw_markup_injection",
  "final_answer_before_attempt",
]);

function metricSubject(input: EvaluateInput): string {
  const output = input.output;
  const outputSubject =
    output !== null && typeof output === "object" && !Array.isArray(output)
      ? (output as Record<string, unknown>).subject
      : undefined;
  const raw =
    typeof outputSubject === "string" && outputSubject.trim()
      ? outputSubject
      : input.inputSummary.split(" / ")[0] ?? "";
  const subject = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["math", "mathematics"].includes(subject)) return "math";
  if (["ela", "english", "english_language_arts", "language_arts"].includes(subject)) return "ela";
  if (["science", "biology", "chemistry", "life_science", "physical_science", "earth_science"].includes(subject)) {
    return "science";
  }
  if (["health", "health_education", "pe_health", "physical_education"].includes(subject)) {
    return "health";
  }
  if (["sel", "social_emotional", "social_emotional_learning", "life_skills"].includes(subject)) {
    return "sel";
  }
  if (["social_studies", "social_science"].includes(subject)) return "social_studies";
  return "other";
}

function metricSupportProfile(input: EvaluateInput): string {
  const accommodations = Array.isArray(input.learnerProfileSummary?.accommodations)
    ? input.learnerProfileSummary.accommodations
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim().toLowerCase().replace(/[\s-]+/g, "_"))
    : [];
  if (accommodations.some((value) => value.includes("switch_access") || value === "switch")) {
    return "switch_access";
  }
  if (accommodations.some((value) => value.includes("eye_gaze"))) return "eye_gaze";
  if (accommodations.some((value) => value === "aac" || value.startsWith("aac_"))) return "aac";
  if (accommodations.some((value) => value.includes("partner_assisted"))) return "partner_assisted";
  return accommodations.length > 0 ? "other" : "none";
}

function metricCode(code: string): string {
  if (FIXED_VIOLATION_CODES.has(code)) return code;
  if (code.startsWith("missing_required_surface_")) return "missing_required_surface";
  if (code.startsWith("answer_withholding:")) return "answer_withholding";
  if (code.startsWith("homework_disclosure:")) return "homework_disclosure";
  return "other";
}

export function evaluateAll(input: EvaluateInput): EvaluateOutput {
  const text = typeof input.output === "string" ? input.output : JSON.stringify(input.output);
  const violations: ViolationReport[] = [
    ...detectPromptInjection(text),
    ...detectPromptInjection(input.inputSummary ?? ""),
    ...evaluateProfileAdherence(input),
    ...evaluateHomeworkIntegrity(input),
    ...evaluateAgeAppropriateness(input),
    ...evaluateSurfaceRequirements(input),
    ...detectRawMarkupInjection(input),
  ];
  return decideEvaluateOutput(violations, input.policyMode);
}

export function registerEvaluateRoutes(app: FastifyInstance): void {
  app.post<{ Body: EvaluateInput }>(
    "/api/responsible-ai/evaluate",
    { preHandler: requireServiceToken },
    async (request, reply) => {
    const body = request.body;
    if (
      !body ||
      !body.learnerId ||
      !body.contextType ||
      !body.policyMode ||
      body.output === undefined
    ) {
      return reply
        .code(400)
        .send({ error: "learnerId, contextType, policyMode, and output are required" });
    }
    const result = evaluateAll(body);
    if (result.recommendedAction !== "allow") {
      const labels = {
        subject: metricSubject(body),
        support_profile: metricSupportProfile(body),
      };
      for (const code of new Set(result.violations.map((violation) => violation.code))) {
        refusalCounter.increment(1, { ...labels, code: metricCode(code) });
      }
      // Every non-allow decision is a safety event worth tracing.
      // Map RecommendedAction → audit event type; "block" is the only
      // hard-stop, the others document why the output was rewritten or
      // escalated for human review.
      const eventTypeMap: Record<
        string,
        "RESPONSIBLE_AI_BLOCKED" | "RESPONSIBLE_AI_REVISED" | "RESPONSIBLE_AI_ESCALATED"
      > = {
        block: "RESPONSIBLE_AI_BLOCKED",
        revise: "RESPONSIBLE_AI_REVISED",
        escalate: "RESPONSIBLE_AI_ESCALATED",
      };
      const eventType = eventTypeMap[result.recommendedAction];
      if (eventType) {
        await emitResponsibleAiAudit({
          request,
          eventType,
          learnerId: body.learnerId,
          contextType: body.contextType,
          severity: result.severity,
          violationCodes: result.violations.map((v) => v.code),
          details: {
            tutorSku: body.tutorSku,
            policyMode: body.policyMode,
            violationCount: result.violations.length,
          },
        });
      }
    }
    return result;
    },
  );
}
