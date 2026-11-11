/**
 * IEP action policy — the ONE server-side entry point that decides whether
 * an actor may perform a named action on the canonical IEP record
 * (red-team 2026-09-03, P0-01 / Phase 0).
 *
 *   assertIepAction(db, claims, action, ctx) -> IepActionDecision
 *
 * Why this exists: before this module every canonical mutation was gated by
 * `requireStaffOnLearner` — "any staff relationship" — so a rostered
 * classroom teacher, a therapist on an unrelated service, or an admin with
 * a support-read reason could create plans, author sections, and ACTIVATE
 * the legal document. Least privilege now lives here, in a versioned,
 * table-driven policy that routes call by ACTION NAME. Role strings never
 * appear in route handlers.
 *
 * Authority model (mirrors docs/iep-platform/SECURITY_AND_PRIVACY_MODEL.md and
 * design_handoff_iep_journey/IMPLEMENTATION_PLAN.md "Authority"):
 *
 *   - DISTRICT_ADMIN / sponsor admins: own-tenant AGGREGATES, config,
 *     migration, export. Child-level READ needs a supportReason (audited).
 *     No legal child mutation by role — ever.
 *   - SCHOOL_ADMIN / SPED_LEAD: DURABLE school assignment (a live
 *     `school_admin_assignments` row on the learner's school — that is what
 *     the `school_admin` / `sped_lead` relationship from the base resolver
 *     already proves). Oversight reads, first case-manager bootstrap,
 *     roster (re)assignment. No plan authoring / activation by role.
 *   - case_manager: an ACTIVE `sped_team_memberships` row with role
 *     `case_manager` on the exact plan/tenant. Authors, coordinates,
 *     activates — subject to lifecycle + readiness gates the routes apply.
 *   - team_member: any other active, non-family roster row. Contributes
 *     where a NAMED capability flag (`canApprove`) says so.
 *   - classroom teacher / therapist: ACCEPTED roster relationship. Reads the
 *     implementation projection, acknowledges OWN responsibilities, records
 *     ASSIGNED observations, escalates. Never creates / transitions /
 *     approves / signs / activates.
 *   - service_provider: a CURRENT prescription (active version, inside the
 *     effective window — `lib/authz.ts`). Records own delivery/evidence.
 *   - guardian / eligible learner (self): family-safe reads, consent /
 *     signature / participation where the law gives them the decision.
 *   - platform support: no implicit child access — audited, reason-bound,
 *     read-only.
 *
 * Denials are STABLE codes that never distinguish "no such learner" from
 * "not authorized" (`IEP_CAPABILITY_REQUIRED` covers both) — existence must
 * not leak through an authorization response. The internal `reason` stays
 * on the decision for the audit row, never on the wire.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "@aivo/db";
import {
  requireDistrictScope,
  requireDurableSchoolScope,
  resolveIepLearnerAccess,
  type AuthClaims,
  type AuthzDecision,
  type AuthzDenyReason,
  type IepRelationship,
  type ResolveIepAccessOptions,
  type TeamMembershipGrant,
} from "./authz.js";
import { emitIepAudit } from "./audit.js";

/** Bump when the matrix below changes meaning; stamped on every decision + audit row. */
export const IEP_ACTION_POLICY_VERSION = "2026.11.2" as const;

export const IEP_ACTIONS = [
  // Oversight / reads
  "aggregate.read",
  "child.support_read",
  "implementation.read",
  "agent.use",
  // Legal record — plan / version / sections
  "plan.create",
  "plan.transition",
  "version.create",
  "section.author",
  "version.activate",
  // Team
  "team.bootstrap_case_manager",
  "team.manage",
  // Process
  "meeting.coordinate",
  "eligibility.record_decision",
  "timeline.record",
  "consent.request",
  "consent.decide",
  "signature.sign",
  "notice.issue",
  "family_request.read",
  "family_request.respond",
  "recommendation.propose",
  "recommendation.decide",
  // Implementation loop
  "responsibility.assign",
  "responsibility.acknowledge",
  "observation.create",
  "observation.correct",
  "observation.exclude",
  "evidence.link",
  "blocker.raise",
  "blocker.respond",
  "service.record",
  "progress.draft",
  "progress.release",
  // Provider contributions (client contract C1): a provider's own input
  // record, and the case manager's decision on it.
  "provider_contribution.write",
  "provider_contribution.decide",
  // Admin planes
  "migration.manage",
  "compliance_pack.approve",
  "export.family",
  "export.admin",
] as const;
export type IepAction = (typeof IEP_ACTIONS)[number];

