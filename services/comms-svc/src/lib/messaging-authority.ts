/**
 * C02 — CURRENT messaging authority over a learner, resolved from the
 * canonical relationship/action policy rather than from ACCEPTED status alone.
 *
 * This is comms-svc's projection of the two canonical resolvers:
 *   - `@aivo/db` `resolveLearnerAccess` (the shared relationship core) — which
 *     tables are relationships and how they rank;
 *   - family-svc `lib/policy.ts` (the action engine) — ledger-first precedence,
 *     `expiresAt`, REVOKED/EXPIRED tombstones over legacy links (B11), and the
 *     `@aivo/security` permission catalogue for the allowed action.
 * family-svc's engine is not importable from here, so the same trace is
 * reproduced against the same tables and the same catalogue, and documented
 * step by step below. Nothing in a request chooses the answer: every input is
 * the verified JWT subject, the thread's own learner, and the ledger.
 *
 * POLICY TRACE
 *  1. The learner row. Missing (unknown or hard-deleted) ⇒ `ended/access_absent`
 *     with no cutoff: a fail-closed decision, never permission to send.
 *  2. Inherent relationships: `learners.parent_id` (primary guardian) and
 *     `learners.user_id` (the learner themself) are live without any grant.
 *  3. The grants ledger (`learner_access_grants`), EVERY status, for
 *     (user, learner). Per row:
 *       ACCEPTED, `expires_at` null or in the future     → live (its explicit
 *                                                           permission rows ARE
 *                                                           its actions — an
 *                                                           empty set grants none)
 *       PENDING / SUSPENDED (not past expiry)             → suspended (temporary denial)
 *       REVOKED                                           → ended: revoked @ revoked_at
 *       EXPIRED, or a live-status row past `expires_at`   → ended: expired @ expires_at
 *       DRAFT / DECLINED / CANCELLED                      → ignored (never a relationship)
 *     A live-status or ended ledger row of relationship kind K COVERS kind K:
 *     the legacy tables are consulted only for kinds the ledger says nothing
 *     about, so a stale legacy link can never resurrect a revoked grant.
 *  4. Legacy links for uncovered kinds (`learner_parents` = guardian,
 *     `learner_teachers`, `learner_caregivers`, `learner_therapists`; the
 *     teacher/therapist kind follows `source`, as family-svc maps it):
 *       ACCEPTED / ACTIVE                     → live with the catalogue
 *                                               defaults for that kind
 *       SUSPENDED                             → suspended
 *       REVOKED / REMOVED / CANCELLED         → ended: revoked @ revoked_at
 *       EXPIRED                               → ended: expired @ expires_at
 *     Legacy `expires_at` is an INVITE TTL that survives acceptance (family-svc
 *     only reads it on the accept path), so it is never read as an access
 *     expiry on an ACCEPTED row.
 *  5. `caseload_assignments`: active → live district therapist (district
 *     default permission set); paused → suspended; ended → revoked @ ended_at.
 *  6. Verdict: any live source ⇒ `current` (all live relationships, the union
 *     of their permission keys). Otherwise suspended ⇒ `suspended`. Otherwise
 *     revoked outranks expired (the deliberate act is the fact the reader
 *     needs) ⇒ `ended` with that reason; no row at all ⇒ `ended/access_absent`.
 *  7. The cutoff of an ended verdict is the EARLIEST end timestamp the ledger
 *     itself stamped among the ended rows — never later than `now`. If any
 *     ended row carries no timestamp, the cutoff is unknown (null): the caller
 *     withholds history rather than guessing.
 *  8. The action. Messaging in a thread is messaging each other member, so the
 *     allowed action depends on who they are (`messagingActionAllowed`):
 *       guardian / self / teacher    inherent (the catalogue defines no
 *                                    teacher messaging key; a teacher seat is
 *                                    messaging authority by relationship)
 *       therapist                    `therapist.message.parent` towards a
 *                                    guardian, learner or caregiver;
 *                                    `therapist.message.staff` towards a
 *                                    teacher or another therapist
 *       caregiver                    `caregiver.message.teacher` towards a
 *                                    teacher, `caregiver.message.therapist`
 *                                    towards a therapist; towards the family
 *                                    that invited them the seat is enough —
 *                                    but only a seat that carries SOME
 *                                    permission: an empty grant is no grant
 *     A member whose relationship is current but who holds no messaging action
 *     is refused as `messaging_not_permitted` — a denial, not an ending.
 */
