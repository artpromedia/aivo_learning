/**
 * Closed marketing-event schema — the ONE runtime source of truth shared by the
 * browser tracker (./analytics.ts) and the first-party collector endpoint
 * (/api/marketing/collect). The client `MarketingEvent` type is DERIVED from
 * this schema (see the bottom of the file), so there is no second, hand-kept
 * compile-time union that can drift from what the server accepts.
 *
 * Contract (R11):
 *   - event membership is an OWN-property lookup in a closed set: inherited
 *     names (`constructor`, `toString`, `__proto__`, …) are unknown events;
 *   - every event declares EXACT required and optional fields; a missing
 *     required field, an unknown field, or too many fields rejects the event;
 *   - every field is an event-specific enum, a bounded integer, or a
 *     catalogued attribution id. There are NO free-text fields: a route is an
 *     approved static marketing route id, a placement is a catalogued CTA
 *     placement, a campaign/partner is a catalogued attribution id;
 *   - keys matching the sensitive denylist are rejected by name. The single
 *     documented carve-out is `trust_document_requested.document`, which is an
 *     enum of PUBLIC trust resources (dpa/security/subprocessors/accessibility)
 *     — the denylist itself is unchanged, so no learner document can ride in;
 *   - rejection reasons are CONSTANT codes. No client-controlled field name or
 *     value is ever echoed into a reason, a log line or an error body.
 * Anything else is DROPPED (4xx at the endpoint) — never stored, never thrown.
 */
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";

/* ───────────────────────── catalogs (closed vocabularies) ───────────────────────── */

/**
 * Approved STATIC marketing route ids a page view may report. Every entry is a
 * public page under `src/app/(marketing)` or `src/app/(campaign)` with no
 * dynamic segment (the schema test proves that against the file tree). A
 * learner/parent/IEP URL is not a marketing route and can never be accepted.
 */
export const MARKETING_ROUTE_IDS = [
  "/",
  "/start",
  "/about",
  "/accessibility",
  "/aivo-pad",
  "/aivo-pad/reserve",
  "/aivo-pad/thank-you",
  "/blog",
  "/careers",
  "/contact",
  "/cookie",
  "/coppa",
  "/delete-account",
  "/families",
  "/families/get-started",
  "/families/homeschool",
  "/families/iep-support",
  "/families/pricing",
  "/families/recover",
  "/educators",
  "/families/welcome-back",
  "/family-experiences",
  "/features",
  "/ferpa",
  "/focus",
  "/for-districts",
  "/for-families",
  "/for-iep-integration",
  "/for-schools",
  "/for-special-education",
  "/functioning-levels",
  "/how-it-works",
  "/institutions",
  "/institutions/discovery",
  "/institutions/implementation",
  "/institutions/pilots",
  "/institutions/providers",
  "/institutions/schools-districts",
  "/institutions/special-education",
  "/partners",
  "/partners/enquiry",
  "/partners/foundations",
  "/partners/government",
  "/partners/referral",
  "/partners/research",
  "/platform",
  "/platform/iep-support",
  "/platform/insights",
  "/platform/learner-profile",
  "/platform/teams",
  "/platform/tour",
  "/pricing",
  "/privacy",
  "/security",
  "/terms",
  "/testimonials",
  "/trust",
  "/trust/accessibility",
  "/trust/ai-governance",
  "/trust/evidence",
  "/trust/privacy-child-data",
  "/trust/security",
  "/tutors",
  "/virtual-brain",
  "/why-aivo",
] as const;
export type MarketingRouteId = (typeof MARKETING_ROUTE_IDS)[number];

/** The partner-programme pages `partner_page_viewed` may report (a subset of the route ids). */
export const PARTNER_ROUTE_IDS = [
  "/partners",
  "/partners/enquiry",
  "/partners/foundations",
  "/partners/government",
  "/partners/referral",
  "/partners/research",
] as const satisfies readonly MarketingRouteId[];
export type PartnerRouteId = (typeof PARTNER_ROUTE_IDS)[number];

