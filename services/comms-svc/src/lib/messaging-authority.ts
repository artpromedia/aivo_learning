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
 *  1. The learner row, read in the LEARNER's tenant context (the thread
 *     records it; `lib/recipients.ts` `inPolicyContext`) so the row is
 *     visible under the `learners` RLS policies whichever tenant opened the
 *     thread and whoever the caller is. Missing (unknown or hard-deleted) ⇒
 *     `absent` (learner missing): a fail-closed decision, never permission
 *     to send. The row is never locked: its inherent facts are not the race
 *     the send boundary protects, and a locking read would be subject to the
 *     table's UPDATE policy (tenant isolation only) rather than its SELECT
 *     policies.
 *  2. Inherent relationships: `learners.parent_id` (primary guardian) and
 *     `learners.user_id` (the learner themself) are live without any grant
 *     (family-svc `resolveLearnerAccess` step 1: direct ownership passes).
 *  3. The grants ledger (`learner_access_grants`), EVERY status, for
 *     (user, learner). Per row:
 *       ACCEPTED, `expires_at` null or in the future     → live (its explicit
 *                                                           permission rows ARE
 *                                                           its actions — an
 *                                                           empty set grants none)
 *       SUSPENDED (not past expiry)                       → suspended (paused)
 *       PENDING (not past expiry)                         → pending: an invitation
 *                                                           the ledger holds but
 *                                                           nobody has accepted —
 *                                                           not authority, not an
 *                                                           end, since created_at
 *       REVOKED                                           → ended: revoked @ revoked_at
 *       EXPIRED, or a live-status row past `expires_at`   → ended: expired @ expires_at
 *       DRAFT / DECLINED / CANCELLED                      → nothing: an invitation
 *                                                           that never became a
 *                                                           relationship
 *     An ended row's END is the last instant of LIVE authority (step 3b):
 *     when the grant was SUSPENDED at the moment it ended, the end is the
 *     start of that pause, not the tombstone's stamp — the pause-period
 *     messages were denied to the member while the pause lasted and stay
 *     denied for good. family-svc clears `suspended_at` on the revoke
 *     (`access-grants.ts` transitionGrant) but records every transition in
 *     `relationship_status_history`, so the pause start is the latest
 *     SUSPENDED transition with no ACCEPTED / PENDING transition after it
 *     (a row whose `from_status` equals its `to_status` — a permissions
 *     update — is not a transition); the row's own `suspended_at` (a
 *     time-expired SUSPENDED grant keeps it) bounds it too. end =
 *     LEAST(pause start, revoked_at | expires_at). When the tombstone
 *     transition itself says `from_status = SUSPENDED` but no pause start
 *     can be found, the end is UNTIMED — withheld, never guessed.
 *     Step 3c — the clock those history stamps were written by.
 *     `relationship_status_history.occurred_at` and the pending bound
 *     `learner_access_grants.created_at` are `timestamp` WITHOUT time zone
 *     columns filled by `DEFAULT now()`, which stores the WRITER SESSION's
 *     local wall time (read back as UTC by the driver); every other stamp
 *     this trace reads (`revoked_at`, `suspended_at`, `expires_at`,
 *     `accepted_at`, `ended_at`) is written by the application as a UTC
 *     wall time and round-trips whatever the session TimeZone. So a
 *     history-derived pause start, and a pending invitation's bound, are
 *     instants ONLY when the database session clock is UTC
 *     (`sessionClockIsUtc`: no UTC offset at any monthly sample over the
 *     last two years). Under any other session TimeZone a pause the grant
 *     ended in has an UNKNOWN start unless the row's own `suspended_at`
 *     gives it — untimed, withheld — and a pending bound is unknown —
 *     withheld. family-svc's `recordStatusChange` stamps `occurredAt`
 *     explicitly since C02 fix round 3 (an app `new Date()` round-trips
 *     as UTC); rows written before that, or by any writer that still
 *     relies on the default, are what this guard covers. The durable fix
 *     is `timestamptz` on those columns (a C01 / schema decision).
 *     Coverage for the teacher / caregiver / therapist kinds follows
 *     family-svc `lib/policy.ts` (`resolveTeacherLink`, `resolveLearnerAccess`
 *     step 3b) exactly: a LIVE-status row (PENDING / ACCEPTED / SUSPENDED,
 *     not past expiry) or a TOMBSTONE (REVOKED / EXPIRED / time-expired) of
 *     kind K covers kind K — the legacy tables are consulted only for kinds
 *     the ledger says nothing about, so a stale legacy link can never
 *     resurrect a revoked grant. DRAFT / DECLINED / CANCELLED rows "neither
 *     grant nor tombstone": they cover nothing, and an ACCEPTED legacy link
 *     beside one is current authority.
 *  4. Legacy links for uncovered kinds (`learner_teachers`,
 *     `learner_caregivers`, `learner_therapists`; the teacher/therapist kind
 *     follows `source`, as family-svc maps it):
 *       ACCEPTED / ACTIVE                     → live with the catalogue
 *                                               defaults for that kind
 *       SUSPENDED                             → suspended
 *       REVOKED / REMOVED / CANCELLED         → ended: revoked @ revoked_at
 *       EXPIRED                               → ended: expired @ expires_at
 *     …but ONLY for a row that was once ACCEPTED (`accepted_at` set). The
 *     canonical resolvers load ACCEPTED / SUSPENDED legacy rows alone; an
 *     invitation the parent withdrew (CANCELLED, `learner-team.ts`),
 *     revoked before acceptance (REVOKED with no `revoked_at`,
 *     `collaboration.ts`) or let lapse (EXPIRED) never became a
 *     relationship — it is neither a grant nor a tombstone, and must not
 *     invent a revocation beside the member's real authority of another
 *     kind (a district grant that later expires is `access_expired` with the
 *     ledger's `expires_at`, not an untimed `access_revoked`).
 *     A REVOKED / REMOVED / EXPIRED row that still carries `suspended_at`
 *     ended while paused (the team page's remove and the ledger's legacy
 *     cascade leave the pause stamp in place; a restore clears it), so its
 *     end is LEAST(suspended_at, revoked_at | expires_at): the last instant
 *     of live authority. A pause stamp alone (no `revoked_at`) is a
 *     trustworthy end — nothing after it was ever authorized.
 *     Legacy `expires_at` is an INVITE TTL that survives acceptance (family-svc
 *     only reads it on the accept path), so it is never read as an access
 *     expiry on an ACCEPTED row.
 *  4b. The GUARDIAN kind is the exception: family-svc `resolveGuardianSeat`
 *     (the rule every mounted family read applies) says the ledger's
 *     guardian grants and the `learner_parents` seats must AGREE — an ended
 *     or suspended row in EITHER store fails closed even when the other
 *     store still shows an accepted row (the team page removes a co-parent
 *     by revoking the seat alone; the ledger grant created beside it is not
 *     touched). So `learner_parents` is read UNCONDITIONALLY, never hidden
 *     by ledger coverage, and the two stores' rows are reduced together in
 *     the canonical order:
 *       any REVOKED grant, or REVOKED / REMOVED seat   → ended: revoked
 *       else any EXPIRED / time-expired grant, or
 *            EXPIRED seat                              → ended: expired
 *       else any SUSPENDED grant or seat               → suspended
 *       else an ACCEPTED (unexpired) grant, or an
 *            ACCEPTED / ACTIVE seat                    → live
 *       else a PENDING grant                           → pending
 *       (a CANCELLED / DECLINED / DRAFT / PENDING seat is an invitation
 *        that never became a relationship — nothing)
 *     Because either store's tombstone vetoes the other's grant, the
 *     guardian kind's authority ended at the EARLIEST veto in either store;
 *     if any veto carries no timestamp the guardian end is untimed. A seat
 *     or grant that ended while paused ends at the pause, as in steps 3b / 4
 *     (the seat's `suspended_at`; the grant's history).
 *  5. `caseload_assignments`: active → live district therapist (district
 *     default permission set); paused → suspended (the table carries no
 *     pause stamp, so a paused caseload is withheld entirely while it
 *     lasts); ended → revoked @ ended_at. No family-svc path moves a
 *     caseload from paused to ended (the two end paths stamp `ended_at` on
 *     whatever row they are given, and nothing writes `paused` today), and
 *     the table records no pause, so an ended caseload's end is `ended_at`.
 *  6. Verdict: any live source ⇒ `current` (all live relationships, the union
 *     of their permission keys). Otherwise suspended ⇒ `suspended`; otherwise
 *     pending ⇒ `pending` (both are live-status ledger rows: a pause and an
 *     unanswered invitation, transient and never recorded as an end).
 *     Otherwise a PROVEN end — a tombstone row — ⇒ `ended`, revoked
 *     outranking expired (the deliberate act is the fact the reader needs).
 *     Otherwise, no row of any status ⇒ `absent`: a fail-closed decision, and
 *     nothing more. The service cannot tell "no rows" from "rows it may not
 *     see" (RLS) or from a repairable hard delete, and no ledger timestamp
 *     exists to bound it, so an absence is NEVER written to a seat as an end:
 *     it is refused and withheld on every request until the ledger says
 *     something (a live row restores access; a tombstone freezes the seat).
 *  7. The cutoff of an ended verdict is the LATEST end among the ended
 *     outcomes (one per kind: a teacher/caregiver/therapist tombstone's own
 *     end — pause-bounded per steps 3b / 4 —, a caseload's `ended_at`, the
 *     guardian kind's earliest veto) — never later than `now` (the seat
 *     writer clamps it again in SQL against the database clock). Relationship kinds are independent: a
 *     parent-invited link revoked last year does not bound a district
 *     assignment that began this term, and the latest end is the instant the
 *     last live relationship ended, so every message before it was created
 *     while some relationship was live. If any ended outcome carries no
 *     timestamp, the cutoff is unknown (null): the caller withholds history
 *     rather than guessing.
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
import { and, asc, eq, sql } from "drizzle-orm";
import {
  accessGrantPermissions,
  caseloadAssignments,
  isTenantContextId,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  relationshipStatusHistory,
} from "@aivo/db";
import {
  defaultPermissionsForRelationship,
  permissionsForPreset,
  type RelationshipKind,
} from "@aivo/security";

export type MessagingRelationship = "guardian" | "self" | "teacher" | "therapist" | "caregiver";

/**
 * The end reasons a seat can RECORD (step 6): each is proved by a tombstone
 * row of the member's own, so the cutoff it carries is the ledger's.
 */
export type RecordedAccessEndReason = "access_revoked" | "access_expired";
/** The reasons the wire reports: the recorded ones plus a dynamic absence. */
export type AccessEndedReason = RecordedAccessEndReason | "access_absent";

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
      /**
       * A PENDING invitation in the ledger covers the member's relationship
       * kind (canonical precedence) without granting anything: not authority
       * until accepted, not an end either. Transient — never recorded.
       */
      state: "pending";
      /** When the invitation was created (the ledger's own stamp); null otherwise. */
      since: Date | null;
    }
  | {
      /** A PROVEN end: at least one tombstone row and no live-status row. */
      state: "ended";
      reason: RecordedAccessEndReason;
      /**
       * The ledger's own end timestamp (the latest end among the ended
       * outcomes, never later than `now`; step 7), or null when no
       * trustworthy cutoff exists.
       */
      endedAt: Date | null;
    }
  | {
      /**
       * No relationship row of ANY status for (user, learner) — or no learner
       * row at all. Fail closed; never a recorded end (step 6).
       */
      state: "absent";
      /** True when the learner row itself is gone (step 1). */
      learnerMissing: boolean;
    };

