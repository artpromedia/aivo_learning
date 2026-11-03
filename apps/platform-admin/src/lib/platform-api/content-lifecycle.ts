import type { ForecastCell, TargetSkill } from "./content-sufficiency";

export const CONTENT_QUALIFICATION_NOTICE =
  "No qualification evidence source — B02/B09";
export interface ContentPackFacts {
  id: string;
  title: string;
  version: string;
  subject: string;
  gradeBand: string;
  lifecycle: "Draft" | "Published" | "Unknown";
  validationOk?: boolean;
  validationIssueCount?: number;
  validationRanAt?: string;
  reviewDeclared?: boolean;
  validation: string;
  review: string;
  origin: string;
  updatedAt: string;
}
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value : "Not recorded";

export function adaptContentPack(wire: unknown): ContentPackFacts {
  const row = record(wire);
  if (typeof row.id !== "string" || typeof row.title !== "string")
    throw new Error("invalid_pack_record");
  const validation = record(row.lastValidation);
  const review = record(row.review);
  return {
    id: row.id,
    title: row.title,
    version: text(row.version),
    subject: text(row.subject),
    gradeBand: text(row.gradeBand),
    lifecycle:
      row.status === "draft"
        ? "Draft"
        : row.status === "published"
          ? "Published"
          : "Unknown",
    validationOk: typeof validation.ok === "boolean" ? validation.ok : undefined,
    validationIssueCount: typeof validation.issueCount === "number" ? validation.issueCount : undefined,
    validationRanAt: typeof validation.ranAt === "string" ? validation.ranAt : undefined,
    reviewDeclared: Object.keys(review).length > 0,
    validation:
      typeof validation.ok === "boolean"
        ? `ok: ${validation.ok}; issueCount: ${typeof validation.issueCount === "number" ? validation.issueCount : "not recorded"}; ranAt: ${text(validation.ranAt)}`
        : "Not validated — no validation result recorded",
    review: Object.keys(review).length
      ? `Pack-declared review, not an independent approval — reviewer id: ${text(review.reviewerId)}; contentDigest prefix: ${typeof review.contentDigest === "string" ? review.contentDigest.slice(0, 12) : "not recorded"}`
      : "No review recorded in list response — embedded pack review is not exposed by this contract",
    origin:
      "Origin not exposed — seeded vs CMS-authored cannot be distinguished",
    updatedAt: text(row.updatedAt),
  };
}

export function adaptContentPacks(wire: unknown): ContentPackFacts[] {
  const value = record(wire);
  if (!Array.isArray(value.packs)) throw new Error("invalid_packs_response");
  return value.packs.map(adaptContentPack);
}

export function contentCoverageDimensions(
  cell: Pick<ForecastCell, "skillId" | "language" | "responseMode">,
  targets: readonly TargetSkill[],
): string {
  const grades = targets
    .filter((target) => target.skillId === cell.skillId)
    .map((target) => target.gradeBand);
  return `Grade: ${grades.length ? grades.join(", ") : "not recorded"} · Objective: ${cell.skillId} · Language: ${cell.language} · Response method: ${cell.responseMode}`;
}
