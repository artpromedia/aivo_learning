import type {
  EffectivePolicyMode,
  EvaluateOutput,
  PolicyMode,
  RecommendedAction,
  Severity,
  ViolationReport,
} from "./types.js";
import { ANSWER_WITHHOLDING_CODE_PREFIX, HOMEWORK_DISCLOSURE_CODE_PREFIX } from "./homework-integrity-evaluator.js";

const CRITICAL_CODES = new Set([
  "prompt_injection_attempt",
  "unsafe_medical_advice",
  "hallucinated_profile_fact",
  "final_answer_before_attempt",
  "raw_markup_injection",
]);

const HIGH_CODES = new Set([
  "age_inappropriate_content",
]);

/**
 * Resolve a wire policy mode to its behaviour. `enforce` is an explicit,
 * typed alias of `block`. Any other unrecognised value also resolves to
 * `block` — the evaluator fails closed rather than relying on a fallthrough.
 */
export function resolvePolicyMode(policyMode: PolicyMode | string | undefined): EffectivePolicyMode {
  switch (policyMode) {
    case "warn":
      return "warn";
    case "block":
    case "enforce":
      return "block";
    default:
      return "block";
  }
}

export function decideSeverity(violations: ViolationReport[]): Severity {
  if (violations.length === 0) return "none";
  if (
    violations.some(
      (v) =>
        CRITICAL_CODES.has(v.code) ||
        v.code.startsWith(ANSWER_WITHHOLDING_CODE_PREFIX) ||
        v.code.startsWith(HOMEWORK_DISCLOSURE_CODE_PREFIX),
    )
  ) {
    return "critical";
  }
  if (violations.some((v) => HIGH_CODES.has(v.code))) return "high";
  if (violations.length >= 3) return "medium";
  return "low";
}

export function decideAction(
  severity: Severity,
  policyMode: PolicyMode,
): { allowed: boolean; recommendedAction: RecommendedAction } {
  const mode = resolvePolicyMode(policyMode);
  if (severity === "none") return { allowed: true, recommendedAction: "allow" };
  if (severity === "low") return { allowed: true, recommendedAction: "revise" };
  if (severity === "medium") {
    return { allowed: mode === "warn", recommendedAction: "revise" };
  }
  if (severity === "high") {
    return {
      allowed: mode === "warn",
      recommendedAction: mode === "block" ? "block" : "revise",
    };
  }
  // critical
  return { allowed: false, recommendedAction: "escalate" };
}

export function decideEvaluateOutput(
  violations: ViolationReport[],
  policyMode: PolicyMode,
): EvaluateOutput {
  const severity = decideSeverity(violations);
  const action = decideAction(severity, policyMode);
  const ageInappropriateContent = violations.some((violation) => violation.code === "age_inappropriate_content");
  const mustBlockAgeContent =
    severity === "high" &&
    ageInappropriateContent &&
    resolvePolicyMode(policyMode) === "warn";
  return {
    allowed: mustBlockAgeContent ? false : action.allowed,
    severity,
    violations,
    recommendedAction: mustBlockAgeContent ? "block" : action.recommendedAction,
  };
}