type Outcome =
  | { kind: "live"; relationship: MessagingRelationship; permissions: readonly string[] }
  | { kind: "suspended"; since: Date | null }
  | { kind: "pending"; since: Date | null }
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

/** Ledger statuses family-svc treats as live candidates (they cover their kind while not time-expired). */
const LEDGER_LIVE_STATUSES = new Set(["PENDING", "ACCEPTED", "SUSPENDED"]);
const LEGACY_LIVE = new Set(["ACCEPTED", "ACTIVE"]);
const LEGACY_REVOKED = new Set(["REVOKED", "REMOVED", "CANCELLED"]);

/**
 * The earlier of the stamps given, ignoring the ones that are missing; null
 * when none exists. An ended row that still carries `suspended_at` ended
 * while paused, so its authority ended when the pause began (steps 3b / 4).
 */
function earliestOf(...stamps: Array<Date | null | undefined>): Date | null {
  const present = stamps.filter((d): d is Date => d != null);
  if (present.length === 0) return null;
  return new Date(Math.min(...present.map((d) => d.getTime())));
}

interface LegacyRow {
  status: string | null;
  acceptedAt?: Date | null;
  revokedAt: Date | null;
  suspendedAt?: Date | null;
  expiresAt: Date | null;
}

function legacyOutcome(kind: RelationshipKind, row: LegacyRow): Outcome | null {
  const status = (row.status ?? "").toUpperCase();
  const relationship = kindToRelationship(kind);
  if (!relationship) return null;
  if (relationship === "guardian") return guardianSeatOutcome(row);
  if (LEGACY_LIVE.has(status)) {
    return { kind: "live", relationship, permissions: defaultPermissionsForRelationship(kind) };
  }
  if (status === "SUSPENDED") return { kind: "suspended", since: row.suspendedAt ?? null };
  // A tombstone only for a row that was once accepted: an invitation that
  // never became a relationship neither grants nor tombstones (step 4).
  if (LEGACY_REVOKED.has(status)) {
    if (!row.acceptedAt) return null;
    return { kind: "revoked", at: earliestOf(row.suspendedAt, row.revokedAt) };
  }
  if (status === "EXPIRED") {
    if (!row.acceptedAt) return null;
    return { kind: "expired", at: earliestOf(row.suspendedAt, row.expiresAt) };
  }
  return null;
}

