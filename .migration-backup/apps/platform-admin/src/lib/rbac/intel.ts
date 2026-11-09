import type { PlatformRole } from "./roles";

/**
 * Intelligence Operations RBAC layer (design handoff: Intelligence Operations
 * Console). The design names SEVEN intel roles; the platform control plane
 * authenticates the NINE existing operator families (roles.ts). This module is
 * the honest bridge: each platform family maps onto at most one intel role,
 * and every mutating control in the intel consoles is gated by an intel
 * CAPABILITY resolved through that mapping.
 *
 * The mapping is deliberately privilege-CONSERVATIVE:
 *   · `super` (PLATFORM_ADMIN) is the design's Platform Admin — every
 *     capability.
 *   · `security` (Security & Trust) carries the design's Legal/Compliance
 *     seat: licence decisions, dispute resolution, audit-export approval —
 *     the same family that already manages compliance + audit.
 *   · Every other family with visibility (devops, engineering) is the
 *     design's read-only Auditor. The design's specialist seats (Curriculum
 *     Ops Manager, Curriculum Reviewer, ML Platform Engineer, Responsible AI
 *     Reviewer) have NO wire role yet, so no family inherits their powers by
 *     accident — when those operator families are minted server-side, only
 *     this map changes.
 *
 * UX layer only — every mutation re-checks permissions + step-up server-side.
 */

export type IntelRole =
  | "platform-admin"
  | "curriculum-ops-manager"
  | "curriculum-reviewer"
  | "legal-compliance"
  | "ml-platform-engineer"
  | "rai-reviewer"
  | "auditor";

export type IntelRoleTranslator = (key: string, values?: { roles: string }) => string;

export const INTEL_ROLE_LABELS: Record<IntelRole, string> = {
  "platform-admin": "Platform Admin",
  "curriculum-ops-manager": "Curriculum Ops Manager",
  "curriculum-reviewer": "Curriculum Reviewer",
  "legal-compliance": "Legal/Compliance",
  "ml-platform-engineer": "ML Platform Engineer",
  "rai-reviewer": "Responsible AI Reviewer",
  auditor: "Auditor (read-only)",
};

/** Every mutating surface in the intel consoles, from the design's RBAC table. */
export type IntelCapability =
  | "source.manage" // register / verify / pause / revoke sources, end assignments
  | "sync.operate" // retry / requeue sync runs
  | "review.decide" // accept/reject diffs, submit for approval
  | "version.publish" // approve / publish / roll back versions
  | "license.decide" // licence decisions, renewals, disputes, audit-export approval
  | "mlops.operate" // dataset builds, campaign launch/pause/cancel, deployments, policy
  | "governance.approve" // dataset & campaign approval, eval qualification
  | "killswitch.throw"; // the kill switch

/** Design RBAC table, transcribed row for row. */
const CAPABILITY_ROLES: Record<IntelCapability, readonly IntelRole[]> = {
  "source.manage": ["platform-admin", "curriculum-ops-manager"],
  "sync.operate": ["platform-admin", "curriculum-ops-manager"],
  "review.decide": ["platform-admin", "curriculum-ops-manager", "curriculum-reviewer"],
  "version.publish": ["platform-admin", "curriculum-ops-manager"],
  "license.decide": ["platform-admin", "legal-compliance"],
  "mlops.operate": ["platform-admin", "ml-platform-engineer"],
  "governance.approve": ["platform-admin", "rai-reviewer"],
  "killswitch.throw": ["platform-admin", "ml-platform-engineer", "rai-reviewer"],
};

/**
 * Platform family → intel role. Families absent here never reach the consoles
 * at all (ROLE_ACCESS gives them no intel navKeys), so this map only needs the
 * families with visibility.
 */
const FAMILY_TO_INTEL: Partial<Record<PlatformRole, IntelRole>> = {
  super: "platform-admin",
  security: "legal-compliance",
  devops: "auditor",
  engineering: "auditor",
};

export function intelRoleFor(role: PlatformRole): IntelRole {
  return FAMILY_TO_INTEL[role] ?? "auditor";
}

export function canIntel(role: IntelRole, capability: IntelCapability): boolean {
  return (CAPABILITY_ROLES[capability] as readonly string[]).includes(role);
}

/**
 * "Requires: …" caption for a disabled control — the design's rule is that
 * role-locked actions stay VISIBLE at reduced opacity with a tooltip naming
 * the roles that may perform them, never hidden.
 */
export function requiresCaption(capability: IntelCapability, translate?: IntelRoleTranslator): string {
  if (translate) {
    const roles = CAPABILITY_ROLES[capability].map((role) => translate(`roles.${role}`)).join(", ");
    return translate("requires", { roles });
  }
  return `Requires: ${CAPABILITY_ROLES[capability].map((r) => INTEL_ROLE_LABELS[r]).join(", ")}`;
}

/** The 11 intel console navKeys, in sidebar order. "intel-coverage" was
 *  removed with its permanent-404 sidebar item (admin-estate finding 12):
 *  either the console exists or the key does not. */
export const INTEL_NAV_KEYS = [
  "intel-overview",
  "intel-sources",
  "intel-sync",
  "intel-review",
  "intel-licenses",
  "intel-datasets",
  "intel-campaigns",
  "intel-evals",
  "intel-deployments",
  "intel-policy",
  "intel-alerts",
] as const;
export type IntelNavKey = (typeof INTEL_NAV_KEYS)[number];
