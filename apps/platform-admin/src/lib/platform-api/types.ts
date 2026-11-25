/** Platform Admin data contracts (self-contained; no import from apps/web). */
import type { PadWaitlistRowState } from "@aivo/admin-contracts/pad-deposit";
import type { MutationReceipt } from "./mutation-receipt";
export type { PadWaitlistRowState };

// ── Overview read-state contract (command-center spec, Phase 2) ──────────────

/**
 * The truthful outcome of one overview source read. The dashboard NEVER
 * renders a number whose read failed:
 *
 *   ok                 — read succeeded, rows/values present
 *   empty              — read succeeded and the result is genuinely empty
 *   stale              — a prior value is being served with its age (only
 *                        when a caching layer explicitly supports it — none
 *                        does today, so no reader produces this state yet)
 *   partial            — the aggregate succeeded but named sub-sources failed
 *   estimated          — the value is a modelled estimate, not a measurement
 *   not_configured     — the deployment identifiably lacks this integration
 *                        (e.g. the service URL env var is unset)
 *   permission_limited — the backend refused this operator (403); data MUST
 *                        stay null so nothing leaks
 *   unavailable        — the read failed (timeout / 5xx / network); never
 *                        rendered as zero
 */
export type OverviewReadState =
  | "ok"
  | "empty"
  | "stale"
  | "partial"
  | "estimated"
  | "not_configured"
  | "permission_limited"
  | "unavailable";

export interface OverviewSourceResult<T> {
  state: OverviewReadState;
  /** Adapted payload; null exactly when the read failed or was refused. */
  data: T | null;
  /** Owning service + aggregate, e.g. "admin-svc · seats". */
  source: string;
  /** When THIS server read the source (request time) — ISO 8601 UTC. */
  readAt: string;
  /** Backend-reported data timestamp, only when the source emits one. */
  sourceAsOf?: string;
  /** Named sub-sources that failed, for `partial` aggregates. */
  missingSources?: string[];
  /** Machine-readable failure reason (e.g. "http_502", "timeout"). */
  reasonCode?: string;
  /** True when a retry could plausibly succeed (transient failures). */
  retryable?: boolean;
}

export type Result<T> =
  | { status: "success"; data: T }
  /**
   * `error` is always a human-readable message. `code` and `field` are
   * optional structured hints set by `bffMutate` when the backend returns
   * a typed conflict body (e.g. identity-svc 409 `{ error, code, field }`),
   * so callers can anchor the message against a specific input instead of
   * showing a generic toast. Older callers that read `r.error` keep working.
   */
  | { status: "error"; error: string; code?: string; field?: string; current?: unknown; httpStatus?: number; operation?: string; scope?: string }
  | { status: "empty" };

export interface PlatformKpi {
  key: string;
  label: string;
  value: string;
  trend?: number;
}

/**
 * Full operational-metrics snapshot for the dashboard, sourced from admin-svc's
 * `/platform/system-health` aggregate (real DB counts). `ok` is false when one
 * or more upstream reads degraded, so the console can flag a partial snapshot.
 */
export interface PlatformMetrics {
  // Every numeric field is `number | null`. `null` means the upstream source
  // read failed — an explicit "unavailable", never a fabricated 0. The UI must
  // render a degraded state for null rather than printing a number.
  tenantCounts: { district: number; school: number; family: number; unknown: number } | null;
  tenantsTotal: number | null;
  usersTotal: number | null;
  learnersTotal: number | null;
  lessonRunsTotal: number | null;
  lessonRunsCompleted: number | null;
  aiRequests24h: number | null;
  aiModelsActive24h: number | null;
  aiAvgLatencyMs24h: number | null;
  aiEstimatedCostUsd24h: number | null;
  /** Per-source availability from admin-svc. */
  sources?: Record<string, "ok" | "unavailable">;
  degraded: boolean;
  /** True when the snapshot was read successfully (not the empty fallback). */
  ok: boolean;
}

