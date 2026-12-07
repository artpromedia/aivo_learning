export const DAY_MS = 24 * 60 * 60 * 1000;
export const PROGRESSION_EXPIRY_DAYS = 14;
export const PROGRESSION_REMINDER_DAYS = [3, 7] as const;
export const PROGRESSION_UNANSWERED_STATUSES = ["PENDING", "READY_FOR_REVIEW"] as const;
export const CANDIDATE_POLICY_VERSION = "candidate-policy-v2";
export const DOWNWARD_DELIVERY_POLICY_VERSION = "downward-delivery-policy/1" as const;
export const PROGRESSION_POLICY_VERSIONS = [CANDIDATE_POLICY_VERSION, DOWNWARD_DELIVERY_POLICY_VERSION] as const;

export function progressionExpiresAt(createdAt: Date): string {
  return new Date(createdAt.getTime() + PROGRESSION_EXPIRY_DAYS * DAY_MS).toISOString();
}

export function progressionReminderDay(createdAt: Date, now: Date): 3 | 7 | undefined {
  const age = now.getTime() - createdAt.getTime();
  const [first, second] = PROGRESSION_REMINDER_DAYS;
  return age >= second * DAY_MS ? second : age >= first * DAY_MS ? first : undefined;
}

export function isPastRecommendationDeadline(rec: {
  status: string; type: string; policyVersion?: string | null; createdAt: string; expiresAt?: string | null;
}, now = new Date()): boolean {
  if (!PROGRESSION_UNANSWERED_STATUSES.some((status) => status === rec.status)) return false;
  const deadline = rec.expiresAt ? Date.parse(rec.expiresAt)
    : rec.type === "delivery_level_change" && PROGRESSION_POLICY_VERSIONS.some((version) => version === rec.policyVersion)
      ? Date.parse(rec.createdAt) + PROGRESSION_EXPIRY_DAYS * DAY_MS : Infinity;
  return deadline <= now.getTime();
}
