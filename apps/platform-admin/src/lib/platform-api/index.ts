import { bffGet, bffMutate } from "./client";
import { withMutationReceipt } from "./mutation-receipt";
import type { DomainItemRow } from "./domain-items";
import type { PadRefundReceipt, PadWaitlistRowState } from "@aivo/admin-contracts/pad-deposit";
import type {
  Result, LearnerProfile, ContractCollaborationLimits, WebhookRow,
  SupportTicketRow, SupportTicketDetail, SupportTicketComment,
} from "./types";
import {
  SUPPORT_REASON_HEADER,
  encodeSupportReason,
  type LearnerProfileRevisionSummary,
  type LearnerProfileRevisions,
  type ProfileReviewAction,
} from "./learner-profile-revisions";

/**
 * CLIENT-side platform API: mutations (browser → BFF → namespaced service) plus
 * the two client-initiated reads (audited learner profile, collaboration-limits
 * by id). Server Components read via `@/lib/platform-api/server` instead; this
 * module never imports server-only code, so it is safe in client islands.
 *
 * Every mutation re-authorizes server-side (BFF + service) and high-risk ones
 * require a fresh step-up. Round 10: the step-up grant travels EXPLICITLY —
 * when a call returns `step_up_required` the island opens <StepUpDialog/>,
 * elevation hands back the exact identity-issued grant, and the retried call
 * passes it as the helper's trailing `stepUpToken` argument (bffMutate sends
 * it as x-step-up-token). There is no session-held grant and no BFF
 * forwarding fallback.
 */

export type * from "./types";
export * from "./school-deployments";
export * from "./domain-items";

// --- Focus Ops (admin-svc, Phase 19) ----------------------------------------
/** Cross-tenant remote release — rides the SAME evidence-gated
 *  focus_release_commands rail (state 'requested'; progress only ever comes
 *  from device evidence). HIGH RISK: step-up scope `focus:release`
 *  (HIGH_RISK_OPERATIONS "focus.release.crossTenant") + required reason. */
export const requestFocusRelease = (tenantId: string, deviceId: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", "admin/api/admin-svc/focus-ops/release", { tenantId, deviceId, reason }, stepUpToken);
/** Quarantine flip on a device (suspends Focus eligibility until re-verify).
 *  HIGH RISK: step-up scope `focus:release` ("focus.quarantine") + reason. */
export const setFocusQuarantine = (tenantId: string, deviceId: string, quarantined: boolean, reason: string, stepUpToken?: string) =>
  bffMutate("POST", "admin/api/admin-svc/focus-ops/quarantine", { tenantId, deviceId, quarantined, reason }, stepUpToken);

// --- Tenants ----------------------------------------------------------------
export const suspendTenant = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}/suspend`, { reason }, stepUpToken);
export const reactivateTenant = (id: string, reason?: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}/reactivate`, { reason });
/** Edit an organization's profile (rename / settings). TenantWrite-gated +
 *  audited server-side; reversible so not step-up gated (cf. reactivate). */
