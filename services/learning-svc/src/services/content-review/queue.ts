/**
 * Qualified review capacity — the reviewer registry and the leased review
 * queue (migration 0389) on top of the append-only human review record.
 *
 *   registry  `content_reviewers`: the humans work can be routed to, with
 *             qualifications, subjects and a capacity cap, each bound to
 *             the reviewer's own user account (0451; never the registering
 *             admin's). Registering a person grants nothing; only their
 *             recorded review does, and only they can record it. An entry
 *             with no bound account (registered before 0451) is never
 *             eligible for a lease.
 *   queue     every reviewable item that is not `reviewed` × every required
 *             reviewer group it is still missing. A group is in one state:
 *             `assigned` (an unexpired lease), `unassigned`,
 *             `no_qualified_reviewer` (nobody registered, active, qualified
 *             for the subject and under capacity — reported, never guessed
 *             past) or `escalated` (leases expired repeatedly).
 *   leases    `content_review_assignments`: one active lease per (item,
 *             version, group), enforced by a partial unique index, so two
 *             operators cannot double-assign. Expiry is applied by
 *             `sweepExpiredAssignments` (called on every queue read and
 *             review write, and exported for a scheduler); expiry returns the
 *             group to the queue and, at ESCALATE_AFTER_EXPIRIES, flags it.
 *   decisions recording a review completes the reviewer's matching lease; a
 *             review that would satisfy a group leased to SOMEONE ELSE is
 *             refused unless the operator overrides (the lease is then
 *             superseded, with the reason kept).
 *
 * No path here approves anything: a pending item stays pending, and the
 * learner-facing consumers (e.g. cross-domain relations) keep treating it as
 * unreviewed until a qualified human's decision is recorded.
 */
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { contentReviewAssignments, contentReviewers, learningContentReviews } from "@aivo/db";
import { REVIEWER_QUALIFICATIONS, type ContentReviewKind, type RequiredReviewGroup, type ReviewableItem, type ReviewerQualification } from "./registry.js";
import { deriveItemState, loadReviewerSubjects, type ReviewerRegistry } from "./status.js";
import { emptyCounts, notifyAssigned, notifyEscalated, notifyExpiringLeases, type NotificationCounts } from "./notifications.js";

export const DEFAULT_LEASE_DAYS = 7;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ESCALATE_AFTER_EXPIRIES = 2;
const DAY = 86_400_000;

export interface ReviewerInput {
  reviewerId: string;
  /** The reviewer's own user account: the only caller who may record reviews as this reviewer. */
  userId: string;
  reviewerName: string;
  qualifications: ReviewerQualification[];
  qualificationDetail: string;
  subjectKeys: string[];
  maxOpenAssignments: number;
  active: boolean;
  /** Where lease notifications go; null → reviewerId if it is an address. */
  contactEmail: string | null;
}

