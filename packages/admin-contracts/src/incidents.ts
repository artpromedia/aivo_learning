/**
 * Operational-incident derivation for the admin dashboards (district
 * dashboard redesign, workstreams A/B/C/I).
 *
 * The failure model the redesign replaces rendered ONE warning row per
 * unreadable source: a single admin-svc outage produced eleven identical
 * warnings, a "1 of 12 sources" chip, and a wall of "Unavailable" labels.
 * This module is the corrective contract: source results that failed for
 * ONE shared reason group into ONE parent operational incident, business
 * attention stays business-only, and the page-level health is described in
 * customer language ("Some data delayed"), never as a source census.
 *
 * Everything here is PURE and shared meaning:
 *   - which envelope states/reasons constitute an operational incident
 *     (permission limits and genuine setup states never do);
 *   - how members group (failureDomain — one owning failure, one incident);
 *   - the machine cause taxonomy (causeClass) and its customer-safe
 *     projection (customerCategory) — internal identifiers stay internal;
 *   - page health as an aggregation of independent failure DOMAINS, not a
 *     census of derived widgets.
 *
 * The presentation layers translate incident facts into localized copy;
 * nothing in this module is ever rendered verbatim to a customer except
 * the support reference (which is customer-safe by construction).
 */
import type { AdminSourceResult } from "./dashboard.js";

// ---------------------------------------------------------------------------
// Cause taxonomy
// ---------------------------------------------------------------------------

/**
 * Machine cause classes an incident can carry. Coarser than reasonCode
 * (which stays on the envelope for telemetry) but still internal — the
 * customer surface renders only the customerCategory projection below.
 */
export type IncidentCauseClass =
  /** The owning service could not be reached (DNS/connect/timeout/socket). */
  | "network"
  /** The owning service answered but is failing (5xx/429/backend read errors). */
  | "upstream"
  /** The deployment lacks the capability (absent route, kill switch, unset URL). */
  | "capability"
  /** The service answered with something the contract refuses (shape/parse). */
  | "contract"
  /** Identity/permission refusals — never an operational incident. */
  | "auth"
  | "unknown";

const CAUSE_BY_REASON: Record<string, IncidentCauseClass> = {
  // Transport classes (@aivo/admin-contracts transport.ts)
  dns_failure: "network",
  connection_refused: "network",
  timeout: "network",
  network_error: "network",
  request_aborted: "network",
  upstream_429: "upstream",
  upstream_5xx: "upstream",
  service_url_unset: "capability",
  capability_missing: "capability",
  feature_disabled: "capability",
  invalid_content_type: "contract",
  invalid_json: "contract",
  contract_mismatch: "contract",
  http_401: "auth",
  http_403: "auth",
  no_identity_token: "auth",
  // Backend per-source read reasons (admin-svc bounded reads)
  statement_timeout: "upstream",
  db_unreachable: "upstream",
  circuit_open: "upstream",
  query_failed: "upstream",
  request_cancelled: "network",
  envelope_missing: "upstream",
  read_failed: "upstream",
};

export function causeClassOf(reasonCode: string | undefined): IncidentCauseClass {
  if (!reasonCode) return "unknown";
  return CAUSE_BY_REASON[reasonCode] ?? "unknown";
}

/**
 * Customer-safe projection of a cause. Two words a district administrator
 * can act on: "delayed" (transient — retrying can help, stale data may be
 * covering) and "unavailable" (the capability itself is not answering —
 * retrying will not fix it; quote the support reference instead).
 */
export type IncidentCustomerCategory = "delayed" | "unavailable";

export function customerCategoryOf(cause: IncidentCauseClass, retryable: boolean): IncidentCustomerCategory {
  if (cause === "capability" || cause === "contract") return "unavailable";
  return retryable ? "delayed" : "unavailable";
}

// ---------------------------------------------------------------------------
// Incident membership
// ---------------------------------------------------------------------------

/**
 * `not_configured` is an operational incident ONLY when the deployment
 * should have the capability and identifiably does not (an absent route, a
 * kill switch, an unset service URL — the 2026-08 outage class). A tenant
 * capability that is genuinely not set up yet (compliance evidence not
 * started, no seat limit configured) is a setup state, renders with a
 * setup treatment, and never degrades operational health.
 */
