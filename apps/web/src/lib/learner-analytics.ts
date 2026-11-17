/**
 * First-party LEARNER-SAFE analytics contract and client transport.
 *
 * This is the learner-plane sibling of `@/lib/product-analytics`, and it is a
 * DELIBERATELY SEPARATE pipeline. The product-analytics plane's subject is an
 * anonymous ADULT activation session and its privacy pack states plainly that
 * learner ids are never subjects there and that learner PIN sessions emit
 * nothing (docs/privacy/product-analytics.md). Learner-experience measurement
 * needs a learner-scoped, access-checked subject, so it gets its own closed
 * vocabulary, its own intake route and its own table rather than being bolted
 * onto the adult funnel.
 *
 * SHARED between web and React Native: apps/mobile resolves `@/lib/*` to
 * apps/web/src (apps/mobile/tsconfig.json paths), so this file IS the mobile
 * client. It has only a platform-neutral runtime import, no react, no next-intl and no
 * unguarded browser API. Every `window` / `localStorage` / `navigator` /
 * `crypto` / `fetch` touch is feature-detected, and persistence goes through
 * an INJECTED key-value adapter so mobile can pass its SecureStore-backed
 * store (the same adapter the lesson-shell outbox and offline queue use).
 *
 * PRIVACY MODEL (the invariants this module owns):
 *  - The client NEVER sends a learner id, a tenant id, or any other identity.
 *    The batch wire shape has no place to put one. The server attaches the
 *    learner identity from the AUTHENTICATED SESSION, learner-self only,
 *    exactly as the product-analytics route attaches adult identity, and the
 *    intake refuses any batch that carries an identity-shaped field.
 *  - The event NAME vocabulary is closed (LEARNER_EVENT_NAMES). An unknown
 *    name refuses the whole batch.
 *  - The property vocabulary is closed (ALLOWED_EVENT_PROPS): every value is
 *    either a member of an enumerated set or a bounded opaque identifier.
 *    Free text is structurally unrepresentable, not filtered out.
 *  - PROHIBITED_KEY_FRAGMENTS inherits the product-analytics ban list and
 *    extends it for the learner plane: names, messages, transcripts,
 *    diagnoses, IEP data, scores, support levels, grades and any "detail" or
 *    "value" style escape hatch trip a distinct, greppable reason code.
 *  - Learner queue durations are BUCKETS. Optional stage aggregates use a
 *    separate consented sink with bounded, quantized timings and no identity.
 *  - Rejection is TOTAL per batch, so a leaking client build fails loudly
 *    instead of landing its compliant half while the violation goes unseen.
 */
import { createStagePerformanceReporter, type PerfEvent, type StagePerformanceOptions } from "@aivo/stage-runtime/learner";
import type { KeyValueStore } from "./offline/storage";

export const LEARNER_ANALYTICS_SCHEMA_VERSION = 1 as const;

/* -------------------------------------------------------------------------- */
/*                             Event name vocabulary                          */
/* -------------------------------------------------------------------------- */

/**
 * The closed learner-experience event vocabulary. snake_case, matching the
 * client telemetry convention used by the lesson-shell and product-analytics
 * planes (server domain events are dot.namespaced and live elsewhere).
 *
 * Deploy discipline: the server validates against THIS list, which ships with
 * the web app. A client that emits a name before the vocabulary lands gets the
 * whole batch refused, taking its co-batched compliant events with it. Add the
 * name here first.
 */
export const LEARNER_EVENT_NAMES = [
  // Mission (D2)
  "mission_shown",
  "mission_started",
  "mission_resumed",
  "mission_completed",
  "mission_abandoned",
  "why_expanded",
  // Adult rescue and support floor (D1, D4, D8)
  "adult_rescue_requested",
  "support_opened",
  "support_used",
  "scaffold_patch_received",
  "scaffold_patch_applied",
  "scaffold_patch_visible",
  "scaffold_first_step_announced",
  "support_floor_shown",
  "break_requested",
  "break_completed",
  "response_method_changed",
  "accessibility_method",
  // Discovery and interests (D3)
  "recommendation_reason_shown",
  "recommendation_accepted",
  "recommendation_rejected",
  "interest_action",
  "interest_opt_out",
  // Regulation (D5)
  "calm_opened",
  "regulation_selected",
  "regulation_return",
  // Explainer (D7)
  "explainer_played",
  "explainer_skipped",
  "explainer_fallback",
  // Presentation resolution (D0)
  "profile_resolution",
  "profile_read_failed",
  "safe_unknown_entered",
  "safe_unknown_recovered",
  // Transport honesty (this module reports its own offline and replay state)
  "offline_state",
  "reconciliation_state",
  // Setup (D4)
  "pref_changed",
  "session_choice",
  "adult_request_created",
  "adult_request_cancelled",
  // Recognition (D6)
  "recognition_viewed",
  "quiet_mode_toggled",
  // Focus (D8)
  "focus_state_changed",
  "emergency_assist_used",
  // Work, homework and quizzes (D10)
  "quiz_flagged",
  "quiz_submitted",
  "hint_rung_shown",
  "homework_practice_completed",
  // Session routes (D11)
  "pin_help_requested",
  "tutor_preview_started",
  // Evidence Program M0 additions (EVIDENCE-EVENT-TAXONOMY): the closed
  // learning-session vocabulary the analytics models in @aivo/learning-analytics
  // depend on. Appended, never reordered, so a shipped client keeps validating.
  // Session frame
  "learner_session_started",
  "learner_session_ended",
  "session_resumed",
  "resume_failed",
  // Activity lifecycle
  "lesson_started",
  "lesson_resumed",
  "lesson_completed",
  "lesson_abandoned",
  "current_stage",
  "baseline_started",
  "baseline_saved",
  "baseline_finalized",
  "response_submitted",
  "first_success",
  "repeated_error_loop",
  // Support & regulation
  "support_shown",
  "break_started",
  "break_returned",
  "regulation_choice",
  // Adult intervention
  "adult_rescue",
  // Accessibility runtime signals
  "at_active",
  "at_failure",
  // Focus safety lifecycle (mirrors FOCUS-STATE-MATRIX analytics column)
  "focus_capability",
  "focus_engage",
  "focus_degrade",
  "focus_release",
  "focus_recovery",
  // Tutor-preview entitlement lock RACE moment (state-contracts WS2): the
  // learner saw a tutor unlocked and it locked underneath them. Carries only
  // the bounded tutor slug — a UX-honesty signal, never an entitlement record.
  "tutor_lock_race_shown",
] as const;
export type LearnerEventName = (typeof LEARNER_EVENT_NAMES)[number];