export const updateTenant = (id: string, input: { name?: string; settings?: Record<string, unknown> }) =>
  bffMutate("PATCH", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}`, input);

// --- Support cases (admin-svc) ----------------------------------------------
export interface CreateSupportCaseInput {
  subject: string;
  body?: string;
  tenantId?: string | null;
  userId?: string | null;
  priority?: SupportTicketRow["priority"];
}
export const createSupportCase = (input: CreateSupportCaseInput) =>
  bffMutate<{ ticket: SupportTicketRow }>("POST", "admin/api/admin-svc/support/tickets", input);

export interface UpdateSupportCaseInput {
  status?: SupportTicketRow["status"];
  priority?: SupportTicketRow["priority"];
  assigneeId?: string | null;
  resolution?: string;
  /** The `version` of the case the operator acted on; a stale one is a 409 ticket_changed. */
  expectedVersion?: string;
}
export const updateSupportCase = (id: string, patch: UpdateSupportCaseInput) =>
  bffMutate<{ ticket: SupportTicketRow }>("PATCH", `admin/api/admin-svc/support/tickets/${encodeURIComponent(id)}`, patch);

export const addSupportComment = (id: string, body: string) =>
  bffMutate<{ comment: SupportTicketComment }>("POST", `admin/api/admin-svc/support/tickets/${encodeURIComponent(id)}/comments`, { body });

/** Client-side detail fetch for the drawer (server pages use getSupportCase). */
export function fetchSupportCase(id: string): Promise<Result<SupportTicketDetail | null>> {
  return bffGet<SupportTicketDetail | null>(
    `admin/api/admin-svc/support/tickets/${encodeURIComponent(id)}`,
    () => null,
    (w: any): SupportTicketDetail | null => {
      const r = w?.ticket;
      if (!r) return null;
      const norm = (set: string[], v: any, d: string) => {
        const s = String(v ?? d).toLowerCase();
        return (set.includes(s) ? s : d);
      };
      return {
        id: String(r.id),
        subject: String(r.subject ?? ""),
        tenant: r.tenantId ? String(r.tenantId) : "—",
        tenantId: r.tenantId ? String(r.tenantId) : null,
        priority: norm(["low", "normal", "high", "urgent"], r.priority, "normal") as SupportTicketRow["priority"],
        status: norm(["open", "in_progress", "escalated", "resolved", "closed"], r.status, "open") as SupportTicketRow["status"],
        assigneeId: r.assigneeId ? String(r.assigneeId) : null,
        updatedAt: String(r.updatedAt ?? r.createdAt ?? ""),
        version: typeof r.version === "string" && r.version ? r.version : null,
        body: String(r.body ?? ""),
        resolution: r.resolution ? String(r.resolution) : null,
        userId: r.userId ? String(r.userId) : null,
        createdAt: String(r.createdAt ?? ""),
        comments: (Array.isArray(w?.comments) ? w.comments : []).map((c: any) => ({
          id: String(c.id),
          authorEmail: String(c.authorEmail ?? ""),
          authorRole: String(c.authorRole ?? ""),
          body: String(c.body ?? ""),
          kind: (String(c.kind) === "event" ? "event" : "comment") as SupportTicketComment["kind"],
          createdAt: String(c.createdAt ?? ""),
        })),
      };
    },
  );
}

// --- Pilots -----------------------------------------------------------------
// Orchestrated pilot provisioning (identity-svc): atomically creates the
// district tenant, provisions the billing entitlement + seat cap, and emails
// the first district-admin invite. PLATFORM_ADMIN + step-up "pilot:create".
export const createPilot = (
  input: {
    districtName: string;
    adminName: string;
    adminEmail: string;
    seatLimit?: number;
    durationDays?: number;
    /** Sponsor-org category (§12.3). Defaults to district server-side. */
    orgType?: "district" | "nonprofit" | "foundation";
  },
  stepUpToken?: string,
) => bffMutate("POST", "identity/api/admin/pilots", input, stepUpToken);
export const startTenantImpersonation = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", "identity/api/impersonation/start", { tenantId: id, reason }, stepUpToken);

// --- Seats (§16) ------------------------------------------------------------
// Adjust a tenant's seat cap (override). tenant:write + step-up "billing.mutate"
// (scope config:update); audited tenant.seat_limit_changed. Pass null to clear
// the cap (unlimited). Lowering never deletes learners — it blocks new ones.
export const setTenantSeatLimit = (id: string, seatLimit: number | null, stepUpToken?: string) =>
  bffMutate("PATCH", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}/seat-limit`, { seatLimit }, stepUpToken);

// --- Subscriptions ----------------------------------------------------------
// Platform-admin entitlement provisioning (billing-svc). Routes through the
// shared provisionTenantEntitlement write — sets the tenant's licensing tier +
// seat cap and inserts an ACTIVE subscription. PLATFORM_ADMIN + step-up
// "billing.mutate" (scope config:update); audited `billing.subscription.created`.
export const createSubscription = (
  input: {
    tenantId: string;
    plan: string;
    tier?: string;
    seatLimit?: number;
    durationDays?: number;
  },
  stepUpToken?: string,
) => bffMutate("POST", "billing/api/billing/admin/subscriptions/create", input, stepUpToken);

