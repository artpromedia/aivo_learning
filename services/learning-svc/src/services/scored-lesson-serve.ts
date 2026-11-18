/**
 * scored-lesson/v1: what a scored lesson is served AS.
 *
 * The lesson's forms are one content-review item (`scored_lesson_forms`).
 * The serve is graph evidence only when the human review record holds an
 * approval from every required reviewer group for the CURRENT digest of that
 * item and no reviewer's latest decision asks for changes. Anything else
 * (no review, a review of an earlier digest, a missing group, changes
 * requested, an unreadable review table) is practice only. Nothing in this
 * module, or anywhere in shipped code, can claim `reviewed` on its own.
 */
import { getScoredLessonByTemplateId, type LessonTemplate } from "@aivo/lesson-shell";
import { learningContentReviews } from "@aivo/db";
import { and, eq } from "drizzle-orm";
import { scoredLessonReviewItem } from "./content-review/registry.js";
import { deriveItemState, loadReviewerSubjects, type EffectiveReviewStatus } from "./content-review/status.js";

export const SCORED_LESSON_RECEIPT_VERSION = "scored-lesson-serve/v1" as const;

/** Stored with the serve (quality_gate_result.scoredLesson). Identifiers and digests only. */
export interface ScoredLessonServeReceipt {
  version: typeof SCORED_LESSON_RECEIPT_VERSION;
  key: string;
  contentVersion: number;
  /** sha256 of exactly the content a reviewer reviews. */
  contentDigest: string;
  reviewStatus: EffectiveReviewStatus;
  /** Reviewer groups whose approval of this digest is still missing. */
  missingGroups: string[];
  /** True when a reviewer's latest decision on this digest asks for changes. */
  changesRequested: boolean;
  /** What the serve is recorded as. */
  evidenceRole: "graph" | "practice_only";
  /** Why it is practice only; null when it is graph evidence. */
  heldReason: "review_pending" | "changes_requested" | "review_unreadable" | null;
}

export interface ScoredLessonServe {
  evidenceRole: "graph" | "practice_only";
  receipt: ScoredLessonServeReceipt;
}

/** The serve decision for a selected scored-lesson template, or null when the template is not a registered scored lesson. */
export async function scoredLessonServeFor(db: any, template: Pick<LessonTemplate, "id" | "scoredLesson">): Promise<ScoredLessonServe | null> {
  const def = template.scoredLesson ? getScoredLessonByTemplateId(template.id) : null;
  if (!def) return null;
  const item = scoredLessonReviewItem(def);
  const base = { version: SCORED_LESSON_RECEIPT_VERSION, key: item.key, contentVersion: item.version, contentDigest: item.digest } as const;
  try {
    const rows = await db
      .select()
      .from(learningContentReviews)
      .where(and(eq(learningContentReviews.contentKind, item.kind), eq(learningContentReviews.contentKey, item.key), eq(learningContentReviews.contentVersion, item.version)));
    const state = deriveItemState(item, rows, await loadReviewerSubjects(db));
    const reviewed = state.status === "reviewed";
    const changesRequested = state.changesRequested.length > 0;
    return {
      evidenceRole: reviewed ? "graph" : "practice_only",
      receipt: {
        ...base,
        reviewStatus: state.status,
        missingGroups: state.missingGroups,
        changesRequested,
        evidenceRole: reviewed ? "graph" : "practice_only",
        heldReason: reviewed ? null : changesRequested ? "changes_requested" : "review_pending",
      },
    };
  } catch {
    // An unreadable review record never widens the serve.
    return {
      evidenceRole: "practice_only",
      receipt: { ...base, reviewStatus: "draft_pending_review", missingGroups: item.requiredGroups.map((g) => g.id), changesRequested: false, evidenceRole: "practice_only", heldReason: "review_unreadable" },
    };
  }
}
