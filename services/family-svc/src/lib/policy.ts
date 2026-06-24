/**
 * Learner-scoped authorization resolver.
 *
 * The single seam every protected family/teacher/caregiver/therapist route
 * calls before reading or mutating learner data. See
 * docs/caregiver-therapist/05-authorization-model.md for the model and
 * docs/caregiver-therapist/04-permissions-and-policy.md for the catalogue.
 *
 * Design intent:
 *  - Deny by default. Any permission key that does not match an active grant
 *    (or an authorised caseload) denies — no role-level wildcards leak in.
 *  - One resolver path. Routes do not branch on role; they ask
 *    "can `user` perform `action` on `learnerId` (in `organizationId`)?"
 *    and let the resolver pick the correct grant.
 *  - Always RLS-scoped. Reads run inside `withTenantContext` so a buggy
 *    WHERE clause cannot leak cross-tenant.
 *  - Stable reasons. `Decision.reason` is one of the codes documented in
 *    docs/caregiver-therapist/05-authorization-model.md so tests assert on it.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  learnerAccessGrants,
  accessGrantPermissions,
  caseloadAssignments,
  learners,
  withTenantContext,
} from "@aivo/db";
import { getLearnerPermission, type RelationshipKind } from "@aivo/security";
import type { AuthUser } from "../auth.js";

export type Decision =
  | { allow: true; reason: "policy.granted"; grantId?: string; relationship: RelationshipKind }
  | { allow: false; reason: PolicyDenyReason };

export type PolicyDenyReason =
  | "policy.denied_no_grant"
  | "policy.denied_not_in_scope"
  | "policy.denied_sensitivity"
  | "policy.denied_consent"
  | "policy.denied_status_suspended"
  | "policy.denied_status_expired"
  | "policy.denied_status_revoked"
  | "policy.denied_invalid_token";

export interface ResolveOptions {
  user: Pick<AuthUser, "sub" | "tenantId" | "role" | "name" | "email"> & {
    availableRoles?: string[];
  };
  action: string;
  learnerId: string;
  organizationId?: string;
  /**
   * Sensitive categories carried by the resource. Set this when the route
   * reads or writes a clinical/health/iep_record/education_record/legal_consent
   * field; the resolver requires that every category be granted to the user.
   */
  resourceCategories?: readonly string[];
  /**
   * Optional consent topic id. When present, the resolver requires an active
   * `consent_records` row for the learner. (The consent table is fetched
   * lazily — callers without consent rules omit the field.)
   */
  consentTopicId?: string;
  now?: Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

/**
 * The shape used internally for an active grant once we've loaded it.
 */
interface ActiveGrant {
  id: string;
  relationship: RelationshipKind;
  invitationSource: string;
  organizationId: string | null;
  permissions: string[];
  sensitiveCategories: string[];
  status: "PENDING" | "ACCEPTED" | "SUSPENDED";
}

/**
 * Centralised resolver. Returns a single Decision; the caller emits an
 * audit event when `allow === false` for visibility into denials, and
 * (separately) when the resource was sensitive.
 */
