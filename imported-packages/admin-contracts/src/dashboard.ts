/**
 * Shared dashboard read-state + view-model contract (admin design docs 05/06/07/08,
 * enterprise-admin redesign SPEC §3).
 *
 * BOTH admin surfaces build their landing dashboards the same way: a server-side
 * orchestrator reads role-authorized sources independently, every source resolves
 * to a typed read-state envelope (never an exception, never a fabricated zero),
 * and a pure registry assembles a role-specific view model that components merely
 * project. apps/platform-admin pioneered the behavior; apps/web `/admin` (the
 * customer console) implements the SAME semantics for district_admin /
 * school_admin / sped_lead. What is shared here is MEANING — states, envelopes,
 * severity, periods — never React, never chrome: the control plane stays plane,
 * the customer console stays warm, and neither can drift from the honesty rules.
 *
 * Binding honesty rules encoded by this contract (SPEC §3):
 *   1. A failed read NEVER renders as 0 — it renders its state word.
 *   2. No observations ≠ 0%: an empty read is `empty`, not a number.
 *   3. `permission_limited` data must stay null — a number the caller may not
 *      see is not "0", it is absent.
 *   4. Derived figures inherit the weakest input state (see worstState) and
 *      always carry methodology.
 *   5. Read time (`readAt`) and source data time (`sourceAsOf`) are different
 *      facts and are never conflated.
 */

/**
 * Every source read resolves to exactly one of these states. The union is the
 * whole error-handling contract: readers catch failures internally and encode
 * the outcome, so orchestrators can `Promise.all` without a rejection path and
 * one failed source degrades one card, never the page.
 */
export type AdminReadState =
  | "ok" //                read succeeded, rows/values present
  | "empty" //             read succeeded and the result is genuinely empty
  | "stale" //             a prior value served with its age
  | "partial" //           the aggregate succeeded but named sub-sources failed
  | "estimated" //         the value is a modelled estimate, not a measurement
  | "not_configured" //    the deployment identifiably lacks this integration/model
  | "permission_limited" //backend refused this caller (403); data MUST stay null
  | "unavailable"; //      read failed (timeout/5xx/network); never rendered as zero

export const ADMIN_READ_STATES: readonly AdminReadState[] = [
  "ok",
  "empty",
  "stale",
  "partial",
  "estimated",
  "not_configured",
  "permission_limited",
  "unavailable",
] as const;

/**
 * The scope a source was read at. Carried on the envelope so every rendered
 * figure can say WHOSE data it is (organization / school / caseload) and so
 * cross-scope leaks are visible in the contract, not just in code review.
 */
export interface AdminSourceScope {
  tenantId?: string;
  schoolId?: string;
  /** SPED caseload scoping: the assignment ids the caller may see. */
  assignmentIds?: string[];
  kind: "organization" | "school" | "caseload";
}

/**
 * The per-source read envelope. `data` is null exactly when the read failed or
 * was refused; a successful-but-empty read keeps `data` (the empty aggregate)
 * with `state: "empty"` so "0 rows read fine" and "read failed" can never be
 * confused downstream.
 */