/** One day in the platform usage trend (new users/learners that UTC day). */
export interface UsageTrendPoint {
  day: string;
  newUsers: number;
  newLearners: number;
}
export interface UsageTrends {
  days: number;
  points: UsageTrendPoint[];
  /** True when the series came from the backend (not the empty fallback). */
  ok: boolean;
}

export interface PlatformHealthRow {
  service: string;
  status: "ok" | "degraded" | "down";
  /** null when latency could not be measured (source unavailable). */
  latencyMs: number | null;
  uptime: string;
}

export interface TenantRow {
  id: string;
  name: string;
  /** 2-letter monogram for the EntityCell avatar. */
  mono: string;
  /** Hex accent for the avatar chip. */
  color: string;
  type: "district" | "school" | "pilot" | "nonprofit" | "foundation";
  plan?: string;
  seats: number;
  status: "active" | "suspended" | "trial";
  created: string;
}

/**
 * A provisioned pilot as seen by the operations read model (billing-svc
 * GET /api/billing/admin/pilots). This is the SOURCE OF TRUTH for the Pilots
 * console — it joins the ACTIVE pilot subscription + tenant + coupon redemptions
 * and counts real onboarded learners/parents/therapists, so a freshly
 * provisioned pilot shows up immediately with live diagnostics (unlike the
 * generic tenant read model, where a pilot is just a district tenant).
 */
export interface PilotStatusRow {
  tenantId: string;
  districtName: string | null;
  plan: string | null;
  tier: string | null;
  seatLimit: number | null;
  seatsUsed: number;
  seatsRemaining: number | null;
  parentsOnboarded: number;
  therapistsOnboarded: number;
  learnersCreated: number;
  couponCode: string | null;
  redemptions: number;
  expiresAt: string | null;
  status: "active" | "expired" | "none";
}

/**
 * A coupon code from billing-svc's canonical `billing_coupons` store, for the
 * Coupons & promotions console. DISCOUNT codes apply a checkout percentage;
 * SUBSCRIPTION codes grant direct subscription time; PROVISIONING codes grant a
 * full tenant entitlement (tier + seats + duration) — the pilot access path.
 */
export interface CouponRow {
  code: string;
  description: string | null;
  couponType: "DISCOUNT" | "SUBSCRIPTION" | "PROVISIONING";
  discountPct: number;
  maxRedemptions: number | null;
  maxRedemptionsPerUser: number | null;
  redemptions: number;
  active: boolean;
  emailBound: boolean;
  assignedEmail: string | null;
  campaign: string | null;
  grantsTier: string | null;
  grantsPlan: string | null;
  grantsSeatLimit: number | null;
  grantsDurationDays: number | null;
  createdAt: string | null;
  startsAt: string | null;
  expiresAt: string | null;
}

/** One redemption ATTEMPT from the durable ledger (succeeded or failed). */
export interface CouponRedemptionRow {
  id: string;
  code: string;
  campaign: string | null;
  couponType: string;
  userId: string | null;
  email: string | null;
  tenantId: string | null;
  status: "succeeded" | "failed";
  failureReason: string | null;
  redeemedAt: string | null;
}

/** Aggregates from the redemption ledger for the analytics strip/panels. */
export interface CouponAnalytics {
  totals: { codes: number; activeCodes: number; succeeded: number; failed: number };
  byType: { couponType: string; succeeded: number; failed: number }[];
  byCampaign: { campaign: string; succeeded: number; failed: number }[];
  last30Days: { day: string; succeeded: number; failed: number }[];
  failureReasons: { reason: string; count: number }[];
}

// --- AIVO Pad waitlist (hardware intake + refundable deposits) ----------------

/**
 * One AIVO Pad waitlist sign-up joined with its reservation (if any). Emails
 * are ALWAYS masked server-side (`us•••@domain`) — a raw address never reaches
 * this console. `live` distinguishes rows captured by the public site flow from
 * seeded/fixture rows; the refund action only exists for live HELD deposits.
 */