/* -------------------------------------------------------------------------- */
/*                          Closed property value sets                        */
/* -------------------------------------------------------------------------- */

/** Presentation modes (mirrors @aivo/learner-ui/presentation, no import). */
export const LEARNER_MODES = [
  "standard",
  "supported",
  "low_verbal",
  "non_verbal",
  "pre_symbolic",
  "safe_unknown",
] as const;

/** Age bands. Deliberately NOT called ageBand: "age" is a prohibited key fragment. */
export const LEARNER_BANDS = ["prek2", "g35", "g68", "g912"] as const;

/** Support floor ids plus the two non-floor tray items. Nothing is ever filtered. */
export const SUPPORT_ITEM_IDS = [
  "help",
  "break",
  "read_aloud",
  "repeat",
  "show_differently",
  "scratchpad",
  "aac_input",
  "save_exit",
  "emergency_help",
  "hint",
  "ask_tutor",
] as const;

/** Per-item rendering weight. Never absence. */
export const SUPPORT_REPRESENTATIONS = ["full", "compact", "iconic"] as const;

/** Response methods a learner can answer with. */
export const RESPONSE_METHODS = [
  "tap",
  "voice",
  "type",
  "move",
  "aac",
  "switch",
  "partner",
  "look",
] as const;

/** Regulation hub tools. */
export const REGULATION_TOOLS = [
  "breathe",
  "quiet_timer",
  "grounding",
  "move",
  "stretch",
  "calm_audio",
  "low_stim",
  "aac_need",
  "get_my_adult",
] as const;

/** Focus session states, truthful set. */
export const FOCUS_STATES = [
  "engaged",
  "break",
  "released",
  "degraded",
  "recovery_required",
  "quarantine",
  "offline_expiry",
  "adult_release",
] as const;

/** Focus scope, never claims more than the platform can enforce. */
export const FOCUS_SCOPES = ["tab", "app_pinned", "managed_device"] as const;

/** Learner surfaces, used as the value space for `from` / `to` navigation props. */
export const LEARNER_SURFACE_IDS = [
  "home",
  "lesson",
  "homework",
  "classwork",
  "quiz",
  "work",
  "discovery",
  "preview",
  "setup",
  "calm",
  "recognition",
  "focus",
  "pin",
  "exit",
  "nav",
  "unknown",
] as const;

/** Interest control actions (D3). */
export const INTEREST_ACTIONS = ["use", "not_today", "swap", "stop"] as const;

/** How a learning session was entered (EVIDENCE-EVENT-TAXONOMY §2 session frame). */
export const SESSION_ENTRY_KINDS = ["self", "adult_launched", "schedule", "focus"] as const;

/** Adult-rescue triggers. Closed machine codes, never operator prose. */
export const ADULT_RESCUE_TRIGGERS = [
  "learner_stuck",
  "learner_distress",
  "technical",
  "focus_exit",
  "unknown",
] as const;

/** How a support affordance was found (M8 findability). */
export const SUPPORT_FOUND_VIA = ["persistent_button", "search", "adult"] as const;

/** Whether an interest opt-out was honored (M13 zero-tolerance). */
export const OPT_OUT_HONORED = ["immediate", "delayed", "not_honored"] as const;

/**
 * Assistive technologies for the runtime accessibility signals (at_active /
 * at_failure). A capability category, never a device fingerprint.
 */
export const ASSISTIVE_TECHNOLOGIES = [
  "voiceover",
  "talkback",
  "nvda",
  "jaws",
  "switch",
  "keyboard",
  "magnification",
  "high_contrast",
  "reduced_motion",
  "captions",
  "aac_companion",
  "eye_gaze",
] as const;

/**
 * Coarse device class for cohort segmentation, from the session's platform and
 * form factor. A capability category, never a device fingerprint. Kept in
 * lockstep with @aivo/learning-analytics DEVICE_CLASSES by a cross-check test.
 */
export const SESSION_DEVICE_CLASSES = [
  "ios_phone",
  "ios_tablet",
  "android_phone",
  "android_tablet",
  "chromebook",
  "desktop_web",
] as const;

