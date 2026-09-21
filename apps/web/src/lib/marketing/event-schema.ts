/**
 * Closed marketing-event schema — the SINGLE source of truth the first-party
 * collector endpoint (/api/marketing/collect) validates against, server-side.
 *
 * The client `MarketingEvent` union (./analytics.ts) is compile-time; a hostile
 * or buggy client can POST anything, so the receiving endpoint re-validates:
 *   - the event name must be on the allowlist;
 *   - every field must be permitted for that event (or a common field);
 *   - no key may match the sensitive-data denylist (learner/child/answer/
 *     email/name/diagnosis/…), so learner records can never enter analytics;
 *   - values must be primitives, length-bounded, query/fragment-stripped;
 *   - campaign/partner attribution must be a bounded, opaque id.
 * Anything else is DROPPED with a 400 — never stored, never 500'd.
 */

/** Fields allowed on EVERY event: the name, a client timestamp, and opaque
 *  attribution. `partner`/`campaign` are validated by ATTRIBUTION_ID. */
export const COMMON_FIELDS = ["name", "ts", "campaign", "partner"] as const;

/** eventName → the event-specific field keys it may carry (beyond COMMON_FIELDS). */
export const EVENT_FIELDS: Record<string, readonly string[]> = {
  landing_page_viewed: ["route"],
  audience_selected: ["path"],
  campaign_source: ["campaign"],
  partner_referral_source: ["partner"],
  product_tour_opened: [],
  tour_step_viewed: ["step"],
  pricing_viewed: ["surface"],
  plan_selected: ["plan"],
  institutional_pilot_viewed: [],
  partner_page_viewed: ["route"],
  family_signup_started: ["from"],
  signup_handoff_completed: [],
  account_verified: [],
  learner_setup_started: [],
  baseline_completed: [],
  first_recommendation_viewed: [],
  first_tutor_session_completed: [],
  third_tutor_session_completed: [],
  first_parent_progress_summary_viewed: [],
  annual_plan_selected: ["plan"],
  referral_shared: ["channel"],
  referral_converted: [],
  institutional_form_started: [],
  form_step_completed: ["step"],
  form_submitted: ["pilot"],
  discovery_scheduled: [],
  pilot_type_selected: ["pilot"],
  trust_document_requested: ["document"],
  recovery_page_viewed: ["cohort"],
  access_recovery_started: [],
  access_recovered: [],
  recovery_failed: [],
  trial_extension_confirmed: ["days"],
  app_download_click: ["store", "surface", "locale"],
};

/** Same denylist the client sanitizer uses — enforced again server-side. */
export const SENSITIVE_KEY_RE =
  /learner|child|student|answer|response|profile|report|email|first[_-]?name|last[_-]?name|full[_-]?name|diagnos|clinical|iep|document|upload|transcript|token|password|ssn/i;

/** Opaque, bounded attribution id. No free text, no query data. */
export const ATTRIBUTION_ID = /^[A-Za-z0-9_.-]{1,64}$/;

const MAX_VALUE_LEN = 200;

export type ValidationResult =
  | { ok: true; event: Record<string, string | number | boolean> }
  | { ok: false; reason: string };

/**
 * Validate + reduce a posted payload to a safe, allowlisted event. Returns a
 * reason on rejection so the endpoint can 400 (drop) without ever throwing.
 */
export function validateMarketingEvent(input: unknown): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, reason: "not_an_object" };
  const payload = input as Record<string, unknown>;
  const name = payload.name;
  if (typeof name !== "string" || !(name in EVENT_FIELDS)) return { ok: false, reason: "unknown_event" };

  const allowed = new Set<string>([...COMMON_FIELDS, ...EVENT_FIELDS[name]]);
  const event: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null) continue;
    if (SENSITIVE_KEY_RE.test(key)) return { ok: false, reason: "sensitive_key" };
    if (!allowed.has(key)) return { ok: false, reason: `unexpected_field:${key}` };
    if (typeof value === "object" || typeof value === "function") return { ok: false, reason: `non_primitive:${key}` };
    if (typeof value === "string") {
      const clean = value.split(/[?#]/)[0];
      if (clean.length > MAX_VALUE_LEN) return { ok: false, reason: `oversized:${key}` };
      if ((key === "campaign" || key === "partner") && !ATTRIBUTION_ID.test(clean)) {
        return { ok: false, reason: `bad_attribution:${key}` };
      }
      event[key] = clean;
    } else if (typeof value === "number") {
      // Bound numbers to a sane range (no unbounded ints). 1e15 comfortably
      // admits millisecond `ts` timestamps while still rejecting absurd values.
      if (!Number.isFinite(value) || Math.abs(value) > 1e15) return { ok: false, reason: `bad_number:${key}` };
      event[key] = value;
    } else if (typeof value === "boolean") {
      event[key] = value;
    } else {
      // symbol / bigint / anything else — not a marketing-safe primitive.
      return { ok: false, reason: `non_primitive:${key}` };
    }
  }
  return { ok: true, event };
}