/**
 * Step 4b: one `learner_parents` seat, as `resolveGuardianSeat` reads it.
 * REVOKED / REMOVED end it; EXPIRED ends it; SUSPENDED pauses it; ACCEPTED /
 * ACTIVE is live. Every other status (PENDING, CANCELLED, DECLINED, DRAFT)
 * is an invitation that never became a relationship — nothing.
 */
function guardianSeatOutcome(row: LegacyRow): Outcome | null {
  const status = (row.status ?? "").toUpperCase();
  // A seat that ended while paused ended at the pause (step 4b).
  if (status === "REVOKED" || status === "REMOVED") {
    return { kind: "revoked", at: earliestOf(row.suspendedAt, row.revokedAt) };
  }
  if (status === "EXPIRED") return { kind: "expired", at: earliestOf(row.suspendedAt, row.expiresAt) };
  if (status === "SUSPENDED") return { kind: "suspended", since: row.suspendedAt ?? null };
  if (LEGACY_LIVE.has(status)) return { kind: "live", relationship: "guardian", permissions: [] };
  return null;
}

/**
 * Step 4b: reduce the guardian kind's rows from BOTH stores to the outcomes
 * the canonical order yields. A veto (ended / suspended) in either store
 * wins over a grant in the other; an ended guardian kind carries the
 * EARLIEST veto as its end, null when any veto is untimed.
 */