/**
 * Coarse input method for cohort segmentation, from the session capability
 * report. Kept in lockstep with @aivo/learning-analytics INPUT_METHODS.
 */
export const SESSION_INPUT_METHODS = [
  "touch",
  "mouse",
  "keyboard",
  "switch",
  "voice",
  "aac",
  "eye_gaze",
  "head_pointer",
  "voiceover",
  "talkback",
  "nvda",
  "jaws",
  "magnification",
  "high_contrast",
  "reduced_motion",
  "captions",
] as const;

/**
 * The OPTIONAL session-capability hint an emitter may attach. It carries ONLY
 * coarse, closed, non-identifying capability categories the server uses for
 * cohort segmentation (deviceClass, inputMethod). The sensitive cohort
 * dimensions (profile, ageBand, context) are NEVER accepted from the client;
 * the server attaches those from governed data. A hint with any other key, or a
 * value outside its enum, refuses the whole batch.
 */
export interface LearnerSessionHint {
  deviceClass?: (typeof SESSION_DEVICE_CLASSES)[number];
  inputMethod?: (typeof SESSION_INPUT_METHODS)[number];
}
const SESSION_HINT_KEYS: readonly string[] = ["deviceClass", "inputMethod"];

/** Duration buckets. Raw milliseconds never leave the device. */
export const DURATION_BUCKETS = ["lt_5s", "lt_30s", "lt_2m", "lt_5m", "lt_15m", "gte_15m"] as const;

/**
 * Every closed value the `state` key may carry, across all events: mission
 * states, presentation-resolution states, connectivity, replay outcomes and
 * simple on/off toggles. One key, one enumerated union, so validation stays a
 * single flat map as in the product-analytics contract.
 */
export const LEARNER_STATE_VALUES = [
  // mission + generic surface states
  "loading",
  "ready",
  "resume",
  "fresh",
  "empty",
  "stale",
  "due",
  "overdue",
  "unavailable",
  "restricted",
  "saved",
  "complete",
  // presentation resolution (D0)
  "known",
  "cached_safe",
  "safe_unknown",
  // connectivity
  "online",
  "offline",
  // durable-queue replay
  "pending",
  "reconciled",
  "dropped",
  "expired",
  // toggles
  "on",
  "off",
  "quiet",
  // session-position marker (M10 excludes breaks taken in the final window)
  "session_end",
] as const;

/** Every closed value the `kind` key may carry. */
export const LEARNER_KIND_VALUES = [
  // recognition win kinds (D6)
  "mastery",
  "effort",
  "revision",
  "self_advocacy",
  "support_use",
  "persistence",
  "independence",
  "personal_goal",
  // mission kinds (D2)
  "continue",
  "homework_first",
  "start",
  "choose_tutor",
  // adult accommodation request kinds (D4)
  "remove_support",
  "change_method",
  "other",
  // hint ladder rung kinds (packages/lesson-shell nextStuckSupport)
  "hint",
  "another_way",
  "show_me",
  "encourage",
  // homework help-ladder rung kinds (packages/lesson-shell homework-journey
  // HomeworkHintStepSpec.kind). The same closed four the ladder itself is
  // built from, so hint_rung_shown can name the rung a learner really saw
  // without widening the vocabulary to anything free-form.
  "reread",
  "prompt",
  "scaffold",
  "review_chat",
] as const;

/**
 * Every closed value the `reason` key may carry: read failures, transport
 * conditions, focus transitions and the closed adult-rescue reasons. These are
 * machine codes, never operator or learner prose.
 */
export const LEARNER_REASON_CODES = [
  // read + transport failures
  "network",
  "timeout",
  "server",
  "forbidden",
  "not_found",
  "unauthorized",
  "parse",
  "unknown",
  // availability
  "offline",
  "cache_expired",
  "cache_miss",
  "not_cached",
  "disabled",
  "unavailable",
  // adult rescue (closed set shared with POST /api/family/notify)
  "get_my_adult",
  "need_help",
  "pin_help",
  // focus transitions
  "expired",
  "adult_release",
  "device_policy",
  "learner_action",
  "recovery",
  "quarantine",
  // presentation
  "profile_read_failed",
  // durable queue
  "queue_overflow",
  "poisoned_batch",
] as const;

/** Every closed value the `outcome` key may carry. */
export const LEARNER_OUTCOMES = [
  "returned",
  "stayed",
  "exited",
  "completed",
  "abandoned",
  "accepted",
  "declined",
  "cancelled",
] as const;

/** Honest delivery states. A queued write is never reported as sent. */
export const LEARNER_DELIVERY_STATES = ["sent", "queued", "failed"] as const;

/**
 * The union `from` and `to` accept: a response method, a focus state, a
 * presentation mode or a surface id. Every transition this plane records is
 * between two members of one of those closed sets.
 */
export const LEARNER_TRANSITION_VALUES = [
  ...RESPONSE_METHODS,
  ...FOCUS_STATES,
  ...LEARNER_MODES,
  ...LEARNER_SURFACE_IDS,
] as const;

/* -------------------------------------------------------------------------- */
/*                              Structural bounds                             */
/* -------------------------------------------------------------------------- */

