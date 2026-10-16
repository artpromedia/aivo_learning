/**
 * F5 — per-tenant case policy (deadlines, escalation route, closure
 * criteria).
 *
 * `district_settings` has no dedicated column for this (schema is frozen),
 * so tenant overrides are read from the existing `feature_overrides` jsonb
 * bag under `supportCasePolicy`; anything missing or malformed falls back
 * to the service defaults below. Overrides can only CHANGE numbers, route
 * roles and accepted reasons — they can never turn the closure criteria
 * off (a case still needs a real applied action and an outcome check).
 */
import type { ClosureCriteria, EscalationStep } from "./types.js";

export const ACCEPTED_CLOSURE_REASONS = [
  "resolved_with_evidence",
  "no_longer_applicable",
  "duplicate_of",
  "safeguarding_handoff",
  "learner_left",
] as const;
export type ClosureReason = (typeof ACCEPTED_CLOSURE_REASONS)[number];

/** Roles that may hold a case on the escalation route. */
export const ESCALATION_ROUTE_ROLES = new Set([
  "teacher",
  "therapist",
  "case_manager",
  "sped_lead",
  "school_admin",
  "district_admin",
]);

export interface SupportCasePolicy {
  /** Acknowledge within this many hours of assignment (or creation). */
  acknowledgeWithinHours: number;
  /** Each escalation step gets this long before stepping up again. */
  escalationStepHours: number;
  /** Outcome check is due this many days after an applied action. */
  outcomeCheckDays: number;
  escalationRoute: EscalationStep[];
  closureCriteria: ClosureCriteria;
}

export const DEFAULT_SUPPORT_CASE_POLICY: SupportCasePolicy = {
  acknowledgeWithinHours: 72,
  escalationStepHours: 72,
  outcomeCheckDays: 14,
  escalationRoute: [
    { level: 1, role: "sped_lead" },
    { level: 2, role: "school_admin" },
    { level: 3, role: "district_admin" },
  ],
  closureCriteria: {
    requiresAppliedAction: true,
    requiresOutcomeCheck: true,
    outcomeWindowDays: 14,
    acceptedReasons: [...ACCEPTED_CLOSURE_REASONS],
  },
};

function positiveNumber(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
}

/** Validate a caller/tenant-supplied escalation route; null when unusable. */
export function normalizeEscalationRoute(input: unknown): EscalationStep[] | null {
  if (!Array.isArray(input)) return null;
  const steps: EscalationStep[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const role = typeof r.role === "string" ? r.role.trim().toLowerCase() : "";
    if (!ESCALATION_ROUTE_ROLES.has(role)) return null;
    const userId = typeof r.userId === "string" && r.userId.length > 0 ? r.userId : null;
    steps.push({ level: steps.length + 1, role, ...(userId ? { userId } : {}) });
  }
  return steps;
}

/** Merge validated tenant overrides onto the service defaults. */
export function resolveSupportCasePolicy(overrides: unknown): SupportCasePolicy {
  const o = overrides && typeof overrides === "object" ? (overrides as Record<string, unknown>) : {};
  const d = DEFAULT_SUPPORT_CASE_POLICY;
  const route = normalizeEscalationRoute(o.escalationRoute);
  const cc =
    o.closureCriteria && typeof o.closureCriteria === "object"
      ? (o.closureCriteria as Record<string, unknown>)
      : {};
  const acceptedReasons = Array.isArray(cc.acceptedReasons)
    ? cc.acceptedReasons.filter(
        (r): r is ClosureReason =>
          typeof r === "string" && (ACCEPTED_CLOSURE_REASONS as readonly string[]).includes(r),
      )
    : [];
  return {
    acknowledgeWithinHours: positiveNumber(o.acknowledgeWithinHours, d.acknowledgeWithinHours),
    escalationStepHours: positiveNumber(o.escalationStepHours, d.escalationStepHours),
    outcomeCheckDays: positiveNumber(o.outcomeCheckDays, d.outcomeCheckDays),
    escalationRoute: route && route.length > 0 ? route : d.escalationRoute.map((s) => ({ ...s })),
    closureCriteria: {
      // Never relaxable by configuration — only the window and the reasons.
      requiresAppliedAction: true,
      requiresOutcomeCheck: true,
      outcomeWindowDays: positiveNumber(cc.outcomeWindowDays, d.closureCriteria.outcomeWindowDays),
      acceptedReasons:
        acceptedReasons.length > 0 ? acceptedReasons : [...d.closureCriteria.acceptedReasons],
    },
  };
}

export function hoursFrom(now: Date, hours: number): Date {
  return new Date(now.getTime() + hours * 3_600_000);
}

export function daysFrom(now: Date, days: number): Date {
  return new Date(now.getTime() + days * 86_400_000);
}