function reduceGuardian(rows: Outcome[]): Outcome[] {
  const vetoes = rows.filter(
    (o): o is Extract<Outcome, { kind: "revoked" | "expired" }> => o.kind === "revoked" || o.kind === "expired",
  );
  if (vetoes.length > 0) {
    const kind = vetoes.some((o) => o.kind === "revoked") ? "revoked" : "expired";
    const at = vetoes.every((o) => o.at != null)
      ? new Date(Math.min(...vetoes.map((o) => (o.at as Date).getTime())))
      : null;
    return [{ kind, at }];
  }
  const suspended = rows.find((o) => o.kind === "suspended");
  if (suspended) return [suspended];
  const live = rows.filter((o) => o.kind === "live");
  if (live.length > 0) return live;
  return rows.filter((o) => o.kind === "pending");
}

/**
 * Step 3b: the END of a tombstoned ledger grant — the last instant of live
 * authority. `stamp` is the tombstone's own timestamp (`revoked_at` /
 * `expires_at`). The grant's status history is replayed in order: a
 * SUSPENDED transition starts a pause, an ACCEPTED / PENDING transition ends
 * it, a row whose statuses are equal (a permissions update) is no
 * transition. If the grant was still paused when it ended, the end is the
 * earlier of the pause start and the stamp; the row's own `suspended_at`
 * bounds it as well. A tombstone transition FROM a pause with no pause
 * start on record leaves the end untimed (null: withheld).
 */
async function ledgerEnd(
  tx: any,
  grant: { id: string; suspendedAt: Date | null },
  stamp: Date | null,
  clock: SessionClock,
): Promise<Date | null> {
  const history: Array<{ fromStatus: string | null; toStatus: string; occurredAt: Date }> = await tx
    .select({
      fromStatus: relationshipStatusHistory.fromStatus,
      toStatus: relationshipStatusHistory.toStatus,
      occurredAt: relationshipStatusHistory.occurredAt,
    })
    .from(relationshipStatusHistory)
    .where(eq(relationshipStatusHistory.grantId, grant.id))
    .orderBy(asc(relationshipStatusHistory.occurredAt), asc(relationshipStatusHistory.id));
  let pausedSince: Date | null = null;
  let endedFromPause = false;
  for (const h of history) {
    const to = (h.toStatus ?? "").toUpperCase();
    const from = (h.fromStatus ?? "").toUpperCase();
    if (to === from) continue;
    if (to === "SUSPENDED") pausedSince = h.occurredAt;
    else if (to === "ACCEPTED" || to === "PENDING") pausedSince = null;
    else if ((to === "REVOKED" || to === "EXPIRED") && from === "SUSPENDED") endedFromPause = true;
  }
  // Step 3c: a pause start read from the history is a DATABASE-DEFAULT stamp
  // in a timezone-less column. It is an instant only when the session clock
  // is UTC; otherwise the pause the grant ended in has no trustworthy start
  // — the row's own `suspended_at` (app-written) may still give one.
  if ((pausedSince != null || endedFromPause) && !(await clock.isUtc())) {
    pausedSince = null;
    endedFromPause = true;
  }
  pausedSince = earliestOf(pausedSince, grant.suspendedAt);
  if (endedFromPause && !pausedSince) return null;
  return earliestOf(pausedSince, stamp) ?? stamp;
}