export function validateReviewerInput(b: Record<string, any>): ReviewerInput | string[] {
  const fields: string[] = [];
  const quals = Array.isArray(b.qualifications) ? b.qualifications.filter((q: unknown) => (REVIEWER_QUALIFICATIONS as readonly unknown[]).includes(q)) : [];
  if (typeof b.reviewerId !== "string" || b.reviewerId.trim().length < 3 || b.reviewerId.length > 255) fields.push("reviewerId");
  if (typeof b.userId !== "string" || !UUID_RE.test(b.userId)) fields.push("userId");
  if (typeof b.reviewerName !== "string" || !b.reviewerName.trim() || b.reviewerName.length > 200) fields.push("reviewerName");
  if (!quals.length || quals.length !== (b.qualifications?.length ?? -1)) fields.push("qualifications");
  if (typeof b.qualificationDetail !== "string" || b.qualificationDetail.trim().length < 3 || b.qualificationDetail.length > 300) fields.push("qualificationDetail");
  const subjects = Array.isArray(b.subjectKeys) ? b.subjectKeys.filter((s: unknown) => typeof s === "string" && /^[a-z][a-z-]{1,40}$/.test(s as string)) : [];
  if (b.subjectKeys !== undefined && subjects.length !== (b.subjectKeys?.length ?? -1)) fields.push("subjectKeys");
  const max = b.maxOpenAssignments ?? 5;
  if (!Number.isInteger(max) || max < 1 || max > 100) fields.push("maxOpenAssignments");
  const contact = b.contactEmail === undefined || b.contactEmail === null || b.contactEmail === "" ? null : b.contactEmail;
  if (contact !== null && (typeof contact !== "string" || contact.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim()))) fields.push("contactEmail");
  if (fields.length) return fields;
  return {
    reviewerId: b.reviewerId.trim(),
    userId: b.userId.toLowerCase(),
    reviewerName: b.reviewerName.trim(),
    qualifications: quals,
    qualificationDetail: b.qualificationDetail.trim(),
    subjectKeys: subjects,
    maxOpenAssignments: max,
    active: b.active !== false,
    contactEmail: contact === null ? null : contact.trim(),
  };
}

