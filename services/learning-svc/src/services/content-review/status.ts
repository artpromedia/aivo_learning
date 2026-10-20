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
import { learningContentReviews } from "@aivo/db";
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

export function deriveItemState(item: ReviewableItem, rows: readonly ReviewRow[]): ItemReviewState {
  const current = rows.filter((r) => r.contentKind === item.kind && r.contentKey === item.key && r.contentVersion === item.version && r.contentDigest === item.digest);
  const latestByReviewer = new Map<string, ReviewRow>();
  for (const r of current) {
    const prior = latestByReviewer.get(r.reviewerId);
    const later = !prior || r.reviewedAt.getTime() > prior.reviewedAt.getTime() || (r.reviewedAt.getTime() === prior.reviewedAt.getTime() && r.recordedAt.getTime() > prior.recordedAt.getTime());
    if (later) latestByReviewer.set(r.reviewerId, r);
  }
  const latest = [...latestByReviewer.values()];
  const approvals = latest.filter((r) => r.decision === "approved");
  const changes = latest.filter((r) => r.decision === "changes_requested");
  const satisfied = item.requiredGroups.filter((g) => approvals.some((a) => (g.anyOf as readonly string[]).includes(a.reviewerQualification))).map((g) => g.id);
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

/** Every reviewable item's state in one query. */
export async function listItemReviewStates(db: any): Promise<ItemReviewState[]> {
  const items = listReviewableItems();
  const rows: ReviewRow[] = await db.select().from(learningContentReviews);
  return items.map((i) => deriveItemState(i, rows));
}

/** One item's effective status (unknown items are never reviewed). */
export async function effectiveReviewStatus(db: any, kind: ContentReviewKind, key: string): Promise<EffectiveReviewStatus> {
  const item = findReviewableItem(kind, key);
  if (!item || !db) return "draft_pending_review";
  const rows: ReviewRow[] = await db
    .select()
    .from(learningContentReviews)
    .where(and(eq(learningContentReviews.contentKind, kind), eq(learningContentReviews.contentKey, key), eq(learningContentReviews.contentVersion, item.version)));
  return deriveItemState(item, rows).status;
}

/** Status lookup for a set of items of one kind (capability matrix, debrief). */
export async function reviewStatusesFor(db: any, kind: ContentReviewKind, keys: readonly string[]): Promise<Map<string, EffectiveReviewStatus>> {
  const out = new Map<string, EffectiveReviewStatus>(keys.map((k) => [k, "draft_pending_review" as const]));
  if (!db || !keys.length) return out;
  const rows: ReviewRow[] = await db
    .select()
    .from(learningContentReviews)
    .where(and(eq(learningContentReviews.contentKind, kind), inArray(learningContentReviews.contentKey, [...keys])));
  for (const key of keys) {
    const item = findReviewableItem(kind, key);
    if (item) out.set(key, deriveItemState(item, rows).status);
  }
  return out;
}
