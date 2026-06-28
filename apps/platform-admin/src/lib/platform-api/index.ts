import { bffGet, bffMutate } from "./client";
import type { Result, LearnerProfile, ContractCollaborationLimits } from "./types";

/**
 * CLIENT-side platform API: mutations (browser → BFF → namespaced service) plus
 * the two client-initiated reads (audited learner profile, collaboration-limits
 * by id). Server Components read via `@/lib/platform-api/server` instead; this
 * module never imports server-only code, so it is safe in client islands.
 *
 * Every mutation re-authorizes server-side (BFF + service) and high-risk ones
 * require a fresh step-up. The BFF mints+forwards a step-up token automatically
 * when the session carries a live grant (set by /api/auth/step-up), so islands
 * only need to open <StepUpDialog/> when a call returns `step_up_required` and
 * retry on elevation.
 */

export type * from "./types";

// --- Tenants ----------------------------------------------------------------
export const suspendTenant = (id: string, reason: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}/suspend`, { reason });
export const reactivateTenant = (id: string, reason?: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${encodeURIComponent(id)}/reactivate`, { reason });
export const createTenant = (input: Record<string, unknown>) =>
  bffMutate("POST", "admin/api/admin-svc/tenants", input);
export const startTenantImpersonation = (id: string, reason: string) =>
  bffMutate("POST", "identity/api/impersonation/start", { tenantId: id, reason });

// --- Learners ----------------------------------------------------------------
export const startLearnerImpersonation = (learnerId: string, reason: string) =>
  bffMutate("POST", "identity/api/impersonation/start", { learnerId, reason });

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

// --- Feature flags ----------------------------------------------------------
export const toggleFlag = (key: string, on: boolean, reason: string) =>
  bffMutate("PATCH", `admin/api/admin-svc/feature-flags/${encodeURIComponent(key)}`, { enabled: on, reason });

// --- Security / jobs --------------------------------------------------------
export const resolveIncident = (id: string, reason: string) =>
  bffMutate("POST", `admin/api/admin-svc/security/incidents/${encodeURIComponent(id)}/resolve`, { reason });
export const runJob = (id: string, reason?: string) =>
  bffMutate("POST", `admin/api/admin-svc/jobs/${encodeURIComponent(id)}/run-now`, { reason });

// --- Access (operators) -----------------------------------------------------
export const inviteOperator = (input: { email: string; role: string }) =>
  bffMutate("POST", "identity/api/platform-operators/invite", input);
export const setOperatorRole = (id: string, role: string, reason: string) =>
  bffMutate("PATCH", `identity/api/platform-operators/${encodeURIComponent(id)}`, { role, reason });
export const resetOperatorMfa = (id: string, reason: string) =>
  bffMutate("POST", `identity/api/platform-operators/${encodeURIComponent(id)}/reset-mfa`, { reason });

// --- Settings ---------------------------------------------------------------
export const revokeSession = (id: string) =>
  bffMutate("DELETE", `identity/api/me/sessions/${encodeURIComponent(id)}`);
export const createApiKey = (input: { label: string; scope: "read-only" | "read-write" }) =>
  bffMutate<{ secret?: string }>("POST", "identity/api/me/api-keys", input);
export const revokeApiKey = (id: string) =>
  bffMutate("DELETE", `identity/api/me/api-keys/${encodeURIComponent(id)}`);
export const createWebhook = (input: { url: string; events: string }) =>
  bffMutate("POST", "admin/api/admin-svc/webhooks", input);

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

export const setContractCollaborationLimits = (
  contractId: string,
  body: {
    limits: ContractCollaborationLimits["limits"];
    allow: ContractCollaborationLimits["allow"];
    contractVersion?: string;
  },
): Promise<Result<ContractCollaborationLimits>> =>
  bffMutate("PUT", `admin/api/admin-svc/enterprise-contracts/${encodeURIComponent(contractId)}/collaboration-limits`, body);
