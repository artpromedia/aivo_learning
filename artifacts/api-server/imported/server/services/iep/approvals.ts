/**
 * Approval matrix + team configuration (ADR 0010, Phase 7).
 *
 * The server is the ONLY authority on approval state: it derives the team from
 * ACTIVE relationships (guardianship, accepted teacher links, therapist
 * caseloads) + the tenant's approval policy, computes review/approval/consent/
 * signature completion from append-only iep_decisions + version-bound
 * signatures, and advances the lifecycle when (and only when) the computed
 * state warrants it. Client-supplied counts are never trusted.
 *
 * Authority rules enforced here:
 *   • consent belongs to the parent alone (caregivers are advisory unless a
 *     tenant policy explicitly delegates — and even then never by role name);
 *   • self-approval is prohibited when the policy says so (an actor cannot
 *     approve a version they authored);
 *   • decisions bind to the exact version id — a decision on an older version
 *     never counts for a newer one.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { transitionLifecycle, SYSTEM_PRINCIPALS, isLifecycleState, type IepLifecycleState } from "./lifecycle";
import { resolveAssignments } from "./readiness";
import { assertLegacyIepWritesAllowed } from "./cutover";

/* ── policy ────────────────────────────────────────────────────────────────── */

export interface ChangeClassPolicy {
  requiresAmendment: boolean;
  requiresMeeting: boolean;
  requiresConsent: boolean;
  requiresSignature: boolean;
  requiresPwn: boolean;
}

export interface ApprovalPolicyConfig {
  requiredReviewRoles: string[];
  requiredApprovalRoles: string[];
  /** Minimum count of distinct approvers across requiredApprovalRoles. */
  quorum: number;
  unanimous: boolean;
  advisoryRoles: string[];
  parentConsentRequired: boolean;
  requiredSignatureRoles: string[];
  prohibitSelfApproval: boolean;
  conflictResolverRoles: string[];
  changeClasses: { material: ChangeClassPolicy; minor: ChangeClassPolicy };
}

export interface ApprovalPolicy {
  id: string;
  name: string;
  version: number;
  config: ApprovalPolicyConfig;
}

export const DEFAULT_APPROVAL_POLICY: ApprovalPolicy = {
  id: "default",
  name: "AIVO default approval policy",
  version: 1,
  config: {
    requiredReviewRoles: ["case_manager", "teacher", "parent"],
    requiredApprovalRoles: ["case_manager", "school_admin"],
    quorum: 2,
    unanimous: false,
    advisoryRoles: ["caregiver"],
    parentConsentRequired: true,
    requiredSignatureRoles: ["parent", "case_manager", "school_admin"],
    prohibitSelfApproval: true,
    conflictResolverRoles: ["school_admin", "case_manager"],
    changeClasses: {
      material: { requiresAmendment: true, requiresMeeting: true, requiresConsent: true, requiresSignature: true, requiresPwn: true },
      minor: { requiresAmendment: true, requiresMeeting: false, requiresConsent: false, requiresSignature: false, requiresPwn: true },
    },
  },
};

function mergeConfig(raw: unknown): ApprovalPolicyConfig {
  const base = DEFAULT_APPROVAL_POLICY.config;
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Partial<ApprovalPolicyConfig> & { changeClasses?: Partial<ApprovalPolicyConfig["changeClasses"]> };
  return {
    requiredReviewRoles: Array.isArray(o.requiredReviewRoles) ? o.requiredReviewRoles : base.requiredReviewRoles,
    requiredApprovalRoles: Array.isArray(o.requiredApprovalRoles) ? o.requiredApprovalRoles : base.requiredApprovalRoles,
    quorum: typeof o.quorum === "number" && o.quorum >= 1 ? o.quorum : base.quorum,
    unanimous: typeof o.unanimous === "boolean" ? o.unanimous : base.unanimous,
    advisoryRoles: Array.isArray(o.advisoryRoles) ? o.advisoryRoles : base.advisoryRoles,
    parentConsentRequired: typeof o.parentConsentRequired === "boolean" ? o.parentConsentRequired : base.parentConsentRequired,
    requiredSignatureRoles: Array.isArray(o.requiredSignatureRoles) ? o.requiredSignatureRoles : base.requiredSignatureRoles,
    prohibitSelfApproval: typeof o.prohibitSelfApproval === "boolean" ? o.prohibitSelfApproval : base.prohibitSelfApproval,
    conflictResolverRoles: Array.isArray(o.conflictResolverRoles) ? o.conflictResolverRoles : base.conflictResolverRoles,
    changeClasses: {
      material: { ...base.changeClasses.material, ...(o.changeClasses?.material ?? {}) },
      minor: { ...base.changeClasses.minor, ...(o.changeClasses?.minor ?? {}) },
    },
  };
}