/**
 * Step 3c of the trace: is the database session's clock UTC?
 *
 * `relationship_status_history.occurred_at` and
 * `learner_access_grants.created_at` are `timestamp` WITHOUT time zone
 * columns filled by `DEFAULT now()`: Postgres stores the writer session's
 * LOCAL wall time, and the driver reads it back as UTC. A stamp the
 * application wrote (`revoked_at`, `suspended_at`, `expires_at`,
 * `accepted_at`, and — since C02 fix round 3 — family-svc's
 * `recordStatusChange` `occurredAt`) is a UTC wall time whatever the
 * session's TimeZone, so those round-trip; a default-filled one is off by
 * the writer session's offset unless that session ran in UTC. Neither
 * service sets a per-connection TimeZone, so this session's setting is the
 * database's default — the same one the writer saw. The check samples the
 * session's UTC offset monthly over the last two years and now: only a
 * zone with NO offset at every sample (UTC and its fixed aliases) makes a
 * default-filled stamp an instant. Anything else — a DST zone, a fixed
 * offset — makes such stamps untrustworthy, and the caller withholds
 * rather than guessing.
 */
export interface SessionClock {
  isUtc: () => Promise<boolean>;
}

/** The session-clock check, asked at most once per resolution. */
function sessionClock(tx: any): SessionClock {
  let memo: Promise<boolean> | null = null;
  return { isUtc: () => (memo ??= sessionClockIsUtc(tx)) };
}

export async function sessionClockIsUtc(tx: any): Promise<boolean> {
  const res: any = await tx.execute(sql`
    SELECT bool_and(extract(timezone FROM t) = 0) AS utc
      FROM (
        SELECT now() AS t
        UNION ALL
        SELECT generate_series(date_trunc('month', now()) - interval '24 months', now(), interval '1 month')
      ) samples
  `);
  const row = (res.rows ?? res)[0];
  return row?.utc === true;
}