/** Catalogued CTA placements for `family_signup_started.from` — one id per rendered CTA slot. */
export const SIGNUP_PLACEMENTS = [
  "homepage_hero",
  "homepage_faq",
  "get_started",
  "product_tour_free",
  "product_tour_next",
  "start_hero",
  "start_band",
  "start_topbar",
] as const;
export type SignupPlacement = (typeof SIGNUP_PLACEMENTS)[number];

/**
 * Recognised campaign ids. Attribution is a CATALOG lookup, not a pattern:
 * a value that is not listed here is dropped by the client and rejected by the
 * server, so an arbitrary `?utm_campaign=` string — however well-formed — can
 * never become an analytics fact. Add an id here when a campaign is issued;
 * ids are opaque labels and never encode a person.
 */
export const RECOGNIZED_CAMPAIGN_IDS = ["AIVO_US_FAMILIES_FREE_TEST_01"] as const;
export type CampaignId = (typeof RECOGNIZED_CAMPAIGN_IDS)[number];

/**
 * Recognised partner-referral ids: today the four partner-programme tracks the
 * site publishes. Individual partner organisations receive server-issued ids
 * that are added here; a `?partner=` / `?ref=` value outside this catalog is
 * dropped, never forwarded.
 */
export const RECOGNIZED_PARTNER_IDS = ["foundations", "government", "research", "referral"] as const;
export type PartnerId = (typeof RECOGNIZED_PARTNER_IDS)[number];

export const AUDIENCE_PATHS = ["family", "institution", "partner"] as const;
export type AudiencePath = (typeof AUDIENCE_PATHS)[number];
export const PLAN_SLUGS = ["free", "pro", "premium", "enterprise"] as const;
export type PlanSlug = (typeof PLAN_SLUGS)[number];
export const PILOT_TYPES = ["readiness", "outcomes", "undecided"] as const;
export type PilotType = (typeof PILOT_TYPES)[number];
export const RETURN_COHORTS = ["a", "b", "c", "d", "e", "f"] as const;
export type ReturnCohort = (typeof RETURN_COHORTS)[number];
/** Where a store action was activated. Closed set — never a free-form route. */
export const APP_DOWNLOAD_SURFACES = ["homepage_final_cta", "marketing_footer", "mobile_nav", "auth"] as const;
export type AppDownloadSurface = (typeof APP_DOWNLOAD_SURFACES)[number];
/** Public trust resources a visitor can request. NOT learner documents — see SENSITIVE_KEY_RE. */
export const TRUST_DOCUMENTS = ["dpa", "security", "subprocessors", "accessibility"] as const;
export type TrustDocument = (typeof TRUST_DOCUMENTS)[number];

/**
 * Product-tour step numbers (ProductTour.TOUR_STEPS has 7 entries; the schema
 * test pins the count and the contiguity). Spelled out as a literal tuple so
 * the derived client type is `1 | … | 7`, not `number`.
 */
export const TOUR_STEP_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;
export type TourStepNumber = (typeof TOUR_STEP_NUMBERS)[number];
export const TOUR_STEP_MAX = 7;
/** Institutional intake has two steps — literal tuple for the same reason. */
export const FORM_STEP_NUMBERS = [1, 2] as const;
export type FormStepNumber = (typeof FORM_STEP_NUMBERS)[number];
export const FORM_STEP_MAX = 2;
/** A trial extension is a small number of days. */
export const TRIAL_EXTENSION_DAYS_MAX = 90;
/** Client timestamp bounds (ms since epoch): 2020-09-13 .. 2100-01-01. */
export const TS_MIN = 1_600_000_000_000;
export const TS_MAX = 4_102_444_800_000;

/* ───────────────────────── field specs ───────────────────────── */