/**
 * Bounded opaque identifier. Lowercase, underscore separated, at most 41
 * characters. A tutor slug, an interest slug, a preference key or a why code
 * fits. A sentence, a name, a message or a URL does not: no spaces, no
 * punctuation, no capitals, no digits leading.
 */
const IDENTIFIER_RE = /^[a-z][a-z0-9_]{0,40}$/;
/** Client idempotency key, the server dedup anchor. */
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{8,80}$/;
/** Which build emitted the batch. Not an identity, not a device fingerprint. */
const SURFACE_RE = /^(web|mobile)$/;

const isMember = (set: readonly string[]) => (v: unknown) =>
  typeof v === "string" && set.includes(v);
const isBoundedInt = (max: number) => (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;

/**
 * The ONLY properties a learner event may carry, with their validators.
 *
 * Everything else is structurally unrepresentable: learner or family names,
 * dates of birth, diagnoses, IEP text, support levels, grades, answers,
 * scores, tutor conversation, transcripts, audio or image references, raw
 * durations, coordinates, URLs and any free text. Unknown keys are rejected
 * (not stripped), and the ban list below gives the sensitive categories their
 * own reason code.
 */
export const ALLOWED_EVENT_PROPS: Record<string, (v: unknown) => boolean> = {
  support: isMember(["access", "hint", "representation", "worked-example", "walkthrough"]),
  latency: isMember(["lt_50ms", "lt_100ms", "lt_250ms", "lt_500ms", "lt_1s", "lt_2s", "lt_5s", "gte_5s"]),
  state: isMember(LEARNER_STATE_VALUES),
  mode: isMember(LEARNER_MODES),
  band: isMember(LEARNER_BANDS),
  kind: isMember(LEARNER_KIND_VALUES),
  tool: isMember(REGULATION_TOOLS),
  id: isMember(SUPPORT_ITEM_IDS),
  from: isMember(LEARNER_TRANSITION_VALUES),
  to: isMember(LEARNER_TRANSITION_VALUES),
  reason: isMember(LEARNER_REASON_CODES),
  method: isMember(RESPONSE_METHODS),
  action: isMember(INTEREST_ACTIONS),
  bucket: isMember(DURATION_BUCKETS),
  representation: isMember(SUPPORT_REPRESENTATIONS),
  delivery: isMember(LEARNER_DELIVERY_STATES),
  scope: isMember(FOCUS_SCOPES),
  outcome: isMember(LEARNER_OUTCOMES),
  // Evidence Program M0 closed enums (all coarse, none identity-bearing).
  entry: isMember(SESSION_ENTRY_KINDS),
  trigger: isMember(ADULT_RESCUE_TRIGGERS),
  foundVia: isMember(SUPPORT_FOUND_VIA),
  honored: isMember(OPT_OUT_HONORED),
  at: isMember(ASSISTIVE_TECHNOLOGIES),
  // Bounded opaque identifiers. Closed elsewhere in the product (tutor
  // registry, interest slugs, preference keys, why codes); bounded here.
  tutor: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  item: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  key: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  why: (v) => typeof v === "string" && IDENTIFIER_RE.test(v),
  // Bounded integers. Structural counts the learner already sees on screen,
  // never a score, never a duration.
  step: isBoundedInt(500),
  total: isBoundedInt(500),
  rung: isBoundedInt(20),
  count: isBoundedInt(1000),
  depth: isBoundedInt(1000),
  attempt: isBoundedInt(100),
};

/**
 * Key-name fragments that must NEVER appear in a learner event.
 *
 * The first block is inherited verbatim from the product-analytics contract.
 * The second is the learner-plane extension: person words, anything that could
 * carry prose, clinical or placement vocabulary (`level`, `grade`, `mastery`),
 * raw-duration escape hatches, and the generic `detail` / `value` / `raw`
 * catch-alls that free text always tries to arrive through. Checked as
 * substrings of the lowercased key, so `learnerName`, `child_note` and
 * `chatTranscript` all trip it. Unknown keys are already rejected; these
 * produce a distinct, greppable reason so a violation is triaged as the policy
 * breach it is rather than as a typo.
 */
export const PROHIBITED_KEY_FRAGMENTS = [
  // Inherited from @/lib/product-analytics.
  "name", "email", "phone", "birth", "dob", "age", "diagnos", "disabilit",
  "iep", "answer", "score", "message", "transcript", "audio", "image",
  "photo", "document", "freetext", "free_text", "text", "idfa", "gaid",
  "advertising", "fingerprint", "prompt", "response", "address",
  // Learner-plane extension: people.
  "learner", "child", "student", "pupil", "guardian", "parent", "caregiver",
  "teacher", "therapist", "user", "subject", "nickname", "initials",
  // Learner-plane extension: anything that can carry prose.
  "note", "comment", "chat", "utterance", "speech", "caption", "content",
  "title", "label", "query", "search", "url", "href", "path", "detail",
  "value", "raw", "free",
  // Learner-plane extension: clinical, placement and evaluative vocabulary.
  "grade", "level", "mastery", "accuracy", "correct", "percent",
  // Learner-plane extension: device, location and credential identifiers.
  "location", "latitude", "longitude", "serial", "imei", "device",
  "token", "secret", "password", "pin",
  // Learner-plane extension: raw-duration escape hatches (use `bucket`).
  "millis", "seconds", "elapsed", "duration",
] as const;

export interface LearnerAnalyticsEvent {
  name: LearnerEventName;
  /** Client timestamp, ISO-8601. */
  at: string;
  /** Client-minted idempotency key, the server dedup anchor. */
  idempotencyKey: string;
  props?: Record<string, string | number>;
}

/**
 * The wire batch. Note what is absent by construction: no learner id, no
 * tenant id, no session id, no device id, no locale. The server derives the
 * subject from the authenticated learner session.
 */
export interface LearnerAnalyticsBatch {
  schemaVersion: number;
  surface: "web" | "mobile";
  events: LearnerAnalyticsEvent[];
  /** Optional coarse session-capability hint (deviceClass, inputMethod). */
  session?: LearnerSessionHint;
}

/** Hard caps. The route enforces the byte cap BEFORE parsing event contents. */
export const LEARNER_ANALYTICS_LIMITS = {
  maxBodyBytes: 32 * 1024,
  maxEventsPerBatch: 25,
  maxPropsPerEvent: 8,
} as const;

/** Top-level batch keys. Anything else refuses the batch (strict body). */
const BATCH_KEYS: readonly string[] = ["schemaVersion", "surface", "events", "session"];
/** Per-event keys. Anything else refuses the batch. */
const EVENT_KEYS: readonly string[] = ["name", "at", "idempotencyKey", "props"];

export interface LearnerBatchValidation {
  ok: boolean;
  /** Machine-readable reason codes, safe to log, free of payload content. */
  problems: string[];
  /** The validated events, only when ok. */
  events: LearnerAnalyticsEvent[];
}

/**
 * Full structural validation, shared by the client (pre-send) and the server
 * (always). Rejection is TOTAL per batch.
 *
 * Strictness is the point: an unknown top-level key is refused, which is what
 * makes "the payload cannot carry identity" a structural guarantee rather than
 * a convention. A batch that tries to name its own learner is a 400, and the
 * row that lands is always identified by the session instead.
 */
export function validateLearnerEventBatch(input: unknown): LearnerBatchValidation {
  const problems: string[] = [];
  const b = input as Partial<LearnerAnalyticsBatch> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) {
    return { ok: false, problems: ["not_an_object"], events: [] };
  }
  for (const k of Object.keys(b)) {
    if (!BATCH_KEYS.includes(k)) {
      const lower = k.toLowerCase();
      const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
      problems.push(banned ? `batch_prohibited_key_${banned}` : "batch_unknown_key");
    }
  }
  if (b.schemaVersion !== LEARNER_ANALYTICS_SCHEMA_VERSION) problems.push("schema_version");
  if (typeof b.surface !== "string" || !SURFACE_RE.test(b.surface)) problems.push("surface");
  if (!Array.isArray(b.events) || b.events.length === 0) problems.push("events_empty");
  else if (b.events.length > LEARNER_ANALYTICS_LIMITS.maxEventsPerBatch) problems.push("events_over_cap");

  // Optional session-capability hint: closed keys, closed enum values only. A
  // stray key or an out-of-enum value refuses the whole batch, exactly like an
  // event does, so the hint can never become a free-text or identity channel.
  if (b.session !== undefined) {
    const s = b.session as unknown;
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      problems.push("session_shape");
    } else {
      for (const k of Object.keys(s as Record<string, unknown>)) {
        // The two known hint keys are exempt from the substring ban: `deviceClass`
        // legitimately contains "device" yet is a closed, coarse, non-identifying
        // field. Every OTHER key is checked, so a smuggled identity key still trips.
        if (SESSION_HINT_KEYS.includes(k)) continue;
        const lower = k.toLowerCase();
        const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
        problems.push(banned ? `session_prohibited_key_${banned}` : "session_unknown_key");
      }
      const hint = s as Record<string, unknown>;
      if (hint.deviceClass !== undefined && !(SESSION_DEVICE_CLASSES as readonly string[]).includes(hint.deviceClass as string)) {
        problems.push("session_invalid_value_deviceClass");
      }
      if (hint.inputMethod !== undefined && !(SESSION_INPUT_METHODS as readonly string[]).includes(hint.inputMethod as string)) {
        problems.push("session_invalid_value_inputMethod");
      }
    }
  }

  const events: LearnerAnalyticsEvent[] = [];
  if (Array.isArray(b.events)) {
    for (const [i, e] of b.events.entries()) {
      if (!e || typeof e !== "object" || Array.isArray(e)) {
        problems.push(`event_${i}_shape`);
        continue;
      }
      for (const k of Object.keys(e as unknown as Record<string, unknown>)) {
        if (!EVENT_KEYS.includes(k)) {
          const lower = k.toLowerCase();
          const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
          problems.push(banned ? `event_${i}_prohibited_key_${banned}` : `event_${i}_unknown_key`);
        }
      }
      const ev = e as LearnerAnalyticsEvent;
      if (!(LEARNER_EVENT_NAMES as readonly string[]).includes(ev.name)) {
        problems.push(`event_${i}_unknown_name`);
        continue;
      }
      if (typeof ev.at !== "string" || Number.isNaN(Date.parse(ev.at))) problems.push(`event_${i}_at`);
      if (typeof ev.idempotencyKey !== "string" || !IDEMPOTENCY_RE.test(ev.idempotencyKey)) {
        problems.push(`event_${i}_idempotency`);
      }
      const props = ev.props;
      if (props != null && (typeof props !== "object" || Array.isArray(props))) {
        problems.push(`event_${i}_props_shape`);
        continue;
      }
      const bag = (props ?? {}) as Record<string, unknown>;
      const keys = Object.keys(bag);
      if (keys.length > LEARNER_ANALYTICS_LIMITS.maxPropsPerEvent) {
        problems.push(`event_${i}_props_over_cap`);
      }
      for (const k of keys) {
        const lower = k.toLowerCase();
        const banned = PROHIBITED_KEY_FRAGMENTS.find((frag) => lower.includes(frag));
        if (banned) {
          problems.push(`event_${i}_prohibited_key_${banned}`);
          continue;
        }
        const check = ALLOWED_EVENT_PROPS[k];
        if (!check) {
          problems.push(`event_${i}_unknown_key`);
          continue;
        }
        if (!check(bag[k])) problems.push(`event_${i}_invalid_value_${k}`);
      }
      events.push(ev);
    }
  }
  return { ok: problems.length === 0, problems, events: problems.length === 0 ? events : [] };
}

