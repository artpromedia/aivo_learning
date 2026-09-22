import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

/**
 * Sales inbox wire (D01 §5 over C12): the PLATFORM_ADMIN / SALES lead queue
 * that admin-svc serves at /api/admin-svc/leads. Every value the console
 * renders comes from a field on this wire — a lifecycle word, a handoff
 * state, an owner — never from the click that asked for it. No learner field
 * exists on this path by construction (the public intake never asks about a
 * child) and none is adapted here.
 *
 * Vocabularies are MIRRORS of the server's (services/admin-svc/src/routes/
 * leads.ts LEAD_STATUSES / LEAD_TRANSITIONS / LEAD_TYPES; packages/db/src/
 * lead-intake.ts LEAD_HANDOFF_STATUSES). They exist so the console can offer
 * only forward transitions and translate only known words; the server
 * re-validates every mutation (422 invalid_transition, 409 already_pending /
 * already_delivered / in_flight) and an unknown value renders as "unknown",
 * never as the raw code.
 */

export const LEAD_STATUSES = ["new", "contacted", "qualified", "pilot", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Forward-only lifecycle; won / lost are terminal (server: LEAD_TRANSITIONS). */
export const LEAD_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ["contacted", "lost"],
  contacted: ["qualified", "lost"],
  qualified: ["pilot", "won", "lost"],
  pilot: ["won", "lost"],
  won: [],
  lost: [],
};

export const LEAD_TYPES = ["discovery", "partner", "contact", "demo", "waitlist", "newsletter"] as const;
export type LeadType = (typeof LEAD_TYPES)[number];

export const LEAD_HANDOFF_STATUSES = [
  "not_requested",
  "pending",
  "delivered",
  "skipped",
  "failed",
  "dead_letter",
] as const;
export type LeadHandoffStatus = (typeof LEAD_HANDOFF_STATUSES)[number];

/** Handoff states the operator retry route accepts (server: LEAD_HANDOFF_RETRYABLE_STATUSES). */
export const LEAD_HANDOFF_RETRYABLE: readonly LeadHandoffStatus[] = ["not_requested", "skipped", "failed", "dead_letter"];

/** Handoff states that mean "a lead is in the queue but its CRM delivery needs a person". */
export const LEAD_HANDOFF_ATTENTION: readonly LeadHandoffStatus[] = ["failed", "dead_letter"];

export interface LeadRow {
  id: string;
  /** Known type, or "unknown" when the wire carries a word this build does not know. */
  type: LeadType | "unknown";
  name: string;
  email: string;
  company: string | null;
  role: string | null;
  source: string | null;
  status: LeadStatus | "unknown";
  /** Visitor receipt ("AIVO-XXXXXXXX"); null for leads that did not arrive through the public intake. */
  reference: string | null;
  ownerId: string | null;
  ownerEmail: string | null;
  assignedAt: string | null;
  handoffStatus: LeadHandoffStatus | "unknown";
  handoffAttempts: number;
  handoffLastError: string | null;
  handoffLastAttemptAt: string | null;
  handoffDeliveredAt: string | null;
  createdAt: string | null;
}

export interface LeadListPage {
  leads: LeadRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LeadHandoffSummary {
  crmConfigured: boolean;
  needsAttention: number;
  byStatus: Record<string, number>;
  byType: Record<string, Record<string, number>>;
}

const str = (v: unknown): string | null => (v == null || v === "" ? null : String(v));
const iso = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
};
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | "unknown" =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : "unknown";

/** Adapt one admin-svc lead row (the `leadColumns` projection) into the console row. */
export function adaptLeadRow(wire: unknown): LeadRow {
  const r = (wire ?? {}) as Record<string, unknown>;
  return {
    id: String(r.id ?? ""),
    type: oneOf(LEAD_TYPES, r.type),
    name: String(r.name ?? ""),
    email: String(r.email ?? ""),
    company: str(r.company),
    role: str(r.role),
    source: str(r.source),
    status: oneOf(LEAD_STATUSES, r.status),
    reference: str(r.reference),
    ownerId: str(r.ownerId),
    ownerEmail: str(r.ownerEmail),
    assignedAt: iso(r.assignedAt),
    handoffStatus: oneOf(LEAD_HANDOFF_STATUSES, r.handoffStatus),
    handoffAttempts: Number.isFinite(Number(r.handoffAttempts)) ? Number(r.handoffAttempts) : 0,
    handoffLastError: str(r.handoffLastError),
    handoffLastAttemptAt: iso(r.handoffLastAttemptAt),
    handoffDeliveredAt: iso(r.handoffDeliveredAt),
    createdAt: iso(r.createdAt),
  };
}

export function adaptLeadListPage(wire: unknown): LeadListPage {
  const w = (wire ?? {}) as Record<string, unknown>;
  const leads = Array.isArray(w.leads) ? w.leads.map(adaptLeadRow).filter((l) => l.id) : [];
  return {
    leads,
    total: Number.isFinite(Number(w.total)) ? Number(w.total) : leads.length,
    page: Number.isFinite(Number(w.page)) ? Number(w.page) : 1,
    pageSize: Number.isFinite(Number(w.pageSize)) ? Number(w.pageSize) : leads.length,
  };
}

