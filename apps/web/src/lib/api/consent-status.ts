import type { ConsentStatus, ThirdPartyAiDecisionStatus } from "./index";

export function parseConsentStatus(value: unknown, learnerId: string): ConsentStatus | null {
  if (!value || typeof value !== "object") return null;
  const wire = value as Record<string, unknown>;
  if (!learnerId || wire.learnerId !== learnerId || typeof wire.active !== "boolean" || typeof wire.thirdPartyAi !== "boolean") return null;
  return { learnerId, active: wire.active, thirdPartyAi: wire.thirdPartyAi };
}

/** The `include=third_party_ai_decision` read: the base status plus the two
 *  facts the one-time third-party-AI question needs. Strict like the base. */
export function parseThirdPartyAiDecisionStatus(value: unknown, learnerId: string): ThirdPartyAiDecisionStatus | null {
  const base = parseConsentStatus(value, learnerId);
  if (!base) return null;
  const wire = value as Record<string, unknown>;
  if (typeof wire.guardianActive !== "boolean" || typeof wire.thirdPartyAiEverGranted !== "boolean") return null;
  return { ...base, guardianActive: wire.guardianActive, thirdPartyAiEverGranted: wire.thirdPartyAiEverGranted };
}
