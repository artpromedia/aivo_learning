/**
 * Canonical-IEP caseload narrowing for the wizard's learner chooser
 * (`/api/iep/authorable-learners`). On a tenant cut over to canonical IEP,
 * iep-svc admits `version.create` only for the learner's ACTIVE case
 * manager, so offering any other learner leads straight to a refusal. A
 * staff author on such a tenant sees only learners iep-svc reports on their
 * own caseload (`GET /api/iep/case-manager/caseload`). Admins keep the
 * tenant-wide list; tenants not cut over are unchanged. An unreachable
 * iep-svc fails closed (throws) rather than offering unauthorable learners.
 */
import type { Actor } from "../../core/rbac";
import { isAdmin } from "../../core/rbac";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { isIepCanonicalEnabledForTenant } from "./cutover";

export interface CanonicalCaseloadDeps {
  canonicalEnabled: (tenantId: string) => Promise<boolean>;
  caseloadLearnerIds: (actor: Actor) => Promise<Set<string>>;
}

export class CanonicalCaseloadUnavailableError extends Error {
  constructor(detail: string) {
    super(`canonical IEP caseload unavailable: ${detail}`);
    this.name = "CanonicalCaseloadUnavailableError";
  }
}

export async function fetchCaseloadLearnerIds(actor: Actor): Promise<Set<string>> {
  const base = serviceBaseUrl("iepCanonical");
  if (!base) throw new CanonicalCaseloadUnavailableError("IEP_SVC_URL unset");
  const token = await mintServiceToken({ userId: actor.id, role: actor.role, tenantId: actor.tenantId } as Parameters<typeof mintServiceToken>[0]);
  if (!token) throw new CanonicalCaseloadUnavailableError("service token unavailable");
  const res = await fetch(buildUpstreamUrl(base, ["api", "iep", "case-manager", "caseload"], ""), {
    headers: { authorization: `Bearer ${token}`, "x-aivo-user": actor.id, "x-aivo-active-role": actor.role },
  });
  const body = (await res.json().catch(() => null)) as { learnerIds?: unknown } | null;
  if (!res.ok || !Array.isArray(body?.learnerIds)) throw new CanonicalCaseloadUnavailableError(`HTTP ${res.status}`);
  return new Set(body.learnerIds.filter((id): id is string => typeof id === "string"));
}

const defaultDeps: CanonicalCaseloadDeps = {
  canonicalEnabled: (tenantId) => isIepCanonicalEnabledForTenant(tenantId),
  caseloadLearnerIds: fetchCaseloadLearnerIds,
};

export async function narrowToCanonicalCaseload<T extends { id: string }>(
  actor: Actor,
  learners: T[],
  deps: CanonicalCaseloadDeps = defaultDeps,
): Promise<T[]> {
  if (isAdmin(actor.role) || learners.length === 0) return learners;
  if (!(await deps.canonicalEnabled(actor.tenantId))) return learners;
  const caseload = await deps.caseloadLearnerIds(actor);
  return learners.filter((l) => caseload.has(l.id));
}