export interface PadWaitlistRow {
  id: string;
  maskedEmail: string;
  live: boolean;
  country: string;
  relationship: string;
  plan: "free" | "deposit";
  /** Refundable deposit amount in cents (0 for free waitlist sign-ups). */
  depositCents: number;
  /** Product variant id (e.g. "aivo-violet") — swatch/name mapped client-side. */
  color: string;
  colorName: string;
  createdAt: string;
  /**
   * Canonical deposit state (@aivo/admin-contracts/pad-deposit) or
   * "subscribed" for a free sign-up. "refunded" only when the provider
   * confirmed the refund; payment/refund in flight, reconciling, failed,
   * unverified (pre-B05 rows) and unknown stay distinct.
   */
  status: PadWaitlistRowState;
  /** Whether admin-svc will accept a refund request for this row now. */
  refundable: boolean;
  /** The reservation's refund operation, when one exists. */
  refund: PadWaitlistRefund | null;
  /** pad_reservations id backing the deposit (refund target), if one exists. */
  reservationId: string | null;
}

/** Summary of a reservation's single refund operation (admin-svc read model). */
export interface PadWaitlistRefund {
  /** requested | pending | succeeded | failed | reconciling | unverified */
  status: string;
  attempt: number;
  failureReason: string | null;
  /** parent | operator | legacy */
  requestedVia: string | null;
  requestedAt: string | null;
  confirmedAt: string | null;
}

/** Sign-up count per product color variant, for the preference-mix rail. */
export interface PadColorMixEntry {
  color: string;
  name: string;
  count: number;
}

/** Full console payload from admin-svc GET /api/admin-svc/pad-waitlist. */
export interface PadWaitlistView {
  kpis: {
    signups: number;
    depositsHeld: number;
    depositValueCents: number;
    /** Held deposits as a % of sign-ups (rounded). */
    conversionPct: number;
    /** Reservations whose refund is waiting on provider truth. */
    refundsInFlight: number;
  };
  rows: PadWaitlistRow[];
  colorMix: PadColorMixEntry[];
}

export interface ImpersonationRow {
  id: string;
  actor: string;
  subject: string;
  reason: string;
  startedAt: string;
  endedAt?: string;
  status: "active" | "ended";
}

/** Per-tenant seat utilization for the seat-enforcement console (§16). */
export interface SeatRow {
  tenantId: string;
  name: string;
  type: string;
  seatLimit: number | null; // null = unlimited
  used: number; // live learner count (the metric enforcement uses)
  allocated: number | null;
  utilizationPct: number | null;
  status: "ok" | "warn" | "over" | "unlimited";
}

/** Seats read: the bounded row page plus the source's whole-population totals. */
export interface SeatsRead {
  rows: SeatRow[];
  /** Whole-population aggregate from admin-svc; null when the source omitted it. */
  totals: import("@aivo/admin-contracts").SeatUtilizationSummary | null;
  /** True when `rows` is a bounded page smaller than the measured population. */
  truncated: boolean;
}

export interface BillingRow {
  tenant: string;
  plan: string;
  /** Monthly recurring revenue (USD); null when billing did not report one — never 0. */
  mrr: number | null;
  seats: number | null;
  status: "current" | "past_due" | "canceled";
}

export interface FeatureFlagRow {
  key: string;
  description: string;
  enabled: boolean;
  rollout: number; // 0..100
  scope: "global" | "tenant";
}

export interface AuditRow {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  outcome: "success" | "failure";
}

export interface EmailEventRow {
  id: string;
  toEmail: string;
  subject: string;
  template: string;
  status: "pending" | "sending" | "sent" | "failed" | "dead_letter" | "bounced" | "complained" | "superseded";
  attempt: number;
  maxAttempts: number;
  lastError: string;
  providerMessageId: string;
  createdAt: string;
  sentAt: string;
  failedAt: string;
}

/** Whole-outbox status totals (admin-svc `counts`), independent of any page. */
export interface EmailOutboxSummary {
  total: number;
  byStatus: Partial<Record<EmailEventRow["status"], number>>;
}

