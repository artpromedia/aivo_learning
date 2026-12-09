/**
 * Learner-scoped authorization resolver — the canonical learner ACTION policy
 * (grants, expiry, tombstones, permission keys, sensitive categories).
 *
 * The single seam every protected family/teacher/caregiver/therapist route
 * calls before reading or mutating learner data. See
 * docs/caregiver-therapist/05-authorization-model.md for the model and
 * docs/caregiver-therapist/04-permissions-and-policy.md for the catalogue.
 *
 * Moved verbatim from family-svc `src/lib/policy.ts` so every service decides
 * on the same engine instead of re-implementing it (comms-svc's
 * `lib/messaging-authority.ts` is the duplicate this move exists to stop).
 * Renamed on the way in, because @aivo/db already exports the lower-level,
 * relationship-only `resolveLearnerAccess` / `LearnerAccessDecision`
 * (./learner-access.ts — ACCEPTED-only, no tombstones or permission keys):
 *   family-svc `resolveLearnerAccess` → `resolveLearnerActionAccess`,
 *   `Decision` → `LearnerActionDecision`, `ResolveOptions` →
 *   `ResolveLearnerActionOptions`, `AuthUser` → `PolicyPrincipal`.
 * family-svc `lib/policy.ts` re-exports these under the old names and keeps
 * its Fastify pre-handler (`requireLearnerScopedPermission`). Additive only:
 * the bulk grant listing's body is now `loadGrantEntries`, shared with the
 * new single-learner `loadLearnerGrantEntries`, so the two cannot drift.
 *
 * Design intent:
 *  - Deny by default. Any permission key that does not match an active grant
 *    (or an authorised caseload) denies — no role-level wildcards leak in.
 *  - One resolver path. Routes do not branch on role; they ask
 *    "can `user` perform `action` on `learnerId` (in `organizationId`)?"
 *    and let the resolver pick the correct grant.
 *  - Always RLS-scoped. Reads run inside `withTenantContext` so a buggy
 *    WHERE clause cannot leak cross-tenant.
 *  - Stable reasons. `LearnerActionDecision.reason` is one of the codes
 *    documented in docs/caregiver-therapist/05-authorization-model.md so
 *    tests assert on it.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  getLearnerPermission,
  defaultPermissionsForRelationship,
  type RelationshipKind,
} from "@aivo/security";
import type { Database } from "../index.js";
import {
  learnerAccessGrants,
  accessGrantPermissions,
  caseloadAssignments,
  learners,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
} from "../schema/index.js";
import { withTenantContext, withoutTenantContext, type TenantTransaction } from "../tenant-context.js";
import { isUuid, type PolicyPrincipal } from "./principal.js";
import { ORGANIZATION_TEAM_LINK_SOURCES } from "./roster-teacher-links.js";

export type LearnerActionDecision =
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

export interface ResolveLearnerActionOptions {
  user: Pick<PolicyPrincipal, "sub" | "tenantId" | "role" | "name" | "email"> & {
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
 * catalogue-default permission set — except a caregiver link whose legacy
 * `permissions` jsonb records a restriction, which resolves to exactly the
 * keys it maps to (`legacyCaregiverPermissionKeys`); explicit
 * `learner_access_grants` rows (parent-curated permissions) always take
 * precedence per relationship.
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

/**
 * The legacy `learner_caregivers.permissions` jsonb vocabulary, mapped onto
 * catalogue keys (decision 3, workstream G follow-up: "exactly what was
 * granted, no more, no less").
 *
 * The column predates the catalogue. Its schema default is
 * `["read_summary", "submit_observations"]`, and that default is the only
 * value any write path stores: the collaboration invite insert never sets
 * the column, and no route edits it. The vocabulary is therefore exactly
 * these two values:
 *   - `read_summary`        → `caregiver.dashboard.view` (the learner's
 *                             summary dashboard: profile basics, progress
 *                             summary, activity);
 *   - `submit_observations` → `caregiver.progress.view`, the catalogue key
 *                             that authorizes authoring a care-team
 *                             observation (OBSERVATION_CONTRIBUTE).
 * A value that is already a caregiver catalogue key passes through unchanged
 * (so a curated row can carry, e.g., `caregiver.goals.view`). Any other value
 * is ignored: unknown vocabulary never grants.
 */
