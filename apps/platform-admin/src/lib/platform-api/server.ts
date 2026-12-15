import "server-only";
import { jobStatusOf } from "./job-status";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { serviceBaseUrl } from "./service-registry";
import { modelServingAuthorization } from "./model-serving-identity";
import { PILOT_FIXTURES } from "./pilot-fixtures";
import { adaptPadRow } from "./pad-waitlist";
import { adaptOperator, parseAssignableRolesResponse, type AssignableRoles } from "./operator-access";
import { SESSION } from "@/lib/env";
import { parseSeatUtilizationSummary, summarizeSeatUtilization } from "@aivo/admin-contracts";
import type {
  PlatformKpi, PlatformHealthRow, TenantRow, BillingRow, FeatureFlagRow, AuditRow,
  SecurityIncidentRow, JobRow, ComplianceRow, AiCostRow, SafetyIncidentRow,
  SupportTicketRow, ContentItemRow, ImpersonationRow, LearnerRow, OperatorRow,
  SessionRow, ApiKeyRow, WebhookRow, IntegrationRow, FleetProviderRow, NotificationPref, EmailEventRow, EmailOutboxSummary,
  CurriculumMappingRow, SeatRow, SeatsRead, PlatformMetrics, UsageTrends, PilotStatusRow,
  CouponRow, CouponAnalytics, SupportTicketDetail, SupportTicketComment,
  PadWaitlistView, OverviewSourceResult, EvidenceBundleRow,
} from "./types";
import type { PlatformNotification, PlatformNotificationFeed } from "@/components/shell/NotificationsMenu";

/**
 * Server-side platform reads. The design renders consoles as Server Components,
 * so reads happen here (one hop, no browser round-trip) — the BFF route is for
 * browser-initiated MUTATIONS. Each getter targets a real `/api/admin-svc/...`
 * (or identity) endpoint, attaches the server-authoritative minted token, and
 * passes the response through a DEFENSIVE ADAPTER. On any failure we fall back to
 * typed fixtures only when NEXT_PUBLIC_PLATFORM_FIXTURES=true (never in prod).
 */

// "never in prod" is ENFORCED here, not merely documented. NEXT_PUBLIC_* is
// inlined at BUILD time, so a single production build with the flag set would
// bake fake tenant / learner / MRR figures into the control plane — an operator
// cannot tell invented numbers from real ones. A production build therefore
// refuses fixtures regardless of the flag. When a backend read fails without
// fixtures the adapters return empty, which reads as "no data" rather than a
// convincing lie. Guarded by scripts/check-platform-admin-no-fixtures.mjs.
const FIXTURES =
  process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && process.env.NODE_ENV !== "production";

// Adapters receive untyped backend JSON; `any` is intentional at this boundary.
const A = (w: any, ...keys: string[]): any[] => {
  for (const k of keys) if (Array.isArray(w?.[k])) return w[k];
  return Array.isArray(w) ? w : [];
};
const iso = (v: any): string => (typeof v === "string" ? v : v ? String(v) : "");
const str = (v: any, d = ""): string => (v == null ? d : String(v));
const num = (v: any): number => Number(v ?? 0);
// Preserve unavailability: null/undefined stays null (an explicit "no reading"),
// never coerced to 0 — so a failed upstream read cannot render as a real zero.
const numOrNull = (v: any): number | null => (v == null ? null : Number(v));

const PALETTE = ["#7C3AED", "#06B6D4", "#10B981", "#F59E0B", "#EC4899", "#EF4444", "#6366F1", "#0EA5E9"];
const colorFor = (seed: string): string => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const monoOf = (name: string): string =>
  name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "··";

// One loud line per process (mirrors the BFF route): a missing signing key is
// a deployment defect that otherwise surfaces only as consoles quietly going
// empty ~15 minutes into every session.
let warnedMintUnavailable = false;

/** Mint server-authoritative auth headers for a downstream call (or null if no session). */
async function authHeaders(): Promise<Record<string, string> | null> {
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) return null;
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (!minted) {
      // Re-mint impossible (no JWT_PRIVATE_KEY). Don't send a bearer the
      // backend must reject — report "no session" so reads degrade honestly
      // instead of as a wall of downstream 401s.
      if (!warnedMintUnavailable) {
        warnedMintUnavailable = true;
        console.error(
          "[platform-admin reads] access token expired and no JWT_PRIVATE_KEY is configured — " +
            "server reads will degrade until the deployment delivers JWT_PRIVATE_KEY " +
            "(see infra/k8s/web/platform-admin + external-secrets).",
        );
      }
      return null;
    }
    bearer = minted;
  }
  return {
    accept: "application/json",
    "x-aivo-user": session.userId,
    "x-aivo-active-role": session.role,
    "x-aivo-surface": "platform-admin",
    authorization: `Bearer ${bearer}`,
  };
}

export type SvcName =
  | "admin"
  | "assessment"
  | "audit"
  | "billing"
  | "family"
  | "governance"
  | "identity"
  | "integration"
  | "learning"
  | "model-serving"
  | "status"
  | "tutor";

/**
 * Outcome-preserving fetch: the overview needs to tell a refused read (403),
 * an unconfigured service, and a transient failure apart — collapsing them all
 * to `null` is how a dead source once rendered as a healthy zero.
 * Exported for sibling feed modules (intel.ts) so every console shares ONE
 * fetch discipline instead of growing its own.
 */
export type SvcMeta =
  | { ok: true; body: unknown }
  | {
      ok: false;
      reason: "unconfigured" | "no_session" | "forbidden" | "timeout" | "network" | `http_${number}`;
      status?: number;
    };

