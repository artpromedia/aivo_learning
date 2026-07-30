/**
 * District baseline-policy administration client (board 1h; ADR 0014).
 *
 * Rides the thin admin BFF at /api/admin/baseline-policies/* which proxies
 * assessment-svc's tenant-scoped policy-template APIs
 * (`/api/assessments/baseline-policy-templates*`) with the admin's verified
 * identity + step-up grant. The tenant is server-derived — the browser never
 * names one. No fixtures anywhere: an unavailable upstream surfaces as an
 * error state, never as an empty-but-plausible policy list.
 *
 * Contract notes (mirroring the service):
 *   • ACTIVE templates are immutable — draft edits only (PUT upstream,
 *     spoken as PATCH here); publishing supersedes the prior ACTIVE version.
 *   • Mutations are step-up gated (scope "config:update") when the
 *     enterprise STEP_UP_AUTH flag is on — pass the token, and branch on the
 *     STEP_UP_REQUIRED code to run the dialog.
 *   • A template needs ≥1 rule; rules use role_any / discipline_any scopes
 *     (member_specific is invalid in a template by design).
 */
import type { Result } from "@/lib/contracts/types";

/** Step-up scope assessment-svc mints policy-template grants for. */
export const BASELINE_POLICY_STEP_UP_SCOPE = "config:update";

export interface BaselinePolicyRule {
  evidenceType: string;
  relationshipRole?: string | null;
  requirementScope?: string | null;
  discipline?: string | null;
  subject?: string | null;
  required?: boolean;
  dueDays?: number | null;
  waiverAllowed?: boolean;
}

export interface BaselinePolicyTemplate {
  id: string;
  tenantId: string;
  scope: "district" | "school" | "programme" | string;
  scopeRef: string | null;
  name: string;
  version: number;
  status: "draft" | "active" | "superseded" | "archived" | string;
  rules: BaselinePolicyRule[];
  waiverRules: Record<string, unknown>;
  dueDefaults: Record<string, unknown>;
  escalation: Record<string, unknown>;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  activatedAt: string | null;
  supersedesId: string | null;
  policyHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface BaselinePolicyAuditEvent {
  id: string;
  eventType: string;
  userId?: string | null;
  details?: unknown;
  createdAt: string;
}

export interface BaselinePolicyDetail {
  template: BaselinePolicyTemplate;
  /** Other versions of the same (scope, name) lineage, newest first (derived from the list read). */
  history: BaselinePolicyTemplate[];
  /** Audit slice; null when the audit read failed (shown as unavailable, never empty). */
  audit: BaselinePolicyAuditEvent[] | null;
}

export interface BaselinePolicyCoverage {
  templateId: string;
  scope: string;
  scopeRef: string | null;
  counts: { total: number; ready: number; blocked: number };
  blockedByCode: Record<string, number>;
  /** Blocked learners with PII-safe blocker codes (tenant learners only). */
  learners: Array<{ learnerId: string; name: string | null; blockers: Array<{ code: string }> }>;
}

/** The activate response's apply outcome (207 = partial apply, retryable). */
export interface BaselinePolicyApplyOutcome {
  learnersInScope: number;
  applied: number;
  skipped: number;
  failures: Array<{ learnerId: string; error: string }>;
}

async function adminCall<T>(path: string, init?: RequestInit & { stepUpToken?: string }): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init?.body ? { "content-type": "application/json" } : {}),
        ...(init?.stepUpToken ? { "x-step-up-token": init.stepUpToken } : {}),
      },
    });
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-BP-NET" } };
  }
  const payload = (await res.json().catch(() => null)) as
    | { status?: string; data?: T; error?: { code?: string; message?: string } }
    | null;
  if (payload?.status === "success") return { status: "success", data: payload.data as T };
  return {
    status: "error",
    error: {
      code: payload?.error?.code ?? `SVC_${res.status}`,
      message: payload?.error?.message ?? `Request failed (${res.status})`,
      ref: `AIVO-BP-${res.status}`,
    },
  };
}

/** True when the error is the step-up challenge — run the dialog and retry. */
export function isStepUpRequired(res: Result<unknown>): boolean {
  return res.status === "error" && res.error?.code === "STEP_UP_REQUIRED";
}

/**
 * Strip null/undefined optionals so the body satisfies the service's strict
 * schema (additionalProperties:false; dueDays integer ≥1 — null is invalid).
 */
export function sanitizeRuleForWire(rule: BaselinePolicyRule): BaselinePolicyRule {
  const out: BaselinePolicyRule = { evidenceType: rule.evidenceType };
  if (rule.relationshipRole) out.relationshipRole = rule.relationshipRole;
  if (rule.requirementScope) out.requirementScope = rule.requirementScope;
  if (rule.discipline) out.discipline = rule.discipline;
  if (rule.subject) out.subject = rule.subject;
  if (rule.required !== undefined) out.required = rule.required === true;
  if (typeof rule.dueDays === "number" && Number.isInteger(rule.dueDays) && rule.dueDays >= 1) {
    out.dueDays = rule.dueDays;
  }
  if (rule.waiverAllowed !== undefined) out.waiverAllowed = rule.waiverAllowed !== false;
  return out;
}

const asTemplates = (w: unknown): BaselinePolicyTemplate[] => {
  const rec = w as { templates?: unknown } | null;
  return Array.isArray(rec?.templates) ? (rec!.templates as BaselinePolicyTemplate[]) : [];
};

