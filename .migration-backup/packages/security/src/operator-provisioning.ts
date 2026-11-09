/**
 * Server-authoritative operator provisioning contract (B07 / BR08).
 * ------------------------------------------------------------------
 * ONE policy that identity-svc provisioning, the operator directory and the
 * platform-admin access console all consume, so the form can never again
 * offer a role the backend refuses (CUSTOMER_CARE, FINANCE) or omit one it
 * accepts (SECURITY). Every platform operating role appears here with a
 * DELIBERATE policy:
 *
 *   credential_invite  provisionable through the ordinary platform staff
 *                      route (step-up-gated, audited, temp credential or
 *                      invite delivery with honest delivery states).
 *   privileged_seat    NEVER provisionable through that route. PLATFORM_ADMIN
 *                      carries the wildcard; creating or re-pointing a
 *                      wildcard seat is a bootstrap/break-glass decision that
 *                      requires independent approval outside ordinary staff
 *                      provisioning. The directory still LISTS these seats —
 *                      visibility and provisioning authority are different
 *                      things.
 *
 * Ordinary staff can never provision their own privileges: the provisioning
 * permission (staff:provision) is not held by any credential_invite role's
 * baseline, and the route additionally refuses privileged_seat roles
 * outright, whatever permission bag arrives.
 */
import { Role } from "./roles.js";
import { PLATFORM_ADMIN_ROLES } from "./platform.js";

export type OperatorProvisioningPolicy = "credential_invite" | "privileged_seat";

export interface OperatorRoleProvisioningDef {
  readonly policy: OperatorProvisioningPolicy;
  readonly description: string;
}

export const OPERATOR_ROLE_PROVISIONING: Record<string, OperatorRoleProvisioningDef> = {
  [Role.PLATFORM_ADMIN]: {
    policy: "privileged_seat",
    description:
      "Super-admin (wildcard). Not provisionable through staff provisioning; requires the " +
      "privileged-seat process with independent approval.",
  },
  [Role.SALES]: { policy: "credential_invite", description: "Revenue: tenant lifecycle, pilots, billing reads." },
  [Role.MARKETING]: { policy: "credential_invite", description: "Content packs, curriculum mappings, AI governance reads." },
  [Role.CUSTOMER_CARE]: {
    policy: "credential_invite",
    description: "Works support cases in scope; never impersonation.",
  },
  [Role.SUPPORT]: { policy: "credential_invite", description: "Support cases plus audited impersonation." },
  [Role.FINANCE]: { policy: "credential_invite", description: "Billing management and compliance reads." },
  [Role.DEVOPS]: { policy: "credential_invite", description: "Security ops, flags, jobs, model-program authoring/operation." },
  [Role.ENGINEERING]: { policy: "credential_invite", description: "Read-only estate: security, audit, AI, flags, jobs." },
  [Role.SECURITY]: { policy: "credential_invite", description: "Security & Trust: security ops, audit, compliance manage, impersonation, source revocation." },
};

/** Operator roles an authorized provisioner may create/manage through the
 *  platform staff route. Derived from the policy table — never a second list. */
export const PROVISIONABLE_OPERATOR_ROLES: readonly Role[] = PLATFORM_ADMIN_ROLES.filter(
  (role) => OPERATOR_ROLE_PROVISIONING[role]?.policy === "credential_invite",
);

export function isProvisionableOperatorRole(role: string | null | undefined): role is Role {
  return (
    typeof role === "string" &&
    OPERATOR_ROLE_PROVISIONING[role]?.policy === "credential_invite"
  );
}

/** The wire shape the access console consumes (GET /api/admin/staff/assignable-roles). */
export interface AssignableOperatorRole {
  role: Role;
  policy: OperatorProvisioningPolicy;
  provisionable: boolean;
  description: string;
}

export function assignableOperatorRoles(): AssignableOperatorRole[] {
  return PLATFORM_ADMIN_ROLES.map((role) => ({
    role,
    policy: OPERATOR_ROLE_PROVISIONING[role].policy,
    provisionable: OPERATOR_ROLE_PROVISIONING[role].policy === "credential_invite",
    description: OPERATOR_ROLE_PROVISIONING[role].description,
  }));
}