/** Bucket a raw duration for transmission. Raw millis never leave the device. */
export function learnerDurationBucket(ms: number): (typeof DURATION_BUCKETS)[number] {
  if (!Number.isFinite(ms) || ms < 5_000) return "lt_5s";
  if (ms < 30_000) return "lt_30s";
  if (ms < 120_000) return "lt_2m";
  if (ms < 300_000) return "lt_5m";
  if (ms < 900_000) return "lt_15m";
  return "gte_15m";
}

/* -------------------------------------------------------------------------- */
/*                                  Transport                                 */
/* -------------------------------------------------------------------------- */

/**
 * Persistence adapter. Structurally the offline layer's KeyValueStore, so
 * apps/mobile passes its SecureStore-backed `secureKeyValueStore` straight in
 * (apps/mobile/src/lib/secureStorage.ts), exactly as the lesson-shell outbox
 * and offline queue are injected today. Web defaults to a guarded localStorage
 * adapter; a browser with storage blocked degrades to memory-only, never to a
 * thrown error.
 */
export type LearnerAnalyticsStore = KeyValueStore;

export const LEARNER_ANALYTICS_QUEUE_KEY = "aivo.learner-analytics.queue.v1";
export const LEARNER_ANALYTICS_PATH = "/api/learner-analytics";

