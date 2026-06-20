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
  | "integrations:manage"
  | "trust:manage"
  | "content:manage"
  | "brain:read" | "brain:manage"
  | "learn:participate"
  | "device:manage" | "billing:manage"
  | "audit:read" | "audit:write";

const ALL: Permission[] = [
  "iep:read", "iep:write", "progress:read", "progress:write",
  "integrations:manage", "trust:manage", "content:manage", "brain:read", "brain:manage",
  "learn:participate", "device:manage", "billing:manage", "audit:read", "audit:write",
];

const ROLE_PERMS: Record<Role, Permission[]> = {
  teacher: ["iep:read", "iep:write", "progress:read", "progress:write", "learn:participate", "audit:write"],
  therapist: ["iep:read", "iep:write", "progress:read", "progress:write", "learn:participate", "audit:write"],
  caregiver: ["iep:read", "progress:read", "learn:participate", "audit:write"],
  parent: ["iep:read", "progress:read", "learn:participate", "audit:write"],
  learner: ["learn:participate"],
  platform_admin: ALL,
  district_admin: ALL,
  school_admin: ALL,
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
  return role === "platform_admin" || role === "district_admin" || role === "school_admin";
}

/** Parent/caregiver are scoped to learners they guard; staff/admin are tenant-scoped. */
export function isReadScopedRole(role: Role): boolean {
  return role === "parent" || role === "caregiver";
}