export async function loadApprovalPolicy(db: Db, tenantId: string): Promise<ApprovalPolicy> {
  const [row] = await db
    .select()
    .from(s.iepApprovalPolicies)
    .where(and(eq(s.iepApprovalPolicies.tenantId, tenantId), eq(s.iepApprovalPolicies.active, true)))
    .orderBy(desc(s.iepApprovalPolicies.policyVersion));
  if (!row) return DEFAULT_APPROVAL_POLICY;
  return { id: row.id, name: row.name, version: row.policyVersion, config: mergeConfig(row.config) };
}

/* ── team configuration from active relationships ──────────────────────────── */

/**
 * (Re)derive the IEP team from ACTIVE relationships + the approval policy.
 * Idempotent: existing members are updated in place; members whose underlying
 * relationship disappeared are marked inactive (losing all authority); manual
 * additions (`source: "manual"`) are preserved.
 */
export async function configureTeamForProfile(
  db: Db,
  tenantId: string,
  learnerId: string,
  profileId: string,
): Promise<s.IepTeamMemberRow[]> {
  const policy = await loadApprovalPolicy(db, tenantId);
  const cfg = policy.config;
  const assignments = await resolveAssignments(db, tenantId, learnerId);
  const people = await db.select().from(s.people).where(eq(s.people.tenantId, tenantId));
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const [learner] = await db
    .select()
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, tenantId), eq(s.learners.id, learnerId)));

  interface Desired {
    personId: string;
    role: string;
    advisory: boolean;
    canReview: boolean;
    canApprove: boolean;
    canConsent: boolean;
    signatureRequired: boolean;
    assignedSections: string[];
  }
  const desired = new Map<string, Desired>();
  const authorityFor = (role: string): Omit<Desired, "personId" | "role" | "assignedSections"> => {
    const advisory = cfg.advisoryRoles.includes(role);
    return {
      advisory,
      canReview: !advisory && (cfg.requiredReviewRoles.includes(role) || cfg.requiredApprovalRoles.includes(role)),
      canApprove: !advisory && cfg.requiredApprovalRoles.includes(role),
      // Consent is PARENT-ONLY: policy may demand consent, but only a parent
      // relationship can carry it — never any other role.
      canConsent: role === "parent" && cfg.parentConsentRequired,
      signatureRequired: !advisory && cfg.requiredSignatureRoles.includes(role),
    };
  };
  const add = (personId: string, role: string, sections: string[] = []) => {
    if (!personId || desired.has(personId)) return;
    desired.set(personId, { personId, role, assignedSections: sections, ...authorityFor(role) });
  };

  for (const pid of assignments.parentIds) add(pid, "parent");
  for (const pid of assignments.caregiverIds) add(pid, "caregiver");
  for (const pid of assignments.teacherIds) add(pid, "teacher", ["plaafp", "goals", "accommodations"]);
  for (const pid of assignments.therapistIds) add(pid, "therapist", ["services", "goals"]);

  // Case manager: the staff person whose name matches the learner's caseManager
  // field, else the tenant's SPED lead. School admin: the tenant's school_admin.
  // The case manager may already be on the team via a teacher link — the
  // case-manager role OUTRANKS it (approval + signature authority), so upgrade.
  const caseManagerPerson =
    people.find((p) => learner?.caseManager && p.name === learner.caseManager) ??
    people.find((p) => p.role === "sped_lead" || p.role === "case_manager");
  if (caseManagerPerson) {
    desired.delete(caseManagerPerson.id);
    add(caseManagerPerson.id, "case_manager", ["plaafp", "goals", "services", "accommodations"]);
  }
  const schoolAdmin = people.find((p) => p.role === "school_admin" || p.role === "principal" || p.role === "lea_rep");
  if (schoolAdmin) add(schoolAdmin.id, "school_admin");

  const existing = await db
    .select()
    .from(s.iepTeamMembers)
    .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profileId)));
  const existingByPerson = new Map(existing.map((m) => [m.personId, m]));

  for (const member of desired.values()) {
    const prior = existingByPerson.get(member.personId);
    const values = {
      role: member.role,
      canReview: member.canReview,
      canApprove: member.canApprove,
      canConsent: member.canConsent,
      signatureRequired: member.signatureRequired,
      advisory: member.advisory,
      assignedSections: member.assignedSections,
      active: true,
      updatedAt: new Date(),
    };
    if (prior) {
      if (prior.source === "manual") continue; // manual grants are not overwritten
      await db.update(s.iepTeamMembers).set(values).where(eq(s.iepTeamMembers.id, prior.id));
    } else {
      await db.insert(s.iepTeamMembers).values({ tenantId, profileId, learnerId, personId: member.personId, source: "policy", ...values });
      // Signature roster mirrors signature-required members.
      if (member.signatureRequired) {
        const existingSigner = await db
          .select()
          .from(s.iepSigners)
          .where(and(eq(s.iepSigners.tenantId, tenantId), eq(s.iepSigners.profileId, profileId), eq(s.iepSigners.personId, member.personId)));
        if (existingSigner.length === 0) {
          const person = peopleById.get(member.personId);
          await db.insert(s.iepSigners).values({
            tenantId,
            profileId,
            personId: member.personId,
            role: member.role,
            required: true,
          });
          void person;
        }
      }
    }
  }

  // Relationship revoked → member deactivated (authority removed, history kept).
  for (const prior of existing) {
    if (prior.source === "manual") continue;
    if (!desired.has(prior.personId) && prior.active) {
      await db
        .update(s.iepTeamMembers)
        .set({ active: false, canReview: false, canApprove: false, canConsent: false, signatureRequired: false, updatedAt: new Date() })
        .where(eq(s.iepTeamMembers.id, prior.id));
    }
  }

  // Fallback case manager: a learner with no resolvable case manager or school
  // admin would have zero approval holders and the workflow could never
  // complete. Promote the first active non-advisory staff relationship
  // (teacher, then therapist) to carry the case-manager authority — mirroring
  // how a district assigns the caseload teacher as case manager of record.
  let members = await db
    .select()
    .from(s.iepTeamMembers)
    .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profileId)));
  const hasApprover = members.some((m) => m.active && m.canApprove);
  if (!hasApprover) {
    const fallback =
      members.find((m) => m.active && m.role === "teacher") ??
      members.find((m) => m.active && m.role === "therapist");
    if (fallback) {
      const authority = authorityFor("case_manager");
      await db
        .update(s.iepTeamMembers)
        .set({ role: "case_manager", ...authority, updatedAt: new Date() })
        .where(eq(s.iepTeamMembers.id, fallback.id));
      if (authority.signatureRequired) {
        const existingSigner = await db
          .select()
          .from(s.iepSigners)
          .where(and(eq(s.iepSigners.tenantId, tenantId), eq(s.iepSigners.profileId, profileId), eq(s.iepSigners.personId, fallback.personId)));
        if (existingSigner.length === 0) {
          await db.insert(s.iepSigners).values({ tenantId, profileId, personId: fallback.personId, role: "case_manager", required: true });
        }
      }
      members = await db
        .select()
        .from(s.iepTeamMembers)
        .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profileId)));
    }
  }

  return members;
}