export const LEGACY_CAREGIVER_PERMISSION_MAP: Readonly<Record<string, readonly string[]>> = {
  read_summary: ["caregiver.dashboard.view"],
  submit_observations: ["caregiver.progress.view"],
};

/** The `learner_caregivers.permissions` column default (packages/db schema). */
export const LEGACY_CAREGIVER_DEFAULT_PERMISSIONS: readonly string[] = ["read_summary", "submit_observations"];

/**
 * The catalogue keys a legacy caregiver link carries, decided from the row's
 * `permissions` jsonb:
 *   - NULL / absent, or exactly the column default (in any order) — no
 *     choice was ever recorded for this link (the default is what every
 *     write path stores), so the link keeps the catalogue's default caregiver
 *     set, as before;
 *   - any other array — exactly the mapped keys (see
 *     LEGACY_CAREGIVER_PERMISSION_MAP); `[]` carries no key at all;
 *   - any other shape (object, string, number) — no key (fail closed).
 */
export function legacyCaregiverPermissionKeys(raw: unknown): string[] {
  const catalogueDefault = defaultPermissionsForRelationship("caregiver");
  if (raw === null || raw === undefined) return catalogueDefault;
  if (!Array.isArray(raw)) return [];
  const values = raw.filter((v): v is string => typeof v === "string");
  const isColumnDefault =
    values.length === raw.length &&
    new Set(values).size === LEGACY_CAREGIVER_DEFAULT_PERMISSIONS.length &&
    LEGACY_CAREGIVER_DEFAULT_PERMISSIONS.every((v) => values.includes(v));
  if (isColumnDefault) return catalogueDefault;
  const out = new Set<string>();
  for (const value of values) {
    for (const key of LEGACY_CAREGIVER_PERMISSION_MAP[value] ?? []) out.add(key);
    const def = getLearnerPermission(value);
    if (def && def.validFor.includes("caregiver")) out.add(value);
  }
  return [...out];
}

function synthesizeLegacyGrant(args: {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  source: string | null;
  status: string;
  invitedBy: string | null;
  /** Caregiver links only: the row's legacy `permissions` jsonb. */
  legacyPermissions?: unknown;
}): LegacyLinkGrant {
  const permissions =
    args.relationship === "caregiver"
      ? legacyCaregiverPermissionKeys(args.legacyPermissions)
      : defaultPermissionsForRelationship(args.relationship);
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
  return source && ORGANIZATION_TEAM_LINK_SOURCES.includes(source) ? "district_teacher" : "parent_invited_teacher";
}
function therapistRelationship(source: string | null): RelationshipKind {
  return source && ORGANIZATION_TEAM_LINK_SOURCES.includes(source)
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
        legacyPermissions: r.permissions,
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

const TEACHER_RELATIONSHIPS: readonly RelationshipKind[] = ["parent_invited_teacher", "district_teacher"];
const LIVE_GRANT_STATUSES = ["PENDING", "ACCEPTED", "SUSPENDED"];

// A scheduled caregiver assignment supersedes a stale collaboration link,
// but cannot supply permissions until the coverage window opens.
function scheduledCaregiver(
  g: { relationship: string; status: string; effectiveAt: Date },
  now: Date,
): boolean {
  return g.relationship === "caregiver" &&
    (g.status === "ACCEPTED" || g.status === "SUSPENDED") &&
    g.effectiveAt.getTime() > now.getTime();
}

/**
 * Teacher relationship decision (audit A01 / C01 fix round 1, F1).
 *
 * The catalogue has no `teacher.*` permission keys, so a teacher's read is a
 * RELATIONSHIP decision — but it must be the CANONICAL relationship, decided
 * with the same rules as the caregiver/therapist bridge above: the
 * `learner_access_grants` rows for the two teacher relationships are loaded
 * first and a REVOKED / EXPIRED (or time-expired) row tombstones the
 * relationship, a SUSPENDED row pauses it, and only then is an ACCEPTED
 * legacy `learner_teachers` link honoured (B11: a stale legacy link never
 * resurrects a relationship the parent ended). `verifyTeacherAccess` in
 * family-svc src/auth.ts and the teacher fast-path in ./read-policy.ts both
 * delegate here, so no mounted read decides on the legacy row alone.
 */
export async function resolveTeacherLink(
  db: Database,
  user: Pick<PolicyPrincipal, "sub" | "tenantId">,
  learnerId: string,
  now: Date = new Date(),
): Promise<LearnerActionDecision> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId) || !isUuid(learnerId)) {
    return { allow: false, reason: "policy.denied_no_grant" };
  }
  return withTenantContext(db, user.tenantId, async (tx) => {
    const rows = await tx
      .select({
        id: learnerAccessGrants.id,
        learnerId: learnerAccessGrants.learnerId,
        relationship: learnerAccessGrants.relationship,
        status: learnerAccessGrants.status,
        expiresAt: learnerAccessGrants.expiresAt,
      })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
          inArray(learnerAccessGrants.relationship, [...TEACHER_RELATIONSHIPS]),
        ),
      );
    const links = await tx
      .select({
        id: learnerTeachers.id,
        learnerId: learnerTeachers.learnerId,
        source: learnerTeachers.source,
        status: learnerTeachers.status,
      })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learnerId),
          eq(learnerTeachers.teacherUserId, user.sub),
          inArray(learnerTeachers.status, ["ACCEPTED", "SUSPENDED"]),
        ),
      );
    return decideTeacherRelationship(rows, links, now);
  });
}