export interface ResolveOptions {
  now?: Date;
  /**
   * Take a SHARE lock on the relationship rows read (never on the learner
   * row — see step 1). Used by the send path so a concurrent revocation (an
   * UPDATE on one of these rows) commits strictly before or strictly after
   * the message insert — never in between the check and the write.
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
  const clock = sessionClock(tx);
  if (!isTenantContextId(learnerId) || !isTenantContextId(userId)) {
    return { state: "absent", learnerMissing: true };
  }

  // 1 + 2 — the learner row (never locked) and its inherent relationships.
  const [learner] = await tx
    .select({ parentId: learners.parentId, userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) {
    return { state: "absent", learnerMissing: true };
  }
  const outcomes: Outcome[] = [];
  if (learner.parentId === userId) outcomes.push({ kind: "live", relationship: "guardian", permissions: [] });
  if (learner.userId === userId) outcomes.push({ kind: "live", relationship: "self", permissions: [] });
  // The guardian kind's rows from both stores, reduced together (step 4b).
  const guardianRows: Outcome[] = [];
  const emit = (relationship: MessagingRelationship | null, o: Outcome) =>
    (relationship === "guardian" ? guardianRows : outcomes).push(o);

  // 3 — the grants ledger, every status. For the teacher / caregiver /
  // therapist kinds a live-status row or a tombstone covers its kind
  // (canonical precedence, family-svc lib/policy.ts step 2 / 3b); a DRAFT /
  // DECLINED / CANCELLED row covers nothing. Guardian rows are never
  // "coverage": they meet the learner_parents seats in step 4b.
  const ledgerRows: Array<{
    id: string;
    relationship: string;
    status: string;
    expiresAt: Date | null;
    revokedAt: Date | null;
    suspendedAt: Date | null;
    createdAt: Date | null;
  }> = await lock(
    tx
      .select({
        id: learnerAccessGrants.id,
        relationship: learnerAccessGrants.relationship,
        status: learnerAccessGrants.status,
        expiresAt: learnerAccessGrants.expiresAt,
        revokedAt: learnerAccessGrants.revokedAt,
        suspendedAt: learnerAccessGrants.suspendedAt,
        createdAt: learnerAccessGrants.createdAt,
      })
      .from(learnerAccessGrants)
      .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.userId, userId))),
  );
  const covered = new Set<string>();
  const liveGrantIds: string[] = [];
  const liveGrantRelationship = new Map<string, MessagingRelationship>();
  for (const g of ledgerRows) {
    const relationship = kindToRelationship(g.relationship);
    const status = g.status.toUpperCase();
    const timeExpired = g.expiresAt != null && g.expiresAt.getTime() <= now.getTime();
    if (status === "REVOKED") {
      covered.add(g.relationship);
      emit(relationship, { kind: "revoked", at: await ledgerEnd(tx, g, g.revokedAt ?? null, clock) });
    } else if (status === "EXPIRED" || (LEDGER_LIVE_STATUSES.has(status) && timeExpired)) {
      covered.add(g.relationship);
      emit(relationship, { kind: "expired", at: await ledgerEnd(tx, g, g.expiresAt ?? null, clock) });
    } else if (status === "ACCEPTED") {
      covered.add(g.relationship);
      if (!relationship) continue;
      liveGrantIds.push(g.id);
      liveGrantRelationship.set(g.id, relationship);
    } else if (status === "SUSPENDED") {
      covered.add(g.relationship);
      emit(relationship, { kind: "suspended", since: g.suspendedAt ?? null });
    } else if (status === "PENDING") {
      covered.add(g.relationship);
      // The invitation's `created_at` is a database-default stamp in a
      // timezone-less column (step 3c): an instant only under a UTC session
      // clock, otherwise unknown — and an unknown bound withholds.
      const since = g.createdAt != null && (await clock.isUtc()) ? g.createdAt : null;
      emit(relationship, { kind: "pending", since });
    }
    // DRAFT / DECLINED / CANCELLED: an invitation that never became a
    // relationship — neither a grant nor a tombstone, so no coverage.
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
      const relationship = liveGrantRelationship.get(id)!;
      emit(relationship, { kind: "live", relationship, permissions: permsByGrant.get(id) ?? [] });
    }
  }

  // 4b — the guardian seats, read UNCONDITIONALLY (the two-store rule).
  const parentRows = await lock(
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
  for (const r of parentRows) {
    const o = guardianSeatOutcome(r);
    if (o) guardianRows.push(o);
  }
  outcomes.push(...reduceGuardian(guardianRows));

  // 4 — legacy links for the kinds the ledger does not cover.
  const teacherRows = await lock(
    tx
      .select({
        status: learnerTeachers.status,
        source: learnerTeachers.source,
        acceptedAt: learnerTeachers.acceptedAt,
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
          acceptedAt: learnerCaregivers.acceptedAt,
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
        acceptedAt: learnerTherapists.acceptedAt,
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
  const pending = outcomes.filter((o): o is Extract<Outcome, { kind: "pending" }> => o.kind === "pending");
  if (pending.length > 0) {
    // The earliest unanswered invitation is when the ledger took the
    // relationship over from whatever stood before it.
    const stamped = pending.filter((o) => o.since != null).map((o) => (o.since as Date).getTime());
    const since = pending.every((o) => o.since != null) ? new Date(Math.min(...stamped, now.getTime())) : null;
    return { state: "pending", since };
  }
  const ended = outcomes.filter(
    (o): o is Extract<Outcome, { kind: "revoked" | "expired" }> => o.kind === "revoked" || o.kind === "expired",
  );
  if (ended.length === 0) {
    return { state: "absent", learnerMissing: false };
  }
  const reason: RecordedAccessEndReason = ended.some((o) => o.kind === "revoked") ? "access_revoked" : "access_expired";
  let endedAt: Date | null = null;
  if (ended.every((o) => o.at != null)) {
    // Step 7: the LATEST end — the instant the last live relationship ended.
    const latest = Math.max(...ended.map((o) => (o.at as Date).getTime()));
    endedAt = new Date(Math.min(latest, now.getTime()));
  }
  return { state: "ended", reason, endedAt };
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