export const emailStatusTotal = (s: EmailOutboxSummary, statuses: readonly EmailEventRow["status"][]): number =>
  statuses.reduce((acc, k) => acc + (s.byStatus[k] ?? 0), 0);

/**
 * A curriculum mapping = a jurisdiction/district entry that routes a location
 * (country + region/zip) to its governing standards framework. Owned by
 * curriculum-svc; surfaced read-only here plus PLATFORM_ADMIN authoring.
 */
export interface CurriculumMappingRow {
  id: string;
  name: string;
  country: string;
  region: string;
  state: string;
  zipCodes: string[];
  frameworkCode: string;
  frameworkName: string;
}

export interface SecurityIncidentRow {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  status: "open" | "investigating" | "resolved";
  openedAt: string;
}

export interface JobRow {
  id: string;
  name: string;
  schedule: string;
  lastRun: string;
  status: "ok" | "failed" | "running" | "requested";
}

export interface ComplianceRow {
  framework: string;
  control: string;
  status: "met" | "in_progress" | "gap";
  evidence?: string;
}

/**
 * A SOC 2 evidence bundle (admin-svc `evidence_bundles`): one tar.gz per UTC
 * day. Listing is for compliance managers (wire roles PLATFORM_ADMIN and
 * SECURITY, per doc-03); generating and downloading additionally require a
 * fresh `data:export` step-up and are audited (`EVIDENCE_GENERATED` /
 * `EVIDENCE_DOWNLOADED`).
 */
export interface EvidenceBundleRow {
  id: string;
  /** YYYY-MM-DD the bundle covers (UTC). */
  bundleDate: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  /** Per-artifact item counts, for at-a-glance review. */
  summary: Record<string, number>;
  generatedAt: string;
}

export interface AiCostRow {
  budgetAvailable?: boolean;
  tenant: string;
  type: string;
  requests24h: number;
  costUsd24h: number;
  warned: boolean;
  exceeded: boolean;
}

export interface SafetyIncidentRow {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  category: string;
  summary: string;
  tenant: string | null;
  status: "open" | "reviewing" | "resolved";
  openedAt: string;
}

/** Canonical support enums — DB ↔ admin-svc API ↔ this console all agree. */
export type SupportStatus = "open" | "in_progress" | "escalated" | "resolved" | "closed";
export type SupportPriority = "low" | "normal" | "high" | "urgent";

export interface SupportTicketRow {
  id: string;
  subject: string;
  /** Raw tenant id (or "—" for a platform-level case). */
  tenant: string;
  tenantId: string | null;
  priority: SupportPriority;
  status: SupportStatus;
  assigneeId: string | null;
  updatedAt: string;
  /**
   * The case version admin-svc compares on PATCH (`expectedVersion`):
   * updated_at at the store's precision. Absent where a read does not carry
   * it; a PATCH without it is checked only against the service's own read.
   */
  version?: string | null;
}

/** Full case detail incl. body/resolution and the timeline. */
export interface SupportTicketDetail extends SupportTicketRow {
  body: string;
  resolution: string | null;
  userId: string | null;
  createdAt: string;
  comments: SupportTicketComment[];
}

export interface SupportTicketComment {
  id: string;
  authorEmail: string;
  authorRole: string;
  body: string;
  kind: "comment" | "event";
  createdAt: string;
}

export interface ContentItemRow {
  id: string;
  title: string;
  kind: "lesson" | "standard" | "pack";
  status: "draft" | "in_review" | "published";
  owner: string;
  updatedAt: string;
}

// --- Learners (FERPA/COPPA Tier-1 — field-scoped + audited server-side) ------

/** Minimised directory row: initials in the list, never full PII in bulk. */
export interface LearnerRow {
  id: string;
  name: string;
  initials: string;
  color: string;
  tenant: string;
  grade: string;
  /** Functioning level 1 (Standard) → 5 (Pre-symbolic). */
  level: 1 | 2 | 3 | 4 | 5;
  primaryTutor: string;
  status: "active" | "review";
}

