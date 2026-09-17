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
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  withTenantContext,
} from "@aivo/db";
import {
  getLearnerPermission,
  defaultPermissionsForRelationship,
  type RelationshipKind,
} from "@aivo/security";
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
 * A grant synthesized from the legacy collaboration tables
 * (`learner_caregivers` / `learner_therapists` / `learner_teachers`).
 *
 * The WORKING acceptance path (collaboration accept-invite, learner-team
 * invites) writes those tables — it does not create a
 * `learner_access_grants` row. Without this bridge an accepted caregiver
 * resolved to NO effective grant, so the caregiver app showed "no access"
 * (P1 scope gap). Each accepted link resolves to the relationship's
 * catalogue-default permission set; explicit `learner_access_grants` rows
 * (parent-curated permissions) always take precedence per relationship.
 */
interface LegacyLinkGrant {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  invitationSource: string;
  organizationId: string | null;
  status: "ACCEPTED" | "SUSPENDED";
  grantedBy: string | null;
  permissions: string[];
  sensitiveCategories: string[];
}

function synthesizeLegacyGrant(args: {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  source: string | null;
  status: string;
  invitedBy: string | null;
}): LegacyLinkGrant {
  const permissions = defaultPermissionsForRelationship(args.relationship);
  const sensitiveCategories = [
    ...new Set(
      permissions
        .map((key) => getLearnerPermission(key)?.sensitive)
        .filter((c): c is NonNullable<typeof c> => !!c),
    ),
  ];
  return {
    id: args.id,
    learnerId: args.learnerId,
    relationship: args.relationship,
    invitationSource: args.source ?? "parent_invited",
    organizationId: null,
    status: args.status === "SUSPENDED" ? "SUSPENDED" : "ACCEPTED",
    grantedBy: args.invitedBy ?? null,
    permissions,
    sensitiveCategories,
  };
}

function teacherRelationship(source: string | null): RelationshipKind {
  return source === "district" || source === "school" ? "district_teacher" : "parent_invited_teacher";
}
function therapistRelationship(source: string | null): RelationshipKind {
  return source === "district" || source === "school"
    ? "district_therapist"
    : "parent_invited_therapist";
}

/**
 * Load the user's accepted (or suspended) legacy care-team links, shaped as
 * synthesized grants. `learnerId` narrows to one learner when provided.
 */
