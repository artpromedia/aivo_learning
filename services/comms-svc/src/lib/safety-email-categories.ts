/**
 * The safety categories of outbox mail (P1 review, "Safety mail").
 *
 * A dead-lettered email in one of these categories means a child-safety
 * signal did not reach the human it was for, so comms.safety-queue-resend
 * raises a critical ops alert for it until an operator retries it
 * (safety-hard-flag.ts `deadLetteredSafetyEmailsPg` / `alertDeadLettered`),
 * and the drain worker tags its dead-letter line with the category
 * (email-worker.ts).
 *
 * Every tag comms-svc puts on outbox mail was read on 2026-11-15
 * (routes/*.ts, lib/*.ts `tag:`); these two are the safety ones:
 *   - `speech_buddy_safety`: the Speech Buddy hard-flag moderator page
 *     (self-harm / abuse disclosure), sent by POST
 *     /api/notifications/speech-buddy-safety and by the queue resend; also
 *     matched by its dedupe key `speech-buddy-safety:moderator:*`.
 *   - `safety_alert`: the admin safety alert (POST
 *     /api/notifications/safety-alert), sent when a tutor safety filter
 *     flags learner content.
 * `ops_alert` (the ops pager's own email) is not a safety category: an
 * alert about it would page through the channel that just failed.
 */
export const SAFETY_EMAIL_CATEGORIES = ["speech_buddy_safety", "safety_alert"] as const;
export type SafetyEmailCategory = (typeof SAFETY_EMAIL_CATEGORIES)[number];

/** Dedupe-key prefix of a Speech Buddy moderator page (safety-hard-flag.ts moderatorPageDedupeKey). */
export const MODERATOR_PAGE_DEDUPE_PREFIX = "speech-buddy-safety:moderator:";

/** The safety category of an outbox row, or null for ordinary mail. */
export function safetyEmailCategory(row: {
  tag?: string | null;
  template_alias?: string | null;
  dedupe_key?: string | null;
}): SafetyEmailCategory | null {
  for (const c of SAFETY_EMAIL_CATEGORIES) if (row.tag === c || row.template_alias === c) return c;
  if (typeof row.dedupe_key === "string" && row.dedupe_key.startsWith(MODERATOR_PAGE_DEDUPE_PREFIX)) {
    return "speech_buddy_safety";
  }
  return null;
}