import { and, eq } from "drizzle-orm";
import {
  accessGrantPermissions,
  caseloadAssignments,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
} from "@aivo/db";
import {
  defaultPermissionsForRelationship,
  permissionsForPreset,
  type RelationshipKind,
} from "@aivo/security";

export type MessagingRelationship = "guardian" | "self" | "teacher" | "therapist" | "caregiver";

export type AccessEndedReason = "access_revoked" | "access_expired" | "access_absent";

export type MessagingAuthority =
  | {
      state: "current";
      relationships: MessagingRelationship[];
      /** Union of the permission keys the live sources carry. */
      permissions: Set<string>;
    }
  | {
      state: "suspended";
      /** When the pause began, when the ledger stamped it; null otherwise. */
      since: Date | null;
    }
  | {
      state: "ended";
      reason: AccessEndedReason;
      /**
       * The ledger's own end timestamp (earliest among the ended rows, never
       * later than `now`), or null when no trustworthy cutoff exists.
       */
      endedAt: Date | null;
      /** True when the learner row itself is gone (step 1). */
      learnerMissing: boolean;
    };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Outcome =
  | { kind: "live"; relationship: MessagingRelationship; permissions: readonly string[] }
  | { kind: "suspended"; since: Date | null }
  | { kind: "revoked"; at: Date | null }
  | { kind: "expired"; at: Date | null };

function kindToRelationship(kind: string): MessagingRelationship | null {
  switch (kind) {
    case "guardian":
      return "guardian";
    case "caregiver":
      return "caregiver";
    case "district_teacher":
    case "parent_invited_teacher":
      return "teacher";
    case "district_therapist":
    case "parent_invited_therapist":
      return "therapist";
    default:
      return null;
  }
}

function teacherKind(source: string | null): RelationshipKind {
  return source === "district" || source === "school" ? "district_teacher" : "parent_invited_teacher";
}
function therapistKind(source: string | null): RelationshipKind {
  return source === "district" || source === "school" ? "district_therapist" : "parent_invited_therapist";
}

const LEGACY_LIVE = new Set(["ACCEPTED", "ACTIVE"]);
const LEGACY_REVOKED = new Set(["REVOKED", "REMOVED", "CANCELLED"]);

function legacyOutcome(
  kind: RelationshipKind,
  row: { status: string | null; revokedAt: Date | null; suspendedAt?: Date | null; expiresAt: Date | null },
): Outcome | null {
  const status = (row.status ?? "").toUpperCase();
  const relationship = kindToRelationship(kind);
  if (!relationship) return null;
  if (LEGACY_LIVE.has(status)) {
    return {
      kind: "live",
      relationship,
      permissions: relationship === "guardian" ? [] : defaultPermissionsForRelationship(kind),
    };
  }
  if (status === "SUSPENDED") return { kind: "suspended", since: row.suspendedAt ?? null };
  if (LEGACY_REVOKED.has(status)) return { kind: "revoked", at: row.revokedAt ?? null };
  if (status === "EXPIRED") return { kind: "expired", at: row.expiresAt ?? null };
  return null;
}

export interface ResolveOptions {
  now?: Date;
  /**
   * Take a SHARE lock on the learner and relationship rows read. Used by the
   * send path so a concurrent revocation (an UPDATE on one of these rows)
   * commits strictly before or strictly after the message insert — never in
   * between the check and the write.
   */
  lock?: boolean;
}

/**
 * Resolve `userId`'s current messaging authority over `learnerId` (steps 1–7
 * of the trace above). `tx` may be a transaction — the send path passes one so
 * the reads and the insert share a boundary.
 */