/** Bounded queue. Beyond the cap the OLDEST events drop: recent signal wins. */
const MAX_QUEUE = 200;
/** Events per POST. Must stay at or under LEARNER_ANALYTICS_LIMITS.maxEventsPerBatch. */
const MAX_BATCH = 20;
/** Bounded offline retention. A stale queue is dropped, not shipped. */
const OFFLINE_TTL_MS = 72 * 3_600_000;

export interface LearnerAnalyticsConfig {
  /** Which build is emitting. The batch carries this, nothing more. */
  surface: "web" | "mobile";
  /** Separate aggregate sink; never enters the learner-scoped durable queue. */
  performance?: StagePerformanceOptions;
  /** Injected persistence. Omit on web to use the guarded localStorage adapter. */
  store?: LearnerAnalyticsStore | null;
  /** Injected fetch (device fetch on mobile, a fake in tests). */
  fetchFn?: typeof fetch;
  /** Absolute API origin. Empty string means same-origin, the web default. */
  apiBase?: string;
  /** Extra request headers, e.g. the mobile Bearer token. Never identity in the body. */
  headers?: () => Record<string, string>;
  /** Background flush cadence in ms. Null or 0 disables the timer. */
  autoFlushMs?: number | null;
  /**
   * Optional coarse session-capability hint (deviceClass, inputMethod) the
   * server uses for cohort segmentation. Never identity; the sensitive cohort
   * dimensions are attached server-side from governed data regardless.
   */
  session?: LearnerSessionHint;
}

interface TransportState {
  cfg: LearnerAnalyticsConfig;
  store: LearnerAnalyticsStore | null;
  queue: LearnerAnalyticsEvent[];
  /** Last reported connectivity, so offline_state fires on transitions only. */
  connectivity: "online" | "offline";
  /** True while a queued batch is awaiting replay, so reconciliation is honest. */
  awaitingReplay: boolean;
  timer: ReturnType<typeof setInterval> | null;
  flushing: boolean;
  /** Reentrancy guard: transport self-reports must not recurse. */
  reporting: boolean;
  /** One overflow report per burst, so the drop report cannot itself flood. */
  overflowReported: boolean;
}

let state: TransportState | null = null;
let performanceConfig: StagePerformanceOptions | undefined;
let performanceReporter: ReturnType<typeof createStagePerformanceReporter> | null = null;

export function trackStagePerformance(event: PerfEvent, phaseKey: string): boolean {
  try {
    if (!state || (state.cfg.surface === "web" ? event.surface !== "next-web" : event.surface === "next-web")) return false;
    return performanceReporter?.report(event, phaseKey) ?? false;
  } catch { return false; }
}

const ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

/** 32-char url-safe key. Uses crypto when present, Math.random otherwise. */
function mintIdempotencyKey(): string {
  try {
    const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
    if (c && typeof c.getRandomValues === "function") {
      const bytes = c.getRandomValues(new Uint8Array(32));
      let out = "";
      for (let i = 0; i < bytes.length; i++) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
      return out;
    }
  } catch {
    /* fall through to the arithmetic mint */
  }
  let out = "";
  for (let i = 0; i < 32; i++) out += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
  return out;
}