export function isIepAction(v: string): v is IepAction {
  return (IEP_ACTIONS as readonly string[]).includes(v);
}

type NamedCapability = "canApprove" | "canConsent" | "canReview";

interface LearnerActionSpec {
  scope: "learner";
  /** Relationships that satisfy the action by themselves. */
  relationships: readonly IepRelationship[];
  /** A `team_member` may ALSO perform the action when a membership carries one of these flags. */
  namedCapabilities?: readonly NamedCapability[];
  /** DISTRICT_ADMIN / PLATFORM_ADMIN with an audited supportReason may perform (reads only). */
  supportRead?: boolean;
  /** A service token / agent actor may never perform this — a human must. */
  humanActor?: boolean;
  mutation: boolean;
}
interface SchoolActionSpec {
  scope: "school";
  sensitivity: "aggregate" | "identified";
  mutation: boolean;
}
interface DistrictActionSpec {
  scope: "district";
  humanActor?: boolean;
  mutation: boolean;
}
interface DelegatedActionSpec {
  /** Decided by a purpose-built resolver the route already calls (documented, not re-derived here). */
  scope: "delegated";
  resolver: string;
  mutation: boolean;
}
type ActionSpec = LearnerActionSpec | SchoolActionSpec | DistrictActionSpec | DelegatedActionSpec;

const STAFF_READERS: readonly IepRelationship[] = [
  "teacher",
  "therapist",
  "case_manager",
  "team_member",
  "service_provider",
  "sped_lead",
  "school_admin",
];
const IMPLEMENTERS: readonly IepRelationship[] = ["teacher", "therapist", "case_manager", "team_member", "service_provider"];

/**
 * THE matrix. Read it as "who may do X on a learner they hold a verified
 * relationship with". Anything not listed is denied.
 */