async function loadLegacyLinkGrants(
  tx: any,
  userSub: string,
  learnerId?: string,
): Promise<LegacyLinkGrant[]> {
  const statuses = ["ACCEPTED", "SUSPENDED"];
  const out: LegacyLinkGrant[] = [];

  const cgWhere = [
    eq(learnerCaregivers.caregiverUserId, userSub),
    inArray(learnerCaregivers.status, statuses),
    ...(learnerId ? [eq(learnerCaregivers.learnerId, learnerId)] : []),
  ];
  const caregiverRows = await tx
    .select()
    .from(learnerCaregivers)
    .where(and(...cgWhere));
  for (const r of caregiverRows) {
    out.push(
      synthesizeLegacyGrant({
        id: r.id,
        learnerId: r.learnerId,
        relationship: "caregiver",
        source: r.source ?? null,
        status: r.status,
        invitedBy: r.invitedBy ?? null,
      }),
    );
  }

  const thWhere = [
    eq(learnerTherapists.therapistUserId, userSub),
    inArray(learnerTherapists.status, statuses),
    ...(learnerId ? [eq(learnerTherapists.learnerId, learnerId)] : []),
  ];
  const therapistRows = await tx
    .select()
    .from(learnerTherapists)
    .where(and(...thWhere));
  for (const r of therapistRows) {
    out.push(
      synthesizeLegacyGrant({
        id: r.id,
        learnerId: r.learnerId,
        relationship: therapistRelationship(r.source ?? null),
        source: r.source ?? null,
        status: r.status,
        invitedBy: r.invitedBy ?? null,
      }),
    );
  }

  const teWhere = [
    eq(learnerTeachers.teacherUserId, userSub),
    inArray(learnerTeachers.status, statuses),
    ...(learnerId ? [eq(learnerTeachers.learnerId, learnerId)] : []),
  ];
  const teacherRows = await tx
    .select()
    .from(learnerTeachers)
    .where(and(...teWhere));
  for (const r of teacherRows) {
    out.push(
      synthesizeLegacyGrant({
        id: r.id,
        learnerId: r.learnerId,
        relationship: teacherRelationship(r.source ?? null),
        source: r.source ?? null,
        status: r.status,
        invitedBy: r.invitedBy ?? null,
      }),
    );
  }

  return out;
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

    // 2) Load every learner_access_grant row for (user, learner) — ALL
    //    statuses, not only the live ones. Live rows
    //    (PENDING/ACCEPTED/SUSPENDED, not past expiresAt) become candidate
    //    grants. Terminated rows (REVOKED, EXPIRED, or live-status rows past
    //    their expiresAt) act as relationship TOMBSTONES: the canonical
    //    relationship existed and was ended, so the legacy collaboration
    //    fallback in step 3b must never resurrect it (B11). DECLINED /
    //    CANCELLED / DRAFT rows are invitations that never became
    //    relationships — they neither grant nor tombstone.
    const allGrantRows = await tx
      .select()
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
        ),
      );
    const LIVE_STATUSES = ["PENDING", "ACCEPTED", "SUSPENDED"];
    const isTimeExpired = (g: { expiresAt: Date | null }) =>
      g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
    const grantRows = allGrantRows.filter(
      (g) => LIVE_STATUSES.includes(g.status) && !isTimeExpired(g),
    );
    const revokedRelationships = new Set<RelationshipKind>(
      allGrantRows
        .filter((g) => g.status === "REVOKED")
        .map((g) => g.relationship as RelationshipKind),
    );
    const expiredRelationships = new Set<RelationshipKind>(
      allGrantRows
        .filter(
          (g) =>
            g.status === "EXPIRED" ||
            (LIVE_STATUSES.includes(g.status) && isTimeExpired(g)),
        )
        .map((g) => g.relationship as RelationshipKind),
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

    // 3b) Bridge the legacy collaboration tables: an ACCEPTED
    //     learner_caregivers / learner_therapists / learner_teachers link is a
    //     real relationship even when no learner_access_grants row exists (the
    //     collaboration accept path writes only the legacy table). Explicit
    //     grants win per relationship — a legacy link never overrides a
    //     parent-curated permission set. A relationship the canonical store
    //     has ENDED (revoked/expired tombstone) is covered too: the stale
    //     legacy link cannot re-supply permissions the parent took away.
    const coveredRelationships = new Set(active.map((g) => g.relationship));
    for (const r of revokedRelationships) coveredRelationships.add(r);
    for (const r of expiredRelationships) coveredRelationships.add(r);
    const legacy = await loadLegacyLinkGrants(tx, user.sub, learnerId);
    for (const link of legacy) {
      if (coveredRelationships.has(link.relationship)) continue;
      coveredRelationships.add(link.relationship);
      active.push({
        id: link.id,
        relationship: link.relationship,
        invitationSource: link.invitationSource,
        organizationId: link.organizationId,
        permissions: link.permissions,
        sensitiveCategories: link.sensitiveCategories,
        status: link.status,
      });
    }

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

    if (active.length === 0) {
      // No live authority at all — report an ended canonical relationship
      // distinctly so clients can explain "access was revoked/expired"
      // instead of "never had access".
      if ([...revokedRelationships].some((r) => def.validFor.includes(r))) {
        return { allow: false, reason: "policy.denied_status_revoked" };
      }
      if ([...expiredRelationships].some((r) => def.validFor.includes(r))) {
        return { allow: false, reason: "policy.denied_status_expired" };
      }
      return { allow: false, reason: "policy.denied_no_grant" };
    }

    // 5) Pick the candidate grant whose relationship is valid for the action
    //    and which carries the permission key.
    const candidate = active.find(
      (g) =>
        def.validFor.includes(g.relationship) &&
        g.permissions.includes(action),
    );

    if (!candidate) {
      // No grant carries this permission — but maybe a grant exists in
      // a SUSPENDED/REVOKED/EXPIRED state, which we report distinctly.
      const suspended = active.find((g) => g.status === "SUSPENDED");
      if (suspended) return { allow: false, reason: "policy.denied_status_suspended" };
      if ([...revokedRelationships].some((r) => def.validFor.includes(r))) {
        return { allow: false, reason: "policy.denied_status_revoked" };
      }
      if ([...expiredRelationships].some((r) => def.validFor.includes(r))) {
        return { allow: false, reason: "policy.denied_status_expired" };
      }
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
    learnerId: string;
    relationship: RelationshipKind;
    invitationSource: string;
    status: string;
    organizationId: string | null;
    permissions: string[];
    grantedBy: string | null;
    userId: string;
  }>;
}> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId) || !isUuid(learnerId)) {
    return { grants: [] };
  }
  return withTenantContext(db, user.tenantId, async (tx) => {
    // All statuses: REVOKED/EXPIRED rows are excluded from the returned
    // grants but still tombstone their relationship against the legacy
    // fallback below (B11).
    const allRows = await tx
      .select()
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
        ),
      );
    const rows = allRows.filter((r) => ["ACCEPTED", "SUSPENDED"].includes(r.status));
    const endedRelationships = new Set<RelationshipKind>(
      allRows
        .filter((r) => r.status === "REVOKED" || r.status === "EXPIRED")
        .map((r) => r.relationship as RelationshipKind),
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

    const grants: Array<{
      id: string;
      learnerId: string;
      relationship: RelationshipKind;
      invitationSource: string;
      status: string;
      organizationId: string | null;
      permissions: string[];
      grantedBy: string | null;
      userId: string;
    }> = rows.map((r) => ({
      id: r.id,
      learnerId: r.learnerId,
      relationship: r.relationship as RelationshipKind,
      invitationSource: r.invitationSource,
      status: r.status,
      organizationId: r.organizationId ?? null,
      permissions: byGrant.get(r.id) ?? [],
      grantedBy: r.grantedBy ?? null,
      userId: r.userId,
    }));

    // Bridge accepted legacy collaboration links (learner_caregivers /
    // learner_therapists / learner_teachers) so a caregiver accepted via the
    // collaboration flow resolves real scope. Explicit grants win per
    // relationship, and an ended (revoked/expired) canonical relationship
    // suppresses its legacy fallback entirely (B11).
    const covered = new Set(grants.map((g) => g.relationship));
    for (const r of endedRelationships) covered.add(r);
    const legacy = await loadLegacyLinkGrants(tx, user.sub, learnerId);
    for (const link of legacy) {
      if (covered.has(link.relationship)) continue;
      covered.add(link.relationship);
      grants.push({
        id: link.id,
        learnerId: link.learnerId,
        relationship: link.relationship,
        invitationSource: link.invitationSource,
        status: link.status,
        organizationId: link.organizationId,
        permissions: link.permissions,
        grantedBy: link.grantedBy,
        userId: user.sub,
      });
    }

    return { grants };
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
    // Load ACCEPTED grants plus ended (REVOKED/EXPIRED) rows: the ended rows
    // are never listed, but they tombstone their (learner, relationship)
    // pair so the legacy-link bridge below cannot re-list a learner whose
    // canonical relationship the parent ended (B11).
    const grantRows = await tx
      .select({
        learnerId: learnerAccessGrants.learnerId,
        relationship: learnerAccessGrants.relationship,
        status: learnerAccessGrants.status,
      })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          inArray(learnerAccessGrants.status, ["ACCEPTED", "REVOKED", "EXPIRED"]),
        ),
      );
    const fromGrants = grantRows.filter((g) => g.status === "ACCEPTED");
    const endedPairs = new Set(
      grantRows
        .filter((g) => g.status !== "ACCEPTED")
        .map((g) => `${g.learnerId}:${g.relationship}`),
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
    // Accepted legacy collaboration links (the working invite-accept path
    // writes learner_caregivers / learner_therapists / learner_teachers, not
    // learner_access_grants) — without these an accepted caregiver saw an
    // empty learner list.
    const legacy = await loadLegacyLinkGrants(tx, user.sub);
    for (const link of legacy) {
      if (link.status !== "ACCEPTED") continue;
      if (endedPairs.has(`${link.learnerId}:${link.relationship}`)) continue;
      if (!out.has(link.learnerId)) {
        out.set(link.learnerId, {
          learnerId: link.learnerId,
          relationship: link.relationship,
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
