/**
 * Article feedback ("Was this helpful?") and search-failure logging.
 * Persisted durably (Postgres in prod / JSON store otherwise). We never store
 * sensitive learner data — feedback captures only the article, a yes/no, an
 * optional reason category, and a short free-text note we treat as non-sensitive.
 */
import { z } from "zod";
import { appendRecord } from "./store";
import { hasDb } from "./db/client";
import { dbInsertFeedback, dbInsertSearchFailure } from "./db/repos";
import { emitAudit } from "./audit";

export const FEEDBACK_REASONS = [
  { id: "unclear", label: "Information was unclear" },
  { id: "didnt_work", label: "Steps did not work" },
  { id: "outdated", label: "Article was outdated" },
  { id: "not_found", label: "I could not find what I needed" },
  { id: "other", label: "Other" },
] as const;

const reasonIds = FEEDBACK_REASONS.map((r) => r.id) as [string, ...string[]];

export const feedbackSchema = z.object({
  slug: z.string().min(1).max(160),
  helpful: z.boolean(),
  reason: z.enum(reasonIds).optional(),
  // Short, optional, non-sensitive note. Capped to discourage pasting personal data.
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export type FeedbackInput = z.infer<typeof feedbackSchema>;

export interface FeedbackRecord extends FeedbackInput {
  id: string;
  createdAt: string;
}

export async function recordFeedback(input: FeedbackInput, ctx: { uuid: string; now: string }): Promise<void> {
  const record: FeedbackRecord = { id: ctx.uuid, createdAt: ctx.now, ...input };
  if (hasDb()) await dbInsertFeedback(record);
  else await appendRecord("help_feedback", record as unknown as Record<string, unknown>);
  await emitAudit({
    action: "help_center.feedback.recorded",
    entityType: "help_article",
    entityId: input.slug,
    outcome: "success",
    details: { helpful: input.helpful, reason: input.reason ?? null },
    occurredAt: ctx.now,
  });
}

export const searchFailureSchema = z.object({
  // The query is recorded for the no-result report. We do not attach user identity.
  query: z.string().trim().min(1).max(200),
  locale: z.string().max(10).optional(),
});

export type SearchFailureInput = z.infer<typeof searchFailureSchema>;

export async function recordSearchFailure(input: SearchFailureInput, ctx: { now: string }): Promise<void> {
  if (hasDb()) await dbInsertSearchFailure({ ...input, createdAt: ctx.now });
  else await appendRecord("help_search_failures", { ...input, createdAt: ctx.now } as Record<string, unknown>);
}