export async function resolveMessagingAuthority(
  tx: any,
  learnerId: string,
  userId: string,
  opts: ResolveOptions = {},
): Promise<MessagingAuthority> {
  const now = opts.now ?? new Date();
  const lock = (q: any) => (opts.lock ? q.for("share") : q);
  if (!UUID_RE.test(learnerId) || !UUID_RE.test(userId)) {
    return { state: "ended", reason: "access_absent", endedAt: null, learnerMissing: true };
  }

  // 1 + 2 — the learner row and its inherent relationships.
  const [learner] = await lock(
    tx
      .select({ parentId: learners.parentId, userId: learners.userId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1),
  );
  if (!learner) {
    return { state: "ended", reason: "access_absent", endedAt: null, learnerMissing: true };
  }
  const outcomes: Outcome[] = [];
  if (learner.parentId === userId) outcomes.push({ kind: "live", relationship: "guardian", permissions: [] });
  if (learner.userId === userId) outcomes.push({ kind: "live", relationship: "self", permissions: [] });

  // 3 — the grants ledger, every status; each row covers its kind.
  const ledgerRows: Array<{
    id: string;
    relationship: string;
    status: string;
    expiresAt: Date | null;
    revokedAt: Date | null;
    suspendedAt: Date | null;
  }> = await lock(
    tx
      .select({
        id: learnerAccessGrants.id,
        relationship: learnerAccessGrants.relationship,
        status: learnerAccessGrants.status,
        expiresAt: learnerAccessGrants.expiresAt,
        revokedAt: learnerAccessGrants.revokedAt,
        suspendedAt: learnerAccessGrants.suspendedAt,
      })
      .from(learnerAccessGrants)
      .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.userId, userId))),
  );
  const covered = new Set<string>();
  const liveGrantIds: string[] = [];
  const liveGrantRelationship = new Map<string, MessagingRelationship>();
  for (const g of ledgerRows) {
    const relationship = kindToRelationship(g.relationship);
    if (!relationship) continue;
    const status = g.status.toUpperCase();
    if (!["PENDING", "ACCEPTED", "SUSPENDED", "REVOKED", "EXPIRED"].includes(status)) continue;
    covered.add(g.relationship);
    const timeExpired = g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
    if (status === "REVOKED") {
      outcomes.push({ kind: "revoked", at: g.revokedAt ?? null });
    } else if (status === "EXPIRED" || (["PENDING", "ACCEPTED", "SUSPENDED"].includes(status) && timeExpired)) {
      outcomes.push({ kind: "expired", at: g.expiresAt ?? null });
    } else if (status === "ACCEPTED") {
      liveGrantIds.push(g.id);
      liveGrantRelationship.set(g.id, relationship);
    } else if (status === "SUSPENDED" || status === "PENDING") {
      outcomes.push({ kind: "suspended", since: g.suspendedAt ?? null });
    }
  }
  if (liveGrantIds.length > 0) {
    // The explicit permission rows ARE the grant's actions. A live grant with
    // no rows is a seat that permits nothing.
    const permsByGrant = new Map<string, string[]>();
    for (const id of liveGrantIds) permsByGrant.set(id, []);
    for (const id of liveGrantIds) {
      const rows: Array<{ permissionKey: string }> = await tx
        .select({ permissionKey: accessGrantPermissions.permissionKey })
        .from(accessGrantPermissions)
        .where(eq(accessGrantPermissions.grantId, id));
      for (const r of rows) permsByGrant.get(id)!.push(r.permissionKey);
    }
    for (const id of liveGrantIds) {
      outcomes.push({
        kind: "live",
        relationship: liveGrantRelationship.get(id)!,
        permissions: permsByGrant.get(id) ?? [],
      });
    }
  }

  // 4 — legacy links for the kinds the ledger does not cover.
  if (!covered.has("guardian")) {
    const rows = await lock(
      tx
        .select({
          status: learnerParents.status,
          revokedAt: learnerParents.revokedAt,
          suspendedAt: learnerParents.suspendedAt,
          expiresAt: learnerParents.expiresAt,
        })
        .from(learnerParents)
        .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.userId, userId))),
    );
    for (const r of rows) {
      const o = legacyOutcome("guardian", r);
      if (o) outcomes.push(o);
    }
  }
  const teacherRows = await lock(
    tx
      .select({
        status: learnerTeachers.status,
        source: learnerTeachers.source,
        revokedAt: learnerTeachers.revokedAt,
        suspendedAt: learnerTeachers.suspendedAt,
        expiresAt: learnerTeachers.expiresAt,
      })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherUserId, userId))),
  );
  for (const r of teacherRows) {
    const kind = teacherKind(r.source ?? null);
    if (covered.has(kind)) continue;
    const o = legacyOutcome(kind, r);
    if (o) outcomes.push(o);
  }
  if (!covered.has("caregiver")) {
    const rows = await lock(
      tx
        .select({
          status: learnerCaregivers.status,
          revokedAt: learnerCaregivers.revokedAt,
          suspendedAt: learnerCaregivers.suspendedAt,
          expiresAt: learnerCaregivers.expiresAt,
        })
        .from(learnerCaregivers)
        .where(and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.caregiverUserId, userId))),
    );
    for (const r of rows) {
      const o = legacyOutcome("caregiver", r);
      if (o) outcomes.push(o);
    }
  }
  const therapistRows = await lock(
    tx
      .select({
        status: learnerTherapists.status,
        source: learnerTherapists.source,
        revokedAt: learnerTherapists.revokedAt,
        suspendedAt: learnerTherapists.suspendedAt,
        expiresAt: learnerTherapists.expiresAt,
      })
      .from(learnerTherapists)
      .where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.therapistUserId, userId))),
  );
  for (const r of therapistRows) {
    const kind = therapistKind(r.source ?? null);
    if (covered.has(kind)) continue;
    const o = legacyOutcome(kind, r);
    if (o) outcomes.push(o);
  }

  // 5 — district caseload.
  const caseloadRows = await lock(
    tx
      .select({ status: caseloadAssignments.status, endedAt: caseloadAssignments.endedAt })
      .from(caseloadAssignments)
      .where(and(eq(caseloadAssignments.learnerId, learnerId), eq(caseloadAssignments.therapistUserId, userId))),
  );
  for (const c of caseloadRows) {
    const status = (c.status ?? "").toLowerCase();
    if (status === "active") {
      outcomes.push({
        kind: "live",
        relationship: "therapist",
        permissions: permissionsForPreset("therapist.district_default"),
      });
    } else if (status === "paused") {
      outcomes.push({ kind: "suspended", since: null });
    } else if (status === "ended") {
      outcomes.push({ kind: "revoked", at: c.endedAt ?? null });
    }
  }

  // 6 + 7 — the verdict.
  const live = outcomes.filter((o): o is Extract<Outcome, { kind: "live" }> => o.kind === "live");
  if (live.length > 0) {
    const relationships = Array.from(new Set(live.map((o) => o.relationship)));
    const permissions = new Set<string>();
    for (const o of live) for (const p of o.permissions) permissions.add(p);
    return { state: "current", relationships, permissions };
  }
  const suspended = outcomes.find((o): o is Extract<Outcome, { kind: "suspended" }> => o.kind === "suspended");
  if (suspended) return { state: "suspended", since: suspended.since };
  const ended = outcomes.filter(
    (o): o is Extract<Outcome, { kind: "revoked" | "expired" }> => o.kind === "revoked" || o.kind === "expired",
  );
  if (ended.length === 0) {
    return { state: "ended", reason: "access_absent", endedAt: null, learnerMissing: false };
  }
  const reason: AccessEndedReason = ended.some((o) => o.kind === "revoked") ? "access_revoked" : "access_expired";
  let endedAt: Date | null = null;
  if (ended.every((o) => o.at != null)) {
    const earliest = Math.min(...ended.map((o) => (o.at as Date).getTime()));
    endedAt = new Date(Math.min(earliest, now.getTime()));
  }
  return { state: "ended", reason, endedAt, learnerMissing: false };
}

