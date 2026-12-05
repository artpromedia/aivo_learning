/**
 * Runtime request validation + shared-contract consumption (GL-A7-6).
 *
 * The write routes accepted whatever TypeScript's compile-time types claimed
 * — at runtime, anything. These issue-list validators (house pattern, same
 * as @aivo/events' envelope guard) check the two write bodies field by
 * field, and failures leave as the contracts package's ApiErrorEnvelope
 * shape with a `validation-failed` code instead of free text.
 *
 * The POLICY_VERSION_REGISTRY (GL-A7-4) is consumed AT RUNTIME here too:
 * `assertRegisteredPolicyVersion` fails the service at boot when a policy id
 * this service stamps on its rows is not in the frozen registry — an
 * unregistered id is a contract violation, caught before it reaches a row.
 */
import { isRegisteredPolicyVersion } from "@aivo/aivo-intelligence-contracts";
import type { ProfileRecommendationType } from "./types.js";

/** Twin of the ProfileRecommendationType union — both directions checked. */
export const PROFILE_RECOMMENDATION_TYPES = [
  "accommodation_add",
  "accommodation_remove",
  "functioning_level_change",
  "delivery_level_change",
  "mastery_adjustment",
  "preferred_surface_change",
  "tutor_strategy_change",
  "self_regulation_support_add",
  "sensory_setting_change",
  "language_support_change",
  "rebaseline_request",
  "teacher_review_request",
  "class_objective_update",
  "curriculum_setup_needed",
] as const satisfies readonly ProfileRecommendationType[];
type _CoversUnion =
  Exclude<ProfileRecommendationType, (typeof PROFILE_RECOMMENDATION_TYPES)[number]> extends never
    ? true
    : ["PROFILE_RECOMMENDATION_TYPES is missing a union member"];
const _covers: _CoversUnion = true;
void _covers;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Field-level issues for one signal in a candidates batch. */
export function validateSignal(signal: unknown, index: number): string[] {
  const at = `signals[${index}]`;
  if (!isRecord(signal)) return [`${at}: not an object`];
  const issues: string[] = [];
  if (!isNonEmptyString(signal.source)) issues.push(`${at}.source: required string`);
  if (!isNonEmptyString(signal.metric)) issues.push(`${at}.metric: required string`);
  else if ((signal.metric as string).length > 120) issues.push(`${at}.metric: too long`);
  if (!isNonEmptyString(signal.summary)) issues.push(`${at}.summary: required string`);
  if (
    signal.value !== undefined &&
    !["number", "string", "boolean"].includes(typeof signal.value)
  ) {
    issues.push(`${at}.value: must be number|string|boolean`);
  }
  if (signal.weight !== undefined) {
    if (typeof signal.weight !== "number" || signal.weight < 0 || signal.weight > 1) {
      issues.push(`${at}.weight: must be a number in [0,1]`);
    }
  }
  if (signal.occurredAt !== undefined && !isNonEmptyString(signal.occurredAt)) {
    issues.push(`${at}.occurredAt: must be a timestamp string`);
  }
  if (signal.metadata !== undefined && !isRecord(signal.metadata)) {
    issues.push(`${at}.metadata: must be an object`);
  }
  return issues;
}

/** Full-body validation for POST /api/recommendations/candidates. */
export function validateCandidatesBody(body: unknown): string[] {
  if (!isRecord(body)) return ["body: not an object"];
  const issues: string[] = [];
  if (!isNonEmptyString(body.learnerId)) issues.push("learnerId: required string");
  if (!Array.isArray(body.signals)) {
    issues.push("signals: required array");
  } else {
    if (body.signals.length === 0) issues.push("signals: must not be empty");
    if (body.signals.length > 500) issues.push("signals: batch too large (max 500)");
    body.signals.forEach((s: unknown, i: number) => issues.push(...validateSignal(s, i)));
  }
  return issues;
}

/** Full-body validation for POST /api/recommendations/propose. */
export function validateProposeBody(body: unknown): string[] {
  if (!isRecord(body)) return ["body: not an object"];
  const issues: string[] = [];
  if (!isNonEmptyString(body.learnerId)) issues.push("learnerId: required string");
  if (!isNonEmptyString(body.tutorKey)) issues.push("tutorKey: required string");
  if (!isNonEmptyString(body.type)) {
    issues.push("type: required string");
  } else if (
    !(PROFILE_RECOMMENDATION_TYPES as readonly string[]).includes(body.type as string)
  ) {
    issues.push(`type: unknown recommendation type "${body.type}"`);
  }
  if (body.confidence !== undefined) {
    if (
      typeof body.confidence !== "number" ||
      body.confidence < 0 ||
      body.confidence > 1
    ) {
      issues.push("confidence: must be a number in [0,1]");
    }
  }
  return issues;
}

/** ApiErrorEnvelope-shaped 400 body (contracts package wire shape). */
export function validationFailedEnvelope(issues: string[]): {
  error: {
    code: "validation-failed";
    message: string;
    retryable: false;
    details: { issues: string[] };
  };
} {
  return {
    error: {
      code: "validation-failed",
      message: "request validation failed",
      retryable: false,
      details: { issues },
    },
  };
}

/**
 * Boot-time contract gate: every policy id this service stamps on rows must
 * be in the frozen registry. Throwing here fails the service at startup —
 * an unregistered policy version never reaches a persisted row.
 */
export function assertRegisteredPolicyVersion(policyId: string): void {
  if (!isRegisteredPolicyVersion(policyId)) {
    throw new Error(
      `policy version "${policyId}" is not in POLICY_VERSION_REGISTRY — ` +
        "register it in @aivo/aivo-intelligence-contracts before stamping rows with it",
    );
  }
}