/** Guarded localStorage adapter. Returns null when there is no usable storage. */
function defaultWebStore(): LearnerAnalyticsStore | null {
  try {
    if (typeof window === "undefined") return null;
    const ls = window.localStorage;
    if (!ls) return null;
    return {
      async getItem(key) {
        try {
          return ls.getItem(key);
        } catch {
          return null;
        }
      },
      async setItem(key, value) {
        try {
          ls.setItem(key, value);
        } catch {
          /* quota or blocked storage: memory-only is still a valid queue */
        }
      },
      async removeItem(key) {
        try {
          ls.removeItem(key);
        } catch {
          /* see above */
        }
      },
    };
  } catch {
    return null;
  }
}

function isOffline(): boolean {
  try {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  } catch {
    return false;
  }
}

function persist(s: TransportState): void {
  if (!s.store) return;
  void (async () => {
    try {
      await s.store?.setItem(LEARNER_ANALYTICS_QUEUE_KEY, JSON.stringify(s.queue));
    } catch {
      /* best effort: lost telemetry is never lost product */
    }
  })();
}

/**
 * Enqueue one already-shaped event. Bounded, drop-OLDEST, deduped by
 * idempotency key so a double call from a re-rendering component is a no-op.
 */
function enqueue(s: TransportState, event: LearnerAnalyticsEvent): void {
  if (s.queue.some((q) => q.idempotencyKey === event.idempotencyKey)) return;
  s.queue.push(event);
  if (s.queue.length > MAX_QUEUE) {
    const dropped = s.queue.length - MAX_QUEUE;
    s.queue.splice(0, dropped);
    // One report per overflow burst. A per-drop report would evict the very
    // events it is reporting on, one for one, until the queue held nothing else.
    if (!s.overflowReported) {
      s.overflowReported = true;
      report(s, "reconciliation_state", { state: "dropped", reason: "queue_overflow", count: dropped });
    }
  }
  persist(s);
}

/**
 * Transport self-reporting. The offline queue and its reconciliation are
 * themselves reportable events, so the pipeline can answer "how often did a
 * learner's device hold telemetry" without any surface having to guess. The
 * reentrancy guard keeps a self-report from triggering another self-report.
 */
function report(
  s: TransportState,
  name: LearnerEventName,
  props: Record<string, string | number>,
): void {
  if (s.reporting) return;
  s.reporting = true;
  try {
    const event: LearnerAnalyticsEvent = {
      name,
      at: new Date().toISOString(),
      idempotencyKey: mintIdempotencyKey(),
      props,
    };
    if (s.queue.some((q) => q.idempotencyKey === event.idempotencyKey)) return;
    s.queue.push(event);
    if (s.queue.length > MAX_QUEUE) s.queue.splice(0, s.queue.length - MAX_QUEUE);
    persist(s);
  } catch {
    /* self-reporting must never break the pipeline it reports on */
  } finally {
    s.reporting = false;
  }
}

function markOffline(s: TransportState, reason: "network" | "offline"): void {
  s.awaitingReplay = true;
  if (s.connectivity === "offline") return;
  s.connectivity = "offline";
  report(s, "offline_state", { state: "offline", reason, depth: Math.min(s.queue.length, 1000) });
}

function markOnline(s: TransportState, sent: number): void {
  const wasOffline = s.connectivity === "offline";
  s.connectivity = "online";
  if (!wasOffline && !s.awaitingReplay) return;
  s.awaitingReplay = false;
  report(s, "reconciliation_state", { state: "reconciled", count: Math.min(sent, 1000) });
}