export function adaptLeadHandoffSummary(wire: unknown): LeadHandoffSummary {
  const w = (wire ?? {}) as Record<string, unknown>;
  const byStatus: Record<string, number> = {};
  for (const [k, v] of Object.entries((w.byStatus ?? {}) as Record<string, unknown>)) byStatus[k] = Number(v) || 0;
  const byType: Record<string, Record<string, number>> = {};
  for (const [k, v] of Object.entries((w.byType ?? {}) as Record<string, unknown>)) {
    byType[k] = {};
    for (const [s, n] of Object.entries((v ?? {}) as Record<string, unknown>)) byType[k][s] = Number(n) || 0;
  }
  return {
    crmConfigured: w.crmConfigured === true,
    // The server counts failed + dead_letter; recomputed here only when the
    // field is absent so an older admin-svc still yields an honest number.
    needsAttention: Number.isFinite(Number(w.needsAttention))
      ? Number(w.needsAttention)
      : (byStatus.failed ?? 0) + (byStatus.dead_letter ?? 0),
    byStatus,
    byType,
  };
}

export interface LeadListFilters {
  type?: LeadType;
  /** "me" resolves to the caller server-side; "unassigned"; or an owner id. */
  owner?: "me" | "unassigned" | string;
  handoff?: LeadHandoffStatus;
  status?: LeadStatus;
  reference?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

const BASE = "admin/api/admin-svc/leads";

/**
 * Empty, honest dev fixture (rendered only with NEXT_PUBLIC_PLATFORM_FIXTURES
 * in non-production builds): an empty queue, never invented leads.
 */
const EMPTY_PAGE = (): LeadListPage => ({ leads: [], total: 0, page: 1, pageSize: 50 });
const EMPTY_SUMMARY = (): LeadHandoffSummary => ({ crmConfigured: false, needsAttention: 0, byStatus: {}, byType: {} });

export function listLeads(filters: LeadListFilters = {}): Promise<Result<LeadListPage>> {
  const q = new URLSearchParams();
  if (filters.type) q.set("type", filters.type);
  if (filters.owner) q.set("owner", filters.owner);
  if (filters.handoff) q.set("handoff", filters.handoff);
  if (filters.status) q.set("status", filters.status);
  if (filters.reference) q.set("reference", filters.reference);
  if (filters.search) q.set("search", filters.search);
  if (filters.page) q.set("page", String(filters.page));
  if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  const qs = q.toString();
  return bffGet<LeadListPage>(`${BASE}${qs ? `?${qs}` : ""}`, EMPTY_PAGE, adaptLeadListPage);
}

export function getLeadHandoffSummary(): Promise<Result<LeadHandoffSummary>> {
  return bffGet<LeadHandoffSummary>(`${BASE}/handoff/summary`, EMPTY_SUMMARY, adaptLeadHandoffSummary);
}

/** PATCH /leads/:id/owner — `"me"` resolves to the caller; `null` clears. */
export const assignLeadOwner = (id: string, ownerId: "me" | string | null) =>
  bffMutate<{ success: true; id: string; ownerId: string | null; ownerEmail: string | null }>(
    "PATCH",
    `${BASE}/${encodeURIComponent(id)}/owner`,
    { ownerId },
  );

/** PATCH /leads/:id/status — forward-only; the server answers 422 invalid_transition otherwise. */
export const setLeadStatus = (id: string, status: LeadStatus) =>
  bffMutate<{ success: true; id: string; status: string }>("PATCH", `${BASE}/${encodeURIComponent(id)}/status`, { status });

/**
 * POST /leads/:id/handoff/retry — 200 `{ handoffStatus: "pending", outbox }`;
 * 409 `already_pending` / `already_delivered` / `in_flight` (surfaced as the
 * Result's `error` string).
 */
export const retryLeadHandoff = (id: string) =>
  bffMutate<{ success: true; id: string; handoffStatus: string; outbox: string }>(
    "POST",
    `${BASE}/${encodeURIComponent(id)}/handoff/retry`,
    {},
  );

/**
 * Which console state a failed read or mutation maps to. Three honest
 * distinctions, each keyed on the server's own answer:
 *
 *   sessionExpired  401 — the platform BFF answers 401 `UNAUTHORIZED` when the
 *                   session cookie no longer validates and 401 `session_expired`
 *                   (`bffMutate` → "SESSION_EXPIRED") when the 15-minute access
 *                   token cannot be re-minted; admin-svc answers 401
 *                   `invalid_token` / `missing_bearer_token`. None of these says
 *                   anything about the operator's ROLE — the fix is to sign in
 *                   again, so it must never render as "not the sales team".
 *   unauthorized    403 `forbidden` — admin-svc's requireLeadAccess refused the
 *                   role (PLATFORM_ADMIN / SALES only).
 *   unavailable     everything else (5xx, 503 unconfigured, network).
 */
export type LeadReadFailure = "sessionExpired" | "unauthorized" | "unavailable";

export function isSessionExpiredError(error: string): boolean {
  return error === "HTTP_401" || error === "SESSION_EXPIRED";
}

export function classifyListError(error: string): LeadReadFailure {
  if (isSessionExpiredError(error)) return "sessionExpired";
  return error === "HTTP_403" || error === "forbidden" ? "unauthorized" : "unavailable";
}