export interface EnumSpec<V extends readonly string[] = readonly string[]> {
  readonly kind: "enum";
  readonly values: V;
}
/**
 * Bounded integer. `V` is the derived client type: `number` for an open range
 * built with `int(min, max)`, or the literal union of a small closed range
 * built with `intOf([1, 2] as const)` — so callers keep compile-time precision
 * (e.g. `step: 1 | 2`) while the server applies the same runtime bound.
 */
export interface IntSpec<V extends number = number> {
  readonly kind: "int";
  readonly min: number;
  readonly max: number;
  /** Present for a small closed range: the exact values (runtime checks membership, not only min..max). */
  readonly values?: readonly V[];
}
/** Attribution ids are enums too, but rejected with their own reason code. */
export interface AttributionSpec<V extends readonly string[] = readonly string[]> {
  readonly kind: "attribution";
  readonly values: V;
}
export type FieldSpec = EnumSpec | IntSpec | AttributionSpec;
export type FieldValue<S> = S extends EnumSpec<infer V>
  ? V[number]
  : S extends AttributionSpec<infer V>
    ? V[number]
    : S extends IntSpec<infer V>
      ? V
      : never;

const en = <const V extends readonly string[]>(values: V): EnumSpec<V> => ({ kind: "enum", values });
const int = (min: number, max: number): IntSpec<number> => ({ kind: "int", min, max });
/** A small closed integer range spelled out, so the derived client type is its literal union. */
const intOf = <const V extends readonly [number, ...number[]]>(values: V): IntSpec<V[number]> => ({
  kind: "int",
  min: Math.min(...values),
  max: Math.max(...values),
  values,
});
const attribution = <const V extends readonly string[]>(values: V): AttributionSpec<V> => ({ kind: "attribution", values });

type FieldMap = Readonly<Record<string, FieldSpec>>;
type NoFields = Readonly<Record<never, FieldSpec>>;
export interface EventSpec<R extends FieldMap = FieldMap, O extends FieldMap = FieldMap> {
  readonly required: R;
  readonly optional: O;
}
const NONE: NoFields = Object.freeze({});
function evt<R extends FieldMap = NoFields, O extends FieldMap = NoFields>(required?: R, optional?: O): EventSpec<R, O> {
  return { required: (required ?? NONE) as R, optional: (optional ?? NONE) as O };
}

/** Fields every event may carry: a client timestamp and catalogued attribution. */
export const COMMON_OPTIONAL_FIELDS = {
  ts: int(TS_MIN, TS_MAX),
  campaign: attribution(RECOGNIZED_CAMPAIGN_IDS),
  partner: attribution(RECOGNIZED_PARTNER_IDS),
} as const;

/**
 * eventName → exact field contract. Event list of record for marketing
 * (docs/privacy/marketing-analytics-collector.md). Adding an event means
 * adding a row here — the client type, the server validator and the tests all
 * follow.
 */