const OPERATIONAL_NOT_CONFIGURED_REASONS = new Set([
  "capability_missing",
  "feature_disabled",
  "service_url_unset",
]);

/**
 * Whether one source result participates in an operational incident.
 *   - unavailable  → yes (a read that should have answered did not);
 *   - stale        → yes (live reads are failing; verified snapshots cover);
 *   - not_configured → only for the deployment-defect reasons above;
 *   - permission_limited → never (access is not an outage);
 *   - partial      → never (the card itself discloses what is missing);
 *   - ok/empty/estimated → never.
 */
export function isIncidentMember(result: AdminSourceResult<unknown>): boolean {
  if (result.state === "unavailable") return true;
  if (result.state === "stale") return true;
  if (result.state === "not_configured") {
    return OPERATIONAL_NOT_CONFIGURED_REASONS.has(result.reasonCode ?? "");
  }
  return false;
}

// ---------------------------------------------------------------------------
// The parent incident
// ---------------------------------------------------------------------------

export interface OperationalIncident {
  /**
   * Stable identity of the ONGOING CONDITION, not of one render: derived
   * from the failure domain + customer category so an unchanged incident
   * keeps its id across server refreshes (live regions must not
   * re-announce it) while a genuinely different condition gets a new one.
   */
  id: string;
  /** Internal grouping key (e.g. "service:admin", "district-overview"). NEVER rendered. */
  failureDomain: string;
  /** Machine cause (internal + telemetry; the drawer shows only the customer category). */
  causeClass: IncidentCauseClass;
  customerCategory: IncidentCustomerCategory;
  /** Internal source keys affected — the UI maps these to friendly category labels. */
  affectedSourceKeys: string[];
  affectedCount: number;
  /** Customer-safe reference (AIVO-XXXXXXXX) for support; absent when no member carried one. */
  supportReference?: string;
  /** Internal correlation id for logs/traces. NEVER rendered to customers. */
  requestId?: string;
  /** Contract version reported by the owning service, when it sent one. */
  contractVersion?: string;
  /**
   * Newest VERIFIED data timestamp among members serving last-known-good
   * values (their snapshotAt, else sourceAsOf). Absent when nothing stale
   * is covering — the banner then cannot claim "showing data from ...".
   */
  lastSuccessfulAt?: string;
  /** True when at least one member serves a stale (last-known-good) value. */
  showingStale: boolean;
  /** Members serving stale last-known-good values. */
  staleCount: number;
  /** Members with nothing to show at all. */
  unavailableCount: number;
  /** True when NO member has anything to show (no stale coverage at all). */
  fullyUnavailable: boolean;
  /** True when at least one member's failure is worth retrying. */
  retryable: boolean;
  /** Largest upstream Retry-After hint among members, when any carried one. */
  retryAfterMs?: number;
  /** When this render observed the condition (earliest member readAt). */
  detectedAt: string;
}

const CAUSE_RANK: Record<IncidentCauseClass, number> = {
  capability: 0,
  contract: 1,
  upstream: 2,
  network: 3,
  auth: 4,
  unknown: 5,
};

/**
 * Group failed/stale source results into parent operational incidents —
 * one per failure domain. Results without an explicit failureDomain get a
 * per-source domain (`source:<key>`): an isolated failure is its own small
 * incident rather than being folded into an unrelated one.
 *
 * Ordering: most-affected first, then id, so "the big incident" is always
 * the first banner and the order is stable across renders.
 */