export async function listBaselinePolicies(): Promise<Result<BaselinePolicyTemplate[]>> {
  const res = await adminCall<unknown>("/api/admin/baseline-policies");
  if (res.status !== "success") return res as Result<BaselinePolicyTemplate[]>;
  return { status: "success", data: asTemplates(res.data) };
}

export interface CreateBaselinePolicyInput {
  name: string;
  scope: string;
  scopeRef?: string;
  rules: BaselinePolicyRule[];
  escalation?: Record<string, unknown>;
}

export const createBaselinePolicy = (input: CreateBaselinePolicyInput, stepUpToken?: string) =>
  adminCall<{ template: BaselinePolicyTemplate }>("/api/admin/baseline-policies", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      ...(input.scopeRef ? { scopeRef: input.scopeRef } : {}),
      rules: input.rules.map(sanitizeRuleForWire),
    }),
    stepUpToken,
  });

export async function getBaselinePolicy(templateId: string): Promise<Result<BaselinePolicyDetail>> {
  const detail = await adminCall<{ template?: BaselinePolicyTemplate }>(
    `/api/admin/baseline-policies/${encodeURIComponent(templateId)}`,
  );
  if (detail.status !== "success" || !detail.data?.template) {
    return detail.status === "success"
      ? { status: "error", error: { code: "MALFORMED", message: "Template payload missing", ref: "AIVO-BP-SHAPE" } }
      : (detail as Result<BaselinePolicyDetail>);
  }
  const template = detail.data.template;
  // Version lineage: derive from the tenant list (same scope + name). A
  // failed list read degrades to "no earlier versions shown", not an error.
  const [listRes, auditRes] = await Promise.all([
    adminCall<unknown>("/api/admin/baseline-policies"),
    adminCall<{ events?: BaselinePolicyAuditEvent[] }>(
      `/api/admin/baseline-policies/${encodeURIComponent(templateId)}/audit?limit=50`,
    ),
  ]);
  const history =
    listRes.status === "success"
      ? asTemplates(listRes.data)
          .filter((t) => t.scope === template.scope && t.name === template.name && t.id !== template.id)
          .sort((a, b) => b.version - a.version)
      : [];
  const audit =
    auditRes.status === "success" && Array.isArray(auditRes.data?.events) ? auditRes.data!.events : null;
  return { status: "success", data: { template, history, audit } };
}

/** Draft-only edit (scope is fixed at creation; the service rejects non-draft edits with template_immutable). */
export const updateBaselinePolicy = (
  templateId: string,
  patch: { name?: string; scopeRef?: string | null; rules?: BaselinePolicyRule[]; escalation?: Record<string, unknown> },
  stepUpToken?: string,
) =>
  adminCall<{ template: BaselinePolicyTemplate }>(`/api/admin/baseline-policies/${encodeURIComponent(templateId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.scopeRef !== undefined && patch.scopeRef !== null ? { scopeRef: patch.scopeRef } : {}),
      ...(patch.rules ? { rules: patch.rules.map(sanitizeRuleForWire) } : {}),
      ...(patch.escalation !== undefined ? { escalation: patch.escalation } : {}),
    }),
    stepUpToken,
  });

/** Publish: supersedes the prior ACTIVE version and stamps in-scope learner sets (idempotent re-run completes a partial apply). */
export const activateBaselinePolicy = (templateId: string, stepUpToken?: string) =>
  adminCall<{ template: BaselinePolicyTemplate; apply: BaselinePolicyApplyOutcome }>(
    `/api/admin/baseline-policies/${encodeURIComponent(templateId)}/activate`,
    { method: "POST", body: "{}", stepUpToken },
  );

export const archiveBaselinePolicy = (templateId: string, stepUpToken?: string) =>
  adminCall<{ template: BaselinePolicyTemplate }>(
    `/api/admin/baseline-policies/${encodeURIComponent(templateId)}/archive`,
    { method: "POST", body: "{}", stepUpToken },
  );

export async function getBaselinePolicyCoverage(templateId: string): Promise<Result<BaselinePolicyCoverage>> {
  const res = await adminCall<unknown>(`/api/admin/baseline-policies/${encodeURIComponent(templateId)}/coverage`);
  if (res.status !== "success") return res as Result<BaselinePolicyCoverage>;
  const w = (res.data ?? {}) as {
    templateId?: string;
    scope?: string;
    scopeRef?: string | null;
    learnersInScope?: number;
    ready?: number;
    blocked?: number;
    blockedByCode?: Record<string, number>;
    blockedLearners?: Array<{ id?: string; displayName?: string; blockerCodes?: string[] }>;
  };
  const learners = Array.isArray(w.blockedLearners)
    ? w.blockedLearners.map((l) => ({
        learnerId: String(l.id ?? ""),
        name: typeof l.displayName === "string" ? l.displayName : null,
        blockers: Array.isArray(l.blockerCodes) ? l.blockerCodes.map((code) => ({ code })) : [],
      }))
    : [];
  return {
    status: "success",
    data: {
      templateId: String(w.templateId ?? templateId),
      scope: String(w.scope ?? ""),
      scopeRef: w.scopeRef ?? null,
      counts: {
        total: Number(w.learnersInScope ?? 0),
        ready: Number(w.ready ?? 0),
        blocked: Number(w.blocked ?? 0),
      },
      blockedByCode: w.blockedByCode && typeof w.blockedByCode === "object" ? w.blockedByCode : {},
      learners,
    },
  };
}