export async function upsertReviewer(db: any, input: ReviewerInput, actorUserId: string) {
  const [row] = await db
    .insert(contentReviewers)
    .values({ ...input, registeredByUserId: actorUserId })
    .onConflictDoUpdate({
      target: contentReviewers.reviewerId,
      set: {
        userId: input.userId,
        // The latest registering admin (0451: never the bound account itself).
        registeredByUserId: actorUserId,
        reviewerName: input.reviewerName,
        qualifications: input.qualifications,
        qualificationDetail: input.qualificationDetail,
        subjectKeys: input.subjectKeys,
        maxOpenAssignments: input.maxOpenAssignments,
        active: input.active,
        contactEmail: input.contactEmail,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row;
}

/**
 * Expire stale leases; flag escalation once a group's leases expired
 * ESCALATE_AFTER_EXPIRIES times (the flag and its operator notice commit
 * together); announce leases that end soon (once per lease).
 */
export async function sweepExpiredAssignments(db: any, now: Date = new Date()): Promise<{ expired: number; escalated: number; notifications: NotificationCounts }> {
  const notifications = emptyCounts();
  const expired: Array<Record<string, any>> = await db
    .update(contentReviewAssignments)
    .set({ status: "expired", statusReason: "lease_expired", updatedAt: now })
    .where(and(eq(contentReviewAssignments.status, "assigned"), lt(contentReviewAssignments.leaseExpiresAt, now)))
    .returning();
  let escalated = 0;
  for (const row of expired) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(contentReviewAssignments)
      .where(
        and(
          eq(contentReviewAssignments.contentKind, row.contentKind),
          eq(contentReviewAssignments.contentKey, row.contentKey),
          eq(contentReviewAssignments.contentVersion, row.contentVersion),
          eq(contentReviewAssignments.groupId, row.groupId),
          eq(contentReviewAssignments.status, "expired"),
        ),
      );
    if (n >= ESCALATE_AFTER_EXPIRIES) {
      const sent = await db.transaction(async (tx: any) => {
        const [flagged] = await tx.update(contentReviewAssignments).set({ escalated: true }).where(eq(contentReviewAssignments.id, row.id)).returning();
        return notifyEscalated(tx, flagged, n);
      });
      if (sent === "enqueued") notifications.escalated += 1;
      else notifications.unrouted += 1;
      escalated += 1;
    }
  }
  const soon = await notifyExpiringLeases(db, now);
  notifications.expiring += soon.expiring;
  notifications.unrouted += soon.unrouted;
  return { expired: expired.length, escalated, notifications };
}

type ReviewerRow = typeof contentReviewers.$inferSelect;
type AssignmentRow = typeof contentReviewAssignments.$inferSelect;

/** The registry rows as the review gate reads them (status.ts). */
function registryOf(reviewers: readonly ReviewerRow[]): ReviewerRegistry {
  return new Map(
    reviewers.map((r) => [
      r.reviewerId,
      {
        userId: r.userId ?? null,
        active: r.active === true,
        qualifications: Array.isArray(r.qualifications) ? (r.qualifications as string[]) : [],
        subjectKeys: Array.isArray(r.subjectKeys) ? (r.subjectKeys as string[]) : [],
      },
    ]),
  );
}

function qualifies(reviewer: ReviewerRow, group: RequiredReviewGroup): boolean {
  const quals = (reviewer.qualifications as string[]) ?? [];
  const subjects = (reviewer.subjectKeys as string[]) ?? [];
  // An entry with no bound account cannot record the review it would be leased.
  if (!reviewer.active || !reviewer.userId || !quals.some((q) => (group.anyOf as readonly string[]).includes(q))) return false;
  // A subject group needs a reviewer explicitly registered for that subject.
  return !group.subjectKey || subjects.includes(group.subjectKey);
}

export type GroupQueueState = "assigned" | "unassigned" | "no_qualified_reviewer" | "escalated";

export interface QueueGroup {
  groupId: string;
  label: string;
  state: GroupQueueState;
  assignment: { id: string; reviewerId: string; leaseExpiresAt: string; attempt: number } | null;
  eligibleReviewers: number;
  expiredLeases: number;
}

export interface QueueItem {
  kind: ContentReviewKind;
  key: string;
  version: number;
  digest: string;
  title: string;
  groups: QueueGroup[];
}

/** The queue for the given items (callers pass the item set they care about). */
export async function buildQueue(db: any, items: readonly ReviewableItem[], now: Date = new Date()): Promise<QueueItem[]> {
  if (!items.length) return [];
  const kinds = [...new Set(items.map((i) => i.kind))];
  const keys = [...new Set(items.map((i) => i.key))];
  const reviews = await db.select().from(learningContentReviews).where(and(inArray(learningContentReviews.contentKind, kinds), inArray(learningContentReviews.contentKey, keys)));
  const assignments: AssignmentRow[] = await db
    .select()
    .from(contentReviewAssignments)
    .where(and(inArray(contentReviewAssignments.contentKind, kinds), inArray(contentReviewAssignments.contentKey, keys)));
  const reviewers: ReviewerRow[] = await db.select().from(contentReviewers);
  const subjects = registryOf(reviewers);
  const openByReviewer = new Map<string, number>();
  for (const a of await db.select({ reviewerId: contentReviewAssignments.reviewerId }).from(contentReviewAssignments).where(eq(contentReviewAssignments.status, "assigned"))) {
    openByReviewer.set(a.reviewerId, (openByReviewer.get(a.reviewerId) ?? 0) + 1);
  }
  const out: QueueItem[] = [];
  for (const item of items) {
    const state = deriveItemState(item, reviews, subjects);
    if (state.status === "reviewed") continue;
    const mine = assignments.filter((a) => a.contentKind === item.kind && a.contentKey === item.key && a.contentVersion === item.version);
    const groups: QueueGroup[] = item.requiredGroups
      .filter((g) => state.missingGroups.includes(g.id) || state.changesRequested.length > 0)
      .map((g) => {
        const forGroup = mine.filter((a) => a.groupId === g.id);
        const active = forGroup.find((a) => a.status === "assigned" && a.leaseExpiresAt.getTime() >= now.getTime()) ?? null;
        const expiredLeases = forGroup.filter((a) => a.status === "expired").length;
        const eligible = reviewers.filter((r) => qualifies(r, g) && (openByReviewer.get(r.reviewerId) ?? 0) < r.maxOpenAssignments).length;
        const groupState: GroupQueueState = active
          ? "assigned"
          : forGroup.some((a) => a.escalated)
            ? "escalated"
            : eligible === 0
              ? "no_qualified_reviewer"
              : "unassigned";
        return {
          groupId: g.id,
          label: g.label,
          state: groupState,
          assignment: active ? { id: active.id, reviewerId: active.reviewerId, leaseExpiresAt: active.leaseExpiresAt.toISOString(), attempt: active.attempt } : null,
          eligibleReviewers: eligible,
          expiredLeases,
        };
      });
    out.push({ kind: item.kind, key: item.key, version: item.version, digest: item.digest, title: item.title, groups });
  }
  return out;
}

export type AssignResult =
  | { status: "assigned"; assignment: AssignmentRow }
  | { status: "already_assigned"; assignment: AssignmentRow }
  | { status: "no_qualified_reviewer" }
  | { status: "reviewer_not_eligible" }
  | { status: "group_not_pending" };

/** Lease one missing group of one item to a qualified, available reviewer. */
export async function assignReview(
  db: any,
  input: { item: ReviewableItem; groupId: string; reviewerId?: string | null; actorUserId: string | null; now?: Date; leaseDays?: number },
): Promise<AssignResult> {
  const now = input.now ?? new Date();
  await sweepExpiredAssignments(db, now);
  const group = input.item.requiredGroups.find((g) => g.id === input.groupId);
  if (!group) return { status: "group_not_pending" };
  const reviews = await db
    .select()
    .from(learningContentReviews)
    .where(and(eq(learningContentReviews.contentKind, input.item.kind), eq(learningContentReviews.contentKey, input.item.key)));
  const state = deriveItemState(input.item, reviews, await loadReviewerSubjects(db));
  if (state.status === "reviewed" || (!state.missingGroups.includes(group.id) && state.changesRequested.length === 0)) return { status: "group_not_pending" };

  const scope = and(
    eq(contentReviewAssignments.contentKind, input.item.kind),
    eq(contentReviewAssignments.contentKey, input.item.key),
    eq(contentReviewAssignments.contentVersion, input.item.version),
    eq(contentReviewAssignments.groupId, group.id),
  );
  const [active] = await db.select().from(contentReviewAssignments).where(and(scope, eq(contentReviewAssignments.status, "assigned"))).limit(1);
  if (active) return { status: "already_assigned", assignment: active };

  const reviewers: ReviewerRow[] = await db.select().from(contentReviewers).where(eq(contentReviewers.active, true));
  const open = new Map<string, number>();
  for (const a of await db.select({ reviewerId: contentReviewAssignments.reviewerId }).from(contentReviewAssignments).where(eq(contentReviewAssignments.status, "assigned"))) {
    open.set(a.reviewerId, (open.get(a.reviewerId) ?? 0) + 1);
  }
  const eligible = reviewers
    .filter((r) => qualifies(r, group) && (open.get(r.reviewerId) ?? 0) < r.maxOpenAssignments)
    .sort((a, b) => (open.get(a.reviewerId) ?? 0) - (open.get(b.reviewerId) ?? 0) || a.createdAt.getTime() - b.createdAt.getTime());
  let chosen: ReviewerRow | undefined;
  if (input.reviewerId) {
    chosen = eligible.find((r) => r.reviewerId === input.reviewerId);
    if (!chosen) return { status: "reviewer_not_eligible" };
  } else {
    chosen = eligible[0];
    if (!chosen) return { status: "no_qualified_reviewer" };
  }
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(contentReviewAssignments).where(scope);
  // The lease and its "assigned" notice commit together.
  const rows: AssignmentRow[] = await db.transaction(async (tx: any) => {
    const inserted: AssignmentRow[] = await tx
      .insert(contentReviewAssignments)
      .values({
        contentKind: input.item.kind,
        contentKey: input.item.key,
        contentVersion: input.item.version,
        contentDigest: input.item.digest,
        groupId: group.id,
        reviewerId: chosen.reviewerId,
        status: "assigned",
        leaseExpiresAt: new Date(now.getTime() + (input.leaseDays ?? DEFAULT_LEASE_DAYS) * DAY),
        assignedByUserId: input.actorUserId,
        attempt: n + 1,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted[0]) await notifyAssigned(tx, inserted[0]);
    return inserted;
  });
  if (rows.length === 0) {
    // A concurrent assignment won the partial unique index.
    const [winner] = await db.select().from(contentReviewAssignments).where(and(scope, eq(contentReviewAssignments.status, "assigned"))).limit(1);
    return { status: "already_assigned", assignment: winner };
  }
  return { status: "assigned", assignment: rows[0] };
}

export async function releaseAssignment(db: any, id: string, reason: string, now: Date = new Date()): Promise<AssignmentRow | null> {
  const [row] = await db
    .update(contentReviewAssignments)
    .set({ status: "released", statusReason: reason.slice(0, 200), updatedAt: now })
    .where(and(eq(contentReviewAssignments.id, id), eq(contentReviewAssignments.status, "assigned")))
    .returning();
  return row ?? null;
}

/** Groups of `item` that `qualification` could satisfy and that are leased to someone else. */
export async function conflictingLeases(db: any, item: ReviewableItem, reviewerId: string, qualification: string, now: Date = new Date()): Promise<AssignmentRow[]> {
  const groups = item.requiredGroups.filter((g) => (g.anyOf as readonly string[]).includes(qualification)).map((g) => g.id);
  if (!groups.length) return [];
  const rows: AssignmentRow[] = await db
    .select()
    .from(contentReviewAssignments)
    .where(
      and(
        eq(contentReviewAssignments.contentKind, item.kind),
        eq(contentReviewAssignments.contentKey, item.key),
        eq(contentReviewAssignments.contentVersion, item.version),
        eq(contentReviewAssignments.status, "assigned"),
        inArray(contentReviewAssignments.groupId, groups),
      ),
    );
  const held = rows.filter((r) => r.leaseExpiresAt.getTime() >= now.getTime());
  // The reviewer's own lease on any of these groups is not a conflict.
  if (held.some((r) => r.reviewerId === reviewerId)) return [];
  return held;
}

/** After a review is recorded: complete the reviewer's leases it satisfies; supersede overridden ones. */
export async function settleAssignmentsForReview(
  db: any,
  input: { item: ReviewableItem; reviewerId: string; qualification: string; reviewId: string; overridden: readonly AssignmentRow[]; now?: Date },
): Promise<{ completed: number; superseded: number }> {
  const now = input.now ?? new Date();
  const groups = input.item.requiredGroups.filter((g) => (g.anyOf as readonly string[]).includes(input.qualification)).map((g) => g.id);
  let completed = 0;
  if (groups.length) {
    const done = await db
      .update(contentReviewAssignments)
      .set({ status: "completed", completedReviewId: input.reviewId, statusReason: "review_recorded", updatedAt: now })
      .where(
        and(
          eq(contentReviewAssignments.contentKind, input.item.kind),
          eq(contentReviewAssignments.contentKey, input.item.key),
          eq(contentReviewAssignments.contentVersion, input.item.version),
          eq(contentReviewAssignments.status, "assigned"),
          eq(contentReviewAssignments.reviewerId, input.reviewerId),
          inArray(contentReviewAssignments.groupId, groups),
        ),
      )
      .returning({ id: contentReviewAssignments.id });
    completed = done.length;
  }
  let superseded = 0;
  for (const a of input.overridden) {
    const rows = await db
      .update(contentReviewAssignments)
      .set({ status: "superseded", statusReason: `review_recorded_by_override:${input.reviewId}`, updatedAt: now })
      .where(and(eq(contentReviewAssignments.id, a.id), eq(contentReviewAssignments.status, "assigned")))
      .returning({ id: contentReviewAssignments.id });
    superseded += rows.length;
  }
  return { completed, superseded };
}