export const IEP_ACTION_POLICY: Readonly<Record<IepAction, ActionSpec>> = {
  // --- Oversight / reads ---------------------------------------------------
  "aggregate.read": { scope: "school", sensitivity: "aggregate", mutation: false },
  "child.support_read": { scope: "learner", relationships: STAFF_READERS, supportRead: true, mutation: false },
  "implementation.read": { scope: "learner", relationships: STAFF_READERS, supportRead: true, mutation: false },
  "agent.use": { scope: "learner", relationships: STAFF_READERS, supportRead: true, mutation: false },

  // --- Legal record --------------------------------------------------------
  "plan.create": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },
  "plan.transition": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },
  "version.create": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },
  "section.author": { scope: "learner", relationships: ["case_manager"], mutation: true },
  "version.activate": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },

  // --- Team ----------------------------------------------------------------
  // First case manager: a DURABLE school assignment on the learner's exact
  // school (school_admin / sped_lead relationships are DB-backed). Never a
  // teacher (no self-escalation) and never a district admin by role.
  "team.bootstrap_case_manager": { scope: "learner", relationships: ["sped_lead", "school_admin"], humanActor: true, mutation: true },
  "team.manage": { scope: "learner", relationships: ["case_manager", "sped_lead", "school_admin"], humanActor: true, mutation: true },

  // --- Process -------------------------------------------------------------
  "meeting.coordinate": { scope: "learner", relationships: ["case_manager"], mutation: true },
  "eligibility.record_decision": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },
  // Referral / evaluation / IDEA timeline events may be raised by classroom
  // staff and school oversight; never by an admin's bare district role.
  "timeline.record": { scope: "learner", relationships: ["teacher", "therapist", "case_manager", "team_member", "sped_lead", "school_admin"], mutation: true },
  "consent.request": { scope: "learner", relationships: ["case_manager"], mutation: true },
  // Rights-transfer nuance lives in `requireConsentDecisionAuthority`.
  "consent.decide": { scope: "delegated", resolver: "requireConsentDecisionAuthority", mutation: true },
  // Signer-role authority (which ROLE the actor may sign as) is resolved by
  // `lib/signatures.ts` after this coarse gate admits family + named team.
  "signature.sign": { scope: "learner", relationships: ["guardian", "self", "case_manager", "team_member", "service_provider"], humanActor: true, mutation: true },
  "notice.issue": { scope: "learner", relationships: ["case_manager"], namedCapabilities: ["canApprove"], humanActor: true, mutation: true },
  // B06 — family requests: the school side reads, acknowledges and answers
  // what a family filed. Never a legal mutation (a request changes nothing on
  // the record), and never reachable by family relationships or bare roles.
  "family_request.read": { scope: "learner", relationships: ["case_manager", "sped_lead", "school_admin"], mutation: false },
  "family_request.respond": { scope: "learner", relationships: ["case_manager", "sped_lead", "school_admin"], humanActor: true, mutation: true },
  "recommendation.propose": { scope: "learner", relationships: ["case_manager", "team_member"], mutation: true },
  "recommendation.decide": { scope: "learner", relationships: ["case_manager"], namedCapabilities: ["canApprove"], humanActor: true, mutation: true },

  // --- Implementation loop -------------------------------------------------
  "responsibility.assign": { scope: "learner", relationships: ["case_manager"], mutation: true },
  // Routes additionally require `responsibility.personId === claims.sub`.
  "responsibility.acknowledge": { scope: "learner", relationships: IMPLEMENTERS, humanActor: true, mutation: true },
  // Non-case-manager implementers must ALSO hold an active responsibility
  // for the measure (enforced in routes/observations.ts once assignments
  // exist for the goal) — the relationship alone admits the actor to the
  // route, not to every measure.
  "observation.create": { scope: "learner", relationships: IMPLEMENTERS, mutation: true },
  // Routes additionally require original observer === actor, or case_manager.
  "observation.correct": { scope: "learner", relationships: IMPLEMENTERS, mutation: true },
  "observation.exclude": { scope: "learner", relationships: ["case_manager"], mutation: true },
  // Linking an unlinked observation to a goal is evidence curation on the legal record.
  "evidence.link": { scope: "learner", relationships: ["case_manager"], mutation: true },
  // "I can't implement this": the assignee themself (route checks personId === actor).
  "blocker.raise": { scope: "learner", relationships: IMPLEMENTERS, humanActor: true, mutation: true },
  "blocker.respond": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },
  // Routes additionally require prescription.providerId === actor for a provider.
  "service.record": { scope: "learner", relationships: ["service_provider", "case_manager"], mutation: true },
  "progress.draft": { scope: "learner", relationships: ["case_manager"], mutation: true },
  "progress.release": { scope: "learner", relationships: ["case_manager"], namedCapabilities: ["canApprove"], humanActor: true, mutation: true },

  // A contribution is the provider's OWN input record — never plan content.
  // Anyone who currently implements or delivers part of this learner's plan
  // may write one; routes additionally bind it to its author. Deciding what
  // becomes of it is the case manager's.
  "provider_contribution.write": { scope: "learner", relationships: IMPLEMENTERS, humanActor: true, mutation: true },
  "provider_contribution.decide": { scope: "learner", relationships: ["case_manager"], humanActor: true, mutation: true },

  // --- Admin planes --------------------------------------------------------
  "migration.manage": { scope: "district", humanActor: true, mutation: true },
  "compliance_pack.approve": { scope: "delegated", resolver: "requireComplianceAuthority", mutation: true },
  "export.family": { scope: "learner", relationships: ["guardian", "self"], mutation: false },
  "export.admin": { scope: "learner", relationships: ["case_manager", "sped_lead", "school_admin"], supportRead: true, mutation: false },
};

/** Stable wire-level denial codes. Never reveal whether the record exists. */
export type IepDenialCode =
  | "IEP_UNAUTHENTICATED"
  | "IEP_INVALID_INPUT"
  | "IEP_CAPABILITY_REQUIRED"
  | "IEP_SUPPORT_REASON_REQUIRED"
  | "IEP_HUMAN_ACTOR_REQUIRED";

export interface IepActionContext {
  /** Child-level actions: the learner the action targets. */
  learnerId?: string;
  /** Narrow team/prescription lookups to one plan (always pass it when you have it). */
  planId?: string;
  /** School-scoped actions (`aggregate.read` on a school). */
  schoolId?: string;
  /** District-scoped actions (`aggregate.read` on a district, `migration.manage`). */
  districtId?: string;
  /** `x-support-reason` for admin drilldowns. */
  supportReason?: string;
  /** Injectable for tests. */
  resolveLearnerAccess?: ResolveIepAccessOptions["resolveLearnerAccess"];
  now?: Date;
}

export interface IepActionDecision extends AuthzDecision {
  action: IepAction;
  policyVersion: typeof IEP_ACTION_POLICY_VERSION;
  /** Wire code on deny; `undefined` on allow. */
  denialCode?: IepDenialCode;
  /**
   * WHY the actor is allowed — stamped on audit rows and receipts, e.g.
   * "case_manager", "team_member:canApprove", "school_admin", "teacher",
   * "district_admin:support_reason", "service_provider".
   */
  authorityBasis?: string;
}

