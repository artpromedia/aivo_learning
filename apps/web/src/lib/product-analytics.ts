/**
 * First-party product-analytics contract (activation + subscription funnel).
 *
 * SHARED between the mobile client (via the `@/lib` alias, the same pattern as
 * `@/lib/client-errors`) and the web ingest route, so the wire shape, the
 * event vocabulary and — most importantly — the PROHIBITED-field policy are
 * one definition that both sides enforce. No third-party analytics SDK exists
 * on any client; this contract is the entire pipeline.
 *
 * PRIVACY MODEL (docs/privacy/product-analytics.md):
 *  - The analytics subject is a RANDOM activation-session id minted on the
 *    client. Never a learner id, never an email, never a device fingerprint.
 *  - Payload properties are a CLOSED vocabulary with primitive types; every
 *    unknown key is rejected server-side (not stripped — rejected, so a
 *    leaking client build fails loudly in CI/staging instead of shipping).
 *  - Free text is structurally impossible: every string property is either an
 *    enum checked here or a bounded identifier matched against a pattern.
 *  - Adult linkage (userId) is attached SERVER-side from the session when one
 *    exists — the client never sends identity in the payload — and is
 *    irreversibly de-linked when the account requests deletion.
 */

export const PRODUCT_ANALYTICS_SCHEMA_VERSION = 1 as const;

/** The funnel event vocabulary. Closed: an unknown name is rejected. */
export const FUNNEL_EVENT_NAMES = [
  "app_opened",
  "welcome_viewed",
  "adult_auth_started",
  "adult_auth_completed",
  "adult_auth_failed",
  "browser_auth_handoff_started",
  "browser_auth_returned",
  "browser_auth_abandoned",
  "consent_viewed",
  "consent_granted",
  "consent_declined",
  "learner_quick_start_started",
  "learner_created",
  "parent_snapshot_started",
  "parent_snapshot_completed",
  "starter_profile_requested",
  "starter_profile_viewed",
  "first_activity_started",
  "first_activity_completed",
  "plan_viewed",
  "plan_selected",
  "free_selected",
  "trial_started",
  "purchase_completed",
  "purchase_failed",
  "restore_started",
  "restore_completed",
  "progressive_setup_item_started",
  "progressive_setup_item_completed",
  "onboarding_exited",
  "onboarding_resumed",
  "activation_completed",
  "day_1_return",
  "day_7_return",
  "day_30_return",
] as const;
export type FunnelEventName = (typeof FUNNEL_EVENT_NAMES)[number];

/** Closed enums for the string-valued properties. */
export const AUTH_METHOD_CATEGORIES = ["password", "email_code", "sms", "sso", "legacy", "pin"] as const;
export const PLAN_IDENTIFIERS = ["free", "pro", "premium", "enterprise"] as const;
export const PURCHASE_RAILS = ["storekit", "play", "stripe", "none"] as const;
export const ERROR_CODE_CATEGORIES = ["network", "server", "validation", "auth", "store", "cancelled", "unknown"] as const;
export const DURATION_BUCKETS = ["lt_5s", "lt_30s", "lt_2m", "lt_5m", "lt_15m", "gte_15m"] as const;

/** Bounded identifier shape for step/screen/experiment ids (never free text). */
const IDENTIFIER_RE = /^[a-z][a-z0-9_.-]{0,63}$/;
/** Platform + version identifiers. */
const PLATFORM_RE = /^(ios|android|web)$/;
const VERSION_RE = /^[0-9A-Za-z.+-]{1,32}$/;
const LOCALE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
/** Anonymous activation-session id — client-minted, 16–64 url-safe chars. */
const SESSION_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
/** Client idempotency key. */
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{8,80}$/;

/**
 * The ONLY properties an event may carry, with their validators. Everything
 * else — child names, DOB, diagnoses, IEP data, answers, scores, tutor
 * conversation, audio/image refs, care-team names, free text, advertising
 * identifiers, device fingerprints, model prompts — is structurally
 * unrepresentable AND actively rejected by name below.
 */
