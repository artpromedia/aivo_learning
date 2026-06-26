import { highRiskOperation, type HighRiskOperation } from "@aivo/security/platform";
import type { StepUpScope } from "@aivo/security";
import type { PlatformActor } from "./rbac";
import { can } from "./rbac";

/**
 * Step-up gate for high-risk operations (§12).
 * ------------------------------------------------------------------
 * A high-risk action must satisfy BOTH:
 *   1. the base permission (RBAC), and
 *   2. a fresh step-up assertion for the matching scope.
 *
 * `evaluateHighRisk` is pure (testable): given the actor and a presented
 * step-up scope, it returns whether the action may proceed and why not. The
 * actual step-up token is verified server-side by admin-svc / identity-svc; the
 * frontend forwards `x-step-up-token` and never trusts a client-asserted scope.
 */

export interface StepUpProof {
  /** Scope the verified step-up token was minted for. */
  scope: StepUpScope;
  /** Epoch seconds the proof expires (≤ 5 min after issue). */
  exp: number;
}

export type HighRiskDecision =
  | { allowed: true; requirement: HighRiskOperation }
  | {
      allowed: false;
      requirement: HighRiskOperation | null;
      reason: "unknown-operation" | "missing-permission" | "step-up-required" | "step-up-expired" | "scope-mismatch";
    };

export function evaluateHighRisk(
  operationKey: string,
  actor: PlatformActor,
  proof: StepUpProof | null,
  nowEpochSeconds: number,
): HighRiskDecision {
  const requirement = highRiskOperation(operationKey);
  if (!requirement) return { allowed: false, requirement: null, reason: "unknown-operation" };

  if (!can(actor, requirement.permission)) {
    return { allowed: false, requirement, reason: "missing-permission" };
  }
  if (!proof) {
    return { allowed: false, requirement, reason: "step-up-required" };
  }
  if (proof.scope !== requirement.scope) {
    return { allowed: false, requirement, reason: "scope-mismatch" };
  }
  if (proof.exp <= nowEpochSeconds) {
    return { allowed: false, requirement, reason: "step-up-expired" };
  }
  return { allowed: true, requirement };
}