function denied(action: IepAction, reason: AuthzDenyReason, denialCode: IepDenialCode): IepActionDecision {
  return { allow: false, relationships: [], reason, action, policyVersion: IEP_ACTION_POLICY_VERSION, denialCode };
}

function denialCodeFor(reason: AuthzDenyReason): IepDenialCode {
  switch (reason) {
    case "unauthenticated":
      return "IEP_UNAUTHENTICATED";
    case "invalid_input":
      return "IEP_INVALID_INPUT";
    case "admin_requires_reason":
      return "IEP_SUPPORT_REASON_REQUIRED";
    default:
      // cross_tenant_denied / learner_not_found / no_active_relationship /
      // not_staff all collapse — existence never leaks.
      return "IEP_CAPABILITY_REQUIRED";
  }
}

function isHumanActor(claims: AuthClaims): boolean {
  return !!claims.sub && claims.sub !== "service";
}

/** Memberships relevant to the action's plan (or all, when no plan is in context). */
function membershipsFor(decision: AuthzDecision, planId: string | undefined): TeamMembershipGrant[] {
  const all = decision.teamMemberships ?? [];
  return planId ? all.filter((m) => m.planId === planId) : all;
}

/**
 * Decide `action` for `claims` in `ctx`. Pure function of the verified
 * claims + the relationship tables — routes never add role checks around it.
 */
export async function assertIepAction(
  db: Database,
  claims: AuthClaims,
  action: IepAction,
  ctx: IepActionContext = {},
): Promise<IepActionDecision> {
  const spec = IEP_ACTION_POLICY[action];
  if (!claims.sub) return denied(action, "unauthenticated", "IEP_UNAUTHENTICATED");

  if ("humanActor" in spec && spec.humanActor && !isHumanActor(claims)) {
    return denied(action, "not_staff", "IEP_HUMAN_ACTOR_REQUIRED");
  }

  if (spec.scope === "delegated") {
    // Programming error, not an authz outcome: the route must call the
    // named resolver directly. Fail closed and loudly.
    throw new Error(`assertIepAction(${action}) is delegated to ${spec.resolver}; call it directly.`);
  }

  if (spec.scope === "district") {
    if (!ctx.districtId) return denied(action, "invalid_input", "IEP_INVALID_INPUT");
    const d = requireDistrictScope(claims, ctx.districtId);
    if (!d.allow) return { ...d, action, policyVersion: IEP_ACTION_POLICY_VERSION, denialCode: denialCodeFor(d.reason as AuthzDenyReason) };
    return { ...d, action, policyVersion: IEP_ACTION_POLICY_VERSION, authorityBasis: d.relationship };
  }

  if (spec.scope === "school") {
    if (ctx.schoolId) {
      const d = await requireDurableSchoolScope(db, claims, ctx.schoolId, { sensitivity: spec.sensitivity, supportReason: ctx.supportReason });
      if (!d.allow) return { ...d, action, policyVersion: IEP_ACTION_POLICY_VERSION, denialCode: denialCodeFor(d.reason as AuthzDenyReason) };
      return {
        ...d,
        action,
        policyVersion: IEP_ACTION_POLICY_VERSION,
        authorityBasis: d.reason === "granted_support_access" ? `${d.relationship}:support_reason` : d.relationship,
      };
    }
    if (ctx.districtId) {
      const d = requireDistrictScope(claims, ctx.districtId);
      if (!d.allow) return { ...d, action, policyVersion: IEP_ACTION_POLICY_VERSION, denialCode: denialCodeFor(d.reason as AuthzDenyReason) };
      return { ...d, action, policyVersion: IEP_ACTION_POLICY_VERSION, authorityBasis: d.relationship };
    }
    return denied(action, "invalid_input", "IEP_INVALID_INPUT");
  }

  // ---- learner scope ----
  if (!ctx.learnerId) return denied(action, "invalid_input", "IEP_INVALID_INPUT");
  const decision = await resolveIepLearnerAccess(db, claims, ctx.learnerId, {
    supportReason: ctx.supportReason,
    planId: ctx.planId,
    resolveLearnerAccess: ctx.resolveLearnerAccess,
    now: ctx.now,
  });
  if (!decision.allow) {
    // An admin who could read with a reason is told so ONLY for read
    // actions; for mutations the answer is capability_required regardless
    // — a reason never unlocks a legal write.
    const reason = decision.reason as AuthzDenyReason;
    const code = spec.supportRead ? denialCodeFor(reason) : reason === "unauthenticated" ? "IEP_UNAUTHENTICATED" : reason === "invalid_input" ? "IEP_INVALID_INPUT" : "IEP_CAPABILITY_REQUIRED";
    return { ...decision, action, policyVersion: IEP_ACTION_POLICY_VERSION, denialCode: code };
  }

  const held = new Set(decision.relationships);

  // 1. A relationship that satisfies the action outright.
  const direct = spec.relationships.find((r) => held.has(r));
  if (direct) {
    // school_admin / sped_lead / district_admin reached via a support reason
    // are READ grants; a mutation spec that lists them means the DURABLE
    // assignment relationship, which the base resolver only emits for a
    // live school_admin_assignments row — so `granted_support_access` with
    // a mutation is impossible to reach here except for district_admin,
    // which no mutation spec lists.
    if (spec.mutation && decision.reason === "granted_support_access" && (direct === "district_admin" || direct === "platform_support")) {
      return { ...decision, allow: false, relationships: [], action, policyVersion: IEP_ACTION_POLICY_VERSION, reason: "no_active_relationship", denialCode: "IEP_CAPABILITY_REQUIRED" };
    }
    return {
      ...decision,
      action,
      policyVersion: IEP_ACTION_POLICY_VERSION,
      relationship: direct,
      relationships: decision.relationships.filter((r) => spec.relationships.includes(r)),
      authorityBasis: direct,
    };
  }

  // 2. A NAMED capability on an active, non-advisory team membership.
  if (spec.namedCapabilities && held.has("team_member")) {
    const grant = membershipsFor(decision, ctx.planId).find((m) => !m.advisory && spec.namedCapabilities!.some((c) => m[c]));
    if (grant) {
      const flag = spec.namedCapabilities.find((c) => grant[c])!;
      return {
        ...decision,
        action,
        policyVersion: IEP_ACTION_POLICY_VERSION,
        relationship: "team_member",
        relationships: ["team_member"],
        authorityBasis: `team_member:${flag}`,
      };
    }
  }

  // 3. Admin support read (reads only; audited by the caller).
  if (spec.supportRead && !spec.mutation && decision.reason === "granted_support_access") {
    const admin = decision.relationships.find((r) => r === "district_admin" || r === "platform_support");
    if (admin) {
      return {
        ...decision,
        action,
        policyVersion: IEP_ACTION_POLICY_VERSION,
        relationship: admin,
        relationships: [admin],
        authorityBasis: `${admin}:support_reason`,
      };
    }
  }

  return { ...decision, allow: false, relationships: [], relationship: undefined, action, policyVersion: IEP_ACTION_POLICY_VERSION, reason: "no_active_relationship", denialCode: "IEP_CAPABILITY_REQUIRED" };
}