interface TeacherGrantRow {
  id: string;
  learnerId: string;
  relationship: string;
  status: string;
  expiresAt: Date | null;
}
interface TeacherLinkRow {
  id: string;
  learnerId: string;
  source: string | null;
  status: string;
}

/**
 * THE teacher-relationship rule, shared by the single-learner decision
 * (`resolveTeacherLink`) and the bulk roster decision
 * (`listTeacherLearnerIds`) so the roster can never list a learner the
 * per-learner read denies. Pure: takes the (teacher, learner) canonical
 * grant rows and legacy link rows for ONE learner.
 */
function decideTeacherRelationship(rows: TeacherGrantRow[], links: TeacherLinkRow[], now: Date): LearnerActionDecision {
  const isTimeExpired = (g: { expiresAt: Date | null }) =>
    g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
  const live = rows.filter((g) => LIVE_GRANT_STATUSES.includes(g.status) && !isTimeExpired(g));
  const rel = (g: { relationship: string }) => g.relationship as RelationshipKind;

  const accepted = live.find((g) => g.status === "ACCEPTED");
  if (accepted) {
    return { allow: true, reason: "policy.granted", grantId: accepted.id, relationship: rel(accepted) };
  }
  const revoked = new Set(rows.filter((g) => g.status === "REVOKED").map(rel));
  const expired = new Set(
    rows
      .filter((g) => g.status === "EXPIRED" || (LIVE_GRANT_STATUSES.includes(g.status) && isTimeExpired(g)))
      .map(rel),
  );
  const suspended = new Set(live.filter((g) => g.status === "SUSPENDED").map(rel));
  // Explicit canonical rows win per relationship (live OR ended): a legacy
  // link only speaks for a relationship the canonical store knows nothing
  // about.
  const covered = new Set<RelationshipKind>([...live.map(rel), ...revoked, ...expired]);

  let legacySuspended = false;
  for (const link of links) {
    const relationship = teacherRelationship(link.source ?? null);
    if (covered.has(relationship)) continue;
    if (link.status === "ACCEPTED") {
      return { allow: true, reason: "policy.granted", grantId: link.id, relationship };
    }
    legacySuspended = true;
  }

  if (revoked.size > 0) return { allow: false, reason: "policy.denied_status_revoked" };
  if (expired.size > 0) return { allow: false, reason: "policy.denied_status_expired" };
  if (suspended.size > 0 || legacySuspended) return { allow: false, reason: "policy.denied_status_suspended" };
  return { allow: false, reason: "policy.denied_no_grant" };
}

/**
 * Every learner the teacher holds a live roster or parent-invited teacher
 * relationship to — the canonical roster membership (audit A01 / C01 fix
 * round 2, F1).
 *
 * The composite teacher roster (lib/teacher-roster.ts), the points gradebook
 * roster (routes/teacher-gradebook.ts) and the task feed used to list every
 * learner with an ACCEPTED `learner_teachers` row, so a relationship the
 * parent had REVOKED / SUSPENDED (or that time-expired) in
 * `learner_access_grants` still put the learner's name, IEP flag, goal count
 * and mastery on the teacher's first screen while every per-learner read
 * denied it. This applies `decideTeacherRelationship` to the whole link set in
 * TWO bounded statements (the teacher's canonical teacher-relationship grants,
 * the teacher's ACCEPTED/SUSPENDED legacy links), grouped per learner, so the
 * roster and the per-learner reads are the same decision. Classroom
 * enrollments are a different relationship (the enrollment itself) and are
 * not decided here. Throws on a lookup failure — callers fail closed.
 */
