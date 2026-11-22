/**
 * W5 family home — pure state derivation over the REAL family overview read
 * (`GET /api/iep/family/:learnerId/overview`, see
 * services/iep-svc/src/routes/read-models.ts `getIepFamilyOverview`).
 *
 * Every home "state" here maps to a concrete wire fact, and ONLY to a wire
 * fact:
 *
 *   noPlan     — the overview route 404s ("Not found"), which that route
 *                returns exactly when no `sped_iep_plans` row exists for the
 *                learner (guardian authz has already passed at that point).
 *   preparing  — a plan row exists but `version === null` (no ACTIVE
 *                version). The overview does NOT expose `lifecycleState`, so
 *                the prototype's distinct "evidence collection" / "team
 *                review" / "your review needed" homes have no wire source on
 *                this plane and are deliberately NOT derived — the UI says
 *                "being prepared" and says honestly that it cannot say which
 *                step.
 *   active     — `version !== null` (the plan's active version summary).
 *
 * Orthogonal to the phase:
 *   consent needed — `consentsPending.length > 0` (real pending
 *                `sped_consents` rows, projected server-side).
 *   next meeting   — a `meetings` row with a real future `agreedTime` that
 *                isn't cancelled/held.
 *
 * The prototype's "signature needed", "amendment proposed" and "superseded
 * plan" homes are NOT shipped: signature status, recommendations and the
 * version list are staff-gated reads (`requireStaffOnLearner`) with no field
 * in the family overview — deriving them would mean fabricating.
 */
import {
  isReleasedFamilyNotice,
  type CanonicalFamilyOverview,
  type FamilyOverviewGoalWire,
  type IepPlanStatus,
  type MeetingSummaryWire,
} from "@/lib/api/iepCanonical";

export type FamilyPlanPhase = "noPlan" | "preparing" | "scheduled" | "active" | "lapsed";

const FALLBACK_RELEASED_NOTICE_STATES = new Set([
  "issued",
  "delivered",
  "viewed",
  "acknowledged",
  "delivery_failed",
]);

/**
 * True when the overview read failed because no canonical plan exists for
 * this learner. iep-svc answers `404 {error:"Not found"}` for that exact
 * case; the typed client surfaces it as code `SVC_404` /
 * ref `AIVO-IEP-CANONICAL-404` (see lib/api/iepCanonical.ts callCanonical).
 */
export function isNoPlanError(error: { code?: string; ref?: string } | undefined): boolean {
  return (
    error?.code === "SVC_404" ||
    error?.code === "IEP_CANONICAL_NO_PLAN" ||
    error?.ref === "AIVO-IEP-CANONICAL-404"
  );
}

