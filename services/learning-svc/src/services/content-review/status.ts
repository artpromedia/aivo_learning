/**
 * Effective review status of a reviewable item, derived from the human
 * review record (`learning_content_reviews`, migration 0330).
 *
 * An item is `reviewed` only when, for its CURRENT version and digest:
 *   - every required reviewer-qualification group holds at least one
 *     approval from a reviewer whose latest decision is `approved`, and
 *   - no reviewer's latest decision is `changes_requested`.
 * Reviews of an older version or a different digest never count, so an edit
 * to the content returns it to `draft_pending_review` without anyone having
 * to remember to flip a flag. Shipped code never claims `reviewed` on its own.
 */
import { and, eq, inArray } from "drizzle-orm";
import { contentReviewers, learningContentReviews } from "@aivo/db";
import { findReviewableItem, listReviewableItems, type ContentReviewKind, type ReviewableItem } from "./registry.js";

export type EffectiveReviewStatus = "reviewed" | "draft_pending_review";

export interface ItemReviewState {
  kind: ContentReviewKind;
  key: string;
  version: number;
  digest: string;
  status: EffectiveReviewStatus;
  satisfiedGroups: string[];
  missingGroups: string[];
  changesRequested: Array<{ reviewerName: string; qualification: string; notes: string | null; reviewedAt: string }>;
  approvals: Array<{ reviewerName: string; qualification: string; qualificationDetail: string; reviewedAt: string }>;
}

type ReviewRow = typeof learningContentReviews.$inferSelect;

/**
 * Reviewer id → subjects the reviewer is registered for (`content_reviewers`).
 * Only groups that name a `subjectKey` consult it.
 */
export type ReviewerSubjects = ReadonlyMap<string, readonly string[]>;

export async function loadReviewerSubjects(db: any): Promise<ReviewerSubjects> {
  try {
    const rows: Array<{ reviewerId: string; subjectKeys: unknown; active: boolean }> = await db
      .select({ reviewerId: contentReviewers.reviewerId, subjectKeys: contentReviewers.subjectKeys, active: contentReviewers.active })
      .from(contentReviewers);
    return new Map(rows.map((r) => [r.reviewerId, Array.isArray(r.subjectKeys) ? (r.subjectKeys as string[]) : []]));
  } catch {
    return new Map(); // unreadable registry → subject groups stay unsatisfied (fail closed)
  }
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
 * A group that names a `subjectKey` is satisfied only by an approval from a
 * reviewer REGISTERED for that subject, and two subject groups need two
 * different reviewers (a cross-domain relation needs both subjects' eyes).
 * Groups without a subject keep the original qualification-only rule.
 */
export function deriveItemState(item: ReviewableItem, rows: readonly ReviewRow[], reviewerSubjects: ReviewerSubjects = new Map()): ItemReviewState {
  const latest = latestDecisionsByReviewer(item, rows);
  const approvals = latest.filter((r) => r.decision === "approved");
  const changes = latest.filter((r) => r.decision === "changes_requested");
  const usedForSubject = new Set<string>();
  const satisfied: string[] = [];
  for (const g of item.requiredGroups) {
    const qualified = approvals.filter((a) => (g.anyOf as readonly string[]).includes(a.reviewerQualification));
    if (!g.subjectKey) {
      if (qualified.length) satisfied.push(g.id);
      continue;
    }
    const pick = qualified.find((a) => !usedForSubject.has(a.reviewerId) && (reviewerSubjects.get(a.reviewerId) ?? []).includes(g.subjectKey!));
    if (pick) {
      usedForSubject.add(pick.reviewerId);
      satisfied.push(g.id);
    }
  }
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
  };
}

/**
 * Every reviewable item's state and each reviewer's latest decision on its
 * current digest, from one read of the review table. The decisions name
 * reviewers, so only operator surfaces may return them.
 */
export async function listItemReviewRecords(db: any): Promise<Array<{ item: ReviewableItem; state: ItemReviewState; latest: ReviewRow[] }>> {
  const items = listReviewableItems();
  const rows: ReviewRow[] = await db.select().from(learningContentReviews);
  const subjects = await loadReviewerSubjects(db);
  return items.map((item) => ({ item, state: deriveItemState(item, rows, subjects), latest: latestDecisionsByReviewer(item, rows) }));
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