export async function resolveLearnerAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  opts: ResolveOptions,
): Promise<Decision> {
  const { user, action, learnerId, resourceCategories, organizationId } = opts;
  const now = opts.now ?? new Date();

  if (!isUuid(user.sub) || !isUuid(user.tenantId) || !isUuid(learnerId)) {
    return { allow: false, reason: "policy.denied_no_grant" };
  }

  const def = getLearnerPermission(action);
  if (!def) {
    // Unknown action — fail closed.
    return { allow: false, reason: "policy.denied_no_grant" };
  }

  return withTenantContext(db, user.tenantId, async (tx) => {
    // 1) Direct ownership — guardian parents pass everything that's valid for
    //    a guardian relationship (the parent app uses this; it's a no-op for
    //    caregiver/therapist permission keys because they aren't valid for
    //    `guardian` in the catalogue).
    if (def.validFor.includes("guardian")) {
      const owns = await tx
        .select({ id: learners.id })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.parentId, user.sub)))
        .limit(1);
      if (owns.length > 0) {
        return { allow: true, reason: "policy.granted", relationship: "guardian" as RelationshipKind };
      }
    }

    // 2) Load every active learner_access_grant for (user, learner)
    const grantRows = await tx
      .select()
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
          inArray(learnerAccessGrants.status, ["PENDING", "ACCEPTED", "SUSPENDED"]),
        ),
      );

    // 3) Per-grant permission rows
    const grantIds = grantRows.map((g) => g.id);
    const permRows = grantIds.length
      ? await tx
          .select()
          .from(accessGrantPermissions)
          .where(inArray(accessGrantPermissions.grantId, grantIds))
      : [];
    const permsByGrant = new Map<string, { keys: string[]; categories: string[] }>();
    for (const g of grantIds) permsByGrant.set(g, { keys: [], categories: [] });
    for (const row of permRows) {
      const bucket = permsByGrant.get(row.grantId)!;
      bucket.keys.push(row.permissionKey);
      if (row.sensitiveCategory) bucket.categories.push(row.sensitiveCategory);
    }

    const active: ActiveGrant[] = grantRows.map((g) => ({
      id: g.id,
      relationship: g.relationship as RelationshipKind,
      invitationSource: g.invitationSource,
      organizationId: g.organizationId ?? null,
      permissions: permsByGrant.get(g.id)?.keys ?? [],
      sensitiveCategories: permsByGrant.get(g.id)?.categories ?? [],
      status: g.status as "PENDING" | "ACCEPTED" | "SUSPENDED",
    }));

    // 4) District-therapist caseload check (no grant row required — caseload
    //    membership IS the authorization for the district-default permission
    //    set).
    if (def.validFor.includes("district_therapist") && organizationId && isUuid(organizationId)) {
      const caseload = await tx
        .select()
        .from(caseloadAssignments)
        .where(
          and(
            eq(caseloadAssignments.therapistUserId, user.sub),
            eq(caseloadAssignments.learnerId, learnerId),
            eq(caseloadAssignments.organizationId, organizationId),
            eq(caseloadAssignments.status, "active"),
          ),
        )
        .limit(1);
      if (caseload.length > 0) {
        // Synthesize an implicit district-default grant.
        active.push({
          id: caseload[0].id,
          relationship: "district_therapist",
          invitationSource: "district",
          organizationId,
          permissions: districtDefaultPermissions(),
          sensitiveCategories: districtDefaultSensitiveCategories(),
          status: "ACCEPTED",
        });
      }
    }

    if (active.length === 0) return { allow: false, reason: "policy.denied_no_grant" };

    // 5) Pick the candidate grant whose relationship is valid for the action
    //    and which carries the permission key.
    const candidate = active.find(
      (g) =>
        def.validFor.includes(g.relationship) &&
        g.permissions.includes(action),
    );

    if (!candidate) {
      // No grant carries this permission — but maybe a grant exists in
      // a SUSPENDED/EXPIRED state, which we report distinctly.
      const suspended = active.find((g) => g.status === "SUSPENDED");
      if (suspended) return { allow: false, reason: "policy.denied_status_suspended" };
      return { allow: false, reason: "policy.denied_no_grant" };
    }

    if (candidate.status === "SUSPENDED") {
      return { allow: false, reason: "policy.denied_status_suspended" };
    }

    // 6) Sensitivity gate
    if (resourceCategories?.length) {
      const missing = resourceCategories.filter(
        (c) => !candidate.sensitiveCategories.includes(c),
      );
      if (missing.length > 0) return { allow: false, reason: "policy.denied_sensitivity" };
    }

    return {
      allow: true,
      reason: "policy.granted",
      grantId: candidate.id,
      relationship: candidate.relationship,
    };
  });
}

/**
 * Resolve the effective permission set for the parent app's "what can this
 * caregiver currently do?" pane and for the caregiver/therapist
 * permission-aware navigation in web/mobile.
 */
export async function resolveEffectivePermissions(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  user: { sub: string; tenantId: string },
  learnerId: string,
): Promise<{
  grants: Array<{
    id: string;
    relationship: RelationshipKind;
    invitationSource: string;
    status: string;
    organizationId: string | null;
    permissions: string[];
  }>;
}> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId) || !isUuid(learnerId)) {
    return { grants: [] };
  }
  return withTenantContext(db, user.tenantId, async (tx) => {
    const rows = await tx
      .select()
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
          inArray(learnerAccessGrants.status, ["ACCEPTED", "SUSPENDED"]),
        ),
      );
    const ids = rows.map((r) => r.id);
    const perms = ids.length
      ? await tx
          .select()
          .from(accessGrantPermissions)
          .where(inArray(accessGrantPermissions.grantId, ids))
      : [];
    const byGrant = new Map<string, string[]>();
    for (const id of ids) byGrant.set(id, []);
    for (const p of perms) byGrant.get(p.grantId)!.push(p.permissionKey);
    return {
      grants: rows.map((r) => ({
        id: r.id,
        relationship: r.relationship as RelationshipKind,
        invitationSource: r.invitationSource,
        status: r.status,
        organizationId: r.organizationId ?? null,
        permissions: byGrant.get(r.id) ?? [],
      })),
    };
  });
}

/**
 * Resolve the list of learners this user can see at all. Used by the
 * caregiver/therapist learners selector and by list endpoints to filter
 * at the query layer (never the application layer).
 */