/* ── server-computed approval state ────────────────────────────────────────── */

export interface MemberApprovalState {
  personId: string;
  role: string;
  advisory: boolean;
  canReview: boolean;
  canApprove: boolean;
  canConsent: boolean;
  signatureRequired: boolean;
  reviewStatus: "not_started" | "reviewing" | "changes_requested" | "reviewed" | "approved" | "declined" | "abstained";
  consent: "not_required" | "pending" | "consented" | "declined";
  signed: boolean;
  active: boolean;
}

export interface ApprovalState {
  versionId: string;
  policy: { id: string; name: string; version: number };
  members: MemberApprovalState[];
  reviewersComplete: boolean;
  approversComplete: boolean;
  quorumMet: boolean;
  unanimousMet: boolean;
  consentComplete: boolean;
  signaturesComplete: boolean;
  openBlockingDiscussions: number;
  declines: number;
  /** Overall: can the profile advance to signature collection / activation? */
  approvalsSatisfied: boolean;
}

/** Latest decision per (person, authority) for the version — append-only source. */
async function latestDecisions(db: Db, tenantId: string, versionId: string): Promise<Map<string, s.IepDecisionRow>> {
  const rows = await db
    .select()
    .from(s.iepDecisions)
    .where(and(eq(s.iepDecisions.tenantId, tenantId), eq(s.iepDecisions.versionId, versionId)));
  rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const latest = new Map<string, s.IepDecisionRow>();
  for (const row of rows) latest.set(`${row.personId}:${row.authority}`, row);
  return latest;
}