/** The ONE denial body every route sends — identical whether or not the record exists. */
export const IEP_DENIED_MESSAGE =
  "You don't have access to this. This action needs a capability your account doesn't hold. If you believe you should have it, ask your school administrator.";

/**
 * Route helper: decide, and on deny send the generic 403 + audit
 * `IEP_ACCESS_DENIED` (internal reason, action, policy version — never
 * echoed to the client). Returns `null` after replying so handlers can
 * `if (!access) return;`.
 */
export async function authorizeIepAction(
  req: FastifyRequest,
  reply: FastifyReply,
  db: Database,
  action: IepAction,
  ctx: IepActionContext,
): Promise<IepActionDecision | null> {
  const claims = req.auth!;
  const decision = await assertIepAction(db, claims, action, ctx);
  if (decision.allow) return decision;
  await emitIepAudit({
    db,
    request: req,
    eventType: "IEP_ACCESS_DENIED",
    tenantId: claims.tenantId ?? null,
    learnerId: ctx.learnerId ?? null,
    details: {
      action,
      policyVersion: IEP_ACTION_POLICY_VERSION,
      reason: decision.reason,
      denialCode: decision.denialCode,
      planId: ctx.planId ?? null,
      schoolId: ctx.schoolId ?? null,
      districtId: ctx.districtId ?? null,
    },
  });
  await reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: decision.denialCode ?? "IEP_CAPABILITY_REQUIRED" });
  return null;
}

/** Fields every audit row for an allowed action carries (P0-01 "stamp every decision"). */
export function actionAuditStamp(decision: IepActionDecision, ctx: IepActionContext): Record<string, unknown> {
  return {
    action: decision.action,
    policyVersion: decision.policyVersion,
    authorityBasis: decision.authorityBasis ?? null,
    planId: ctx.planId ?? null,
    schoolId: ctx.schoolId ?? decision.learner?.schoolId ?? null,
    supportReason: decision.reason === "granted_support_access" ? (ctx.supportReason ?? null) : undefined,
  };
}