// --- Coupons & promotions -----------------------------------------------------
// billing-svc owns the canonical `billing_coupons` store; every route below is
// RBAC-gated server-side (platform role + billing:read for reads,
// billing:manage for mutations — grantable/revocable per-operator via the
// token permission bag) + audited (billing.coupon.* events). Bulk
// generation returns the plaintext codes ONCE in the response; the audit trail
// records batch metadata only.
export interface CouponInput {
  code?: string;
  description?: string;
  couponType: "DISCOUNT" | "SUBSCRIPTION" | "PROVISIONING";
  discountPct?: number;
  maxRedemptions?: number;
  maxRedemptionsPerUser?: number;
  expiresAt?: string;
  startsAt?: string;
  campaign?: string;
  grantsTier?: string;
  grantsPlan?: string;
  grantsSeatLimit?: number;
  grantsDurationDays?: number;
  assignedEmail?: string;
}
export const createCoupon = (
  input: CouponInput & { code: string },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<{ ok?: boolean; code?: string; auditDelivered?: boolean; replayed?: boolean }>(
    "POST",
    "billing/api/billing/admin/coupons",
    input,
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );
/** Mint `count` unique high-entropy codes; `assignedEmails` (one per code, CSV
 *  import path) email-binds the batch 1:1. */
export const bulkGenerateCoupons = (
  input: CouponInput & { count: number; prefix?: string; assignedEmails?: string[] },
  stepUpToken?: string,
  idempotencyKey?: string,
) =>
  bffMutate<{
    ok?: boolean;
    count?: number;
    campaign?: string | null;
    codes?: string[];
    auditDelivered?: boolean;
    replayed?: boolean;
  }>(
    "POST",
    "billing/api/billing/admin/coupons/bulk",
    input,
    stepUpToken,
    idempotencyKey ? { idempotencyKey } : undefined,
  );
/** Soft-disable: blocks future validation/redemption, never deletes history. */
export const deactivateCoupon = (code: string) =>
  bffMutate<{ ok?: boolean; code?: string }>(
    "DELETE",
    `billing/api/billing/admin/coupons/${encodeURIComponent(code)}`,
  );
/** A code's redemption ledger — succeeded AND failed attempts (client-initiated
 *  read: the drawer fetches on open). */
export const getCouponRedemptions = (code: string) =>
  bffGet<{ redemptions?: unknown[] }>(
    `billing/api/billing/admin/coupons/${encodeURIComponent(code)}/redemptions`,
    () => ({ redemptions: [] }),
  );

// --- AIVO Pad waitlist --------------------------------------------------------
// Requests a deposit refund. admin-svc re-authorizes (billing:manage), audits
// the reason, and forwards to the web BFF's single provider-aware refund
// operation. `status` is the canonical deposit state: "refunded" only when the
// provider confirmed; 202 + "refund_pending"/"refund_reconciling" otherwise.
export interface PadRefundMutation {
  ok?: boolean;
  id?: string;
  outcome?: string;
  status?: PadWaitlistRowState;
  receipt?: PadRefundReceipt | null;
}
export const refundPadDeposit = (reservationId: string, reason: string) =>
  bffMutate<PadRefundMutation>(
    "POST",
    `admin/api/admin-svc/pad-waitlist/reservations/${encodeURIComponent(reservationId)}/refund`,
    { reason },
  );
/** Resolve an in-flight refund against provider truth (never re-sends under a new key). */
export const reconcilePadDeposit = (reservationId: string, reason = "") =>
  bffMutate<PadRefundMutation>(
    "POST",
    `admin/api/admin-svc/pad-waitlist/reservations/${encodeURIComponent(reservationId)}/reconcile`,
    { reason },
  );

// --- Learners ----------------------------------------------------------------
export const startLearnerImpersonation = (learnerId: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", "identity/api/impersonation/start", { learnerId, reason }, stepUpToken);

/** Audited, field-scoped profile read (goes through the dedicated audit route). */
export async function getLearnerProfile(id: string): Promise<Result<LearnerProfile>> {
  try {
    const res = await fetch(`/api/platform/learners/${encodeURIComponent(id)}/profile`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    return { status: "success", data: (await res.json()) as LearnerProfile };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}

// --- Learner profile revisions (platform placement review) -------------------
// Dedicated audited routes, not the generic BFF: the operator's need-to-know
// reason travels percent-encoded in x-support-reason, and a review carries the
// explicit step-up grant exactly like bffMutate does.
async function profileRevisionError(res: Response): Promise<Result<never>> {
  const j = (await res.json().catch(() => ({}))) as { error?: unknown; operation?: unknown; scope?: unknown };
  const error = typeof j.error === "string" ? j.error : "";
  if (error.toLowerCase() === "step_up_required") {
    return {
      status: "error",
      error: "step_up_required",
      httpStatus: res.status,
      ...(typeof j.operation === "string" ? { operation: j.operation } : {}),
      ...(typeof j.scope === "string" ? { scope: j.scope } : {}),
    };
  }
  if (error.toLowerCase() === "session_expired") {
    return { status: "error", error: "SESSION_EXPIRED", httpStatus: res.status };
  }
  const code = error || `HTTP_${res.status}`;
  return { status: "error", error: code, code, httpStatus: res.status };
}

/** Audited raw read of a learner's profile revisions; `reason` is required. */
export async function getLearnerProfileRevisions(
  id: string,
  reason: string,
): Promise<Result<LearnerProfileRevisions>> {
  try {
    const res = await fetch(`/api/platform/learners/${encodeURIComponent(id)}/profile-revisions`, {
      headers: { accept: "application/json", [SUPPORT_REASON_HEADER]: encodeSupportReason(reason) },
      cache: "no-store",
    });
    if (!res.ok) return profileRevisionError(res);
    return { status: "success", data: (await res.json()) as LearnerProfileRevisions };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}

/** Approve (governs placement) or reject a revision — step-up-gated. */
export async function reviewLearnerProfileRevision(
  id: string,
  revisionId: string,
  input: { action: ProfileReviewAction; note: string; reason: string },
  stepUpToken?: string,
): Promise<Result<{ revision: LearnerProfileRevisionSummary }>> {
  try {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      [SUPPORT_REASON_HEADER]: encodeSupportReason(input.reason),
    };
    if (stepUpToken) headers["x-step-up-token"] = stepUpToken;
    const res = await fetch(
      `/api/platform/learners/${encodeURIComponent(id)}/profile-revisions/${encodeURIComponent(revisionId)}/review`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ action: input.action, note: input.note }),
        cache: "no-store",
      },
    );
    if (!res.ok) return profileRevisionError(res);
    return { status: "success", data: (await res.json()) as { revision: LearnerProfileRevisionSummary } };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}

// --- Curriculum mappings (jurisdictions) ------------------------------------
// curriculum-svc owns the catalogue; admin-svc proxies authoring + reload.
// PLATFORM_ADMIN-gated server-side; writes only persist/drive resolution when
// curriculum-svc runs with CURRICULUM_PERSISTENCE=postgres (else 503).
export interface CurriculumMappingInput {
  id: string;
  name: string;
  country?: string;
  region?: string;
  state?: string;
  zipCodes?: string[];
}
export const createCurriculumMapping = (input: CurriculumMappingInput) =>
  bffMutate("POST", "admin/api/admin-svc/curriculum/jurisdictions", input);
export const updateCurriculumMapping = (id: string, input: Omit<CurriculumMappingInput, "id">) =>
  bffMutate("PATCH", `admin/api/admin-svc/curriculum/jurisdictions/${encodeURIComponent(id)}`, input);
export const deleteCurriculumMapping = (id: string) =>
  bffMutate("DELETE", `admin/api/admin-svc/curriculum/jurisdictions/${encodeURIComponent(id)}`);
/** Dry-run: resolve a location to its district + governing framework. */
import type { JurisdictionPreview } from "./curriculum-preview";
export type { JurisdictionPreview } from "./curriculum-preview";

export const previewJurisdiction = (input: {
  country: string;
  region?: string;
  postalCode?: string;
  districtId?: string;
  /** Instruction language — required by multilingual editions (`language_selection_required`). */
  language?: string;
}) =>
  bffMutate<JurisdictionPreview>(
    "POST",
    "admin/api/admin-svc/curriculum/jurisdictions/preview",
    input,
  );

// --- Feature flags ----------------------------------------------------------
export const toggleFlag = (key: string, on: boolean, reason: string, stepUpToken?: string) =>
  bffMutate("PATCH", `admin/api/admin-svc/feature-flags/${encodeURIComponent(key)}`, { enabled: on, reason }, stepUpToken);

// --- Compliance evidence bundles ---------------------------------------------
/**
 * Generate today's SOC 2 evidence bundle now. Real persisted mutation:
 * admin-svc writes the tar.gz + `evidence_bundles` row and audits
 * `EVIDENCE_GENERATED`. Requires Permission.ComplianceManage (doc-03's
 * compliance managers: super + Security & Trust, narrowed bags enforced) and
 * a fresh `data:export` step-up (surfaced as `step_up_required` for
 * useStepUp).
 */
export const runEvidenceBundle = (stepUpToken?: string) =>
  bffMutate<{ status?: string; bundleDate?: string; sha256?: string; sizeBytes?: number }>(
    "POST",
    "admin/api/admin-svc/compliance/evidence/run",
    {},
    stepUpToken,
  );

/**
 * Download one evidence bundle through the BFF. Round 10: the caller passes
 * the `data:export` step-up grant explicitly (the BFF no longer forwards a
 * session-held token — that fallback let ANY intervening request consume the
 * single-use grant). The download is audited server-side
 * (`EVIDENCE_DOWNLOADED`); the server's recorded sha256 rides the
 * `x-evidence-sha256` header so the caller can verify the bytes it saved
 * against the record. Browser-only (creates an object URL to save the file).
 */
export async function downloadEvidenceBundle(
  date: string,
  stepUpToken?: string,
): Promise<Result<{ filename: string; sha256: string }>> {
  try {
    const res = await fetch(
      `/api/bff/admin/api/admin-svc/compliance/evidence/${encodeURIComponent(date)}`,
      {
        headers: {
          accept: "application/gzip",
          ...(stepUpToken ? { "x-step-up-token": stepUpToken } : {}),
        },
        cache: "no-store",
      },
    );
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { code?: string; error?: string; reason?: string };
      // Same tolerant marker matching as bffMutate: either field, any casing,
      // any error status — the refusal variants differ per route generation.
      if ((j.code ?? j.error ?? "").toLowerCase() === "step_up_required") {
        return { status: "error", error: "step_up_required" };
      }
      return { status: "error", error: j.error ? `${j.error}${j.reason ? ` (${j.reason})` : ""}` : `HTTP_${res.status}` };
    }
    const sha256 = res.headers.get("x-evidence-sha256") ?? "";
    const disposition = res.headers.get("content-disposition") ?? "";
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `evidence-${date}.tar.gz`;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { status: "success", data: { filename, sha256 } };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}

// --- Global content (content-cms pack import) --------------------------------
// The pack import path is the real content-creation flow: admin-svc validates
// the document (structural bar), persists it in a transaction and audits
// `content_pack.imported`. Validate is a pure dry-run (no write).
export interface PackValidation {
  ok: boolean;
  issueCount: number;
  issues: { code: string; detail?: string; path?: string }[];
  publishable?: boolean;
  floorIssueCount?: number;
  floorIssues?: { code: string; detail?: string; path?: string }[];
}
export const validateContentPack = (pack: unknown) =>
  bffMutate<PackValidation>("POST", "admin/api/admin/content-cms/packs/validate", { pack });
export const importContentPack = (pack: unknown) =>
  bffMutate<{ id?: string }>("POST", "admin/api/admin/content-cms/packs", { pack });

// --- Security / jobs --------------------------------------------------------
// admin-svc resolves an incident by PATCHing it to a terminal status; the
// resolution is audited server-side. `reason` is captured in the confirm UI.
export const resolveIncident = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("PATCH", `admin/api/admin-svc/security/incidents/${encodeURIComponent(id)}`, { status: "resolved", reason }, stepUpToken);
/**
 * Open a security incident. Real persisted mutation: admin-svc inserts the
 * incident row and audits `security_incident_created`. Wire severities are the
 * backend's sev1..sev4 scale (sev3 is the server default).
 */
export const createIncident = (input: {
  title: string;
  summary?: string;
  severity?: "sev1" | "sev2" | "sev3" | "sev4";
  customerImpact?: boolean;
}) => bffMutate("POST", "admin/api/admin-svc/security/incidents", input);
export const runJob = (id: string, reason?: string, stepUpToken?: string) =>
  bffMutate("POST", `admin/api/admin-svc/jobs/${encodeURIComponent(id)}/run-now`, { reason }, stepUpToken);

// --- Email delivery ---------------------------------------------------------
// Re-queue a failed transactional email (comms-svc outbox). admin-svc flips it
// back to `pending`; the comms drain worker re-attempts delivery. Audited
// server-side as `email_retried`.
export const resendEmail = (id: string) =>
  bffMutate("POST", `admin/api/admin-svc/settings/emails/${encodeURIComponent(id)}/retry`, {});

// --- Access (operators = identity-svc platform staff) -----------------------
// Creates a managed-staff user (step-up gated server-side; requests a
// temporary credential email).
export const inviteOperator = (
  input: { email: string; role: string; name: string },
  stepUpToken?: string,
) =>
  bffMutate(
    "POST",
    "identity/api/admin/staff",
    {
      email: input.email,
      role: input.role,
      name: input.name,
    },
    stepUpToken,
  );
export const deactivateOperator = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", `identity/api/admin/staff/${encodeURIComponent(id)}/deactivate`, { reason }, stepUpToken);
export const reactivateOperator = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", `identity/api/admin/staff/${encodeURIComponent(id)}/reactivate`, { reason }, stepUpToken);
export const resetOperatorPassword = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", `identity/api/admin/staff/${encodeURIComponent(id)}/reset-password`, { reason }, stepUpToken);

// --- Settings ---------------------------------------------------------------
export const revokeSession = (id: string) =>
  bffMutate("DELETE", `identity/api/auth/sessions/${encodeURIComponent(id)}`);

/** admin-svc returns the plaintext secret ONCE on create; scopes are an array. */
export const createApiKey = (input: { label: string; scope: "read-only" | "read-write" }) =>
  bffMutate<{ key?: { plaintext?: string }; plaintext?: string; secret?: string }>(
    "POST",
    "admin/api/admin-svc/api-keys",
    { name: input.label, scopes: input.scope === "read-write" ? ["platform:read", "platform:write"] : ["platform:read"] },
  );
export const revokeApiKey = (id: string) =>
  bffMutate("POST", `admin/api/admin-svc/api-keys/${encodeURIComponent(id)}/revoke`, {});
// Creates a webhook endpoint; the backend returns the signing `secret` ONCE
// (shown to the operator on create, never persisted in cleartext to the UI).
export const createWebhook = (input: { url: string; events: string }) =>
  bffMutate<{ webhook?: WebhookRow; secret?: string }>(
    "POST",
    "admin/api/admin-svc/settings/webhooks",
    input,
  );
export const updateWebhookStatus = (id: string, active: boolean) =>
  bffMutate<{ webhook?: WebhookRow }>(
    "PATCH",
    `admin/api/admin-svc/settings/webhooks/${encodeURIComponent(id)}`,
    { active },
  );
export const updateNotificationPrefs = (prefs: { key: string; email: boolean; inApp: boolean }[]) =>
  bffMutate("PUT", "admin/api/admin-svc/me/notification-prefs", { prefs });

// --- Shell notifications (per-operator durable read state) -------------------
/** One page of the operator's notification feed (bell + /platform/notifications). */
export interface PlatformNotificationPage {
  items: {
    id: string;
    tone: "danger" | "warn" | "info" | "ok";
    title: string;
    meta: string;
    ts: string;
    href: string;
    resourceType: string;
    resourceId: string;
    read: boolean;
  }[];
  nextCursor: string | null;
  unreadCount: number;
  unreadCountKnown?: boolean;
  degraded: string[];
}
export const getNotificationsPage = (opts?: { cursor?: string; filter?: "unread"; tone?: string; limit?: number }) => {
  const q = new URLSearchParams();
  if (opts?.cursor) q.set("cursor", opts.cursor);
  if (opts?.filter) q.set("filter", opts.filter);
  if (opts?.tone) q.set("tone", opts.tone);
  if (opts?.limit) q.set("limit", String(opts.limit));
  const qs = q.toString();
  return bffGet<PlatformNotificationPage>(
    `admin/api/admin-svc/notifications${qs ? `?${qs}` : ""}`,
    // Dev-only fixture (never rendered in production builds).
    () => ({
      items: [
        { id: "inc_fixture-1", tone: "danger", title: "roster-sync job failed (Riverside USD)", meta: "sev2 · security", ts: new Date().toISOString(), href: "/platform/security", resourceType: "security_incident", resourceId: "fixture-1", read: false },
        { id: "aud_fixture-2", tone: "info", title: "config.update · platform", meta: "ops@aivo · audit", ts: new Date().toISOString(), href: "/platform/audit", resourceType: "audit_event", resourceId: "fixture-2", read: true },
      ],
      nextCursor: null,
      unreadCount: 1,
      degraded: [],
    }),
  );
};
export const markPlatformNotificationRead = (id: string) =>
  bffMutate<{ id: string; read: boolean }>("POST", `admin/api/admin-svc/notifications/${encodeURIComponent(id)}/read`, {});
export const markPlatformNotificationUnread = (id: string) =>
  bffMutate<{ id: string; read: boolean }>("POST", `admin/api/admin-svc/notifications/${encodeURIComponent(id)}/unread`, {});
/** Timestamp-bounded bulk read: items arriving after `beforeTs` stay unread. */
export const markAllPlatformNotificationsRead = (beforeTs?: string) =>
  bffMutate<{ updated: number }>("POST", "admin/api/admin-svc/notifications/read-all", beforeTs ? { beforeTs } : {});
export const dismissPlatformNotification = (id: string) =>
  bffMutate<{ id: string; dismissed: boolean }>("DELETE", `admin/api/admin-svc/notifications/${encodeURIComponent(id)}`);

// --- Impersonation (D-09 / F21) ---------------------------------------------
/** Remote kill switch for a stuck-active impersonation session. HIGH RISK:
 *  platform_admin only, step-up-gated + reason server-side, audited with the
 *  original actor recorded. */
export const endImpersonationSession = (sessionId: string, reason: string, stepUpToken?: string) =>
  bffMutate<{ ended: boolean; sessionId: string; alreadyEnded?: boolean }>(
    "POST",
    `identity/api/impersonation/sessions/${encodeURIComponent(sessionId)}/end`,
    { reason },
    stepUpToken,
  );

// --- Collaboration limits ---------------------------------------------------
export const getContractCollaborationLimits = (contractId: string): Promise<Result<ContractCollaborationLimits>> =>
  // client read kept here because the contract id is entered in the form island.
  bffGet<ContractCollaborationLimits>(
    `admin/api/admin-svc/enterprise-contracts/${encodeURIComponent(contractId)}/collaboration-limits`,
    () => ({
      contractId,
      organizationName: "Sample Enterprise (fixture)",
      collaborationLimitsProvisioned: false,
      contractVersion: null,
      limits: { parentsPerLearner: 2, caregiversPerLearner: 2, parentInvitedTherapistsPerLearner: 1, parentInvitedTeachersPerLearner: 1 },
      allow: { allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true },
    }),
  );

export const setContractCollaborationLimits = async (
  contractId: string,
  body: {
    limits: ContractCollaborationLimits["limits"];
    allow: ContractCollaborationLimits["allow"];
    contractVersion?: string;
    reason: string;
    reference?: string;
    effectiveDate?: string;
  },
  stepUpToken?: string,
  idempotencyKey?: string,
): Promise<Result<ContractCollaborationLimits>> =>
  withMutationReceipt(await bffMutate<ContractCollaborationLimits>("PUT", `admin/api/admin-svc/enterprise-contracts/${encodeURIComponent(contractId)}/collaboration-limits`, body, stepUpToken, { idempotencyKey }));

// --- Public status page operations (WS5) -------------------------------------
// status-page-svc mutations. The service itself re-authorizes every write
// (PLATFORM_ADMIN via its rbac) and flips affected component statuses
// server-side, so the console never fakes a transition client-side.
export const setStatusComponentStatus = (id: string, status: string) =>
  bffMutate<{ component: unknown }>("PATCH", `status/api/statuspage/components/${encodeURIComponent(id)}`, { status });

export interface CreateStatusIncidentInput {
  title: string;
  impact: string;
  affectedComponentIds: string[];
  /** Initial "investigating" update body shown on the public feed. */
  message?: string;
}
export const createStatusIncident = (input: CreateStatusIncidentInput) =>
  bffMutate<{ incident: { id: string } }>("POST", "status/api/statuspage/incidents", input);

/** Lifecycle transition (investigating → identified → monitoring → resolved);
 *  appends a public update and, on resolve, restores affected components. */
export const setStatusIncidentLifecycle = (id: string, lifecycle: string, message?: string) =>
  bffMutate<{ incident: unknown; update: unknown }>(
    "PATCH",
    `status/api/statuspage/incidents/${encodeURIComponent(id)}`,
    message ? { lifecycle, message } : { lifecycle },
  );

/** Post a standalone public update without changing the lifecycle. */
export const postStatusIncidentUpdate = (id: string, body: string) =>
  bffMutate<{ update: unknown }>("POST", `status/api/statuspage/incidents/${encodeURIComponent(id)}/updates`, { body });

export interface ScheduleStatusMaintenanceInput {
  title: string;
  description?: string;
  componentIds: string[];
  scheduledStart: string;
  scheduledEnd: string;
}
export const scheduleStatusMaintenance = (input: ScheduleStatusMaintenanceInput) =>
  bffMutate<{ maintenance: { id: string } }>("POST", "status/api/statuspage/maintenances", input);

// --- Domain item bank (abc-design §A, learning-svc via admin-svc BFF) ------
// The reads (paged list, grid fetcher, filter vocabularies) live in
// ./domain-items (BK-F4, re-exported above); the governance writes stay here.

export const createDomainItem = (input: Record<string, unknown>) =>
  bffMutate<DomainItemRow>("POST", "admin/api/admin-svc/domain-items", input);
export const submitDomainItem = (id: string) =>
  bffMutate<DomainItemRow>("POST", `admin/api/admin-svc/domain-items/${encodeURIComponent(id)}/submit`);
export const approveDomainItem = (id: string) =>
  bffMutate<DomainItemRow>("POST", `admin/api/admin-svc/domain-items/${encodeURIComponent(id)}/approve`);
export const retireDomainItem = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate<DomainItemRow>("POST", `admin/api/admin-svc/domain-items/${encodeURIComponent(id)}/retire`, { reason }, stepUpToken);