export async function listTeacherLearnerIds(
  db: Database,
  user: Pick<PolicyPrincipal, "sub" | "tenantId">,
  now: Date = new Date(),
): Promise<string[]> {
  if (!isUuid(user.sub)) return [];
  const load = async (tx: any) => {
    const [rows, links] = await Promise.all([
      tx
        .select({
          id: learnerAccessGrants.id,
          learnerId: learnerAccessGrants.learnerId,
          relationship: learnerAccessGrants.relationship,
          status: learnerAccessGrants.status,
          expiresAt: learnerAccessGrants.expiresAt,
        })
        .from(learnerAccessGrants)
        .where(
          and(
            eq(learnerAccessGrants.userId, user.sub),
            inArray(learnerAccessGrants.relationship, [...TEACHER_RELATIONSHIPS]),
          ),
        ) as Promise<TeacherGrantRow[]>,
      tx
        .select({
          id: learnerTeachers.id,
          learnerId: learnerTeachers.learnerId,
          source: learnerTeachers.source,
          status: learnerTeachers.status,
        })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.teacherUserId, user.sub),
            inArray(learnerTeachers.status, ["ACCEPTED", "SUSPENDED"]),
          ),
        ) as Promise<TeacherLinkRow[]>,
    ]);
    const byLearner = new Map<string, { rows: TeacherGrantRow[]; links: TeacherLinkRow[] }>();
    const bucket = (learnerId: string) => {
      let b = byLearner.get(learnerId);
      if (!b) {
        b = { rows: [], links: [] };
        byLearner.set(learnerId, b);
      }
      return b;
    };
    for (const r of rows) bucket(r.learnerId).rows.push(r);
    for (const l of links) bucket(l.learnerId).links.push(l);
    const out: string[] = [];
    for (const [learnerId, b] of byLearner) {
      if (decideTeacherRelationship(b.rows, b.links, now).allow) out.push(learnerId);
    }
    return out;
  };
  // These relationship tables carry no RLS; the tenant context is set when
  // the caller has one so the read is scoped exactly like resolveTeacherLink.
  return isUuid(user.tenantId)
    ? withTenantContext(db, user.tenantId, load)
    : withoutTenantContext(db, "teacher roster decision (no tenant claim)", load);
}

/**
 * Co-parent decision (C01 fix round 1, F7). A co-parent holds the parent's
 * READ authority through either canonical store:
 *   - an ACCEPTED, unexpired `learner_access_grants` row with the catalogue's
 *     `guardian` relationship (the parent-invite label "co-parent"), or
 *   - an ACCEPTED / ACTIVE `learner_parents` seat bound to the user (spec §19
 *     parent seats, claimed by the collaboration accept-invite flow).
 * The two stores must AGREE: an ended (REVOKED / EXPIRED / REMOVED) or
 * SUSPENDED row in either one is a tombstone that fails the read closed even
 * when the other store still shows an accepted row — a conflicting grant is
 * a denied grant. Nothing here confers billing / account ownership.
 */
