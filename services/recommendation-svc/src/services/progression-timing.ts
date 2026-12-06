export const DAY_MS = 24 * 60 * 60 * 1000;
export const PROGRESSION_EXPIRY_DAYS = 14;
export const PROGRESSION_REMINDER_DAYS = [3, 7] as const;
export const PROGRESSION_UNANSWERED_STATUSES = ["PENDING", "READY_FOR_REVIEW"] as const;

export function progressionExpiresAt(createdAt: Date): string {
  return new Date(createdAt.getTime() + PROGRESSION_EXPIRY_DAYS * DAY_MS).toISOString();
}

export function progressionReminderDay(createdAt: Date, now: Date): 3 | 7 | undefined {
  const age = now.getTime() - createdAt.getTime();
  const [first, second] = PROGRESSION_REMINDER_DAYS;
  return age >= second * DAY_MS ? second : age >= first * DAY_MS ? first : undefined;
}

export function isPastRecommendationDeadline(rec: { status: string; expiresAt?: string | null }, now = new Date()): boolean {
  return PROGRESSION_UNANSWERED_STATUSES.some((status) => status === rec.status) &&
    Boolean(rec.expiresAt && Date.parse(rec.expiresAt) <= now.getTime());
}