/** Rehydrate the durable queue, dropping anything past the bounded TTL. */
async function restore(s: TransportState): Promise<void> {
  if (!s.store) return;
  try {
    const raw = await s.store.getItem(LEARNER_ANALYTICS_QUEUE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const cutoff = Date.now() - OFFLINE_TTL_MS;
    let expired = 0;
    for (const e of parsed as LearnerAnalyticsEvent[]) {
      if (!e || typeof e !== "object" || typeof e.at !== "string") continue;
      if (Date.parse(e.at) < cutoff) {
        expired += 1;
        continue;
      }
      if (!s.queue.some((q) => q.idempotencyKey === e.idempotencyKey)) s.queue.push(e);
    }
    if (s.queue.length > MAX_QUEUE) s.queue.splice(0, s.queue.length - MAX_QUEUE);
    if (expired > 0) {
      report(s, "reconciliation_state", { state: "expired", count: Math.min(expired, 1000) });
    }
    persist(s);
  } catch {
    /* corrupt store: start clean rather than crash a learner surface */
  }
}

/**
 * Configure the learner analytics client. Idempotent, never throws.
 *
 * Web callers pass `{ surface: "web" }` and get the guarded localStorage
 * adapter. Mobile passes `{ surface: "mobile", store: secureKeyValueStore,
 * apiBase: apiUrl(""), headers: authHeaders }` so the queue survives an app
 * kill and the SERVER can resolve the learner from the Bearer token.
 */
export function configureLearnerAnalytics(cfg: LearnerAnalyticsConfig): void {
  try {
    if (performanceConfig !== cfg.performance) {
      performanceConfig = cfg.performance;
      performanceReporter = cfg.performance ? createStagePerformanceReporter(cfg.performance) : null;
    }
    const store = cfg.store === undefined ? defaultWebStore() : cfg.store;
    if (state) {
      state.cfg = cfg;
      state.store = store;
    } else {
      state = {
        cfg,
        store,
        queue: [],
        connectivity: isOffline() ? "offline" : "online",
        awaitingReplay: false,
        timer: null,
        flushing: false,
        reporting: false,
        overflowReported: false,
      };
    }
    const s = state;
    void restore(s);
    const cadence = cfg.autoFlushMs === undefined ? 10_000 : cfg.autoFlushMs;
    if (cadence && !s.timer) {
      s.timer = setInterval(() => {
        void flushLearnerAnalytics();
      }, cadence);
      // Node and React Native both expose unref only on Node timers; a
      // background flush must never hold a test process open.
      const t = s.timer as unknown as { unref?: () => void };
      if (typeof t.unref === "function") t.unref();
    }
  } catch {
    /* analytics must never break startup */
  }
}

/**
 * Enqueue one learner event. Synchronous, bounded, never throws.
 *
 * The call is a no-op until `configureLearnerAnalytics` has run, which keeps
 * server-rendered passes and native cold starts silent instead of queueing
 * events no transport will ever own.
 */
export function trackLearnerEvent(
  name: LearnerEventName,
  props: Record<string, string | number> = {},
): void {
  try {
    const s = state;
    if (!s) return;
    enqueue(s, {
      name,
      at: new Date().toISOString(),
      idempotencyKey: mintIdempotencyKey(),
      props,
    });
  } catch {
    /* swallow: a learner surface never crashes on telemetry */
  }
}

/** Pending events across all sessions of this device. */
export function pendingLearnerAnalyticsCount(): number {
  return state ? state.queue.length : 0;
}

/** The queue as it stands, for tests and honest offline indicators. */
export function learnerAnalyticsQueueSnapshot(): readonly LearnerAnalyticsEvent[] {
  return state ? [...state.queue] : [];
}

type SendOutcome = "delivered" | "refused" | "retry";

async function send(s: TransportState, events: LearnerAnalyticsEvent[]): Promise<SendOutcome> {
  const doFetch = s.cfg.fetchFn ?? (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return "retry";
  const body: LearnerAnalyticsBatch = {
    schemaVersion: LEARNER_ANALYTICS_SCHEMA_VERSION,
    surface: s.cfg.surface,
    events,
    ...(s.cfg.session ? { session: s.cfg.session } : {}),
  };
  try {
    const res = await doFetch(`${s.cfg.apiBase ?? ""}${LEARNER_ANALYTICS_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(s.cfg.headers?.() ?? {}) },
      body: JSON.stringify(body),
    });
    if (res.ok) return "delivered";
    // 429 is a retry-later signal with a retry-after header, not a poisoned
    // batch: requeue it. Every other 4xx means this exact payload can never
    // be accepted, so DROP it. Requeueing a refused batch would wedge the
    // queue behind it forever and take every later event down with it.
    if (res.status === 429) return "retry";
    if (res.status >= 400 && res.status < 500) return "refused";
    return "retry";
  } catch {
    return "retry";
  }
}

/**
 * Flush one batch. Fire-and-forget safe, never throws.
 *
 * 2xx confirms and the events leave the queue. 4xx (bar 429) drops the
 * poisoned batch and reports it. 5xx, 429 and network failures requeue at the
 * FRONT so ordering survives, and mark the device offline so the next
 * successful flush can report the reconciliation honestly.
 */
export async function flushLearnerAnalytics(): Promise<{ sent: number; kept: number }> {
  const s = state;
  if (!s) return { sent: 0, kept: 0 };
  if (s.flushing) return { sent: 0, kept: s.queue.length };
  if (s.queue.length === 0) return { sent: 0, kept: 0 };
  if (isOffline()) {
    markOffline(s, "offline");
    return { sent: 0, kept: s.queue.length };
  }
  s.flushing = true;
  try {
    const batch = s.queue.slice(0, MAX_BATCH);
    const outcome = await send(s, batch);
    const keys = new Set(batch.map((e) => e.idempotencyKey));
    if (outcome === "delivered") {
      s.queue = s.queue.filter((e) => !keys.has(e.idempotencyKey));
      s.overflowReported = false;
      persist(s);
      markOnline(s, batch.length);
      return { sent: batch.length, kept: s.queue.length };
    }
    if (outcome === "refused") {
      s.queue = s.queue.filter((e) => !keys.has(e.idempotencyKey));
      report(s, "reconciliation_state", {
        state: "dropped",
        reason: "poisoned_batch",
        count: Math.min(batch.length, 1000),
      });
      persist(s);
      return { sent: 0, kept: s.queue.length };
    }
    markOffline(s, "network");
    persist(s);
    return { sent: 0, kept: s.queue.length };
  } catch {
    return { sent: 0, kept: s.queue.length };
  } finally {
    s.flushing = false;
  }
}

/** Test and sign-out reset hook. Clears the in-memory queue and the timer. */
export function _resetLearnerAnalytics(): void {
  if (state?.timer) clearInterval(state.timer);
  state = null;
  performanceConfig = undefined;
  performanceReporter = null;
}