export const MARKETING_EVENTS = {
  // Acquisition
  landing_page_viewed: evt({ route: en(MARKETING_ROUTE_IDS) }),
  audience_selected: evt({ path: en(AUDIENCE_PATHS) }),
  campaign_source: evt({ campaign: attribution(RECOGNIZED_CAMPAIGN_IDS) }),
  partner_referral_source: evt({ partner: attribution(RECOGNIZED_PARTNER_IDS) }),
  product_tour_opened: evt(),
  tour_step_viewed: evt({ step: intOf(TOUR_STEP_NUMBERS) }),
  pricing_viewed: evt({ surface: en(["family", "institutional", "hub"]) }),
  plan_selected: evt({ plan: en(PLAN_SLUGS) }),
  institutional_pilot_viewed: evt(),
  partner_page_viewed: evt({ route: en(PARTNER_ROUTE_IDS) }),
  // Family conversion
  family_signup_started: evt({ from: en(SIGNUP_PLACEMENTS) }),
  signup_handoff_completed: evt(),
  account_verified: evt(),
  learner_setup_started: evt(),
  baseline_completed: evt(),
  first_recommendation_viewed: evt(),
  first_tutor_session_completed: evt(),
  third_tutor_session_completed: evt(),
  first_parent_progress_summary_viewed: evt(),
  annual_plan_selected: evt({ plan: en(PLAN_SLUGS) }),
  referral_shared: evt({ channel: en(["link", "email", "native_share"]) }),
  referral_converted: evt(),
  // Institutional conversion
  institutional_form_started: evt(),
  form_step_completed: evt({ step: intOf(FORM_STEP_NUMBERS) }),
  form_submitted: evt({ pilot: en(PILOT_TYPES) }),
  discovery_scheduled: evt(),
  pilot_type_selected: evt({ pilot: en(PILOT_TYPES) }),
  trust_document_requested: evt({ document: en(TRUST_DOCUMENTS) }),
  // Service recovery
  recovery_page_viewed: evt(undefined, { cohort: en(RETURN_COHORTS) }),
  access_recovery_started: evt(),
  access_recovered: evt(),
  recovery_failed: evt(),
  trial_extension_confirmed: evt({ days: int(1, TRIAL_EXTENSION_DAYS_MAX) }),
  // Mobile app discovery. `locale` is the UI locale code, never a user
  // attribute; the store URL itself is deliberately NOT a property.
  app_download_click: evt({
    store: en(["apple", "google"]),
    surface: en(APP_DOWNLOAD_SURFACES),
    locale: en(SUPPORTED_LOCALES),
  }),
} as const;

export type MarketingEventName = keyof typeof MARKETING_EVENTS;
export const MARKETING_EVENT_NAMES = Object.keys(MARKETING_EVENTS) as readonly MarketingEventName[];
/** Own-property membership — a `Set` has no prototype chain to walk. */
const EVENT_NAME_SET: ReadonlySet<string> = new Set(MARKETING_EVENT_NAMES);

/* ───────────────────────── derived client types ───────────────────────── */

type RequiredFields<R> = { [K in keyof R]: FieldValue<R[K]> };
type OptionalFields<O> = { [K in keyof O]?: FieldValue<O[K]> };
type EventFields<E> = E extends EventSpec<infer R, infer O> ? RequiredFields<R> & OptionalFields<O> : never;

/** What a caller passes to `track()`: the event name plus its exact fields. */
export type MarketingEvent = {
  [N in MarketingEventName]: { name: N } & EventFields<(typeof MARKETING_EVENTS)[N]>;
}[MarketingEventName];

/** What actually crosses the wire (and what the validator returns): the event plus common fields. */
export type CollectedMarketingEvent = MarketingEvent & {
  ts?: number;
  campaign?: CampaignId;
  partner?: PartnerId;
};

/* ───────────────────────── denylist + attribution helpers ───────────────────────── */

/**
 * Keys that can never enter analytics, matched by NAME. Enforced on any key
 * outside an event's declared fields (so `learnerId`, `childName`, `answer`,
 * `iepGoal`, … are rejected as sensitive rather than merely unknown). The
 * declared `trust_document_requested.document` field is the one carve-out and
 * carries a public-resource enum only; the schema self-test pins that.
 */
export const SENSITIVE_KEY_RE =
  /learner|child|student|answer|response|profile|report|email|first[_-]?name|last[_-]?name|full[_-]?name|diagnos|clinical|iep|document|upload|transcript|token|password|ssn/i;

/**
 * Syntactic bound for a candidate attribution id read from a URL. This is a
 * pre-filter ONLY — matching it says nothing about anonymity. Acceptance is the
 * catalog lookup (`isRecognizedCampaign` / `isRecognizedPartner`).
 */
export const ATTRIBUTION_ID = /^[A-Za-z0-9_.-]{1,64}$/;

export function isRecognizedCampaign(value: unknown): value is CampaignId {
  return typeof value === "string" && (RECOGNIZED_CAMPAIGN_IDS as readonly string[]).includes(value);
}
export function isRecognizedPartner(value: unknown): value is PartnerId {
  return typeof value === "string" && (RECOGNIZED_PARTNER_IDS as readonly string[]).includes(value);
}

