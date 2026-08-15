import type { PlatformRole } from "./roles";

/**
 * Model Operations RBAC layer (EduCore Production design handoff, spec 02).
 * The design names ELEVEN model-ops seats; the platform control plane
 * authenticates the NINE existing operator families (roles.ts). This module
 * is the honest bridge — exactly the lib/rbac/intel.ts pattern: each family
 * maps onto at most one model-ops role, and every mutating control in the
 * Model Operations consoles is gated by a CAPABILITY resolved through that
 * mapping.
 *
 * The mapping is deliberately privilege-CONSERVATIVE:
 *   · `super` (PLATFORM_ADMIN) is the design's Platform Administrator —
 *     every capability.
 *   · `devops` (PLATFORM_SRE) is the design's ML Platform Engineer seat
 *     (spec 02 maps it directly): campaign launches, routing drafts/applies
 *     and the kill switch — never approvals or release decisions.
 *   · `security` (PLATFORM_SECOPS) carries the design's Legal & Compliance
 *     seat: candidate licence decisions and audit read.
 *   · `finance` (PLATFORM_FINANCE) is the FinOps Reviewer: audit read only —
 *     cost-guardrail edits are console-manage on Capacity & Cost, not a
 *     model-ops capability.
 *   · Everyone else with visibility (engineering, support, care) is the
 *     read-only Auditor. The design's specialist seats — Data Steward,
 *     Responsible AI Reviewer, Release Approver, Security Reviewer,
 *     Curriculum/SpEd Domain Reviewer — have NO wire role yet, so no family
 *     inherits their powers by accident (dataset approval, eval sign-off and
 *     release approval therefore resolve to super only until those operator
 *     families are minted server-side; only this map changes then). We do
 *     NOT invent new wire roles here.
 *
 * UX layer only — every mutation re-checks permissions + step-up + (where
 * the design demands it) a distinct second human approver server-side. No
 * AI process may hold any of these capabilities; approver identity is a
 * human operator, enforced server-side.
 */

export type ModelOpsRole =
  | "platform-admin"
  | "ml-platform-engineer"
  | "data-steward"
  | "legal-compliance"
  | "rai-reviewer"
  | "release-approver"
  | "security-reviewer"
  | "finops-reviewer"
  | "auditor";

export const MODEL_OPS_ROLE_LABELS: Record<ModelOpsRole, string> = {
  "platform-admin": "Platform Administrator",
  "ml-platform-engineer": "ML Platform Engineer",
  "data-steward": "Data Steward",
  "legal-compliance": "Legal & Compliance",
  "rai-reviewer": "Responsible AI Reviewer",
  "release-approver": "Release Approver",
  "security-reviewer": "Security Reviewer",
  "finops-reviewer": "FinOps Reviewer",
  auditor: "Read-Only Auditor",
};

/** Every mutating surface in the Model Operations consoles (spec 02). */
export type ModelOpsCapability =
  | "candidate.register" // register a foundation candidate (identity + intent only)
  | "candidate.decide" // approve base / reject / revoke / commercially block
  | "bakeoff.rerun" // queue a bake-off rerun under the same pins (spec 04)
  | "dataset.approve" // approve or revoke a training-data manifest
  | "campaign.launch" // launch / pause / cancel a training campaign
  | "eval.request" // request an evaluation run under the same pins (spec 04)
  | "eval.signoff" // sign a scorecard / certification matrix
  | "release.approve" // promote, traffic raises, rollback, gate exceptions
  | "routing.apply" // draft + apply a routing-policy version
  | "killswitch.throw" // the deployment kill switch
  | "audit.read"; // read the signed model-ops audit chain

/** Design RBAC table (spec 02), transcribed row for row. */
const CAPABILITY_ROLES: Record<ModelOpsCapability, readonly ModelOpsRole[]> = {
  // "register & evaluate: ML Platform" (screen 02 footer). Registration
  // records identity and intent only — no field grants any right/approval.
  "candidate.register": ["platform-admin", "ml-platform-engineer"],
  "candidate.decide": ["platform-admin", "legal-compliance", "security-reviewer"],
  // "No step-up is required — reruns are role-gated (ML Platform,
  // Responsible AI) and the actor is recorded." (spec 04 rerun dialog).
  "bakeoff.rerun": ["platform-admin", "ml-platform-engineer", "rai-reviewer"],
  "dataset.approve": ["platform-admin", "data-steward"],
  "campaign.launch": ["platform-admin", "ml-platform-engineer"],
  // Same rule as bake-off reruns (spec 04): requesting an evaluation run is
  // role-gated, not step-up guarded — the pins stay identical, the actor is
  // recorded, and nothing changes until reviewers act on the result.
  "eval.request": ["platform-admin", "ml-platform-engineer", "rai-reviewer"],
  "eval.signoff": ["platform-admin", "rai-reviewer"],
  "release.approve": ["platform-admin", "release-approver"],
  "routing.apply": ["platform-admin", "ml-platform-engineer"],
  "killswitch.throw": ["platform-admin", "ml-platform-engineer", "release-approver"],
  "audit.read": [
    "platform-admin",
    "ml-platform-engineer",
    "data-steward",
    "legal-compliance",
    "rai-reviewer",
    "release-approver",
    "security-reviewer",
    "finops-reviewer",
    "auditor",
  ],
};

/**
 * Platform family → model-ops role. Families absent here never reach the
 * consoles at all (ROLE_ACCESS gives them no model-ops navKeys — sales and
 * marketing have no access by design), so this map only needs the families
 * with visibility.
 */
const FAMILY_TO_MODEL_OPS: Partial<Record<PlatformRole, ModelOpsRole>> = {
  super: "platform-admin",
  devops: "ml-platform-engineer",
  security: "legal-compliance",
  finance: "finops-reviewer",
  engineering: "auditor",
  support: "auditor",
  care: "auditor",
};

export function modelOpsRoleFor(role: PlatformRole): ModelOpsRole {
  return FAMILY_TO_MODEL_OPS[role] ?? "auditor";
}

export function canModelOps(role: ModelOpsRole, capability: ModelOpsCapability): boolean {
  return (CAPABILITY_ROLES[capability] as readonly string[]).includes(role);
}

/**
 * "Requires: …" caption for a disabled control — the design's rule is that
 * role-locked actions stay VISIBLE at reduced opacity with a tooltip naming
 * the roles that may perform them, never hidden (GatedButton pattern).
 */
export function requiresCaption(capability: ModelOpsCapability): string {
  return `Requires: ${CAPABILITY_ROLES[capability]
    .map((r) => MODEL_OPS_ROLE_LABELS[r])
    .join(", ")}`;
}

/** The 13 Model Operations console navKeys, in sidebar order (spec 01). */
export const MODEL_OPS_NAV_KEYS = [
  "model-ops-overview",
  "model-ops-candidates",
  "model-ops-bakeoffs",
  "model-ops-datasets",
  "model-ops-campaigns",
  "model-ops-evals",
  "model-ops-artifacts",
  "model-ops-deployments",
  "model-ops-tutors",
  "model-ops-routing",
  "model-ops-capacity",
  "model-ops-incidents",
  "model-ops-audit",
] as const;
export type ModelOpsNavKey = (typeof MODEL_OPS_NAV_KEYS)[number];