export interface LearnerTutor {
  name: string;
  subject: string;
  emoji: string;
  color: string;
  progress: number;
}

export interface LearnerIepGoal {
  area: string;
  description: string;
  progress: number;
  status: "on track" | "needs support" | "behind";
}

/** Aggregated learning profile assembled server-side from brain/learner/tutor/iep svc.
 *  Scalar metrics are `null` (not 0) when their upstream read FAILED — a genuine
 *  0 only ever comes from a successful read. `unavailable` lists the sections
 *  whose live read failed so the UI can render an explicit "unavailable" state
 *  rather than a fabricated zero/empty. */
export interface LearnerProfile extends LearnerRow {
  mastery: number | null;
  engagement: number | null;
  streak: number | null;
  brainCloneSummary: string | null;
  tutors: LearnerTutor[];
  iepGoals: LearnerIepGoal[];
  /** Sections whose live read failed (e.g. "mastery", "tutors", "iepGoals"). */
  unavailable: string[];
}

// --- Access (operator directory + capability matrix) -------------------------

export interface OperatorRow {
  id: string;
  name: string;
  email: string;
  /** Wire/JWT role dialect (e.g. "DEVOPS", "FINANCE", "PLATFORM_ADMIN"). */
  role: string;
  status: "active" | "suspended";
  credentialPending: boolean;
  manageable: boolean;
  lastActive: string;
}

/** A row in the roles × capability-areas matrix; values mirror the server policy. */
export interface CapabilityMatrixRow {
  area: string;
  description: string;
  /** Per-role access level, keyed by the wire role. */
  access: Record<string, "manage" | "read" | "none">;
}

export interface CapabilityMatrix {
  roles: { key: string; label: string }[];
  rows: CapabilityMatrixRow[];
}

// --- Settings (profile / sessions / keys / webhooks / integrations) ----------

export interface SessionRow {
  id: string;
  device: string;
  ip: string;
  lastSeen: string;
  current: boolean;
}

export interface ApiKeyRow {
  id: string;
  label: string;
  prefix: string;
  scope: "read-only" | "read-write";
  createdAt: string;
  lastUsed: string | null;
}

export interface WebhookRow {
  id: string;
  url: string;
  events: string;
  status: "active" | "paused";
  lastDelivery: string | null;
}

export interface WebhookDeliveryRow {
  id: string;
  webhookId: string;
  event: string;
  responseStatus: number | null;
  deliveredAt: string;
}

export interface IntegrationRow {
  provider: string;
  kind: "rostering" | "lms" | "sis" | "sso";
  status: "connected" | "disconnected" | "error" | "unknown";
  lastSync: string | null;
}

/** Roll-up health vocabulary of the canonical fleet read (CC-01/R10). */
export type FleetHealth =
  | "connected"
  | "degraded"
  | "stale"
  | "disconnected"
  | "error"
  | "unknown";

/**
 * One provider row of the canonical fleet read model: exact status enums
 * aggregated server-side into true counts — `connections` is the REAL
 * number of connection rows (12 shows 12), `lastSuccessfulSync` is the
 * newest completed/partial sync, and `unknown` marks statuses the server
 * could not map (unhealthy, never guessed).
 */
export interface FleetProviderRow {
  providerId: string;
  provider: string;
  kind: "rostering" | "lms" | "sis" | "sso";
  connections: number;
  statusCounts: Partial<Record<"connected" | "disconnected" | "error" | "unknown", number>>;
  health: FleetHealth;
  lastSuccessfulSync: string | null;
  /** B16: per-connection freshness truth the roll-up was computed FROM —
   *  one fresh peer can never hide stale or never-synced siblings. */
  freshCount?: number;
  staleCount?: number;
  neverSyncedCount?: number;
  /** B16: instructional readiness judged ONLY from instructional job
   *  successes for classwork-mode connections. */
  instructional?: {
    enabledConnections: number;
    freshCount: number;
    staleCount: number;
    neverSyncedCount: number;
  };
}