/* ───────────────────────── validation ───────────────────────── */

/** Longest string the validator will even compare (every enum value is far shorter). */
export const MAX_VALUE_LEN = 200;
/** Upper bound on keys per payload: name + the widest event (3) + the 3 common fields, +1 slack. */
export const MAX_FIELDS = 8;

/**
 * Constant rejection reason codes. These are the ONLY strings a rejection can
 * carry — never a field name, never a value.
 */
export const REJECTION_REASONS = [
  "not_an_object",
  "unknown_event",
  "too_many_fields",
  "sensitive_field",
  "unknown_field",
  "missing_field",
  "invalid_type",
  "oversized_value",
  "invalid_enum",
  "invalid_integer",
  "invalid_attribution",
] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export type ValidationResult =
  | { ok: true; event: CollectedMarketingEvent }
  | { ok: false; reason: RejectionReason };

const reject = (reason: RejectionReason): ValidationResult => ({ ok: false, reason });

function isPlainObject(input: unknown): input is Record<string, unknown> {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return false;
  const proto = Object.getPrototypeOf(input) as unknown;
  return proto === Object.prototype || proto === null;
}

function checkValue(spec: FieldSpec, value: unknown): RejectionReason | null {
  if (spec.kind === "int") {
    if (typeof value !== "number") return "invalid_type";
    if (!Number.isInteger(value) || value < spec.min || value > spec.max) return "invalid_integer";
    if (spec.values && !(spec.values as readonly number[]).includes(value)) return "invalid_integer";
    return null;
  }
  if (typeof value !== "string") return "invalid_type";
  if (value.length > MAX_VALUE_LEN) return "oversized_value";
  if (!(spec.values as readonly string[]).includes(value)) {
    return spec.kind === "attribution" ? "invalid_attribution" : "invalid_enum";
  }
  return null;
}

/**
 * Validate + reduce a posted payload to a safe, exact event. Never throws:
 * every failure is a constant reason code the endpoint turns into a 4xx.
 * On success the returned object contains ONLY the declared keys (built from
 * the schema, not from the payload), so nothing undeclared can ride through.
 */
export function validateMarketingEvent(input: unknown): ValidationResult {
  if (!isPlainObject(input)) return reject("not_an_object");
  const keys = Object.keys(input); // own, enumerable keys only
  if (keys.length > MAX_FIELDS) return reject("too_many_fields");

  const name = Object.hasOwn(input, "name") ? input.name : undefined;
  if (typeof name !== "string" || !EVENT_NAME_SET.has(name)) return reject("unknown_event");
  const spec: EventSpec = MARKETING_EVENTS[name as MarketingEventName];

  // Field contract for this event: own-property maps, no prototype fallthrough.
  const allowed = new Map<string, { spec: FieldSpec; required: boolean }>();
  for (const [k, s] of Object.entries(COMMON_OPTIONAL_FIELDS)) allowed.set(k, { spec: s, required: false });
  for (const [k, s] of Object.entries(spec.optional)) allowed.set(k, { spec: s, required: false });
  for (const [k, s] of Object.entries(spec.required)) allowed.set(k, { spec: s, required: true });

  const event: Record<string, string | number> = { name };
  for (const key of keys) {
    if (key === "name") continue;
    const rule = allowed.get(key);
    if (!rule) return reject(SENSITIVE_KEY_RE.test(key) ? "sensitive_field" : "unknown_field");
    const value = input[key];
    if (value === undefined || value === null) continue; // absent; required-ness is checked below
    const problem = checkValue(rule.spec, value);
    if (problem) return reject(problem);
    event[key] = value as string | number;
  }
  for (const [key, rule] of allowed) {
    if (rule.required && !Object.hasOwn(event, key)) return reject("missing_field");
  }
  return { ok: true, event: event as unknown as CollectedMarketingEvent };
}
