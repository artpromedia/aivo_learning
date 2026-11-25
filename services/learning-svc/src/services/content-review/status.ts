/**
 * Effective review status of a reviewable item, derived from the human
 * review record (`learning_content_reviews`, migration 0330).
 *
 * An item is `reviewed` only when, for its CURRENT version and digest:
 *   - every required reviewer-qualification group holds an approval from a
 *     DIFFERENT person whose latest decision is `approved`, and
 *   - no reviewer's latest decision is `changes_requested`.
 * Reviews of an older version or a different digest never count, so an edit
 * to the content returns it to `draft_pending_review` without anyone having
 * to remember to flip a flag. Shipped code never claims `reviewed` on its own.
 *
 * Reviewer identity (migration 0451). An approval counts only when it is
 * VERIFIED: it was recorded by the reviewer's own authenticated account
 * (`reviewer_user_id` = `recorded_by_user_id`), that account is the one bound
 * to the reviewer's entry in the `content_reviewers` registry, the entry is
 * active, and it holds the qualification the approval claims (and, for a
 * group that names a subject, that subject). This is evaluated on every
 * read, so deactivating a reviewer or removing a qualification stops their
 * approvals counting at once. Rows recorded before 0451 carry no
 * `reviewer_user_id`: their approvals never count and are reported under
 * `uncountedApprovals` (reason `identity_not_verified`); nothing backfills
 * them. A change request is NOT discarded for an unverified identity: it
 * keeps the item in draft (fail closed), as before.
 */
import { and, eq, inArray } from "drizzle-orm";
import { contentReviewers, learningContentReviews } from "@aivo/db";
import { findReviewableItem, listReviewableItems, type ContentReviewKind, type ReviewableItem } from "./registry.js";

export type EffectiveReviewStatus = "reviewed" | "draft_pending_review";

/**
 * Why an approval on the current digest does not count:
 *   identity_not_verified   recorded without the reviewer's own account
 *                           (every row recorded before migration 0451), or by
 *                           an account other than the reviewer's;
 *   reviewer_not_registered the reviewer id has no registry entry, or the
 *                           entry is bound to a different account;
 *   reviewer_inactive       the registry entry is deactivated;
 *   qualification_not_held  the entry does not hold the claimed qualification.
 */
export type UncountedApprovalReason = "identity_not_verified" | "reviewer_not_registered" | "reviewer_inactive" | "qualification_not_held";

export interface ItemReviewState {
  kind: ContentReviewKind;
  key: string;
  version: number;
  digest: string;
  status: EffectiveReviewStatus;
  satisfiedGroups: string[];
  missingGroups: string[];
  changesRequested: Array<{ reviewerName: string; qualification: string; notes: string | null; reviewedAt: string }>;
  /** Verified approvals on the current digest (the only ones the gate counts). */
  approvals: Array<{ reviewerName: string; qualification: string; qualificationDetail: string; reviewedAt: string }>;
  /** Approvals on the current digest the gate does not count, and why (0451). */
  uncountedApprovals: Array<{ reviewerName: string; qualification: string; reviewedAt: string; reason: UncountedApprovalReason }>;
}

type ReviewRow = typeof learningContentReviews.$inferSelect;

/** One registry entry as the gate reads it. */
export interface RegisteredReviewer {
  userId: string | null;
  active: boolean;
  qualifications: readonly string[];
  subjectKeys: readonly string[];
}

/**
 * Reviewer id → registry entry (`content_reviewers`). Named for its original
 * use (subject routing); since 0451 it also carries the bound account, the
 * active flag and the qualifications every counted approval is checked
 * against. An empty map counts no approval at all (fail closed).
 */
export type ReviewerSubjects = ReadonlyMap<string, RegisteredReviewer>;
export type ReviewerRegistry = ReviewerSubjects;

export async function loadReviewerSubjects(db: any): Promise<ReviewerSubjects> {
  try {
    const rows: Array<{ reviewerId: string; userId: string | null; subjectKeys: unknown; qualifications: unknown; active: boolean }> = await db
      .select({
        reviewerId: contentReviewers.reviewerId,
        userId: contentReviewers.userId,
        subjectKeys: contentReviewers.subjectKeys,
        qualifications: contentReviewers.qualifications,
        active: contentReviewers.active,
      })
      .from(contentReviewers);
    return new Map(
      rows.map((r) => [
        r.reviewerId,
        {
          userId: r.userId ?? null,
          active: r.active === true,
          qualifications: Array.isArray(r.qualifications) ? (r.qualifications as string[]) : [],
          subjectKeys: Array.isArray(r.subjectKeys) ? (r.subjectKeys as string[]) : [],
        },
      ]),
    );
  } catch {
    return new Map(); // unreadable registry → no approval counts (fail closed)
  }
}
export const loadReviewerRegistry = loadReviewerSubjects;

/** Why an approval row does not count, or null when it is verified. */
export function approvalProblem(row: ReviewRow, registry: ReviewerRegistry): UncountedApprovalReason | null {
  if (!row.reviewerUserId || row.reviewerUserId !== row.recordedByUserId) return "identity_not_verified";
  const entry = registry.get(row.reviewerId);
  if (!entry || entry.userId !== row.reviewerUserId) return "reviewer_not_registered";
  if (!entry.active) return "reviewer_inactive";
  if (!entry.qualifications.includes(row.reviewerQualification)) return "qualification_not_held";
  return null;
}

/**
 * Each reviewer's latest decision on the item's CURRENT version and digest:
 * the latest signing time, then the latest recording time.
 */