export const ALLOWED_EVENT_PROPS: Record<string, (v: unknown) => boolean> = {
  step: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  screen: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  authMethod: (v) => typeof v === "string" && (AUTH_METHOD_CATEGORIES as readonly string[]).includes(v),
  durationBucket: (v) => typeof v === "string" && (DURATION_BUCKETS as readonly string[]).includes(v),
  errorCategory: (v) => typeof v === "string" && (ERROR_CODE_CATEGORIES as readonly string[]).includes(v),
  plan: (v) => typeof v === "string" && (PLAN_IDENTIFIERS as readonly string[]).includes(v),
  rail: (v) => typeof v === "string" && (PURCHASE_RAILS as readonly string[]).includes(v),
  resumeCount: (v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1000,
  experimentId: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  variant: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  item: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
};

/**
 * Names that must NEVER appear as property keys — the child-sensitive and
 * tracking categories the policy bans. Checked as substrings of lowercased
 * keys so `learnerName`, `child_name` and `name` all trip it. This is a
 * belt-AND-suspenders layer: unknown keys are rejected anyway; these produce
 * a distinct, greppable reason so a violation is triaged as the policy breach
 * it is rather than as a typo.
 */
export const PROHIBITED_KEY_FRAGMENTS = [
  "name", "email", "phone", "birth", "dob", "age", "diagnos", "disabilit",
  "iep", "answer", "score", "message", "transcript", "audio", "image",
  "photo", "document", "freetext", "free_text", "text", "idfa", "gaid",
  "advertising", "fingerprint", "prompt", "response", "address",
] as const;

export interface ProductAnalyticsEvent {
  name: FunnelEventName;
  /** Client timestamp, ISO-8601. */
  at: string;
  /** Client-minted idempotency key — the server dedup anchor. */
  idempotencyKey: string;
  props?: Record<string, string | number>;
}

export interface ProductAnalyticsBatch {
  schemaVersion: number;
  sessionId: string;
  platform: "ios" | "android" | "web";
  appVersion: string;
  buildNumber: string;
  locale: string;
  events: ProductAnalyticsEvent[];
}

/** Hard caps (route enforces them BEFORE parsing event contents). */
export const PRODUCT_ANALYTICS_LIMITS = {
  maxBodyBytes: 64 * 1024,
  maxEventsPerBatch: 50,
  maxPropsPerEvent: 8,
} as const;

export interface BatchValidation {
  ok: boolean;
  /** Machine-readable reasons — safe to log, free of payload content. */
  problems: string[];
  /** The validated events (only when ok). */
  events: ProductAnalyticsEvent[];
}

/** Full structural validation — shared by the client (pre-send, in dev/test
 * builds) and the server (always). Rejection is TOTAL per batch: a batch
 * carrying any invalid event is refused, so a leaking build cannot land its
 * compliant half while the violation goes unnoticed. */
export function validateBatch(input: unknown): BatchValidation {
  const problems: string[] = [];
  const b = input as Partial<ProductAnalyticsBatch> | null;
  if (!b || typeof b !== "object") return { ok: false, problems: ["not_an_object"], events: [] };
  if (b.schemaVersion !== PRODUCT_ANALYTICS_SCHEMA_VERSION) problems.push("schema_version");
  if (typeof b.sessionId !== "string" || !SESSION_ID_RE.test(b.sessionId)) problems.push("session_id");
  if (typeof b.platform !== "string" || !PLATFORM_RE.test(b.platform)) problems.push("platform");
  if (typeof b.appVersion !== "string" || !VERSION_RE.test(b.appVersion)) problems.push("app_version");
  if (typeof b.buildNumber !== "string" || !VERSION_RE.test(b.buildNumber)) problems.push("build_number");
  if (typeof b.locale !== "string" || !LOCALE_RE.test(b.locale)) problems.push("locale");
  if (!Array.isArray(b.events) || b.events.length === 0) problems.push("events_empty");
  else if (b.events.length > PRODUCT_ANALYTICS_LIMITS.maxEventsPerBatch) problems.push("events_over_cap");

  const events: ProductAnalyticsEvent[] = [];
  if (Array.isArray(b.events)) {
    for (const [i, e] of b.events.entries()) {
      if (!e || typeof e !== "object") { problems.push(`event_${i}_shape`); continue; }
      if (!(FUNNEL_EVENT_NAMES as readonly string[]).includes((e as ProductAnalyticsEvent).name)) {
        problems.push(`event_${i}_unknown_name`);
        continue;
      }
      const ev = e as ProductAnalyticsEvent;
      if (typeof ev.at !== "string" || Number.isNaN(Date.parse(ev.at))) problems.push(`event_${i}_at`);
      if (typeof ev.idempotencyKey !== "string" || !IDEMPOTENCY_RE.test(ev.idempotencyKey)) {
        problems.push(`event_${i}_idempotency`);
      }
      const props = ev.props ?? {};
      const keys = Object.keys(props);
      if (keys.length > PRODUCT_ANALYTICS_LIMITS.maxPropsPerEvent) problems.push(`event_${i}_props_over_cap`);
      for (const k of keys) {
        const lower = k.toLowerCase();
        const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
        if (banned) { problems.push(`event_${i}_prohibited_key_${banned}`); continue; }
        const check = ALLOWED_EVENT_PROPS[k];
        if (!check) { problems.push(`event_${i}_unknown_key`); continue; }
        if (!check(props[k])) problems.push(`event_${i}_invalid_value_${k}`);
      }
      events.push(ev);
    }
  }
  return { ok: problems.length === 0, problems, events: problems.length === 0 ? events : [] };
}

/** Bucket a raw duration for transmission (raw millis never leave the device). */
export function durationBucketOf(ms: number): (typeof DURATION_BUCKETS)[number] {
  if (ms < 5_000) return "lt_5s";
  if (ms < 30_000) return "lt_30s";
  if (ms < 120_000) return "lt_2m";
  if (ms < 300_000) return "lt_5m";
  if (ms < 900_000) return "lt_15m";
  return "gte_15m";
}