/**
 * Step 8 of the trace: may an actor with `authority` message members whose
 * relationships are `counterparts`? (A counterpart list may be empty — a
 * thread whose other members' authority has all ended — in which case the
 * actor's own seat decides.)
 */
export function messagingActionAllowed(
  authority: Extract<MessagingAuthority, { state: "current" }>,
  counterparts: readonly MessagingRelationship[],
): boolean {
  const rel = new Set(authority.relationships);
  if (rel.has("guardian") || rel.has("self") || rel.has("teacher")) return true;
  const perms = authority.permissions;
  if (rel.has("therapist")) {
    const needed = new Set<string>();
    for (const c of counterparts) {
      if (c === "guardian" || c === "self" || c === "caregiver") needed.add("therapist.message.parent");
      else needed.add("therapist.message.staff");
    }
    if (needed.size === 0) {
      if (perms.has("therapist.message.parent") || perms.has("therapist.message.staff")) return true;
    } else if ([...needed].every((k) => perms.has(k))) {
      return true;
    }
  }
  if (rel.has("caregiver")) {
    if (perms.size === 0) return false; // an empty grant is no grant
    const needed = new Set<string>();
    for (const c of counterparts) {
      if (c === "teacher") needed.add("caregiver.message.teacher");
      else if (c === "therapist") needed.add("caregiver.message.therapist");
      // guardian / self / caregiver: the family that issued the seat
    }
    if ([...needed].every((k) => perms.has(k))) return true;
  }
  return false;
}