export interface AdminSourceResult<T> {
  state: AdminReadState;
  data: T | null;
  /** Human-stable source name, e.g. "admin-svc · school overview · rostering". */
  source: string;
  /** When THIS server read the source — ISO 8601 UTC. */
  readAt: string;
  /** Backend-reported data timestamp, only when the backend emitted one. */
  sourceAsOf?: string;
  /** Named sub-sources that failed, for `partial`. */
  missingSources?: string[];
  /** Machine reason, e.g. "http_502", "timeout", "service_url_unset". */
  reasonCode?: string;
  retryable?: boolean;
  /** Present on every derived figure: how the number was produced. */
  methodology?: string;
  scope?: AdminSourceScope;
  /**
   * Transport correlation (P0-D): the request id the failed read carried,
   * so ONE transport failure has ONE root incident identity across the
   * card, the server log line, the span, and the upstream service's log.
   */
  requestId?: string;
  /**
   * Customer-safe support token derived from requestId
   * (supportReferenceFromRequestId) — what a district admin quotes to
   * support; never raw internal diagnostics.
   */
  supportReference?: string;
  /**
   * Groups sources that failed for ONE shared reason (a database incident,
   * an unreachable owning service) so the dashboard presents one parent
   * incident instead of N identical warnings (redesign handoff
   * `failureDomain`). Absent on healthy reads.
   */
  failureDomain?: string;
  /**
   * For state="stale": when the served last-known-good envelope was
   * VERIFIED (saved after a successful authorized read). The UI shows this
   * as the data's honest age; `sourceAsOf` keeps the backend data
   * timestamp when one exists.
   */
  snapshotAt?: string;
  /**
   * Upstream Retry-After hint in milliseconds (429/503 with a parseable
   * header). The retry control's cooldown honors it; absent means the
   * default cooldown applies.
   */
  retryAfterMs?: number;
  /** Contract version the owning service reported for this read, when any. */
  contractVersion?: string;
  /**
   * Customer-facing data-category id for this source (e.g. "enrollment",
   * "rostering", "activity_history"). The ONLY source identity customer
   * surfaces may render — `source` above stays internal (logs, telemetry,
   * tests). Stamped by the readers; absent falls back to a generic
   * platform-records category.
   */
  customerSafeCategory?: string;
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

/**
 * The trend windows the customer data layer honors (SPEC §8). The three
 * fixed windows are always available. "term" and "year" resolve SERVER-SIDE
 * against the tenant's REAL school-calendar terms (`school_calendar_terms`,
 * written by the pacing domain): the endpoint reports what it applied in
 * `periodResolution`, and when a tenant has no term calendar it says so and
 * falls back to the default fixed window — it never invents a term.
 */
export type AcademicPeriod = "7d" | "30d" | "90d" | "term" | "year";

export const ACADEMIC_PERIODS: readonly AcademicPeriod[] = [
  "7d",
  "30d",
  "90d",
  "term",
  "year",
] as const;

export const DEFAULT_ACADEMIC_PERIOD: AcademicPeriod = "30d";

/** Fixed-window day counts; term/year have none (calendar-resolved). */
export const ACADEMIC_PERIOD_DAYS: Partial<Record<AcademicPeriod, number>> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/** Server-side validation for the `?period=` URL param; bad input falls back. */
export function parseAcademicPeriod(raw: string | null | undefined): AcademicPeriod {
  return (ACADEMIC_PERIODS as readonly string[]).includes(raw ?? "")
    ? (raw as AcademicPeriod)
    : DEFAULT_ACADEMIC_PERIOD;
}

/**
 * What window the overview endpoint ACTUALLY applied for the requested
 * period — the read-side truth the toolbar renders. `resolved: false` means
 * the request asked for a calendar window the tenant cannot express
 * (`reasonCode` says why) and the endpoint used the fallback fixed window
 * instead; the UI must say so rather than silently pretending.
 */
export interface PeriodResolution {
  requested: string;
  resolved: boolean;
  /** Days of history actually queried. */
  windowDays: number;
  /** "fixed" for 7d/30d/90d, "school_calendar_terms" for term/year. */
  source: "fixed" | "school_calendar_terms";
  /** Real calendar window (YYYY-MM-DD) when term/year resolved. */
  termStart?: string;
  termEnd?: string;
  academicYear?: string | null;
  reasonCode?: "no_term_calendar" | "no_current_term" | "calendar_unreadable";
}

// ---------------------------------------------------------------------------
// Attention severity
// ---------------------------------------------------------------------------

/**
 * Customer-facing severities (SPEC §10): three words a school administrator
 * can act on. Severity is ALWAYS rendered as word + non-color shape; color is
 * reinforcement, never the only channel.
 */
export type AdminAttentionSeverity = "critical" | "warning" | "notice";

export const ADMIN_SEVERITY_RANK: Record<AdminAttentionSeverity, number> = {
  critical: 0,
  warning: 1,
  notice: 2,
};

/** Sort: severity rank asc → affected count desc → stable id compare. */
export function sortAttentionBy<T extends { severity: AdminAttentionSeverity; count?: number; id: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      ADMIN_SEVERITY_RANK[a.severity] - ADMIN_SEVERITY_RANK[b.severity]
      || (b.count ?? 0) - (a.count ?? 0)
      || a.id.localeCompare(b.id),
  );
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export type AdminSnapshotState = "live" | "partial" | "stale" | "unavailable";

export interface AdminSnapshotView {
  state: AdminSnapshotState;
  /** Sources that reported (readable states). */
  reporting: number;
  total: number;
  /** Human names of sources that could not be read. */
  missing: string[];
  /** The orchestrator's single read clock for the request — ISO 8601 UTC. */
  readAt: string;
}

// ---------------------------------------------------------------------------
// Customer-admin roles
// ---------------------------------------------------------------------------

/**
 * The three customer-admin dashboard compositions. Sponsor organizations map
 * onto district_admin (identity resolves NONPROFIT_ADMIN / FOUNDATION_ADMIN to
 * it); only terminology adapts, via OrgKind — one interface, no fork.
 */
export type CustomerAdminRole = "district_admin" | "school_admin" | "sped_lead";

export const CUSTOMER_ADMIN_ROLES: readonly CustomerAdminRole[] = [
  "district_admin",
  "school_admin",
  "sped_lead",
] as const;

export function isCustomerAdminRole(value: string | null | undefined): value is CustomerAdminRole {
  return (CUSTOMER_ADMIN_ROLES as readonly string[]).includes(value ?? "");
}

/** Maximum primary KPI cards on any admin dashboard (SPEC §8 / platform rule). */
export const MAX_PRIMARY_KPIS = 6;