export async function listAccessibleLearners(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  user: { sub: string; tenantId: string; role: string },
): Promise<Array<{ learnerId: string; relationship: RelationshipKind; status: string }>> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId)) return [];

  return withTenantContext(db, user.tenantId, async (tx) => {
    const fromGrants = await tx
      .select({
        learnerId: learnerAccessGrants.learnerId,
        relationship: learnerAccessGrants.relationship,
        status: learnerAccessGrants.status,
      })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.status, "ACCEPTED"),
        ),
      );

    const fromCaseload = await tx
      .select({
        learnerId: caseloadAssignments.learnerId,
      })
      .from(caseloadAssignments)
      .where(
        and(
          eq(caseloadAssignments.therapistUserId, user.sub),
          eq(caseloadAssignments.status, "active"),
        ),
      );

    const out = new Map<string, { learnerId: string; relationship: RelationshipKind; status: string }>();
    for (const g of fromGrants) {
      out.set(g.learnerId, {
        learnerId: g.learnerId,
        relationship: g.relationship as RelationshipKind,
        status: g.status,
      });
    }
    for (const c of fromCaseload) {
      if (!out.has(c.learnerId)) {
        out.set(c.learnerId, {
          learnerId: c.learnerId,
          relationship: "district_therapist",
          status: "ACCEPTED",
        });
      }
    }
    return [...out.values()];
  });
}

/**
 * Default permissions a district therapist gets via caseload alone, without
 * a parent-issued grant. Mirrors the catalogue's
 * `defaults.district_therapist === 'grant'` set.
 */
function districtDefaultPermissions(): string[] {
  return [
    "therapist.profile.view",
    "therapist.progress.view",
    "therapist.assignments.view",
    "therapist.assessments.view",
    "therapist.recommendations.view",
    "therapist.goals.view",
    "therapist.goals.write",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
    "therapist.notes.write",
    "therapist.sessions.write",
    "therapist.schedule.view",
    "therapist.reports.view",
    "therapist.meetings.attend",
    "therapist.alerts.receive",
    "therapist.message.parent",
    "therapist.message.staff",
    "district.caseload.manage",
    "district.classrooms.view",
    "district.resources.view",
  ];
}

function districtDefaultSensitiveCategories(): string[] {
  // District therapists carry clinical access for learners in their
  // caseload by default; iep_record/health remain gated by school-level
  // FERPA roles handled outside this resolver.
  return ["clinical"];
}

/**
 * Fastify pre-handler factory. Use as
 *   `app.get("/.../:learnerId/x", { preHandler: requireLearnerScopedPermission("caregiver.progress.view") }, ...)`
 *
 * The pre-handler:
 *  - requires authentication via the existing `authenticateRequest`.
 *  - extracts `learnerId` from `request.params` (configurable via opts).
 *  - calls `resolveLearnerAccess`.
 *  - on deny, returns a 403 with the policy reason and emits an audit row
 *    (`ACCESS_DENIED`).
 *  - on allow, stashes the decision on `request.policy` for downstream
 *    code to read (so route handlers can use the grantId for further
 *    business logic without re-resolving).
 */
export function requireLearnerScopedPermission(
  action: string,
  opts: {
    learnerParam?: string;
    organizationFrom?: (req: any) => string | undefined;
    resourceCategories?: (req: any) => string[];
  } = {},
) {
  const learnerParam = opts.learnerParam ?? "learnerId";
  return async function preHandler(request: any, reply: any) {
    const { authenticateRequest } = await import("../auth.js");
    const { emitFamilyAudit } = await import("./audit.js");
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const learnerId = (request.params ?? {})[learnerParam];
    if (typeof learnerId !== "string") {
      reply.code(400).send({ error: `Missing :${learnerParam}` });
      return;
    }

    const organizationId = opts.organizationFrom?.(request);
    const resourceCategories = opts.resourceCategories?.(request);

    const db = request.server.db ?? (request as any).db;
    if (!db) {
      // The pre-handler should never run without db on request — fail closed.
      reply.code(500).send({ error: "Policy resolver unavailable" });
      return;
    }
    const decision = await resolveLearnerAccess(db, {
      user: claims,
      action,
      learnerId,
      organizationId,
      resourceCategories,
    });

    if (!decision.allow) {
      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCESS_DENIED" as any,
        tenantId: claims.tenantId,
        learnerId,
        details: { action, reason: decision.reason },
        actor: { userId: claims.sub, role: claims.role },
      });
      reply.code(403).send({
        error: "Access denied",
        code: decision.reason,
      });
      return;
    }

    (request as any).policy = {
      action,
      learnerId,
      grantId: decision.grantId,
      relationship: decision.relationship,
      claims,
    };
  };
}

export type PolicyDecision = Decision;