export async function computeApprovalState(
  db: Db,
  tenantId: string,
  profileId: string,
  versionId: string,
): Promise<ApprovalState> {
  const policy = await loadApprovalPolicy(db, tenantId);
  const cfg = policy.config;
  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.id, versionId)));
  const members = await db
    .select()
    .from(s.iepTeamMembers)
    .where(and(eq(s.iepTeamMembers.tenantId, tenantId), eq(s.iepTeamMembers.profileId, profileId)));
  const decisions = await latestDecisions(db, tenantId, versionId);
  const signatures = await db
    .select()
    .from(s.iepSignatures)
    .where(and(eq(s.iepSignatures.tenantId, tenantId), eq(s.iepSignatures.profileId, profileId)));
  const comments = await db
    .select()
    .from(s.iepComments)
    .where(and(eq(s.iepComments.tenantId, tenantId), eq(s.iepComments.profileId, profileId)));

  const validSignaturesByPerson = new Set(
    signatures
      .filter((sig) => sig.validity === "valid" && sig.versionId === versionId && (!version || sig.versionHash === version.versionHash))
      .map((sig) => sig.signerPersonId),
  );

  const memberStates: MemberApprovalState[] = members
    .filter((m) => m.active)
    .map((m) => {
      const review = decisions.get(`${m.personId}:review`);
      const approval = decisions.get(`${m.personId}:approval`);
      const consent = decisions.get(`${m.personId}:consent`);
      let reviewStatus: MemberApprovalState["reviewStatus"] = "not_started";
      if (approval?.decision === "approved") reviewStatus = "approved";
      else if (approval?.decision === "declined") reviewStatus = "declined";
      else if (approval?.decision === "abstained") reviewStatus = "abstained";
      else if (review?.decision === "changes_requested") reviewStatus = "changes_requested";
      else if (review?.decision === "reviewed") reviewStatus = "reviewed";
      else if (review) reviewStatus = "reviewing";
      return {
        personId: m.personId,
        role: m.role,
        advisory: m.advisory,
        canReview: m.canReview,
        canApprove: m.canApprove,
        canConsent: m.canConsent,
        signatureRequired: m.signatureRequired,
        reviewStatus,
        consent: !m.canConsent
          ? ("not_required" as const)
          : consent?.decision === "consented"
            ? ("consented" as const)
            : consent?.decision === "consent_declined"
              ? ("declined" as const)
              : ("pending" as const),
        signed: validSignaturesByPerson.has(m.personId),
        active: m.active,
      };
    });

  // Role-satisfaction semantics: relationship data routinely carries several
  // members per role (both parents, co-teachers, legacy alias ids). Each
  // REQUIRED ROLE with active members must be satisfied by at least one of its
  // members; any decline or changes_requested blocks regardless of who else
  // agreed. This mirrors the quorum-style policy rather than demanding every
  // duplicate row act.
  const doneStates = ["reviewed", "approved", "abstained"];
  const roleSatisfied = (roles: string[], predicate: (m: MemberApprovalState) => boolean, pool: (m: MemberApprovalState) => boolean) =>
    roles.every((role) => {
      const members = memberStates.filter((m) => m.role === role && pool(m));
      if (members.length === 0) return true; // no active member of the role → the role cannot gate
      return members.some(predicate);
    });

  const reviewersNeeded = memberStates.filter((m) => m.canReview);
  const reviewersComplete =
    reviewersNeeded.length > 0 &&
    roleSatisfied(cfg.requiredReviewRoles, (m) => doneStates.includes(m.reviewStatus), (m) => m.canReview) &&
    !memberStates.some((m) => m.reviewStatus === "changes_requested");

  const approvers = memberStates.filter((m) => m.canApprove);
  const approvedCount = approvers.filter((m) => m.reviewStatus === "approved").length;
  const declines = memberStates.filter((m) => m.reviewStatus === "declined").length;
  // Abstentions (e.g. the version author under the self-approval ban) shrink
  // the quorum pool — they neither approve nor block.
  const eligibleApprovers = approvers.filter((m) => m.reviewStatus !== "abstained");
  const quorumMet = approvedCount >= Math.min(cfg.quorum, Math.max(eligibleApprovers.length, 1));
  const unanimousMet = approvers.length > 0 && approvers.every((m) => m.reviewStatus === "approved" || m.reviewStatus === "abstained");
  const approversComplete = (cfg.unanimous ? unanimousMet : quorumMet) && approvers.length > 0;

  // Consent: at least one consent-holding parent consented and none declined.
  const consentHolders = memberStates.filter((m) => m.canConsent);
  const consentComplete =
    !cfg.parentConsentRequired ||
    (consentHolders.length > 0 &&
      consentHolders.some((m) => m.consent === "consented") &&
      !consentHolders.some((m) => m.consent === "declined"));

  // Signatures: every required-signature ROLE with active members has at least
  // one valid, version-hash-bound signature from a member of that role.
  const signersNeeded = memberStates.filter((m) => m.signatureRequired);
  const signaturesComplete =
    signersNeeded.length > 0 &&
    roleSatisfied(cfg.requiredSignatureRoles, (m) => m.signed, (m) => m.signatureRequired);

  const openBlockingDiscussions = comments.filter((c) => c.blocking && c.status === "open").length;

  return {
    versionId,
    policy: { id: policy.id, name: policy.name, version: policy.version },
    members: memberStates,
    reviewersComplete,
    approversComplete,
    quorumMet,
    unanimousMet,
    consentComplete,
    signaturesComplete,
    openBlockingDiscussions,
    declines,
    approvalsSatisfied: reviewersComplete && approversComplete && consentComplete && declines === 0 && openBlockingDiscussions === 0,
  };
}

