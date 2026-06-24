/**
 * RBAC + tenant context. Roles match the frontend contract (src/lib/contracts/types Role).
 * Every enterprise capability is permission-gated; parent/caregiver are read-scoped to their
 * own learners (enforced in the IEP/progress services via guardianIds).
 */
import type { Role } from "@/lib/contracts/types";

/** Single-tenant demo scope. All seeded enterprise data lives here; tests use distinct ids. */
export const DEFAULT_TENANT_ID = "tenant-demo";

export type Permission =
  | "iep:read" | "iep:write"
  | "progress:read" | "progress:write"
  | "brain:read" | "brain:write"
  | "integrations:manage"
  | "trust:manage"
  | "content:manage"
  | "brain:read" | "brain:manage"
  | "learn:participate"
  | "device:manage" | "billing:manage"
  | "audit:read" | "audit:write";

const ALL: Permission[] = [
  "iep:read", "iep:write", "progress:read", "progress:write", "brain:read", "brain:write", "brain:manage",
  "integrations:manage", "trust:manage", "content:manage",
  "learn:participate", "device:manage", "billing:manage", "audit:read", "audit:write",
];

// `brain:write` gates the Brain-Clone review gate (regenerate / approve). The parent is the
// consent authority for their own learner; staff who own the IEP may also regenerate. Learner-scope
// (own learner) is enforced separately via assertCanReadLearner at the call site.
//
// `sped_lead` is a school-scoped SPED administrator: write access to IEP/progress
// (their core domain) and learner participation, but denied billing, device, and
// integration management — those are principal/district powers (section 5 of
// admin-review). The owning backend service re-enforces school scope; this is
// the UX-layer default.
const ROLE_PERMS: Record<Role, Permission[]> = {
  teacher: ["iep:read", "iep:write", "progress:read", "progress:write", "brain:read", "brain:write", "learn:participate", "audit:write"],
  therapist: ["iep:read", "iep:write", "progress:read", "progress:write", "brain:read", "brain:write", "learn:participate", "audit:write"],
  caregiver: ["iep:read", "progress:read", "brain:read", "learn:participate", "audit:write"],
  parent: ["iep:read", "progress:read", "brain:read", "brain:write", "learn:participate", "audit:write"],
  learner: ["learn:participate"],
  platform_admin: ALL,
  district_admin: ALL,
  school_admin: ALL,
  sped_lead: ["iep:read", "iep:write", "progress:read", "progress:write", "brain:read", "audit:read", "audit:write"],
};

export interface Actor {
  id: string;
  role: Role;
  tenantId: string;
}

export function can(actor: Actor, perm: Permission): boolean {
  return (ROLE_PERMS[actor.role] ?? []).includes(perm);
}

export function isAdmin(role: Role): boolean {
  return role === "platform_admin"
    || role === "district_admin"
    || role === "school_admin"
    || role === "sped_lead";
}

/** Parent/caregiver are scoped to learners they guard; staff/admin are tenant-scoped. */
export function isReadScopedRole(role: Role): boolean {
  return role === "parent" || role === "caregiver";
}