export function deriveIncidents(
  entries: ReadonlyArray<{ key: string; result: AdminSourceResult<unknown> }>,
): OperationalIncident[] {
  const groups = new Map<string, Array<{ key: string; result: AdminSourceResult<unknown> }>>();
  for (const entry of entries) {
    if (!isIncidentMember(entry.result)) continue;
    const domain = entry.result.failureDomain ?? `source:${entry.key}`;
    const group = groups.get(domain);
    if (group) group.push(entry);
    else groups.set(domain, [entry]);
  }

  const incidents: OperationalIncident[] = [];
  for (const [domain, members] of groups) {
    let cause: IncidentCauseClass = "unknown";
    let causeRank = Number.POSITIVE_INFINITY;
    let retryable = false;
    let retryAfterMs: number | undefined;
    let supportReference: string | undefined;
    let requestId: string | undefined;
    let contractVersion: string | undefined;
    let lastSuccessfulAt: string | undefined;
    let staleCount = 0;
    let unavailableCount = 0;
    let detectedAt: string | undefined;

    for (const { result } of members) {
      const memberCause = causeClassOf(result.reasonCode);
      const rank = CAUSE_RANK[memberCause];
      if (rank < causeRank) {
        cause = memberCause;
        causeRank = rank;
      }
      if (result.retryable) retryable = true;
      if (result.retryAfterMs !== undefined) {
        retryAfterMs = Math.max(retryAfterMs ?? 0, result.retryAfterMs);
      }
      supportReference ??= result.supportReference;
      requestId ??= result.requestId;
      contractVersion ??= result.contractVersion;
      if (result.state === "stale") {
        staleCount += 1;
        const verifiedAt = result.snapshotAt ?? result.sourceAsOf;
        if (verifiedAt && (!lastSuccessfulAt || verifiedAt > lastSuccessfulAt)) {
          lastSuccessfulAt = verifiedAt;
        }
      } else {
        unavailableCount += 1;
      }
      if (!detectedAt || result.readAt < detectedAt) detectedAt = result.readAt;
    }

    const customerCategory = customerCategoryOf(cause, retryable);
    incidents.push({
      id: `incident:${domain}:${customerCategory}`,
      failureDomain: domain,
      causeClass: cause,
      customerCategory,
      affectedSourceKeys: members.map((m) => m.key).sort(),
      affectedCount: members.length,
      ...(supportReference ? { supportReference } : {}),
      ...(requestId ? { requestId } : {}),
      ...(contractVersion ? { contractVersion } : {}),
      ...(lastSuccessfulAt ? { lastSuccessfulAt } : {}),
      showingStale: staleCount > 0,
      staleCount,
      unavailableCount,
      fullyUnavailable: unavailableCount > 0 && staleCount === 0,
      retryable,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      detectedAt: detectedAt ?? new Date(0).toISOString(),
    });
  }

  return incidents.sort(
    (a, b) => b.affectedCount - a.affectedCount || a.id.localeCompare(b.id),
  );
}

// ---------------------------------------------------------------------------
// Page health — customer words, not a source census
// ---------------------------------------------------------------------------

/**
 * The customer-facing page condition. Four phrases, no counts of internal
 * sources: Current / Some data delayed / Showing earlier data /
 * Temporarily unavailable. Detailed per-source diagnostics stay in
 * telemetry (the snapshot object is still computed server-side and logged;
 * it is no longer the primary customer status).
 */
export type AdminPageHealth = "current" | "degraded" | "stale_data" | "unavailable";

/**
 * Aggregate independent failure domains into one page condition.
 *
 * The denominator is OPERATIONAL sources only: `permission_limited`
 * (access, not availability) and setup-flavored `not_configured` (an
 * optional tenant capability that is simply not started) are excluded, so
 * a functioning page with an optional capability unset is "current", not
 * permanently partial.
 */
/**
 * Whether a source counts toward operational health at all. Access limits
 * and genuine setup states are not availability facts — the drawer's
 * "sections reporting" line and the page-health denominator both exclude
 * them ("Setup and access items are not counted").
 */
export function isOperationalSource(result: AdminSourceResult<unknown>): boolean {
  if (result.state === "permission_limited") return false;
  if (result.state === "not_configured") {
    return OPERATIONAL_NOT_CONFIGURED_REASONS.has(result.reasonCode ?? "");
  }
  return true;
}

export function pageHealthOf(
  entries: ReadonlyArray<{ key: string; result: AdminSourceResult<unknown> }>,
  incidents: ReadonlyArray<OperationalIncident>,
): AdminPageHealth {
  const operational = entries.filter(({ result }) => isOperationalSource(result));

  if (operational.length > 0) {
    const anyUsable = operational.some(
      ({ result }) =>
        result.state === "ok"
        || result.state === "empty"
        || result.state === "stale"
        || result.state === "partial"
        || result.state === "estimated",
    );
    if (!anyUsable) return "unavailable";
  }

  if (incidents.some((i) => i.unavailableCount > 0)) return "degraded";
  if (incidents.some((i) => i.showingStale)) return "stale_data";
  return "current";
}