/* ── decision recording ────────────────────────────────────────────────────── */

export type DecisionAuthority = "review" | "approval" | "consent" | "acknowledgement";
export type DecisionValue =
  | "reviewed"
  | "changes_requested"
  | "approved"
  | "declined"
  | "abstained"
  | "consented"
  | "consent_declined"
  | "acknowledged";

const AUTHORITY_DECISIONS: Record<DecisionAuthority, DecisionValue[]> = {
  review: ["reviewed", "changes_requested"],
  approval: ["approved", "declined", "abstained"],
  consent: ["consented", "consent_declined"],
  acknowledgement: ["acknowledged"],
};

export interface RecordDecisionInput {
  versionId: string;
  authority: DecisionAuthority;
  decision: DecisionValue;
  reason?: string;
}

/**
 * Record a decision. Server-side enforcement:
 *  • actor must be an ACTIVE team member on the learner's profile;
 *  • the authority must be one the member holds (consent → canConsent, which
 *    only parents get; approval → canApprove; advisory members get
 *    acknowledgement only);
 *  • self-approval ban: an approver cannot approve a version they authored;
 *  • the decision value must be legal for the authority;
 *  • decisions bind to the exact version id.
 * After recording, the workflow advances if the computed state warrants it.
 */
// Per-authority canonical replacement: iep-svc splits review/approval
// (meeting decisions), consent, and acknowledgement (notice delivery
// receipt) into separate typed routes — see routes/meetings.ts,
// routes/consents.ts, routes/notices.ts.
const DECISION_CANONICAL_ROUTE: Record<DecisionAuthority, string> = {
  review: "POST /api/iep/meetings/:id/decisions",
  approval: "POST /api/iep/meetings/:id/decisions",
  consent: "POST /api/iep/consents/:id/decision",
  acknowledgement: "POST /api/iep/notices/:id/deliver",
};

