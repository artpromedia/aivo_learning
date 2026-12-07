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

export type ReviewOrigin = "person_signed" | "specialist_signed" | "agent_checked" | "unchecked";

export type AuthorshipTagKind = "agent_checked" | "human" | "generated_reviewed" | "template";

export interface ReviewMetadataLike {
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  /** Optional server-provided signer role (e.g. "Speech-Language Pathologist"). */
  signerRole?: string | null;
  reviewedByRole?: string | null;
  agentReviewedAt?: string | null;
  agentBatch?: string | null;
  reviewOrigin?: ReviewOrigin | string | null;
}

function normalizedSignerRole(rec: ReviewMetadataLike | null | undefined): string | null {
  const raw = rec?.signerRole ?? rec?.reviewedByRole;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Derive honest provenance from DB-19 / DB-22 (`0494_agent_review_batches`) columns.
 * `reviewedBy` / `reviewedAt` record that a named person signed, NOT their role:
 * returns `person_signed` ("Signed by a person") unless the server explicitly
 * sends the signer's role (`signerRole` / `reviewedByRole`) or `specialist_signed`.
 * `agentReviewedAt` means an automated second-agent check only.
 */
export function reviewOriginFromRecord(rec: ReviewMetadataLike | null | undefined): ReviewOrigin {
  if (!rec) return "unchecked";
  const role = normalizedSignerRole(rec);
  if (rec.reviewedAt || rec.reviewedBy) {
    if (role || rec.reviewOrigin === "specialist_signed") {
      return "specialist_signed";
    }
    return "person_signed";
  }
  if (rec.reviewOrigin === "specialist_signed") {
    return "specialist_signed";
  }
  if (rec.reviewOrigin === "person_signed") {
    return "person_signed";
  }
  if (rec.agentReviewedAt || rec.reviewOrigin === "agent_checked") {
    return "agent_checked";
  }
  return "unchecked";
}

export const ADULT_REVIEW_ORIGIN_LABELS: Record<ReviewOrigin, string> = {
  person_signed: "Signed by a person",
  specialist_signed: "Specialist-signed",
  agent_checked: "Agent-checked",
  unchecked: "Not checked",
};

/**
 * Honest adult-only label for a discipline data template (`discipline_data_templates`).
 * Never describes an agent-checked template as "reviewed" or "reviewed by a therapist",
 * and never claims a specialist role unless the server sent the signer's role.
 */
export function disciplineTemplateReviewLabel(
  template: ReviewMetadataLike & { publishedAt?: string | null },
): string {
  const origin = reviewOriginFromRecord(template);
  if (origin === "agent_checked") return "Agent-checked";
  if (origin === "person_signed") return "Signed by a person";
  if (origin === "specialist_signed") {
    const role = normalizedSignerRole(template);
    return role ? `Signed by ${role}` : "Specialist-signed";
  }
  return template.publishedAt ? "Published" : "Draft (not published)";
}

/**
 * Extract the canonical authorship kind from `@aivo/tutor-runtime`'s
 * `authorship:<value>` tag on served lesson activities.
 */
export function authorshipTagKind(tags?: readonly string[] | null): AuthorshipTagKind | null {
  if (!tags || tags.length === 0) return null;
  const tag = tags.find((t) => t.startsWith("authorship:"));
  if (!tag) return null;
  const value = tag.slice("authorship:".length);
  if (
    value === "agent_checked" ||
    value === "human" ||
    value === "generated_reviewed" ||
    value === "template"
  ) {
    return value;
  }
  return null;
}

/**
 * Honest adult-only label derived from `@aivo/tutor-runtime`'s `authorship:<value>`
 * tag on served lesson activities. Never render on learner-facing screens.
 */
export function authorshipTagLabel(tags?: readonly string[] | null): string | null {
  const kind = authorshipTagKind(tags);
  if (kind === "agent_checked") {
    return "Written and checked by agents; not reviewed by a specialist";
  }
  if (kind === "human") {
    return "Authored by a person for this support level";
  }
  if (kind === "generated_reviewed") {
    return "Generated, then reviewed by a person";
  }
  if (kind === "template") {
    return "Standard template with support cues";
  }
  return null;
}