/** True when the canonical plane rejected the request because the session expired (401). */
export function isSessionExpiredError(error: { code?: string; ref?: string } | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHORIZED" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "SESSION_EXPIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

/** True when access to this learner's canonical records was denied/revoked (403). */
export function isAccessRevokedError(error: { code?: string; ref?: string } | undefined): boolean {
  if (!error) return false;
  if (error.code === "IEP_CANONICAL_NOT_ENABLED") return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "CONSENT_DECISION_DENIED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

/** True when the canonical service is temporarily unavailable or unreachable (502/503/504). */
export function isServiceUnavailableError(error: { code?: string; ref?: string } | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_503" ||
    error.code === "SVC_502" ||
    error.code === "SVC_504" ||
    error.code === "SERVICE_UNREACHABLE" ||
    error.code === "SERVICE_UNAVAILABLE" ||
    error.ref === "AIVO-IEP-CANONICAL-503" ||
    error.ref === "AIVO-IEP-CANONICAL-502"
  );
}

/**
 * Effective plan status derived solely from the server's `planStatus` field,
 * with backwards-compatible fallback for payloads that predate `planStatus`.
 */
export function derivePlanStatus(
  overview: Pick<CanonicalFamilyOverview, "planStatus" | "version" | "scheduledVersion">,
): IepPlanStatus {
  if (overview.planStatus) return overview.planStatus;
  if (overview.version) return "in_force";
  if (overview.scheduledVersion) return "scheduled_only";
  return "none_in_force";
}

/** Phase for a LOADED overview (a 404 or `planStatus: "no_plan"` yields `"noPlan"`). */
export function derivePhase(
  overview: Pick<CanonicalFamilyOverview, "planStatus" | "version" | "scheduledVersion">,
): FamilyPlanPhase {
  const status = derivePlanStatus(overview);
  if (status === "no_plan") return "noPlan";
  if (status === "lapsed") return "lapsed";
  if (status === "scheduled_only") return "scheduled";
  if (status === "in_force") return "active";
  return "preparing";
}

/**
 * Defensive family-release allowlist: unpublished drafts (`draft` or missing
 * `issuedAt`) never render on family screens.
 */
export function filterReleasedFamilyNotices<T extends { deliveryState: string; issuedAt: string | null }>(
  notices: readonly T[] | null | undefined,
): T[] {
  if (!Array.isArray(notices)) return [];
  const check =
    typeof isReleasedFamilyNotice === "function"
      ? isReleasedFamilyNotice
      : (n: { deliveryState: string; issuedAt: string | null }) =>
          Boolean(n.issuedAt) && FALLBACK_RELEASED_NOTICE_STATES.has(n.deliveryState);
  return notices.filter((n) => check(n));
}

export const DELIVERY_FAILED_EXPLANATION =
  "This official notice was issued by the school and is still available here despite a channel delivery failure.";

/** Plain-language notice delivery status derived solely from server `deliveryState`. */
export function familyNoticeStatusLabel(deliveryState: string): string {
  switch (deliveryState) {
    case "issued":
      return "Sent";
    case "delivered":
      return "Received";
    case "viewed":
      return "Received · Viewed";
    case "acknowledged":
      return "Received · Acknowledged";
    case "delivery_failed":
      return "Sent · Delivery issue";
    default:
      return humanize(deliveryState);
  }
}

/** Plain-language family request status derived solely from server request state. */
export function familyRequestPlainStatus(state: string): string {
  switch (state) {
    case "submitted":
    case "acknowledged":
    case "in_review":
      return "Awaiting school response";
    case "responded":
      return "Received";
    case "closed":
      return "Closed";
    case "withdrawn":
      return "Withdrawn";
    default:
      return humanize(state);
  }
}

export interface GoalFreshnessInfo {
  snapshotAsOfLabel: string | null;
  latestObservationLabel: string | null;
  isStale: boolean;
  noReleasedProgress: boolean;
}

/** Derive honest freshness metadata from the goal's server-served snapshot fields. */
export function describeGoalFreshness(
  goal: Pick<FamilyOverviewGoalWire, "progress" | "snapshotAsOf" | "latestObservationAt" | "snapshotStale">,
  locale = "en",
): GoalFreshnessInfo {
  const snapshotAsOfLabel = formatFamilyDate(goal.snapshotAsOf, locale);
  const latestObservationLabel = formatFamilyDate(goal.latestObservationAt, locale);
  const isStale = goal.snapshotStale === true;
  const noReleasedProgress =
    !snapshotAsOfLabel &&
    !latestObservationLabel &&
    (goal.snapshotAsOf === null ||
      !goal.progress?.trim() ||
      /no (released )?progress/i.test(goal.progress));
  return { snapshotAsOfLabel, latestObservationLabel, isStale, noReleasedProgress };
}

/** Redacts an export receipt identifier for display while keeping prefix/suffix verifiable. */
export function redactReceiptId(receiptId: string): string {
  const trimmed = receiptId.trim();
  if (trimmed.length <= 8) return trimmed;
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

/**
 * The earliest meeting with a REAL agreed future time. `proposed` meetings
 * without an agreed time never appear (no fabricated dates); `cancelled` and
 * `held` never count as upcoming regardless of their timestamp.
 */
export function upcomingMeeting(
  meetings: MeetingSummaryWire[],
  now: Date = new Date(),
): MeetingSummaryWire | null {
  const future = meetings.filter((m) => {
    if (!m.agreedTime) return false;
    if (m.status === "cancelled" || m.status === "held") return false;
    const at = new Date(m.agreedTime);
    return !Number.isNaN(at.getTime()) && at.getTime() > now.getTime();
  });
  future.sort((a, b) => new Date(a.agreedTime!).getTime() - new Date(b.agreedTime!).getTime());
  return future[0] ?? null;
}

/** Locale-aware date ("Sep 3, 2026"); null for absent/invalid input — never a fabricated date. */
export function formatFamilyDate(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(d);
}

/** Locale-aware date + time; null for absent/invalid input. */
export function formatFamilyDateTime(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/* ------------------------------------------------------------------------- *
 * Closed-vocabulary labels. The wire types these as plain strings (raw
 * drizzle rows), so every lookup guards against an out-of-list value and
 * falls back to the raw value humanized — shown as-is, never guessed at.
 * ------------------------------------------------------------------------- */

type Translator = (key: string, values?: Record<string, string | number>) => string;

const MEETING_TYPES = new Set([
  "initial_iep",
  "annual_review",
  "reevaluation",
  "amendment",
  "eligibility",
  "transition",
  "manifestation_determination",
  "parent_requested",
  "team_requested",
]);

const MEETING_STATUSES = new Set(["proposed", "scheduled", "held", "cancelled", "rescheduled"]);

const CONSENT_KINDS = new Set([
  "initial_evaluation",
  "reevaluation",
  "initial_services",
  "amendment",
  "records_release",
  "excusal",
  "medicaid_billing",
]);

const CONSENT_STATES = new Set(["pending", "granted", "declined", "revoked", "expired"]);

const NOTICE_TYPES = new Set([
  "meeting_notice",
  "prior_written_notice",
  "procedural_safeguards",
  "age_of_majority",
  "progress_report_delivery",
  "records_delivery",
]);

const DELIVERY_STATES = new Set(["draft", "issued", "delivered", "viewed", "acknowledged", "delivery_failed"]);

function humanize(raw: string): string {
  return raw.replace(/_/g, " ");
}

function vocabLabel(t: Translator, group: string, known: Set<string>, value: string): string {
  return known.has(value) ? t(`${group}.${value}`) : humanize(value);
}

export const meetingTypeLabel = (t: Translator, v: string) => vocabLabel(t, "meetingType", MEETING_TYPES, v);
export const meetingStatusLabel = (t: Translator, v: string) => vocabLabel(t, "meetingStatus", MEETING_STATUSES, v);
export const consentKindLabel = (t: Translator, v: string) => vocabLabel(t, "consentKind", CONSENT_KINDS, v);
export const consentStateLabel = (t: Translator, v: string) => vocabLabel(t, "consentState", CONSENT_STATES, v);
export const noticeTypeLabel = (t: Translator, v: string) => vocabLabel(t, "noticeType", NOTICE_TYPES, v);
export const deliveryStateLabel = (t: Translator, v: string) => vocabLabel(t, "deliveryState", DELIVERY_STATES, v);

/* ------------------------------------------------------------------------- *
 * Warm W5 palette (design handoff), with two deliberate contrast fixes:
 * the prototype's muted `#8A847C`/`#989084` fail 4.5:1 for small text, so
 * kickers and todo-step text use `#6B6459` (≥5:1 on white / warm surfaces).
 * ------------------------------------------------------------------------- */
export const WARM = {
  ink: "var(--learner-warm-ink)",
  secondary: "#5E5750",
  tertiary: "var(--learner-warm-ink-soft)",
  cardBorder: "var(--learner-warm-card-border)",
  softBg: "var(--learner-warm-soft-bg)",
  softBorder: "var(--learner-warm-soft-border)",
  controlBorder: "var(--learner-warm-control-border)",
  purple: "var(--brand-600)",
  purpleDeep: "var(--brand-700)",
  purpleText: "var(--brand-800)",
  purpleBorder: "#DDD6FE",
  purpleTint: "#F5F3FF",
  purpleTile: "#EDE9FE",
  purpleTileBorder: "#C4B5FD",
  purpleTileText: "#3B2A6E",
  greenText: "#065F46",
  greenBg: "#ECFDF5",
  greenBorder: "#A7F3D0",
  amberText: "#8A5A00",
  amberBg: "#FFF7E6",
  amberBorder: "#F4D9A6",
} as const;