export async function recordDecision(db: Db, actor: Actor, learnerId: string, input: RecordDecisionInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, DECISION_CANONICAL_ROUTE[input.authority]);
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.id, input.versionId)));
  if (!version || version.learnerId !== learnerId) throw new Error("version_not_found");

  const [member] = await db
    .select()
    .from(s.iepTeamMembers)
    .where(
      and(
        eq(s.iepTeamMembers.tenantId, actor.tenantId),
        eq(s.iepTeamMembers.profileId, version.profileId),
        eq(s.iepTeamMembers.personId, actor.id),
        eq(s.iepTeamMembers.active, true),
      ),
    );
  if (!member) throw new Error("not_team_member");

  const allowed = AUTHORITY_DECISIONS[input.authority] ?? [];
  if (!allowed.includes(input.decision)) throw new Error("decision_invalid_for_authority");

  switch (input.authority) {
    case "review":
      if (!member.canReview) throw new Error("no_review_authority");
      break;
    case "approval": {
      if (!member.canApprove) throw new Error("no_approval_authority");
      const policy = await loadApprovalPolicy(db, actor.tenantId);
      if (policy.config.prohibitSelfApproval && version.createdByKind === "human" && version.createdBy === actor.id && input.decision === "approved") {
        throw new Error("self_approval_prohibited");
      }
      break;
    }
    case "consent":
      // Parent-only. canConsent is only ever granted to parent relationships.
      if (!member.canConsent) throw new Error("no_consent_authority");
      break;
    case "acknowledgement":
      break; // any active member (incl. advisory) may acknowledge
  }

  const [decision] = await db
    .insert(s.iepDecisions)
    .values({
      tenantId: actor.tenantId,
      profileId: version.profileId,
      versionId: version.id,
      learnerId,
      personId: actor.id,
      personRole: member.role,
      authority: input.authority,
      decision: input.decision,
      reason: input.reason?.trim() ?? "",
    })
    .returning();

  await db.update(s.iepTeamMembers).set({ lastActivityAt: new Date(), updatedAt: new Date() }).where(eq(s.iepTeamMembers.id, member.id));
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: `iep_decision_${input.authority}`,
    resource: `iep/version/${version.id}`,
    subjectId: learnerId,
    details: { decision: input.decision, authority: input.authority },
  });
  await publish(db, {
    type:
      input.authority === "consent"
        ? EVENTS.IEP_CONSENT_RECORDED
        : input.decision === "changes_requested"
          ? EVENTS.IEP_CHANGES_REQUESTED
          : EVENTS.IEP_APPROVAL_RECORDED,
    tenantId: actor.tenantId,
    subjectId: learnerId,
    source: "iep-approvals",
    payload: {
      profileId: version.profileId,
      versionId: version.id,
      personId: actor.id,
      authority: input.authority,
      decision: input.decision,
    },
  });

  const advanced = await advanceWorkflow(db, actor.tenantId, version.profileId, {
    actorId: actor.id,
    actorRole: actor.role,
    causeDecisionId: decision.id,
  });
  return { decisionId: decision.id, advanced };
}

/* ── workflow advancement (server-computed, idempotent) ────────────────────── */

export interface AdvanceContext {
  actorId?: string;
  actorRole?: string;
  causeDecisionId?: string;
}

/**
 * Move the profile forward/backward based on the COMPUTED approval state:
 *   team_review + all reviews done            → approval_pending
 *   team_review + changes requested           → changes_requested
 *   approval_pending + approvers + consent    → signature_pending
 *   approval_pending + decline                → changes_requested
 *   signature_pending + all valid signatures  → approved
 * Idempotent: no-op when no rule fires.
 */
export async function advanceWorkflow(
  db: Db,
  tenantId: string,
  profileId: string,
  ctx: AdvanceContext = {},
): Promise<{ from: IepLifecycleState; to: IepLifecycleState } | null> {
  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profileId)));
  if (!profile || !profile.currentVersionId) return null;
  const state = (isLifecycleState(profile.lifecycleState) ? profile.lifecycleState : "draft") as IepLifecycleState;
  const approval = await computeApprovalState(db, tenantId, profileId, profile.currentVersionId);

  const actor = { actorId: ctx.actorId ?? SYSTEM_PRINCIPALS.orchestrator, actorRole: ctx.actorRole ?? "system" };
  const changesRequested = approval.members.some((m) => m.reviewStatus === "changes_requested") || approval.declines > 0;

  let to: IepLifecycleState | null = null;
  let reason = "";
  if (state === "team_review" && changesRequested) {
    to = "changes_requested";
    reason = "a reviewer requested changes";
  } else if (state === "team_review" && approval.reviewersComplete && approval.openBlockingDiscussions === 0) {
    to = "approval_pending";
    reason = "all required reviews complete";
  } else if (state === "approval_pending" && changesRequested) {
    to = "changes_requested";
    reason = "an approver declined or requested changes";
  } else if (state === "approval_pending" && approval.approversComplete && approval.consentComplete && approval.openBlockingDiscussions === 0) {
    to = "signature_pending";
    reason = "approvals + consent complete; collecting signatures";
  } else if (state === "signature_pending" && changesRequested) {
    to = "changes_requested";
    reason = "changes requested during signature collection";
  } else if (state === "signature_pending" && approval.signaturesComplete && approval.approvalsSatisfied) {
    to = "approved";
    reason = "all required version-bound signatures captured";
  } else if (state === "changes_requested" && !changesRequested && approval.openBlockingDiscussions === 0) {
    to = "team_review";
    reason = "requested changes resolved — review resumes";
  }

  if (!to) return null;
  const result = await transitionLifecycle(db, tenantId, profileId, to, {
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    reason,
    versionId: profile.currentVersionId,
    causationId: ctx.causeDecisionId,
  });
  return { from: result.from, to: result.to };
}