export interface NotificationPref {
  key: string;
  label: string;
  email: boolean;
  inApp: boolean;
}

/**
 * Enterprise contract per-learner care-team seat limits (PLATFORM_ADMIN). Mirrors
 * admin-svc's GET|PUT /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits.
 * Every role must be explicitly provisioned (a number or `null` = Unlimited) — the
 * resolver denies parent-managed invitations until then (never silently unlimited).
 */
export interface ContractCollaborationLimits {
  receipt?: MutationReceipt | null;
  contractId: string;
  organizationName?: string | null;
  collaborationLimitsProvisioned: boolean;
  contractVersion?: string | null;
  limits: {
    parentsPerLearner: number | null;
    caregiversPerLearner: number | null;
    parentInvitedTherapistsPerLearner: number | null;
    parentInvitedTeachersPerLearner: number | null;
    districtAssignedTeachers?: number | null;
    districtAssignedTherapists?: number | null;
  };
  allow: {
    allowParentInvitations: boolean;
    allowCaregiverInvitations: boolean;
    allowTeacherInvitations: boolean;
    allowTherapistInvitations: boolean;
  };
}

// ── AIVO Focus Ops (Phase 19) ────────────────────────────────────────────────

/** Summary tiles for /platform/focus-ops. `null` sections = source
 *  unavailable (surfaced as "Unavailable", NEVER rendered as zero). */
export interface FocusOpsSummary {
  asOf: string;
  webFocusAvailable: boolean;
  missingSources: string[];
  sessions: { active: number; beyondDeadline: number; stranded: number } | null;
  releases: {
    last7d: { completed: number; failed: number; timedOut: number; inFlight: number };
    slaMs: { p50: number | null; p95: number | null; samples: number };
  } | null;
  commands: { failed24h: number; timedOut24h: number } | null;
  protection: {
    testFailures: { aivoos: number; android: number; ios: number };
    iosAuthorization: { denied: number; restricted: number };
    needsAttention: { drift: number; permission_lost: number; version: number };
    quarantined: number;
  } | null;
  entitlements: { byStatus: Record<string, number>; ackExhausted: number; stalePending: number } | null;
  omitted: { metric: string; reason: string }[];
}

/** PII-safe Focus session row (opaque learner/device ids only). */
export interface FocusOpsSessionRow {
  id: string;
  tenantId: string;
  deviceId: string;
  learnerId: string;
  sessionType: string;
  entitlementSource: string;
  requestedCapability: string;
  verifiedCapability: string | null;
  state: string;
  outcome: string | null;
  releaseReason: string | null;
  startedAt: string | null;
  localDeadline: string | null;
  settledAt: string | null;
  beyondDeadline: boolean;
}

export interface FocusOpsReleaseRow {
  id: string;
  tenantId: string;
  deviceId: string;
  sessionId: string | null;
  requestedRole: string;
  state: string;
  detail: string;
  requestedAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  verifiedAt: string | null;
  completedAt: string | null;
  latencyMs: number | null;
}

export interface FocusOpsDeviceRow {
  id: string;
  tenantId: string;
  name: string;
  serial: string;
  status: string;
  platform: string;
  deviceClass: string;
  managementMode: string;
  mdmProvider: string;
  capability: string;
  capabilityStatus: string;
  needsAttentionReason: string | null;
  entitlementSource: string;
  lastFocusTestAt: string | null;
  lastFocusTestPassed: boolean | null;
  quarantined: boolean;
  lastSeenAt: string | null;
}

/** Read-only focus_addon_subscriptions row (billing-svc owned). */
export interface FocusOpsEntitlementRow {
  id: string;
  tenantId: string;
  learnerId: string;
  addOnId: string;
  origin: string;
  status: string;
  currentPeriodEnd: string | null;
  graceExpiresAt: string | null;
  cancelAtPeriodEnd: boolean;
  pendingPurchase: boolean;
  ackState: string | null;
  replacedTransaction: string | null;
  updatedAt: string | null;
}