export function latestDecisionsByReviewer(item: ReviewableItem, rows: readonly ReviewRow[]): ReviewRow[] {
  const latestByReviewer = new Map<string, ReviewRow>();
  for (const r of rows) {
    if (r.contentKind !== item.kind || r.contentKey !== item.key || r.contentVersion !== item.version || r.contentDigest !== item.digest) continue;
    const prior = latestByReviewer.get(r.reviewerId);
    const later = !prior || r.reviewedAt.getTime() > prior.reviewedAt.getTime() || (r.reviewedAt.getTime() === prior.reviewedAt.getTime() && r.recordedAt.getTime() > prior.recordedAt.getTime());
    if (later) latestByReviewer.set(r.reviewerId, r);
  }
  return [...latestByReviewer.values()];
}

/**
 * Every required group needs its own person: groups are matched to verified
 * approvals one-to-one by account (a maximum bipartite matching, groups in
 * their listed order), so one reviewer never covers two groups, even one who
 * holds both qualifications. A group that names a `subjectKey` takes only a
 * reviewer registered for that subject.
 */
export function deriveItemState(item: ReviewableItem, rows: readonly ReviewRow[], registry: ReviewerRegistry = new Map()): ItemReviewState {
  const latest = latestDecisionsByReviewer(item, rows);
  const approved = latest.filter((r) => r.decision === "approved");
  const approvals = approved.filter((r) => approvalProblem(r, registry) === null);
  const uncounted = approved.filter((r) => approvalProblem(r, registry) !== null);
  const changes = latest.filter((r) => r.decision === "changes_requested");

  const people = [...new Set(approvals.map((a) => a.reviewerUserId as string))];
  const fits = (group: ReviewableItem["requiredGroups"][number], person: string) =>
    approvals.some(
      (a) =>
        a.reviewerUserId === person &&
        (group.anyOf as readonly string[]).includes(a.reviewerQualification) &&
        (!group.subjectKey || (registry.get(a.reviewerId)?.subjectKeys ?? []).includes(group.subjectKey)),
    );
  const coveredBy = new Map<string, number>(); // person → index of the group they cover
  const cover = (gi: number, seen: Set<string>): boolean => {
    for (const person of people) {
      if (seen.has(person) || !fits(item.requiredGroups[gi], person)) continue;
      seen.add(person);
      const held = coveredBy.get(person);
      if (held === undefined || cover(held, seen)) {
        coveredBy.set(person, gi);
        return true;
      }
    }
    return false;
  };
  item.requiredGroups.forEach((_, gi) => cover(gi, new Set()));
  const covered = new Set(coveredBy.values());
  const satisfied = item.requiredGroups.filter((_, gi) => covered.has(gi)).map((g) => g.id);
  const missing = item.requiredGroups.map((g) => g.id).filter((id) => !satisfied.includes(id));
  return {
    kind: item.kind,
    key: item.key,
    version: item.version,
    digest: item.digest,
    status: missing.length === 0 && changes.length === 0 ? "reviewed" : "draft_pending_review",
    satisfiedGroups: satisfied,
    missingGroups: missing,
    changesRequested: changes.map((r) => ({ reviewerName: r.reviewerName, qualification: r.reviewerQualification, notes: r.notes ?? null, reviewedAt: r.reviewedAt.toISOString() })),
    approvals: approvals.map((r) => ({ reviewerName: r.reviewerName, qualification: r.reviewerQualification, qualificationDetail: r.qualificationDetail, reviewedAt: r.reviewedAt.toISOString() })),
    uncountedApprovals: uncounted.map((r) => ({ reviewerName: r.reviewerName, qualification: r.reviewerQualification, reviewedAt: r.reviewedAt.toISOString(), reason: approvalProblem(r, registry)! })),
  };
}

/**
 * Every reviewable item's state and each reviewer's latest decision on its
 * current digest, from one read of the review table. The decisions name
 * reviewers, so only operator surfaces may return them.
 */
export async function listItemReviewRecords(db: any): Promise<Array<{ item: ReviewableItem; state: ItemReviewState; latest: ReviewRow[]; registry: ReviewerRegistry }>> {
  const items = listReviewableItems();
  const rows: ReviewRow[] = await db.select().from(learningContentReviews);
  const registry = await loadReviewerSubjects(db);
  return items.map((item) => ({ item, state: deriveItemState(item, rows, registry), latest: latestDecisionsByReviewer(item, rows), registry }));
}

/** One item's effective status (unknown items are never reviewed). */
export async function effectiveReviewStatus(db: any, kind: ContentReviewKind, key: string): Promise<EffectiveReviewStatus> {
  const item = findReviewableItem(kind, key);
  if (!item || !db) return "draft_pending_review";
  const rows: ReviewRow[] = await db
    .select()
    .from(learningContentReviews)
    .where(and(eq(learningContentReviews.contentKind, kind), eq(learningContentReviews.contentKey, key), eq(learningContentReviews.contentVersion, item.version)));
  return deriveItemState(item, rows, await loadReviewerSubjects(db)).status;
}

/** Status lookup for a set of items of one kind (capability matrix, debrief). */
export async function reviewStatusesFor(db: any, kind: ContentReviewKind, keys: readonly string[]): Promise<Map<string, EffectiveReviewStatus>> {
  const out = new Map<string, EffectiveReviewStatus>(keys.map((k) => [k, "draft_pending_review" as const]));
  if (!db || !keys.length) return out;
  const rows: ReviewRow[] = await db
    .select()
    .from(learningContentReviews)
    .where(and(eq(learningContentReviews.contentKind, kind), inArray(learningContentReviews.contentKey, [...keys])));
  const subjects = await loadReviewerSubjects(db);
  for (const key of keys) {
    const item = findReviewableItem(kind, key);
    if (item) out.set(key, deriveItemState(item, rows, subjects).status);
  }
  return out;
}