export async function resolveGuardianSeat(
  db: Database,
  user: Pick<PolicyPrincipal, "sub" | "tenantId">,
  learnerId: string,
  now: Date = new Date(),
): Promise<LearnerActionDecision> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId) || !isUuid(learnerId)) {
    return { allow: false, reason: "policy.denied_no_grant" };
  }
  return withTenantContext(db, user.tenantId, async (tx) => {
    const grants = await tx
      .select({ id: learnerAccessGrants.id, status: learnerAccessGrants.status, expiresAt: learnerAccessGrants.expiresAt })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
          eq(learnerAccessGrants.relationship, "guardian"),
        ),
      );
    const seats = await tx
      .select({ id: learnerParents.id, status: learnerParents.status })
      .from(learnerParents)
      .where(and(eq(learnerParents.userId, user.sub), eq(learnerParents.learnerId, learnerId)));

    const isTimeExpired = (g: { expiresAt: Date | null }) =>
      g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
    const grantRevoked = grants.some((g) => g.status === "REVOKED");
    const grantExpired = grants.some(
      (g) => g.status === "EXPIRED" || (LIVE_GRANT_STATUSES.includes(g.status) && isTimeExpired(g)),
    );
    const grantSuspended = grants.some((g) => g.status === "SUSPENDED" && !isTimeExpired(g));
    const grantAccepted = grants.find((g) => g.status === "ACCEPTED" && !isTimeExpired(g));

    const seatEnded = seats.some((s) => ["REVOKED", "REMOVED", "EXPIRED"].includes(s.status));
    const seatSuspended = seats.some((s) => s.status === "SUSPENDED");
    const seatActive = seats.find((s) => s.status === "ACCEPTED" || s.status === "ACTIVE");

    if (grantRevoked || seats.some((s) => s.status === "REVOKED" || s.status === "REMOVED")) {
      return { allow: false, reason: "policy.denied_status_revoked" };
    }
    if (grantExpired || seats.some((s) => s.status === "EXPIRED")) {
      return { allow: false, reason: "policy.denied_status_expired" };
    }
    if (grantSuspended || seatSuspended || seatEnded) {
      return { allow: false, reason: "policy.denied_status_suspended" };
    }
    if (grantAccepted) {
      return { allow: true, reason: "policy.granted", grantId: grantAccepted.id, relationship: "guardian" };
    }
    if (seatActive) {
      return { allow: true, reason: "policy.granted", grantId: seatActive.id, relationship: "guardian" };
    }
    return { allow: false, reason: "policy.denied_no_grant" };
  });
}

/**
 * Centralised resolver. Returns a single LearnerActionDecision; the caller emits an
 * audit event when `allow === false` for visibility into denials, and
 * (separately) when the resource was sensitive.
 */
