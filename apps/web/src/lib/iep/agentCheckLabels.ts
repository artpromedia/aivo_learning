/**
 * Amended D4 / D5 / D13 (2026-12-06, migrations 0494 & 0495) — honest adult-screen
 * provenance labels for items checked by agents rather than signed by a specialist.
 *
 * Rules:
 *   - Wherever an adult sees an agent-checked mapping rule or discipline
 *     template (`agentReviewedAt` set, `reviewedAt`/`reviewedBy` null), label
 *     it "Agent-checked" — NEVER "reviewed" or "reviewed by a specialist".
 *   - Wherever an adult sees a served lesson activity carrying an
 *     `authorship:agent_checked` tag from `@aivo/tutor-runtime`, label it
 *     "Written and checked by agents; not reviewed by a specialist".
 *   - Never display these labels, or functioning-level names, on learner screens.
 */

export type ReviewOrigin = "specialist_signed" | "agent_checked" | "unchecked";

export interface ReviewMetadataLike {
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  agentReviewedAt?: string | null;
  agentBatch?: string | null;
  reviewOrigin?: ReviewOrigin | string | null;
}

/**
 * Derive honest provenance from DB-19 / DB-22 (`0494_agent_review_batches`) columns.
 * `reviewedBy` / `reviewedAt` belong exclusively to a named person's sign-off;
 * `agentReviewedAt` means an automated second-agent check only.
 */
export function reviewOriginFromRecord(rec: ReviewMetadataLike | null | undefined): ReviewOrigin {
  if (!rec) return "unchecked";
  if (rec.reviewedAt || rec.reviewedBy || rec.reviewOrigin === "specialist_signed") {
    return "specialist_signed";
  }
  if (rec.agentReviewedAt || rec.reviewOrigin === "agent_checked") {
    return "agent_checked";
  }
  return "unchecked";
}

export const ADULT_REVIEW_ORIGIN_LABELS: Record<ReviewOrigin, string> = {
  specialist_signed: "Specialist-signed",
  agent_checked: "Agent-checked",
  unchecked: "Not checked",
};

/**
 * Honest adult-only label for a discipline data template (`discipline_data_templates`).
 * Never describes an agent-checked template as "reviewed" or "reviewed by a therapist".
 */
export function disciplineTemplateReviewLabel(
  template: ReviewMetadataLike & { publishedAt?: string | null },
): string {
  const origin = reviewOriginFromRecord(template);
  if (origin === "agent_checked") return "Agent-checked";
  if (origin === "specialist_signed") return "Specialist-signed";
  return template.publishedAt ? "Published" : "Draft (not published)";
}

/**
 * Honest adult-only label derived from `@aivo/tutor-runtime`'s `authorship:<value>`
 * tag on served lesson activities. Never render on learner-facing screens.
 */
export function authorshipTagLabel(tags?: readonly string[] | null): string | null {
  if (!tags || tags.length === 0) return null;
  const tag = tags.find((t) => t.startsWith("authorship:"));
  if (!tag) return null;
  const value = tag.slice("authorship:".length);
  if (value === "agent_checked") {
    return "Written and checked by agents; not reviewed by a specialist";
  }
  if (value === "human") {
    return "Authored by a person for this support level";
  }
  if (value === "generated_reviewed") {
    return "Reviewed by a specialist";
  }
  if (value === "template") {
    return "Standard template with support cues";
  }
  return null;
}
