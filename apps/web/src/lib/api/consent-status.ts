import type { ConsentStatus } from "./index";

export function parseConsentStatus(value: unknown, learnerId: string): ConsentStatus | null {
  if (!value || typeof value !== "object") return null;
  const wire = value as Record<string, unknown>;
  if (!learnerId || wire.learnerId !== learnerId || typeof wire.active !== "boolean" || typeof wire.thirdPartyAi !== "boolean") return null;
  return { learnerId, active: wire.active, thirdPartyAi: wire.thirdPartyAi };
}