export async function resolveLearnerActionAccess(
  db: Database,
  opts: ResolveLearnerActionOptions,
): Promise<LearnerActionDecision> {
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
      (g) => LIVE_STATUSES.includes(g.status) && !isTimeExpired(g) && !scheduledCaregiver(g, now),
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
    if (allGrantRows.some((g) => scheduledCaregiver(g, now))) coveredRelationships.add("caregiver");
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
    //    and which carries the permission key. A PENDING canonical row covers
    //    its relationship (step 3b) but is not yet an authority: it never
    //    becomes the candidate (fail closed until accepted).
    const candidate = active.find(
      (g) =>
        g.status !== "PENDING" &&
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
  db: Database,
  user: { sub: string; tenantId: string },
  learnerId: string,
  now: Date = new Date(),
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
    // fallback below (B11). A live-status row whose `expires_at` has passed
    // is an EXPIRED tombstone here exactly as in resolveLearnerActionAccess /
    // resolveGuardianSeat / resolveTeacherLink / listAccessibleLearnerGrants
    // (audit A01 / C01 fix round 5, F2): the "what can this person currently
    // do?" wire — and the web co-parent path that trusts it — must never
    // present a lapsed grant as ACCEPTED with live permission keys.
    const isTimeExpired = (g: { expiresAt: Date | null }) =>
      g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
    const allRows = await tx
      .select()
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.userId, user.sub),
          eq(learnerAccessGrants.learnerId, learnerId),
        ),
      );
    const rows = allRows.filter(
      (r) => ["ACCEPTED", "SUSPENDED"].includes(r.status) && !isTimeExpired(r) && !scheduledCaregiver(r, now),
    );
    const endedRelationships = new Set<RelationshipKind>(
      allRows
        .filter(
          (r) =>
            r.status === "REVOKED" ||
            r.status === "EXPIRED" ||
            (["ACCEPTED", "SUSPENDED"].includes(r.status) && isTimeExpired(r)),
        )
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
    if (allRows.some((g) => scheduledCaregiver(g, now))) covered.add("caregiver");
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
 * One live authority the user holds on a learner, in the shape the
 * per-learner resolver evaluates (steps 2–4 of `resolveLearnerActionAccess`):
 * a canonical `learner_access_grants` row with its permission rows, a
 * legacy collaboration link synthesized to the catalogue defaults, or an
 * active district caseload assignment with the district defaults.
 */
export interface AccessibleLearnerGrant {
  id: string;
  learnerId: string;
  relationship: RelationshipKind;
  status: "PENDING" | "ACCEPTED" | "SUSPENDED";
  permissions: string[];
  sensitiveCategories: string[];
  via: "grant" | "legacy" | "caseload";
}

/**
 * Bulk form of the resolver's grant loading (audit A01 / C01 fix round 2,
 * F2): every LIVE authority the user holds, for every learner, in SIX flat
 * statements regardless of how many learners — the user's canonical grant
 * rows (all statuses), the live rows' permissions, the user's active caseload
 * assignments and the three legacy link tables.
 *
 * Per learner the SAME rules as `resolveLearnerActionAccess` apply: a live
 * (PENDING / ACCEPTED / SUSPENDED, unexpired) canonical row covers its
 * relationship; a REVOKED / EXPIRED / time-expired row tombstones it (B11), so
 * a stale ACCEPTED legacy link never re-supplies a relationship the parent
 * ended; an uncovered ACCEPTED / SUSPENDED legacy link resolves to the
 * relationship's catalogue defaults; an active caseload assignment is the
 * district-default clinical set. The entries keep the resolver's candidate
 * ORDER (canonical grants, then legacy links, then caseload) so a bulk
 * decision over them picks the same candidate the resolver would.
 *
 * Used by the list surfaces (teacher roster, therapist caseload, task feeds,
 * "all my learners" lists) so they authorize on the same facts as the
 * per-learner reads instead of on relationship-row EXISTENCE.
 */
export async function listAccessibleLearnerGrants(
  db: Database,
  user: { sub: string; tenantId: string },
  now: Date = new Date(),
): Promise<Map<string, AccessibleLearnerGrant[]>> {
  const out = new Map<string, AccessibleLearnerGrant[]>();
  if (!isUuid(user.sub) || !isUuid(user.tenantId)) return out;

  return withTenantContext(db, user.tenantId, (tx) => loadGrantEntries(tx, user.sub, now));
}

/**
 * Single-learner form of `listAccessibleLearnerGrants`: every LIVE authority
 * the principal holds on ONE learner, in the same shape and the same
 * candidate order (canonical grants, then legacy links, then caseload),
 * decided by the same code — both share `loadGrantEntries`, so
 * `loadLearnerGrantEntries(db, p, id)` always equals
 * `(await listAccessibleLearnerGrants(db, p)).get(id) ?? []`. One
 * transaction, at most six statements, each narrowed to the learner.
 *
 * For a per-learner projection that decides several field tiers from the
 * same facts (`decideFromGrants` per tier) instead of re-running the
 * resolver per tier. It lists care-team authority only — ownership, a
 * co-parent seat, the learner themself and platform staff are not grant
 * entries (`authorizeLearnerRead` decides those). An invalid id yields `[]`;
 * a lookup failure throws so callers fail closed.
 */
export async function loadLearnerGrantEntries(
  db: Database,
  principal: Pick<PolicyPrincipal, "sub" | "tenantId">,
  learnerId: string,
  now: Date = new Date(),
): Promise<AccessibleLearnerGrant[]> {
  if (!isUuid(principal.sub) || !isUuid(principal.tenantId) || !isUuid(learnerId)) return [];

  return withTenantContext(db, principal.tenantId, async (tx) => {
    const byLearner = await loadGrantEntries(tx, principal.sub, now, learnerId);
    return byLearner.get(learnerId) ?? [];
  });
}

/**
 * The grant loading shared by `listAccessibleLearnerGrants` (every learner)
 * and `loadLearnerGrantEntries` (`learnerId` set: every statement is also
 * narrowed to that learner). Runs inside the caller's tenant-context
 * transaction.
 */
async function loadGrantEntries(
  tx: TenantTransaction,
  userSub: string,
  now: Date,
  learnerId?: string,
): Promise<Map<string, AccessibleLearnerGrant[]>> {
  const out = new Map<string, AccessibleLearnerGrant[]>();
  const allGrantRows = await tx
    .select()
    .from(learnerAccessGrants)
    .where(
      learnerId
        ? and(eq(learnerAccessGrants.userId, userSub), eq(learnerAccessGrants.learnerId, learnerId))
        : eq(learnerAccessGrants.userId, userSub),
    );
  const isTimeExpired = (g: { expiresAt: Date | null }) =>
    g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
  const live = allGrantRows.filter(
    (g) => LIVE_GRANT_STATUSES.includes(g.status) && !isTimeExpired(g) && !scheduledCaregiver(g, now),
  );
  const ended = allGrantRows.filter(
    (g) => g.status === "REVOKED" || g.status === "EXPIRED" || (LIVE_GRANT_STATUSES.includes(g.status) && isTimeExpired(g)),
  );

  const liveIds = live.map((g) => g.id);
  const permRows = liveIds.length
    ? await tx.select().from(accessGrantPermissions).where(inArray(accessGrantPermissions.grantId, liveIds))
    : [];
  const permsByGrant = new Map<string, { keys: string[]; categories: string[] }>();
  for (const id of liveIds) permsByGrant.set(id, { keys: [], categories: [] });
  for (const row of permRows) {
    const bucket = permsByGrant.get(row.grantId)!;
    bucket.keys.push(row.permissionKey);
    if (row.sensitiveCategory) bucket.categories.push(row.sensitiveCategory);
  }

  const push = (entry: AccessibleLearnerGrant) => {
    const list = out.get(entry.learnerId) ?? [];
    list.push(entry);
    out.set(entry.learnerId, list);
  };
  // Cover live, scheduled and ended canonical relationships before falling back.
  const covered = new Set<string>();
  for (const g of allGrantRows) {
    if (scheduledCaregiver(g, now)) covered.add(`${g.learnerId}:${g.relationship}`);
  }
  for (const g of live) {
    covered.add(`${g.learnerId}:${g.relationship}`);
    push({
      id: g.id,
      learnerId: g.learnerId,
      relationship: g.relationship as RelationshipKind,
      status: g.status as "PENDING" | "ACCEPTED" | "SUSPENDED",
      permissions: permsByGrant.get(g.id)?.keys ?? [],
      sensitiveCategories: permsByGrant.get(g.id)?.categories ?? [],
      via: "grant",
    });
  }
  for (const g of ended) covered.add(`${g.learnerId}:${g.relationship}`);

  const legacy = await loadLegacyLinkGrants(tx, userSub, learnerId);
  for (const link of legacy) {
    const key = `${link.learnerId}:${link.relationship}`;
    if (covered.has(key)) continue;
    covered.add(key);
    push({
      id: link.id,
      learnerId: link.learnerId,
      relationship: link.relationship,
      status: link.status,
      permissions: link.permissions,
      sensitiveCategories: link.sensitiveCategories,
      via: "legacy",
    });
  }

  const fromCaseload = await tx
    .select({ id: caseloadAssignments.id, learnerId: caseloadAssignments.learnerId })
    .from(caseloadAssignments)
    .where(
      and(
        eq(caseloadAssignments.therapistUserId, userSub),
        eq(caseloadAssignments.status, "active"),
        ...(learnerId ? [eq(caseloadAssignments.learnerId, learnerId)] : []),
      ),
    );
  for (const c of fromCaseload) {
    push({
      id: c.id,
      learnerId: c.learnerId,
      relationship: "district_therapist",
      status: "ACCEPTED",
      permissions: districtDefaultPermissions(),
      sensitiveCategories: districtDefaultSensitiveCategories(),
      via: "caseload",
    });
  }
  return out;
}

/**
 * Resolve the list of learners this user can see at all. Used by the
 * caregiver/therapist learners selector and by list endpoints to filter
 * at the query layer (never the application layer).
 *
 * Built on `listAccessibleLearnerGrants`: a learner is listed when the user
 * holds at least one ACCEPTED authority on them after the canonical
 * tombstones — so (unlike the previous ACCEPTED/REVOKED/EXPIRED-only load) a
 * SUSPENDED canonical grant now pauses the relationship here too instead of
 * letting the stale legacy link re-list the learner. One row per learner:
 * canonical grant first, then caseload, then legacy link.
 */
export async function listAccessibleLearners(
  db: Database,
  user: { sub: string; tenantId: string; role: string },
): Promise<Array<{ learnerId: string; relationship: RelationshipKind; status: string }>> {
  if (!isUuid(user.sub) || !isUuid(user.tenantId)) return [];
  const grants = await listAccessibleLearnerGrants(db, user);
  const rank = { grant: 0, caseload: 1, legacy: 2 } as const;
  const out: Array<{ learnerId: string; relationship: RelationshipKind; status: string }> = [];
  for (const [learnerId, entries] of grants) {
    const accepted = entries
      .filter((e) => e.status === "ACCEPTED")
      .sort((a, b) => rank[a.via] - rank[b.via]);
    if (accepted.length === 0) continue;
    out.push({ learnerId, relationship: accepted[0].relationship, status: "ACCEPTED" });
  }
  return out;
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