export async function svcJsonMeta(svc: SvcName, path: string): Promise<SvcMeta> {
  const base = serviceBaseUrl(svc);
  if (!base) return { ok: false, reason: "unconfigured" };
  const headers = await authHeaders();
  if (!headers) return { ok: false, reason: "no_session" };
  if (svc === "model-serving") {
    // CC-05: the gateway authenticates WORKLOAD identity — the projected
    // `model-serving:read` token, re-read from its file on every request
    // (kubelet rotation) and never logged. The session-derived x-aivo-*
    // headers still name the human operator. Without the mount the session
    // bearer goes instead: ignored on open reads in `static` mode (local),
    // rejected (401 audience-foreign) in `dual` / `identity` — a visible
    // "unavailable" rather than a silently working misconfiguration.
    const workload = modelServingAuthorization("read");
    if (workload) headers.authorization = workload;
  }
  try {
    const res = await fetch(`${base}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (res.status === 403) return { ok: false, reason: "forbidden", status: 403 };
    if (!res.ok) return { ok: false, reason: `http_${res.status}` as const, status: res.status };
    return { ok: true, body: await res.json() };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    return { ok: false, reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network" };
  }
}

/** GET `<base><path>` for an allowed service, returning parsed JSON or null. */
async function svcJson(svc: SvcName, path: string): Promise<unknown | null> {
  const meta = await svcJsonMeta(svc, path);
  return meta.ok ? meta.body : null;
}

/**
 * Overview source read (command-center spec, Phase 2): fetch + adapt into a
 * typed `OverviewSourceResult` that keeps the read outcome. Rules encoded here:
 *   · a successful read with no rows is `empty` (a truthful zero);
 *   · a 403 is `permission_limited` and data stays null (no leak);
 *   · an unset service URL is `not_configured` (identifiable locally);
 *   · every other failure is `unavailable` + retryable — NEVER an empty array
 *     that downstream code would count as zero.
 * Fixtures (dev-only) substitute data but never fake a state.
 */
async function readSource<T>(opts: {
  svc: SvcName;
  path: string;
  /** Owning service + aggregate, e.g. "admin-svc · seats". */
  source: string;
  adapt: (w: any) => T;
  /**
   * Dev-only fallback — usually the legacy getter, whose own fixture only
   * renders when NEXT_PUBLIC_PLATFORM_FIXTURES=true (never in production).
   * Data is substituted but the failure is what earns the substitution; a
   * production build ignores this entirely.
   */
  fixture?: () => T | Promise<T>;
  /** Override emptiness (default: empty array). */
  isEmpty?: (data: T) => boolean;
  /** Extract a backend-reported data timestamp when the wire carries one. */
  sourceAsOf?: (w: any) => string | undefined;
}): Promise<OverviewSourceResult<T>> {
  const readAt = new Date().toISOString();
  const base = { source: opts.source, readAt };
  const empty = (data: T) => (opts.isEmpty ? opts.isEmpty(data) : Array.isArray(data) && data.length === 0);

  const meta = await svcJsonMeta(opts.svc, opts.path);
  if (!meta.ok) {
    if (FIXTURES && opts.fixture && meta.reason !== "forbidden") {
      const data = await opts.fixture();
      return { ...base, state: empty(data) ? "empty" : "ok", data };
    }
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = opts.adapt(meta.body);
    const sourceAsOf = opts.sourceAsOf?.(meta.body);
    return {
      ...base,
      ...(sourceAsOf ? { sourceAsOf } : {}),
      state: empty(data) ? "empty" : "ok",
      data,
    };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/** Read helper: fetch + adapt, falling back to fixture (dev only) on any miss. */
async function read<T>(
  svc: "admin" | "audit" | "billing" | "identity",
  path: string,
  adapt: (w: any) => T,
  fixture: () => T,
): Promise<T> {
  const w = await svcJson(svc, path);
  if (w == null) return FIXTURES ? fixture() : adapt(undefined);
  try {
    return adapt(w);
  } catch {
    return FIXTURES ? fixture() : adapt(undefined);
  }
}

export type ListReadResult<T> =
  | { status: "ok"; items: T[] }
  | { status: "unavailable" };

async function readList<T>(
  svc: "admin" | "audit" | "billing" | "identity",
  path: string,
  adapt: (wire: any) => T[],
  fixture: () => T[],
): Promise<ListReadResult<T>> {
  const wire = await svcJson(svc, path);
  if (wire == null) return FIXTURES ? { status: "ok", items: fixture() } : { status: "unavailable" };
  try {
    return { status: "ok", items: adapt(wire) };
  } catch {
    return FIXTURES ? { status: "ok", items: fixture() } : { status: "unavailable" };
  }
}

// --- Overview / system health ----------------------------------------------

export const getPlatformKpis = (): Promise<PlatformKpi[]> =>
  read("admin", "/api/admin-svc/platform/system-health",
    // A null/absent value means the source was unavailable — surface that as
    // "Unavailable", never a fabricated "0".
    (w) => {
      const kv = (v: any): string => (v == null ? "Unavailable" : String(v));
      return [
        { key: "tenants", label: "Tenants", value: kv(w?.tenantsTotal) },
        { key: "learners", label: "Active learners", value: kv(w?.learnersTotal) },
        { key: "users", label: "Users", value: kv(w?.usersTotal) },
        { key: "ai", label: "AI requests (24h)", value: kv(w?.aiRequests24h) },
      ];
    },
    () => [
      { key: "tenants", label: "Tenants", value: "412" },
      { key: "learners", label: "Active learners", value: "186,204" },
      { key: "users", label: "Users", value: "24,910" },
      { key: "ai", label: "AI requests (24h)", value: "1.2M" },
    ]);

const adaptHealthRows = (w: any): PlatformHealthRow[] =>
  A(w, "services").map((r: any) => ({
    service: str(r.name ?? r.detail),
    status: (r.tone === "warn" ? "degraded" : r.tone === "down" ? "down" : "ok") as PlatformHealthRow["status"],
    latencyMs: numOrNull(r.latencyMs),
    uptime: str(r.status, "—"),
  }));

export const getPlatformHealth = (): Promise<PlatformHealthRow[]> =>
  read("admin", "/api/admin-svc/platform/system-health",
    adaptHealthRows,
    () => [
      { service: "identity-svc", status: "ok", latencyMs: 28, uptime: "Operational" },
      { service: "admin-svc", status: "ok", latencyMs: 41, uptime: "Operational" },
      { service: "tutor-svc", status: "degraded", latencyMs: 220, uptime: "Elevated latency" },
    ]);

/**
 * Full operational snapshot for the overview dashboard. Reads the same real
 * admin-svc aggregate as the KPI strip but surfaces every field the command
 * center charts (tenant-type split, lesson completion, AI 24h). `ok:false` marks
 * the empty fallback so the UI can show an error/empty state instead of zeros.
 */
const adaptMetrics = (w: any): PlatformMetrics => {
  if (w == null) return EMPTY_METRICS;
  const tc = w.tenantCounts;
  return {
    tenantCounts: tc
      ? {
          district: num(tc.district),
          school: num(tc.school),
          family: num(tc.family),
          unknown: num(tc.unknown),
        }
      : null,
    tenantsTotal: numOrNull(w.tenantsTotal),
    usersTotal: numOrNull(w.usersTotal),
    learnersTotal: numOrNull(w.learnersTotal),
    lessonRunsTotal: numOrNull(w.lessonRunsTotal),
    lessonRunsCompleted: numOrNull(w.lessonRunsCompleted),
    aiRequests24h: numOrNull(w.aiRequests24h),
    aiModelsActive24h: numOrNull(w.aiModelsActive24h),
    aiAvgLatencyMs24h: numOrNull(w.aiAvgLatencyMs24h),
    aiEstimatedCostUsd24h: numOrNull(w.aiEstimatedCostUsd24h),
    sources: w.sources ?? undefined,
    degraded: Boolean(w.degraded),
    ok: true,
  };
};

export const getPlatformMetrics = (): Promise<PlatformMetrics> =>
  read<PlatformMetrics>("admin", "/api/admin-svc/platform/system-health",
    adaptMetrics,
    () => ({
      tenantCounts: { district: 318, school: 71, family: 23, unknown: 0 },
      tenantsTotal: 412,
      usersTotal: 24910,
      learnersTotal: 186204,
      lessonRunsTotal: 982440,
      lessonRunsCompleted: 731002,
      aiRequests24h: 1204311,
      aiModelsActive24h: 6,
      aiAvgLatencyMs24h: 318,
      aiEstimatedCostUsd24h: 2841.55,
      degraded: false,
      ok: true,
    }));

// The unreadable snapshot: every metric is null (unavailable) and ok=false.
// No zeros — a failed read never masquerades as a real measurement.
const EMPTY_METRICS: PlatformMetrics = {
  tenantCounts: null,
  tenantsTotal: null, usersTotal: null, learnersTotal: null, lessonRunsTotal: null,
  lessonRunsCompleted: null, aiRequests24h: null, aiModelsActive24h: null,
  aiAvgLatencyMs24h: null, aiEstimatedCostUsd24h: null,
  degraded: true, ok: false,
};

/**
 * Daily new-users/new-learners series (last `days`) from admin-svc's real
 * `usage-trends` aggregate. Drives the growth area chart on the overview.
 */
export const getUsageTrends = (days = 30): Promise<UsageTrends> => {
  const d = Math.max(1, Math.min(90, Math.trunc(days)));
  return read("admin", `/api/admin-svc/platform/usage-trends?days=${d}`,
    (w) => {
      if (w == null) return { days: d, points: [], ok: false };
      const points = A(w, "points").map((p: any) => ({
        day: str(p.day),
        newUsers: num(p.newUsers),
        newLearners: num(p.newLearners),
      }));
      return { days: num(w.days) || d, points, ok: true };
    },
    () => ({ days: d, points: syntheticTrend(d), ok: true }));
};

/** Deterministic dev-only trend (fixtures): a gentle upward ramp with weekly dips. */
function syntheticTrend(days: number): UsageTrends["points"] {
  const out: UsageTrends["points"] = [];
  const base = new Date("2026-06-01T00:00:00Z").getTime();
  for (let i = 0; i < days; i++) {
    const t = i / Math.max(1, days - 1);
    const weekend = i % 7 === 5 || i % 7 === 6 ? 0.45 : 1;
    const learners = Math.round((40 + t * 160) * weekend + (i % 5) * 6);
    const users = Math.round((6 + t * 22) * weekend + (i % 3) * 2);
    out.push({ day: new Date(base + i * 86400000).toISOString().slice(0, 10), newUsers: users, newLearners: learners });
  }
  return out;
}

// --- Pilots (billing-svc operations read model) -----------------------------

/**
 * Provisioned pilots with live diagnostics, from billing-svc's real read model
 * (ACTIVE pilot subscription ⋈ tenant ⋈ coupon redemptions + onboarded counts).
 * This backs the Pilots console so a just-provisioned pilot appears immediately
 * with its seats/learners/coupon/expiry — the generic tenant model can't tell a
 * pilot district apart from a paid one.
 */
const adaptPilotRows = (w: any): PilotStatusRow[] =>
  A(w, "pilots", "items").map((r: any) => ({
    tenantId: str(r.tenantId),
    districtName: r.districtName ? str(r.districtName) : null,
    plan: r.plan ? str(r.plan) : null,
    tier: r.tier ? str(r.tier) : null,
    seatLimit: r.seatLimit == null ? null : num(r.seatLimit),
    seatsUsed: num(r.seatsUsed),
    seatsRemaining: r.seatsRemaining == null ? null : num(r.seatsRemaining),
    parentsOnboarded: num(r.parentsOnboarded),
    therapistsOnboarded: num(r.therapistsOnboarded),
    learnersCreated: num(r.learnersCreated),
    couponCode: r.couponCode ? str(r.couponCode) : null,
    redemptions: num(r.redemptions),
    expiresAt: r.expiresAt ? iso(r.expiresAt) : null,
    status: (["active", "expired", "none"].includes(r.status) ? r.status : "active") as PilotStatusRow["status"],
  }));

export const getPilots = (): Promise<PilotStatusRow[]> =>
  read("billing", "/api/billing/admin/pilots",
    adaptPilotRows,
    () => PILOT_FIXTURES);

// --- Coupons & promotions (billing-svc canonical store) ----------------------

const adaptCoupon = (r: any): CouponRow => ({
  code: str(r.code),
  description: r.description ? str(r.description) : null,
  couponType: (["DISCOUNT", "SUBSCRIPTION", "PROVISIONING"].includes(r.coupon_type)
    ? r.coupon_type
    : "DISCOUNT") as CouponRow["couponType"],
  discountPct: num(r.discount_pct),
  maxRedemptions: r.max_redemptions == null ? null : num(r.max_redemptions),
  maxRedemptionsPerUser:
    r.max_redemptions_per_user == null ? null : num(r.max_redemptions_per_user),
  redemptions: num(r.redemptions),
  active: Boolean(r.active),
  emailBound: Boolean(r.assigned_email),
  assignedEmail: r.assigned_email ? str(r.assigned_email) : null,
  campaign: r.campaign ? str(r.campaign) : null,
  grantsTier: r.grants_tier ? str(r.grants_tier) : null,
  grantsPlan: r.grants_plan ? str(r.grants_plan) : null,
  grantsSeatLimit: r.grants_seat_limit == null ? null : num(r.grants_seat_limit),
  grantsDurationDays: r.grants_duration_days == null ? null : num(r.grants_duration_days),
  createdAt: r.created_at ? iso(r.created_at) : null,
  startsAt: r.starts_at ? iso(r.starts_at) : null,
  expiresAt: r.expires_at ? iso(r.expires_at) : null,
});

const adaptCouponRows = (w: any): CouponRow[] => A(w, "coupons").map(adaptCoupon);

/** All coupon codes (pilot access, subscription grants, checkout discounts). */
export const getCoupons = (): Promise<CouponRow[]> =>
  read("billing", "/api/billing/admin/coupons",
    adaptCouponRows,
    () => [
      { code: "PILOT-NORTHGATE", description: "Northgate USD pilot", couponType: "PROVISIONING", discountPct: 0, maxRedemptions: 1, maxRedemptionsPerUser: null, redemptions: 1, active: true, emailBound: false, assignedEmail: null, campaign: "district-pilots-2026", grantsTier: "enterprise", grantsPlan: "enterprise", grantsSeatLimit: 250, grantsDurationDays: 180, createdAt: "2026-03-01T00:00:00Z", startsAt: null, expiresAt: "2026-09-01T00:00:00Z" },
      { code: "FAMILY-SPRING-30", description: "Spring family promo", couponType: "DISCOUNT", discountPct: 30, maxRedemptions: 500, maxRedemptionsPerUser: 1, redemptions: 212, active: true, emailBound: false, assignedEmail: null, campaign: "spring-2026", grantsTier: null, grantsPlan: null, grantsSeatLimit: null, grantsDurationDays: null, createdAt: "2026-03-15T00:00:00Z", startsAt: null, expiresAt: "2026-06-30T00:00:00Z" },
    ]);

const adaptCouponAnalytics = (w: any): CouponAnalytics => ({
  totals: {
    codes: num(w?.totals?.codes),
    activeCodes: num(w?.totals?.activeCodes),
    succeeded: num(w?.totals?.succeeded),
    failed: num(w?.totals?.failed),
  },
  byType: A(w, "byType").map((r: any) => ({
    couponType: str(r.coupon_type ?? r.couponType), succeeded: num(r.succeeded), failed: num(r.failed),
  })),
  byCampaign: A(w, "byCampaign").map((r: any) => ({
    campaign: str(r.campaign, "(none)"), succeeded: num(r.succeeded), failed: num(r.failed),
  })),
  last30Days: A(w, "last30Days").map((r: any) => ({
    day: str(r.day), succeeded: num(r.succeeded), failed: num(r.failed),
  })),
  failureReasons: A(w, "failureReasons").map((r: any) => ({
    reason: str(r.reason, "unknown"), count: num(r.count),
  })),
});

/** Ledger aggregates for the analytics strip (totals, campaigns, failures). */
export const getCouponAnalytics = (): Promise<CouponAnalytics> =>
  read("billing", "/api/billing/admin/coupons/analytics",
    adaptCouponAnalytics,
    () => ({
      totals: { codes: 14, activeCodes: 11, succeeded: 428, failed: 37 },
      byType: [
        { couponType: "PROVISIONING", succeeded: 12, failed: 2 },
        { couponType: "DISCOUNT", succeeded: 402, failed: 30 },
        { couponType: "SUBSCRIPTION", succeeded: 14, failed: 5 },
      ],
      byCampaign: [
        { campaign: "spring-2026", succeeded: 212, failed: 12 },
        { campaign: "district-pilots-2026", succeeded: 12, failed: 2 },
      ],
      last30Days: [],
      failureReasons: [
        { reason: "exhausted", count: 18 },
        { reason: "expired", count: 11 },
        { reason: "email_mismatch", count: 8 },
      ],
    }));

// --- Tenants ----------------------------------------------------------------

const adaptTenant = (r: any): TenantRow => {
  const name = str(r.name ?? r.displayName, "Tenant");
  const t = str(r.type).toUpperCase();
  return {
    id: str(r.id),
    name,
    mono: monoOf(name),
    color: colorFor(str(r.id) || name),
    type: (t.includes("NONPROFIT")
      ? "nonprofit"
      : t.includes("FOUNDATION")
        ? "foundation"
        : t.includes("SCHOOL")
          ? "school"
          : t.includes("PILOT") || t.includes("TRIAL")
            ? "pilot"
            : "district") as TenantRow["type"],
    plan: r.plan ? str(r.plan) : undefined,
    seats: num(r.seats ?? r.seatCount),
    status: ((s) => (s.startsWith("susp") ? "suspended" : s.startsWith("trial") ? "trial" : "active"))(str(r.status).toLowerCase()) as TenantRow["status"],
    created: iso(r.createdAt ?? r.created).slice(0, 10),
  };
};

const adaptTenantRows = (w: any): TenantRow[] => A(w, "tenants", "items", "data").map(adaptTenant);

export const getTenants = (): Promise<TenantRow[]> =>
  read("admin", "/api/admin-svc/tenants",
    adaptTenantRows,
    () => [
      { id: "t_001", name: "Riverside USD", mono: "RU", color: "#7C3AED", type: "district", plan: "Enterprise", seats: 12400, status: "active", created: "2024-08-01" },
      { id: "t_002", name: "Lakeside Charter", mono: "LC", color: "#06B6D4", type: "school", plan: "Growth", seats: 1800, status: "trial", created: "2025-02-11" },
      { id: "t_003", name: "Northgate Pilot", mono: "NP", color: "#F59E0B", type: "pilot", plan: "Pilot", seats: 250, status: "suspended", created: "2025-09-03" },
    ]);

// --- Learners ----------------------------------------------------------------

const adaptLearnerRows = (w: any): LearnerRow[] =>
  A(w, "learners", "items", "data").map((r: any) => {
    const name = str(r.displayName ?? r.name, "Learner");
    const lvl = num(r.functioningLevel ?? r.level) || 1;
    return {
      id: str(r.id ?? r.learnerId),
      name,
      initials: monoOf(name),
      color: colorFor(str(r.id) || name),
      tenant: str(r.tenantName ?? r.tenant, "—"),
      grade: str(r.grade, "Ungraded"),
      level: (lvl >= 1 && lvl <= 5 ? lvl : 1) as LearnerRow["level"],
      primaryTutor: str(r.primaryTutor, "Nova"),
      status: (r.flagged ? "review" : "active") as LearnerRow["status"],
    };
  });

export const getLearners = (): Promise<LearnerRow[]> =>
  read("admin", "/api/admin-svc/learners",
    adaptLearnerRows,
    () => [
      { id: "lr_001", name: "Jordan P.", initials: "JP", color: "#7C3AED", tenant: "Riverside USD", grade: "Grade 4", level: 2, primaryTutor: "Nova", status: "active" },
      { id: "lr_002", name: "Sam R.", initials: "SR", color: "#0EA5E9", tenant: "Lakeside Charter", grade: "Grade 7", level: 4, primaryTutor: "Atlas", status: "review" },
    ]);

// --- Global billing ---------------------------------------------------------

const adaptBillingRows = (w: any): BillingRow[] =>
  A(w, "accounts", "items").map((r: any) => ({
    tenant: str(r.tenantName ?? r.tenantId, "—"),
    plan: str(r.plan, "—"),
    mrr: numOrNull(r.mrr),
    seats: numOrNull(r.seats),
    status: ((s) => (s.includes("past") ? "past_due" : s.includes("cancel") ? "canceled" : "current"))(str(r.status).toLowerCase()) as BillingRow["status"],
  }));

export const getBillingRows = (): Promise<BillingRow[]> =>
  read("admin", "/api/admin-svc/billing/accounts",
    adaptBillingRows,
    () => [
      { tenant: "Riverside USD", plan: "Enterprise", mrr: 41000, seats: 12400, status: "current" },
      { tenant: "Lakeside Charter", plan: "Growth", mrr: 5400, seats: 1800, status: "past_due" },
    ]);

// --- AIVO Pad waitlist ------------------------------------------------------

// The unreadable snapshot: zeroed KPIs + empty lists, so a failed backend read
// renders as "no data" rather than invented sign-ups/deposits.
const PAD_EMPTY_VIEW: PadWaitlistView = {
  kpis: { signups: 0, depositsHeld: 0, depositValueCents: 0, conversionPct: 0, refundsInFlight: 0 },
  rows: [],
  colorMix: [],
};

/**
 * Waitlist sign-ups + refundable reservation deposits for the AIVO Pad console.
 * admin-svc reads the web BFF's `pad_waitlist_signups` / `pad_reservations`
 * tables and masks every email server-side — a raw address never crosses this
 * boundary. Rows read from the live store carry `live: true`; fixtures don't.
 */
const adaptPadView = (w: any): PadWaitlistView => {
  if (w == null) return PAD_EMPTY_VIEW;
  return {
    kpis: {
      signups: num(w.kpis?.signups),
      depositsHeld: num(w.kpis?.depositsHeld),
      depositValueCents: num(w.kpis?.depositValueCents),
      conversionPct: num(w.kpis?.conversionPct),
      refundsInFlight: num(w.kpis?.refundsInFlight),
    },
    rows: A(w, "rows").map(adaptPadRow),
    colorMix: A(w, "colorMix").map((c: any) => ({
      color: str(c.color),
      name: str(c.name, str(c.color, "—")),
      count: num(c.count),
    })),
  };
};

export const getPadWaitlist = (): Promise<PadWaitlistView> =>
  read<PadWaitlistView>("admin", "/api/admin-svc/pad-waitlist",
    adaptPadView,
    () => ({
      kpis: { signups: 6, depositsHeld: 2, depositValueCents: 17500, conversionPct: 33, refundsInFlight: 0 },
      rows: [
        { id: "pw_001", maskedEmail: "sa•••@gmail.com", live: false, country: "US", relationship: "Parent", plan: "deposit", depositCents: 10000, color: "aivo-violet", colorName: "Aivo Violet", createdAt: "2026-07-18T09:20:00Z", status: "held", refundable: true, refund: null, reservationId: "pr_001" },
        { id: "pw_002", maskedEmail: "do•••@school.ng", live: false, country: "NG", relationship: "Educator", plan: "free", depositCents: 0, color: "aivo-aqua", colorName: "Aivo Aqua", createdAt: "2026-07-18T14:05:00Z", status: "subscribed", refundable: false, refund: null, reservationId: null },
        { id: "pw_003", maskedEmail: "pn•••@gmail.com", live: false, country: "IN", relationship: "Parent", plan: "deposit", depositCents: 7500, color: "orchid-purple", colorName: "Orchid Purple", createdAt: "2026-07-19T11:40:00Z", status: "held", refundable: true, refund: null, reservationId: "pr_003" },
        { id: "pw_004", maskedEmail: "jw•••@therapy.ie", live: false, country: "IE", relationship: "Therapist", plan: "free", depositCents: 0, color: "lavender-teal", colorName: "Lavender + Teal", createdAt: "2026-07-20T10:15:00Z", status: "subscribed", refundable: false, refund: null, reservationId: null },
        { id: "pw_005", maskedEmail: "mo•••@district.ke", live: false, country: "KE", relationship: "School admin", plan: "deposit", depositCents: 15000, color: "midnight-navy", colorName: "Midnight Navy", createdAt: "2026-07-21T08:30:00Z", status: "refund_unverified", refundable: false, refund: { status: "unverified", attempt: 0, failureReason: null, requestedVia: "legacy", requestedAt: "2026-07-22T10:00:00Z", confirmedAt: null }, reservationId: "pr_005" },
        { id: "pw_006", maskedEmail: "lt•••@gmail.com", live: false, country: "US", relationship: "Parent", plan: "free", depositCents: 0, color: "aivo-aqua", colorName: "Aivo Aqua", createdAt: "2026-07-21T16:50:00Z", status: "subscribed", refundable: false, refund: null, reservationId: null },
      ],
      colorMix: [
        { color: "aivo-violet", name: "Aivo Violet", count: 1 },
        { color: "aivo-aqua", name: "Aivo Aqua", count: 2 },
        { color: "midnight-navy", name: "Midnight Navy", count: 1 },
        { color: "lavender-teal", name: "Lavender + Teal", count: 1 },
        { color: "orchid-purple", name: "Orchid Purple", count: 1 },
      ],
    }));

// --- Curriculum mappings (jurisdictions) ------------------------------------

const adaptCurriculumRows = (w: any): CurriculumMappingRow[] =>
  A(w, "districts", "items").map((r: any) => ({
    id: str(r.id),
    name: str(r.name, "—"),
    country: str(r.country),
    region: str(r.region, ""),
    state: str(r.state, ""),
    zipCodes: Array.isArray(r.zipCodes) ? r.zipCodes.map(String) : [],
    frameworkCode: str(r.frameworkCode, ""),
    frameworkName: str(r.frameworkName, ""),
  }));

export const getCurriculumMappings = (): Promise<CurriculumMappingRow[]> =>
  read("admin", "/api/admin-svc/curriculum/jurisdictions",
    adaptCurriculumRows,
    () => [
      { id: "us-ca-riverside", name: "Riverside USD", country: "US", region: "CA", state: "CA", zipCodes: ["92501", "92503"], frameworkCode: "US-CCSS", frameworkName: "Common Core State Standards" },
      { id: "ke-nairobi", name: "Nairobi County", country: "KE", region: "Nairobi", state: "", zipCodes: [], frameworkCode: "KE-CBC", frameworkName: "Competency-Based Curriculum" },
    ]);

// --- Seat enforcement (§16) -------------------------------------------------

const adaptSeatRows = (w: any): SeatRow[] =>
  A(w, "seats").map((r: any) => ({
    tenantId: str(r.tenantId),
    name: str(r.name, "—"),
    type: str(r.type, "").toLowerCase(),
    seatLimit: r.seatLimit == null ? null : num(r.seatLimit),
    used: num(r.used),
    allocated: r.allocated == null ? null : num(r.allocated),
    utilizationPct: r.utilizationPct == null ? null : num(r.utilizationPct),
    status: (["ok", "warn", "over", "unlimited"].includes(r.status) ? r.status : "ok") as SeatRow["status"],
  }));

export const getSeatRows = (): Promise<SeatRow[]> =>
  read("admin", "/api/admin-svc/seats",
    adaptSeatRows,
    () => [
      { tenantId: "t_001", name: "Riverside USD", type: "district", seatLimit: 12400, used: 11890, allocated: 12000, utilizationPct: 96, status: "warn" },
      { tenantId: "t_003", name: "Northgate Pilot", type: "pilot", seatLimit: 250, used: 263, allocated: 250, utilizationPct: 105, status: "over" },
      { tenantId: "t_002", name: "Lakeside Charter", type: "school", seatLimit: 1800, used: 900, allocated: 1000, utilizationPct: 50, status: "ok" },
    ]);

// --- Feature flags ----------------------------------------------------------

const adaptFlagRows = (w: any): FeatureFlagRow[] => {
  const groups = [w?.flags?.enterprise, w?.flags?.sprintPipeline].filter(Array.isArray) as any[][];
  const flat = groups.length ? groups.flat() : A(w, "flags", "items");
  return flat.map((r: any) => ({
    key: str(r.key ?? r.envVar),
    description: str(r.label ?? r.description ?? r.name, ""),
    enabled: Boolean(r.active ?? r.enabled),
    rollout: (r.active ?? r.enabled) ? 100 : 0,
    scope: "global" as const,
  }));
};

export const getFeatureFlags = (): Promise<FeatureFlagRow[]> =>
  read("admin", "/api/admin-svc/feature-flags",
    adaptFlagRows,
    () => [
      { key: "brain_clone_v2", description: "Two-brain provenance clone", enabled: true, rollout: 100, scope: "global" },
      { key: "tutor_voice_beta", description: "Voice tutor (beta)", enabled: false, rollout: 0, scope: "global" },
    ]);

/**
 * The AIVO_FEATURE_GENERATED_LESSONS kill switch as admin-svc resolves it
 * (env + persisted runtime override), for the serve-mode panel (ADR 0014
 * Decision 6). Deliberately NOT built on `read`: this reading feeds a
 * "generation is off / on" statement, so an unreachable inventory must stay
 * distinguishable from a flag the backend does not publish — collapsing both
 * to `false` would report generation as safely disabled when it is simply
 * unknown. No fixture path: this getter never substitutes data.
 */
export type GeneratedLessonsFlagRead =
  | { state: "unavailable"; reason: string }
  | { state: "absent" }
  | { state: "read"; active: boolean };

export async function getGeneratedLessonsFlag(): Promise<GeneratedLessonsFlagRead> {
  const meta = await svcJsonMeta("admin", "/api/admin-svc/feature-flags");
  if (!meta.ok) return { state: "unavailable", reason: meta.reason };
  const w = meta.body as any;
  const groups = [w?.flags?.enterprise, w?.flags?.sprintPipeline].filter(Array.isArray) as any[][];
  const flat = groups.length ? groups.flat() : A(w, "flags", "items");
  const row = flat.find(
    (r: any) => str(r?.key) === "generatedLessons" || str(r?.envVar) === "AIVO_FEATURE_GENERATED_LESSONS",
  );
  if (!row) return { state: "absent" };
  return { state: "read", active: Boolean(row.active ?? row.enabled) };
}

// --- Global audit -----------------------------------------------------------

const adaptAuditRows = (w: any): AuditRow[] =>
  A(w, "entries", "items", "rows").map((r: any) => ({
    id: str(r.id),
    occurredAt: iso(r.createdAt ?? r.occurredAt),
    actor: str(r.actorEmail ?? r.actorId ?? r.actor),
    action: str(r.action),
    target: str(r.resourceId ?? r.resourceType ?? r.target, "—"),
    outcome: (str(r.outcome ?? "success").toLowerCase().startsWith("fail") ? "failure" : "success") as AuditRow["outcome"],
  }));

export const getAuditEvents = (): Promise<AuditRow[]> =>
  read("admin", "/api/admin-svc/audit-log",
    adaptAuditRows,
    () => [
      { id: "a_1", occurredAt: "2026-06-26T09:00:00Z", actor: "ops@aivo", action: "tenant.suspend", target: "t_044", outcome: "success" },
      { id: "a_2", occurredAt: "2026-06-26T08:30:00Z", actor: "sec@aivo", action: "impersonation.start", target: "lr_991", outcome: "success" },
    ]);

// --- Email delivery (comms-svc outbox via admin-svc) ------------------------

const EMAIL_STATUSES = ["pending", "sending", "sent", "failed", "dead_letter", "bounced", "complained", "superseded"];

const adaptEmailRows = (w: any): EmailEventRow[] =>
  A(w, "emails", "items").map((r: any) => ({
    id: str(r.id),
    toEmail: str(r.toEmail ?? r.to, "—"),
    subject: str(r.subject ?? r.templateAlias ?? r.tag, "—"),
    template: str(r.templateAlias ?? r.sendKind ?? r.tag, "—"),
    status: (EMAIL_STATUSES.includes(str(r.status).toLowerCase()) ? str(r.status).toLowerCase() : "pending") as EmailEventRow["status"],
    attempt: num(r.attempt),
    maxAttempts: num(r.maxAttempts),
    lastError: str(r.lastError, ""),
    providerMessageId: str(r.providerMessageId, ""),
    createdAt: iso(r.createdAt),
    sentAt: iso(r.sentAt),
    failedAt: iso(r.failedAt),
  }));

export const getEmailEvents = (): Promise<EmailEventRow[]> =>
  read("admin", "/api/admin-svc/settings/emails",
    adaptEmailRows,
    () => [
      { id: "em_1", toEmail: "parent@example.com", subject: "parent_upgrade_request", template: "parent_upgrade_request", status: "failed", attempt: 6, maxAttempts: 6, lastError: "Postmark 422 — inactive recipient", providerMessageId: "", createdAt: "2026-06-28T06:00:00Z", sentAt: "", failedAt: "2026-06-28T06:05:00Z" },
      { id: "em_2", toEmail: "teacher@example.com", subject: "collaboration_invite", template: "collaboration_invite", status: "sent", attempt: 1, maxAttempts: 6, lastError: "", providerMessageId: "pm_abc123", createdAt: "2026-06-28T05:00:00Z", sentAt: "2026-06-28T05:00:05Z", failedAt: "" },
      { id: "em_3", toEmail: "newparent@example.com", subject: "district_admin_invite", template: "district_admin_invite", status: "pending", attempt: 0, maxAttempts: 6, lastError: "", providerMessageId: "", createdAt: "2026-06-28T07:00:00Z", sentAt: "", failedAt: "" },
    ]);

// --- Security operations ----------------------------------------------------

// The backend severity scale is sev1..sev4 (sev1 = most severe). Map it onto
// the console's critical/high/medium/low so "critical" counts include sev1
// rows — previously "sev1" slipped through unmapped and critical read as 0.
const SEV_MAP: Record<string, SecurityIncidentRow["severity"]> = {
  sev1: "critical", sev2: "high", sev3: "medium", sev4: "low",
  critical: "critical", high: "high", medium: "medium", low: "low",
};

const adaptSecurityRows = (w: any): SecurityIncidentRow[] =>
  A(w, "incidents", "items").map((r: any) => ({
    id: str(r.id),
    severity: SEV_MAP[str(r.severity ?? "low").toLowerCase()] ?? "low",
    title: str(r.title ?? r.summary, "incident"),
    status: ((s) => (s.includes("resolv") || s.includes("closed") ? "resolved" : s.includes("invest") || s.includes("review") ? "investigating" : "open"))(str(r.status).toLowerCase()) as SecurityIncidentRow["status"],
    openedAt: iso(r.detectedAt ?? r.createdAt),
  }));

export const getSecurityIncidents = (): Promise<SecurityIncidentRow[]> =>
  read("admin", "/api/admin-svc/security/incidents",
    adaptSecurityRows,
    () => [
      { id: "s_1", severity: "high", title: "Anomalous login burst — tenant t_120", status: "investigating", openedAt: "2026-06-25T22:10:00Z" },
      { id: "s_2", severity: "medium", title: "Expired TLS cert — status-page", status: "open", openedAt: "2026-06-26T01:00:00Z" },
    ]);

// --- Background jobs --------------------------------------------------------

const adaptJobRows = (w: any): JobRow[] =>
  A(w, "jobs", "items").map((r: any) => ({
    id: str(r.id ?? r.name ?? r.jobName),
    name: str(r.name ?? r.jobName),
    schedule: str(r.schedule, "—"),
    lastRun: iso(r.lastRun ?? r.lastSeenAt ?? r.lastRunAt) || "—",
    status: jobStatusOf(r),
  }));

export const getJobs = (): Promise<JobRow[]> =>
  read("admin", "/api/admin-svc/jobs",
    adaptJobRows,
    () => [
      { id: "j_1", name: "audit-retention", schedule: "0 3 * * *", lastRun: "2026-06-26T03:00:00Z", status: "ok" },
      { id: "j_2", name: "roster-sync", schedule: "*/15 * * * *", lastRun: "2026-06-26T08:45:00Z", status: "failed" },
    ]);

// --- Compliance -------------------------------------------------------------

const adaptComplianceRows = (w: any): ComplianceRow[] =>
  A(w, "controls", "items").map((r: any) => ({
    framework: str(r.category, "Control"),
    control: str(r.label ?? r.id),
    status: ((s) => (["pass", "ok", "met", "green"].includes(s) ? "met" : ["fail", "gap", "red"].includes(s) ? "gap" : "in_progress"))(str(r.status).toLowerCase()) as ComplianceRow["status"],
    evidence: r.evidence ? str(r.evidence) : undefined,
  }));

export const getComplianceRows = (): Promise<ComplianceRow[]> =>
  read<ComplianceRow[]>("admin", "/api/admin-svc/compliance/controls",
    adaptComplianceRows,
    () => [
      { framework: "SOC 2", control: "CC6.1 — Logical access", status: "met", evidence: "evidence/cc6.1.pdf" },
      { framework: "FERPA", control: "Data minimization", status: "in_progress" },
    ]);

// --- AI governance ----------------------------------------------------------

const adaptAiCostRows = (w: any): AiCostRow[] =>
  A(w, "tenants").map((r: any) => ({
    budgetAvailable: r.budget?.budgetAvailable === true,
    tenant: str(r.tenantName ?? r.tenantId, "—"),
    type: str(r.tenantType, "—"),
    requests24h: num(r.requestCount24h),
    costUsd24h: num(r.estimatedCostUsd24h),
    warned: Boolean(r.budget?.warned),
    exceeded: Boolean(r.budget?.exceeded),
  }));

export const getAiCosts = (): Promise<AiCostRow[]> =>
  read("admin", "/api/admin-svc/platform/ai-costs",
    adaptAiCostRows,
    () => [
      { tenant: "Riverside USD", type: "district", requests24h: 41200, costUsd24h: 182.5, warned: false, exceeded: false },
      { tenant: "Lakeside Charter", type: "school", requests24h: 9800, costUsd24h: 61.2, warned: true, exceeded: false },
    ]);

const adaptSafetyRows = (w: any): SafetyIncidentRow[] =>
  A(w, "items", "moderation").map((r: any) => ({
    id: str(r.id),
    severity: ((c) => (c >= 0.8 ? "high" : c >= 0.5 ? "medium" : "low"))(num(r.flagConfidence)) as SafetyIncidentRow["severity"],
    category: str(r.flagReason ?? r.contentType, "flag"),
    summary: str(r.contentType ?? r.content, ""),
    tenant: r.tenantId ? str(r.tenantId) : null,
    status: ((s) => (s.includes("resolv") || s.includes("clear") ? "resolved" : s.includes("review") ? "reviewing" : "open"))(str(r.status).toLowerCase()) as SafetyIncidentRow["status"],
    openedAt: iso(r.createdAt),
  }));

export const getSafetyIncidents = (): Promise<SafetyIncidentRow[]> =>
  read("admin", "/api/admin-svc/moderation",
    adaptSafetyRows,
    () => [
      { id: "si_1", severity: "high", category: "self-harm signal", summary: "tutor-turn", tenant: "Riverside USD", status: "reviewing", openedAt: "2026-06-25T19:30:00Z" },
    ]);

// --- Support ----------------------------------------------------------------

// The backend now returns the CANONICAL enums directly (open|in_progress|
// escalated|resolved|closed, low|normal|high|urgent) — pass them through with a
// safe fallback instead of the old lossy string-collapse.
const SUPPORT_STATUSES = new Set(["open", "in_progress", "escalated", "resolved", "closed"]);
const SUPPORT_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const normStatus = (s: any): SupportTicketRow["status"] => {
  const v = str(s).toLowerCase();
  return (SUPPORT_STATUSES.has(v) ? v : "open") as SupportTicketRow["status"];
};
const normPriority = (p: any): SupportTicketRow["priority"] => {
  const v = str(p, "normal").toLowerCase();
  return (SUPPORT_PRIORITIES.has(v) ? v : "normal") as SupportTicketRow["priority"];
};
const mapSupportRow = (r: any): SupportTicketRow => ({
  id: str(r.id),
  subject: str(r.subject),
  tenant: r.tenantId ? str(r.tenantId) : "—",
  tenantId: r.tenantId ? str(r.tenantId) : null,
  priority: normPriority(r.priority),
  status: normStatus(r.status),
  assigneeId: r.assigneeId ? str(r.assigneeId) : null,
  updatedAt: iso(r.updatedAt ?? r.createdAt),
});

const adaptSupportRows = (w: any): SupportTicketRow[] => A(w, "tickets", "items").map(mapSupportRow);

export interface SupportCasesPage {
  rows: SupportTicketRow[];
  total: number | null;
}

/** D18 T12 (CS-11): expose admin-svc's authoritative `total` alongside the page of support tickets. */
export const adaptSupportPage = (w: any): SupportCasesPage => {
  const rows = adaptSupportRows(w);
  const total = typeof w?.total === "number" && Number.isFinite(w.total) ? w.total : null;
  return { rows, total };
};

export const getSupportCases = (): Promise<SupportTicketRow[]> =>
  read("admin", "/api/admin-svc/support/tickets",
    adaptSupportRows,
    () => [
      { id: "SUP-2231", subject: "Roster sync stuck", tenant: "Riverside USD", tenantId: null, priority: "high", status: "escalated", assigneeId: null, updatedAt: "2026-06-26T08:10:00Z" },
    ]);

/** Full case detail + timeline for the drawer. Null when unavailable/not found. */
export async function getSupportCase(id: string): Promise<SupportTicketDetail | null> {
  const w = (await svcJson("admin", `/api/admin-svc/support/tickets/${encodeURIComponent(id)}`)) as any;
  if (w == null || !w.ticket) return null;
  const r = w.ticket;
  return {
    ...mapSupportRow(r),
    body: str(r.body),
    resolution: r.resolution ? str(r.resolution) : null,
    userId: r.userId ? str(r.userId) : null,
    createdAt: iso(r.createdAt),
    comments: A(w, "comments").map((c: any) => ({
      id: str(c.id),
      authorEmail: str(c.authorEmail),
      authorRole: str(c.authorRole),
      body: str(c.body),
      kind: (str(c.kind) === "event" ? "event" : "comment") as SupportTicketComment["kind"],
      createdAt: iso(c.createdAt),
    })),
  };
}

// --- Global content ---------------------------------------------------------

const adaptContentRows = (w: any): ContentItemRow[] =>
  A(w, "packs", "items", "data").map((r: any) => ({
    id: str(r.id),
    title: str(r.title ?? r.name),
    kind: "pack" as const,
    status: ((s) => (s.includes("publish") ? "published" : s.includes("review") ? "in_review" : "draft"))(str(r.status).toLowerCase()) as ContentItemRow["status"],
    owner: str(r.owner ?? r.createdBy, "—"),
    updatedAt: iso(r.updatedAt ?? r.createdAt).slice(0, 10),
  }));

export const getContentRows = (): Promise<ContentItemRow[]> =>
  read("admin", "/api/admin/content-cms/packs",
    adaptContentRows,
    () => [
      { id: "c_1", title: "Fractions — visual models", kind: "pack", status: "published", owner: "content@aivo", updatedAt: "2026-06-19" },
    ]);

// --- Impersonation (identity-svc) -------------------------------------------

const adaptImpersonationRows = (w: any): ImpersonationRow[] =>
  A(w, "sessions", "history", "items").map((r: any) => ({
    id: str(r.id),
    actor: str(r.actorId ?? r.actorEmail ?? r.act),
    subject: str(r.subjectId ?? r.subjectEmail ?? r.sub),
    reason: str(r.reason ?? r.justificationTicketId, "—"),
    startedAt: iso(r.startedAt),
    endedAt: r.endedAt ? iso(r.endedAt) : undefined,
    status: (r.endedAt ? "ended" : "active") as ImpersonationRow["status"],
  }));

export const getImpersonationSessions = (): Promise<ImpersonationRow[]> =>
  read("identity", "/api/impersonation/history",
    adaptImpersonationRows,
    () => [
      { id: "i_1", actor: "ops@aivo", subject: "principal@riverside", reason: "Ticket SUP-2231", startedAt: "2026-06-20T14:02:00Z", endedAt: "2026-06-20T14:19:00Z", status: "ended" },
    ]);

// --- Access (operator directory, identity-svc) ------------------------------

export const getAccessDirectory = (): Promise<OperatorRow[]> =>
  // identity-svc's platform-staff directory (managed internal roles).
  read("identity", "/api/admin/staff",
    (w) => A(w, "staff", "operators", "items").map(adaptOperator),
    () => [
      { id: "op_1", name: "Ada Ops", email: "ada@aivolearning.com", role: "PLATFORM_ADMIN", status: "active", credentialPending: false, manageable: false, lastActive: "2026-06-28T07:10:00Z" },
      { id: "op_2", name: "Devon Eng", email: "devon@aivolearning.com", role: "DEVOPS", status: "active", credentialPending: false, manageable: true, lastActive: "2026-06-27T22:40:00Z" },
      { id: "op_3", name: "Fin Lee", email: "fin@aivolearning.com", role: "FINANCE", status: "active", credentialPending: true, manageable: true, lastActive: "—" },
    ]);

export const readAccessDirectorySource = (): Promise<OverviewSourceResult<{ operators: OperatorRow[] }>> =>
  readSource({
    svc: "identity",
    path: "/api/admin/staff",
    source: "identity-svc · platform staff",
    adapt: (w) => ({
      operators: A(w, "staff").map(adaptOperator),
    }),
    fixture: async () => ({ operators: await getAccessDirectory() }),
    isEmpty: (data) => data.operators.length === 0,
  });

export async function readAssignableRolesSource(): Promise<AssignableRoles> {
  const source = await readSource({
    svc: "identity",
    path: "/api/admin/staff/assignable-roles",
    source: "identity-svc · assignable operator roles",
    adapt: parseAssignableRolesResponse,
  });
  if (source.state === "permission_limited") return { state: "unavailable", reason: "denied" };
  return source.data ?? { state: "unavailable", reason: "unavailable" };
}

// --- Settings (identity self-service + admin webhooks/integrations) ---------

export const getActiveSessions = (): Promise<ListReadResult<SessionRow>> =>
  readList("identity", "/api/auth/sessions",
    (w) => A(w, "sessions", "items").map((r: any) => ({
      id: str(r.id),
      device: str(r.device ?? r.userAgent ?? r.deviceName, "Unknown device"),
      ip: str(r.ip ?? r.ipAddress, "—"),
      lastSeen: iso(r.lastSeenAt ?? r.lastSeen ?? r.lastUsedAt) || "—",
      current: Boolean(r.current ?? r.isCurrent),
    })),
    () => [
      { id: "se_1", device: "Chrome · macOS", ip: "10.4.2.11", lastSeen: "2026-06-28T07:55:00Z", current: true },
      { id: "se_2", device: "Safari · iPhone", ip: "10.4.2.40", lastSeen: "2026-06-27T19:02:00Z", current: false },
    ]);

export const getApiKeys = (): Promise<ListReadResult<ApiKeyRow>> =>
  readList("admin", "/api/admin-svc/api-keys",
    (w) => A(w, "keys", "items").map((r: any) => {
      const scopes: string[] = Array.isArray(r.scopes) ? r.scopes.map(String) : [];
      const writable = scopes.some((s) => s.includes("write")) || str(r.scope).includes("write");
      return {
        id: str(r.id),
        label: str(r.name ?? r.label, "API key"),
        prefix: str(r.keyPrefix ?? r.prefix, "—"),
        scope: (writable ? "read-write" : "read-only") as ApiKeyRow["scope"],
        createdAt: iso(r.createdAt).slice(0, 10),
        lastUsed: r.lastUsedAt ? iso(r.lastUsedAt).slice(0, 10) : null,
      };
    }),
    () => [{ id: "ak_1", label: "CI read-only", prefix: "aivo_pk_8f3", scope: "read-only", createdAt: "2026-05-01", lastUsed: "2026-06-27" }]);

function adaptWebhookRows(w: any): WebhookRow[] {
  return A(w, "webhooks", "items").map((r: any) => ({
    id: str(r.id),
    url: str(r.url),
    events: Array.isArray(r.events) ? r.events.join(", ") : str(r.events ?? r.eventGlob, "*"),
    status: (typeof r.active === "boolean"
      ? (r.active ? "active" : "paused")
      : str(r.status).includes("paus")
        ? "paused"
        : "active") as WebhookRow["status"],
    lastDelivery: r.lastDeliveryAt ? iso(r.lastDeliveryAt) : null,
  }));
}

export const getWebhooks = (): Promise<ListReadResult<WebhookRow>> =>
  readList("admin", "/api/admin-svc/settings/webhooks",
    adaptWebhookRows,
    () => [{ id: "wh_1", url: "https://hooks.aivolearning.com/audit", events: "audit.*", status: "active", lastDelivery: "2026-06-28T06:00:00Z" }]);

export interface WebhooksMetaResult {
  status: "ok" | "unavailable";
  items: WebhookRow[];
  deliveries: Array<{ id: string; webhookId: string; event: string; responseStatus: number | null; deliveredAt: string }>;
  manageWebhooks: boolean;
}

export const getWebhooksWithMeta = async (): Promise<WebhooksMetaResult> => {
  const meta = await svcJsonMeta("admin", "/api/admin-svc/settings/webhooks");
  if (!meta.ok) {
    if (FIXTURES && meta.reason !== "forbidden") {
      return {
        status: "ok",
        items: [{ id: "wh_1", url: "https://hooks.aivolearning.com/audit", events: "audit.*", status: "active", lastDelivery: "2026-06-28T06:00:00Z" }],
        deliveries: [],
        manageWebhooks: true,
      };
    }
    return { status: "unavailable", items: [], deliveries: [], manageWebhooks: false };
  }
  const w = meta.body as any;
  const deliveries = A(w, "deliveries").map((d: any) => ({
    id: str(d.id),
    webhookId: str(d.webhookId),
    event: str(d.event, "—"),
    responseStatus: typeof d.responseStatus === "number" ? d.responseStatus : null,
    deliveredAt: d.deliveredAt ? iso(d.deliveredAt) : "",
  }));
  return {
    status: "ok",
    items: adaptWebhookRows(w),
    deliveries,
    manageWebhooks: Boolean(w?.capabilities?.manageWebhooks),
  };
};

/**
 * Canonical fleet read (CC-01, fixes R10). The adapt is EXACT: server
 * fields pass through with no substring status guessing and true counts,
 * and a failed read comes back as a typed unavailable state — the page
 * renders the outage, never an empty "healthy" fleet. The dev-only
 * fixture (NEXT_PUBLIC_PLATFORM_FIXTURES) never runs in production.
 */
/** Legacy summary rows for the settings page — derived from the same
 * canonical fleet read (exact mapping, no substring guessing). A failed
 * read yields [] here; the fleet page renders the typed outage state. */
export const getIntegrations = async (): Promise<IntegrationRow[]> => {
  const fleet = await getIntegrationsFleet();
  return (fleet.data ?? []).map((r) => ({
    provider: r.provider,
    kind: r.kind,
    status:
      r.health === "error"
        ? "error"
        : r.health === "disconnected"
          ? "disconnected"
          : r.health === "unknown"
            ? "unknown"
            : "connected",
    lastSync: r.lastSuccessfulSync,
  }));
};

export const getIntegrationsFleet = (): Promise<OverviewSourceResult<FleetProviderRow[]>> =>
  readSource<FleetProviderRow[]>({
    svc: "admin",
    path: "/api/admin-svc/integrations",
    source: "admin-svc · integrations fleet",
    adapt: (w) =>
      A(w, "integrations").map((r: any): FleetProviderRow => ({
        providerId: str(r.providerId ?? r.provider, "provider"),
        provider: str(r.provider ?? r.providerId, "Provider"),
        kind: ((k) => (["rostering", "lms", "sis", "sso"].includes(k) ? k : "lms"))(
          str(r.kind).toLowerCase(),
        ) as FleetProviderRow["kind"],
        connections: Number.isFinite(Number(r.connections)) ? Number(r.connections) : 0,
        statusCounts: (r.statusCounts ?? {}) as FleetProviderRow["statusCounts"],
        health: (["connected", "degraded", "stale", "disconnected", "error", "unknown"] as const).includes(r.health)
          ? r.health
          : "unknown",
        lastSuccessfulSync: r.lastSuccessfulSync ? iso(r.lastSuccessfulSync) : null,
        freshCount: Number.isFinite(Number(r.freshCount)) ? Number(r.freshCount) : undefined,
        staleCount: Number.isFinite(Number(r.staleCount)) ? Number(r.staleCount) : undefined,
        neverSyncedCount: Number.isFinite(Number(r.neverSyncedCount)) ? Number(r.neverSyncedCount) : undefined,
        instructional:
          r.instructional && typeof r.instructional === "object"
            ? {
                enabledConnections: Number(r.instructional.enabledConnections ?? 0),
                freshCount: Number(r.instructional.freshCount ?? 0),
                staleCount: Number(r.instructional.staleCount ?? 0),
                neverSyncedCount: Number(r.instructional.neverSyncedCount ?? 0),
              }
            : undefined,
      })),
    fixture: () => [
      { providerId: "clever", provider: "Clever", kind: "rostering", connections: 3, statusCounts: { connected: 3 }, health: "connected", lastSuccessfulSync: "2026-06-28T05:30:00Z" },
      { providerId: "google_classroom", provider: "Google Classroom", kind: "lms", connections: 12, statusCounts: { connected: 10, disconnected: 2 }, health: "degraded", lastSuccessfulSync: "2026-06-27T05:30:00Z" },
      { providerId: "canvas_lms", provider: "Canvas Lms", kind: "lms", connections: 1, statusCounts: { error: 1 }, health: "error", lastSuccessfulSync: "2026-06-26T05:30:00Z" },
    ],
  });

export const getNotificationPrefs = (): Promise<ListReadResult<NotificationPref>> =>
  readList("admin", "/api/admin-svc/me/notification-prefs",
    (w) => A(w, "prefs", "items", "notificationPrefs").map((r: any) => ({
      key: str(r.key),
      label: str(r.label ?? r.key),
      email: Boolean(r.email),
      inApp: Boolean(r.inApp ?? r.in_app),
    })),
    () => [
      { key: "security_alerts", label: "Security alerts", email: true, inApp: true },
      { key: "incident_updates", label: "Incident updates", email: true, inApp: true },
      { key: "billing_events", label: "Billing events", email: false, inApp: true },
    ]);

// --- Notifications (shell bell) ---------------------------------------------

const adaptNotificationItem = (r: any): PlatformNotification => ({
  id: str(r.id),
  tone: ((t) => (["danger", "warn", "info", "ok"].includes(t) ? t : "info"))(str(r.tone ?? r.severity).toLowerCase()) as PlatformNotification["tone"],
  title: str(r.title ?? r.message, "Notification"),
  meta: str(r.meta ?? iso(r.createdAt), ""),
  read: Boolean(r.read),
  ts: iso(r.ts ?? r.createdAt),
  href: str(r.href, "/platform/notifications"),
  resourceType: str(r.resourceType, ""),
  resourceId: str(r.resourceId, ""),
});

/**
 * Server snapshot of the operator's notification feed. Unavailability is
 * PRESERVED (status: "unavailable"), never collapsed into an empty inbox —
 * the shell renders the two states distinctly (F5).
 */
export const getPlatformNotifications = async (opts?: {
  cursor?: string;
  filter?: "unread";
  tone?: string;
  limit?: number;
}): Promise<PlatformNotificationFeed> => {
  const q = new URLSearchParams();
  if (opts?.cursor) q.set("cursor", opts.cursor);
  if (opts?.filter) q.set("filter", opts.filter);
  if (opts?.tone) q.set("tone", opts.tone);
  if (opts?.limit) q.set("limit", String(opts.limit));
  const qs = q.toString();
  const meta = await svcJsonMeta("admin", `/api/admin-svc/notifications${qs ? `?${qs}` : ""}`);
  if (!meta.ok) {
    if (FIXTURES) {
      const items: PlatformNotification[] = [
        { id: "inc_fixture-1", tone: "danger", title: "roster-sync job failed (Riverside USD)", meta: "12m ago · jobs", read: false, ts: new Date().toISOString(), href: "/platform/security", resourceType: "security_incident", resourceId: "fixture-1" },
        { id: "aud_fixture-2", tone: "warn", title: "AI budget warning — Lakeside Charter", meta: "1h ago · ai-governance", read: false, ts: new Date().toISOString(), href: "/platform/audit", resourceType: "audit_event", resourceId: "fixture-2" },
      ];
      return { status: "ready", items, unreadCount: 2, unreadCountKnown: true, nextCursor: null };
    }
    return { status: "unavailable", items: [], unreadCount: 0, nextCursor: null };
  }
  try {
    const w = meta.body as any;
    return {
      status: "ready",
      items: A(w, "items", "notifications").map(adaptNotificationItem),
      unreadCount: num(w?.unreadCount),
      unreadCountKnown: typeof w?.unreadCount === "number" && Number.isFinite(w.unreadCount),
      nextCursor: typeof w?.nextCursor === "string" && w.nextCursor ? w.nextCursor : null,
    };
  } catch {
    return { status: "unavailable", items: [], unreadCount: 0, nextCursor: null };
  }
};

// --- AIVO Focus Ops (Phase 19) ----------------------------------------------

/**
 * Focus Ops summary tiles. Honest-unavailable discipline: when admin-svc (or
 * its read-only view of the apps/web Focus tables) is unreachable, sections
 * come back `null` and `webFocusAvailable: false` — the console renders
 * "Unavailable", never a fabricated zero. No fixtures for this surface.
 */
export const getFocusOpsSummary = async (): Promise<import("./types").FocusOpsSummary> => {
  const w = (await svcJson("admin", "/api/admin-svc/focus-ops/summary")) as any;
  if (w == null) {
    return {
      asOf: new Date().toISOString(),
      webFocusAvailable: false,
      missingSources: ["admin-svc"],
      sessions: null, releases: null, commands: null, protection: null, entitlements: null,
      omitted: [],
    };
  }
  return {
    asOf: str(w.asOf, new Date().toISOString()),
    webFocusAvailable: Boolean(w.webFocusAvailable),
    missingSources: Array.isArray(w.missingSources) ? w.missingSources.map(String) : [],
    sessions: w.sessions ?? null,
    releases: w.releases ?? null,
    commands: w.commands ?? null,
    protection: w.protection ?? null,
    entitlements: w.entitlements ?? null,
    omitted: Array.isArray(w.omitted) ? w.omitted : [],
  };
};

// ═════════════════════════════════════════════════════════════════════════════
// Overview source readers (command-center spec, Phase 2)
//
// Each reader returns an `OverviewSourceResult` that PRESERVES the read
// outcome, so the dashboard can tell a real zero (state "ok"/"empty") from a
// dead source (state "unavailable") — the legacy getters above collapse both
// to an empty array, which is exactly how "Failed emails: 0" once rendered
// healthy during a comms outage. Console pages keep the legacy getters; only
// the overview composes these. The composition deliberately stays a per-source
// fan-out (no monolithic overview endpoint) so each source keeps independent
// failure visibility and its own authorization.
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Operational snapshot. `partial` when admin-svc reports one or more of its
 * five sub-sources (tenants/users/learners/lesson_runs/ai_usage) unreadable —
 * `missingSources` carries their names; consumers must treat any metric whose
 * sub-source is missing as unavailable, not zero.
 */
export const readMetricsSource = async (): Promise<OverviewSourceResult<PlatformMetrics>> => {
  const res = await readSource<PlatformMetrics>({
    svc: "admin",
    path: "/api/admin-svc/platform/system-health",
    source: "admin-svc · system-health",
    adapt: adaptMetrics,
    fixture: getPlatformMetrics,
    isEmpty: () => false,
  });
  if (res.state === "ok" && res.data) {
    const missing = Object.entries(res.data.sources ?? {})
      .filter(([, v]) => v !== "ok")
      .map(([k]) => k);
    if (missing.length > 0 || res.data.degraded) {
      return { ...res, state: "partial", missingSources: missing };
    }
  }
  return res;
};

/** Daily new-users/new-learners series; window clamped 1–90 days server-side. */
export const readTrendsSource = (days = 30): Promise<OverviewSourceResult<UsageTrends>> => {
  const d = Math.max(1, Math.min(90, Math.trunc(days)));
  return readSource<UsageTrends>({
    svc: "admin",
    path: `/api/admin-svc/platform/usage-trends?days=${d}`,
    source: "admin-svc · usage-trends",
    adapt: (w) => {
      if (w == null) return { days: d, points: [], ok: false };
      const points = A(w, "points").map((p: any) => ({
        day: str(p.day),
        newUsers: num(p.newUsers),
        newLearners: num(p.newLearners),
      }));
      return { days: num(w.days) || d, points, ok: true };
    },
    fixture: () => getUsageTrends(d),
    isEmpty: (t) => t.points.length === 0,
    sourceAsOf: (w) =>
      typeof w?.sourceAsOf === "string" ? w.sourceAsOf : typeof w?.generatedAt === "string" ? w.generatedAt : undefined,
  });
};

export const readHealthSource = (): Promise<OverviewSourceResult<PlatformHealthRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/platform/system-health",
    source: "admin-svc · system-health",
    adapt: adaptHealthRows,
    fixture: getPlatformHealth,
  });

export const readTenantsSource = (): Promise<OverviewSourceResult<TenantRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/tenants",
    source: "admin-svc · tenants",
    adapt: adaptTenantRows,
    fixture: getTenants,
  });

const adaptSeatsRead = (w: any): SeatsRead => {
  if (!Array.isArray(w?.seats)) throw new Error("seats envelope missing `seats`");
  const rows = adaptSeatRows(w);
  const totals = parseSeatUtilizationSummary(w?.totals);
  const total = typeof w?.page?.total === "number" ? w.page.total : totals?.tenants;
  return { rows, totals, truncated: Boolean(w?.page?.truncated) || (typeof total === "number" && rows.length < total) };
};

export const readSeatsSource = (): Promise<OverviewSourceResult<SeatsRead>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/seats",
    source: "admin-svc · seats",
    adapt: adaptSeatsRead,
    sourceAsOf: (w) => (typeof w?.sourceAsOf === "string" ? w.sourceAsOf : undefined),
    fixture: async () => {
      const rows = await getSeatRows();
      return { rows, totals: summarizeSeatUtilization(rows), truncated: false };
    },
  });

const summarizeEmailCounts = (counts: Record<string, unknown>): EmailOutboxSummary => {
  const byStatus: EmailOutboxSummary["byStatus"] = {};
  let total = 0;
  for (const [status, n] of Object.entries(counts)) {
    const v = num(n);
    total += v;
    if (EMAIL_STATUSES.includes(status)) byStatus[status as EmailEventRow["status"]] = v;
  }
  return { total, byStatus };
};

/** Summaries read the backend's whole-outbox `counts`, never the first page of rows. */
const adaptEmailSummary = (w: any): EmailOutboxSummary => {
  if (w?.counts == null || typeof w.counts !== "object") throw new Error("email outbox counts missing");
  return summarizeEmailCounts(w.counts);
};

export const readEmailsSource = (): Promise<OverviewSourceResult<EmailOutboxSummary>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/settings/emails?size=1",
    source: "admin-svc · email outbox",
    adapt: adaptEmailSummary,
    fixture: () => summarizeEmailCounts({ sent: 1, failed: 1, pending: 1 }),
    isEmpty: (s) => s.total === 0,
  });

export const readBillingSource = (): Promise<OverviewSourceResult<BillingRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/billing/accounts",
    source: "admin-svc · billing accounts",
    adapt: (w) => {
      if (!Array.isArray(w?.accounts)) throw new Error("billing envelope missing `accounts`");
      return adaptBillingRows(w);
    },
    fixture: getBillingRows,
  });

export const readJobsSource = (): Promise<OverviewSourceResult<JobRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/jobs",
    source: "admin-svc · jobs",
    adapt: adaptJobRows,
    fixture: getJobs,
  });

export const readSecuritySource = (): Promise<OverviewSourceResult<SecurityIncidentRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/security/incidents",
    source: "admin-svc · security incidents",
    adapt: adaptSecurityRows,
    fixture: getSecurityIncidents,
  });

export const readLearnersSource = (): Promise<OverviewSourceResult<LearnerRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/learners",
    source: "admin-svc · learners",
    adapt: adaptLearnerRows,
    fixture: getLearners,
  });

export const readPilotsSource = (): Promise<OverviewSourceResult<PilotStatusRow[]>> =>
  readSource({
    svc: "billing",
    path: "/api/billing/admin/pilots",
    source: "billing-svc · pilots",
    adapt: adaptPilotRows,
    fixture: getPilots,
  });

export const readAuditSource = (): Promise<OverviewSourceResult<AuditRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/audit-log",
    source: "admin-svc · audit log",
    adapt: adaptAuditRows,
    fixture: getAuditEvents,
    sourceAsOf: (w) => (typeof w?.asOf === "string" ? w.asOf : undefined),
  });

export const readSupportSource = (): Promise<OverviewSourceResult<SupportTicketRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/support/tickets",
    source: "admin-svc · support tickets",
    adapt: adaptSupportRows,
    fixture: getSupportCases,
    sourceAsOf: (w) => (typeof w?.asOf === "string" ? w.asOf : undefined),
  });

export const readSupportPageSource = (): Promise<OverviewSourceResult<SupportCasesPage>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/support/tickets",
    source: "admin-svc · support tickets",
    adapt: adaptSupportPage,
    fixture: async () => {
      const rows = await getSupportCases();
      return { rows, total: rows.length };
    },
    sourceAsOf: (w) => (typeof w?.asOf === "string" ? w.asOf : undefined),
  });

export const readContentSource = (): Promise<OverviewSourceResult<ContentItemRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin/content-cms/packs",
    source: "admin-svc · content packs",
    adapt: adaptContentRows,
    fixture: getContentRows,
  });

export const readAiCostsSource = (): Promise<OverviewSourceResult<AiCostRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/platform/ai-costs",
    source: "admin-svc · ai costs",
    adapt: adaptAiCostRows,
    fixture: getAiCosts,
  });

export const readCouponAnalyticsSource = (): Promise<OverviewSourceResult<CouponAnalytics>> =>
  readSource({
    svc: "billing",
    path: "/api/billing/admin/coupons/analytics",
    source: "billing-svc · coupon ledger",
    adapt: adaptCouponAnalytics,
    fixture: getCouponAnalytics,
    isEmpty: (a) => a.totals.codes === 0 && a.totals.succeeded === 0 && a.totals.failed === 0,
  });

export const readPadWaitlistSource = (): Promise<OverviewSourceResult<PadWaitlistView>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/pad-waitlist",
    source: "admin-svc · pad waitlist",
    adapt: adaptPadView,
    fixture: getPadWaitlist,
    isEmpty: (v) => v.rows.length === 0 && v.kpis.signups === 0,
  });

export const readCurriculumSource = (): Promise<OverviewSourceResult<CurriculumMappingRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/curriculum/jurisdictions",
    source: "admin-svc · curriculum jurisdictions",
    adapt: adaptCurriculumRows,
    fixture: getCurriculumMappings,
  });

export const readImpersonationSource = (): Promise<OverviewSourceResult<ImpersonationRow[]>> =>
  readSource({
    svc: "identity",
    path: "/api/impersonation/history",
    source: "identity-svc · impersonation",
    adapt: adaptImpersonationRows,
    fixture: getImpersonationSessions,
  });

/** Console-strip source readers (truthful 4-up summaries, spec Phase 5 §2). */
export const readFeatureFlagsSource = (): Promise<OverviewSourceResult<FeatureFlagRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/feature-flags",
    source: "admin-svc · feature flags",
    adapt: adaptFlagRows,
    fixture: getFeatureFlags,
  });

export const readComplianceSource = (): Promise<OverviewSourceResult<ComplianceRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/compliance/controls",
    source: "admin-svc · compliance controls",
    adapt: adaptComplianceRows,
    fixture: getComplianceRows,
  });

export const readSafetyIncidentsSource = (): Promise<OverviewSourceResult<SafetyIncidentRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/moderation",
    source: "admin-svc · moderation",
    adapt: adaptSafetyRows,
    fixture: getSafetyIncidents,
  });

export const readCouponsSource = (): Promise<OverviewSourceResult<CouponRow[]>> =>
  readSource({
    svc: "billing",
    path: "/api/billing/admin/coupons",
    source: "billing-svc · coupons",
    adapt: adaptCouponRows,
    fixture: getCoupons,
  });

// --- Compliance evidence bundles (admin-svc, SOC 2 daily tar.gz) -------------

const adaptEvidenceRows = (w: any): EvidenceBundleRow[] =>
  A(w, "bundles", "items").map((r: any) => ({
    id: str(r.id),
    bundleDate: str(r.bundleDate ?? r.bundle_date),
    filename: str(r.filename),
    sizeBytes: num(r.sizeBytes ?? r.size_bytes),
    sha256: str(r.sha256),
    summary:
      r.summary && typeof r.summary === "object" && !Array.isArray(r.summary)
        ? Object.fromEntries(
            Object.entries(r.summary as Record<string, unknown>)
              .filter(([, v]) => typeof v === "number")
              .map(([k, v]) => [k, v as number]),
          )
        : {},
    generatedAt: iso(r.generatedAt ?? r.generated_at),
  }));

/**
 * Last 30 daily evidence bundles. Backend accepts compliance managers only
 * (wire roles PLATFORM_ADMIN + SECURITY — doc-03's compliance-manage row);
 * callers gate on `canManage(role, "compliance")`, which resolves to exactly
 * those two families, so no one renders a panel their requests would 403.
 */
export const getEvidenceBundles = (): Promise<EvidenceBundleRow[]> =>
  read("admin", "/api/admin-svc/compliance/evidence",
    adaptEvidenceRows,
    () => [
      { id: "eb_002", bundleDate: "2026-08-01", filename: "evidence-2026-08-01.tar.gz", sizeBytes: 482133, sha256: "9f2c6d1e8a4b7c3d5e6f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d", summary: { accessReviews: 9, auditMerkleRoots: 24, configChanges: 3, backupChecks: 1 }, generatedAt: "2026-08-01T03:10:00Z" },
      { id: "eb_001", bundleDate: "2026-07-31", filename: "evidence-2026-07-31.tar.gz", sizeBytes: 468902, sha256: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b", summary: { accessReviews: 9, auditMerkleRoots: 24, configChanges: 1, backupChecks: 1 }, generatedAt: "2026-07-31T03:10:00Z" },
    ]);

export const readEvidenceSource = (): Promise<OverviewSourceResult<EvidenceBundleRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/compliance/evidence",
    source: "admin-svc · evidence bundles",
    adapt: adaptEvidenceRows,
    fixture: getEvidenceBundles,
  });

// --- Model-plane readiness (C2C-003) ---------------------------------------

import { adaptModelReadiness, type ModelReadinessRow } from "./model-readiness";

export type { ModelReadinessRow } from "./model-readiness";

/**
 * The per-model readiness matrix, composed by model-serving-svc from the
 * same deployment bindings its gateway enforces. Deliberately NO fixture:
 * fabricated model metrics are exactly what the charter forbids, so an
 * unreachable registry renders as unavailable — never as demo rows.
 */
export const readModelReadinessSource = (): Promise<OverviewSourceResult<ModelReadinessRow[]>> =>
  readSource({
    svc: "model-serving",
    path: "/api/model-serving/readiness",
    source: "model-serving-svc \u00b7 readiness",
    adapt: adaptModelReadiness,
    sourceAsOf: (w) => (w as { observedAt?: string } | null)?.observedAt,
  });

// --- Public status page operations (WS5) -----------------------------------

import {
  adaptStatusComponents,
  adaptStatusIncidents,
  adaptStatusMaintenances,
  type StatusComponentRow,
  type StatusIncidentRow,
  type StatusMaintenanceRow,
} from "./status-page";

export type { StatusComponentRow, StatusIncidentRow, StatusMaintenanceRow } from "./status-page";

/**
 * status-page-svc's component/incident/maintenance store \u2014 the SAME rows the
 * public status page renders. Deliberately NO fixtures: an invented incident
 * list is a lie about production, so an unreachable service renders as
 * unavailable, never as demo rows.
 */
export const readStatusComponentsSource = (): Promise<OverviewSourceResult<StatusComponentRow[]>> =>
  readSource({
    svc: "status",
    path: "/api/statuspage/components",
    source: "status-page-svc \u00b7 components",
    adapt: adaptStatusComponents,
  });

export const readStatusIncidentsSource = (): Promise<OverviewSourceResult<StatusIncidentRow[]>> =>
  readSource({
    svc: "status",
    path: "/api/statuspage/incidents",
    source: "status-page-svc \u00b7 incidents",
    adapt: adaptStatusIncidents,
  });

export const readStatusMaintenancesSource = (): Promise<OverviewSourceResult<StatusMaintenanceRow[]>> =>
  readSource({
    svc: "status",
    path: "/api/statuspage/maintenances",
    source: "status-page-svc \u00b7 maintenances",
    adapt: adaptStatusMaintenances,
  });

// abc-design §A — domain item bank console reads.
export interface DomainItemBankRow {
  itemId: string; itemKey: string; version: number; schema: string; construct: string;
  scoringMode: string; status: string; authoredBy: string | null; reviewedBy: string | null;
  hasAnswerKey: boolean;
}
export const readDomainItemsSource = (): Promise<OverviewSourceResult<DomainItemBankRow[]>> =>
  readSource({
    svc: "admin",
    path: "/api/admin-svc/domain-items",
    source: "admin-svc · domain item bank",
    adapt: (w: any) => (Array.isArray(w?.items) ? w.items : []) as DomainItemBankRow[],
  });
