/**
 * Canonical help-content model. One model shared by the public site, the search
 * index, the admin workflow, and the Postgres store (packages/db help_* tables).
 *
 * Articles are AUTHORED as structured `blocks` (better for the rich template:
 * table of contents, accessible headings, callouts, tables, copy-able code).
 * The canonical contract field `body: string` is derived from the blocks
 * (see articleBodyText) and is what the DB stores as searchable text.
 */

/** Audiences an article can target. `public` = safe for anyone, no auth. */
export type HelpAudience =
  | "learner"
  | "parent"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "school_admin"
  | "sped_lead"
  | "district_admin"
  | "platform_admin"
  | "support"
  | "public";

export const ALL_AUDIENCES: HelpAudience[] = [
  "learner", "parent", "caregiver", "teacher", "therapist",
  "school_admin", "sped_lead", "district_admin", "platform_admin", "support", "public",
];

export const AUDIENCE_LABELS: Record<HelpAudience, string> = {
  learner: "Learners",
  parent: "Parents",
  caregiver: "Caregivers",
  teacher: "Teachers",
  therapist: "Therapists",
  school_admin: "School admins",
  sped_lead: "SPED leads",
  district_admin: "District admins",
  platform_admin: "Platform admins",
  support: "Support",
  public: "Everyone",
};

export type HelpStatus = "draft" | "in_review" | "published" | "archived";
export type HelpVisibility = "public" | "authenticated" | "internal";

/** Product areas a piece of content maps to (used for filtering + drift checks). */
export type ProductArea =
  | "onboarding" | "tutors" | "virtual-brain" | "lessons" | "assessments"
  | "family" | "care-team" | "invitations" | "rbac" | "billing" | "privacy"
  | "security" | "accounts" | "schools" | "districts" | "rostering" | "sso"
  | "accessibility" | "mobile" | "reports" | "iep" | "troubleshooting" | "support";

/* ----------------------------- Content blocks ----------------------------- */

export interface HeadingBlock { type: "heading"; level: 2 | 3; text: string; id?: string }
export interface ParagraphBlock { type: "paragraph"; text: string }
export interface ListBlock { type: "list"; ordered?: boolean; items: string[] }
export interface StepsBlock { type: "steps"; items: { title: string; text?: string }[] }
export interface CalloutBlock {
  type: "callout";
  variant: "note" | "tip" | "warning" | "privacy";
  title?: string;
  text: string;
}
export interface TableBlock { type: "table"; head: string[]; rows: string[][]; caption?: string }
export interface CodeBlock { type: "code"; language?: string; code: string }
export interface ImageBlock { type: "image"; src: string; alt: string; caption?: string; reviewedAt?: string }
export interface VideoBlock { type: "video"; src: string; title: string }

export type ArticleBlock =
  | HeadingBlock | ParagraphBlock | ListBlock | StepsBlock
  | CalloutBlock | TableBlock | CodeBlock | ImageBlock | VideoBlock;

/* ------------------------------- Categories ------------------------------- */

export interface CategoryGroup { id: string; title: string }

export interface HelpCategory {
  id: string;
  /** URL slug, e.g. "getting-started". Stable + readable. */
  slug: string;
  title: string;
  shortTitle?: string;
  description: string;
  /** lucide-react icon name. */
  icon: string;
  /** Emoji used for the screenshot-matched card treatment. */
  emoji: string;
  /** Brand/tutor accent color for the icon chip. */
  accent: string;
  /** Primary audiences for this category (drives role shortcuts + filters). */
  audiences: HelpAudience[];
  order: number;
  /** The six cards shown first in the screenshot are `featured`. */
  featured: boolean;
  /** Article groups (subcategories) used to organise the landing page. */
  groups: CategoryGroup[];
}

/* -------------------------------- Articles -------------------------------- */

export interface HelpArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  blocks: ArticleBlock[];
  categoryId: string;
  subcategoryId?: string;
  audiences: HelpAudience[];
  productAreas: ProductArea[];
  tags: string[];
  locale: string;
  status: HelpStatus;
  visibility: HelpVisibility;
  /** Content owner (team or user) — required; the stale-content gate flags any missing owner. */
  owner: string;
  reviewer?: string;
  version: number;
  /** Applicable product release / version this content was verified against. */
  productVersion?: string;
  publishedAt?: string;
  lastReviewedAt?: string;
  /** Review deadline — the stale-content gate flags articles past this date. */
  expiresReviewAt?: string;
  createdAt: string;
  updatedAt: string;
  /** Related article slugs (validated by the broken-link gate). */
  related?: string[];
}

/** Plain-text body derived from blocks — the canonical `body` string + search corpus. */
export function articleBodyText(article: Pick<HelpArticle, "blocks">): string {
  const parts: string[] = [];
  for (const block of article.blocks) {
    switch (block.type) {
      case "heading":
      case "paragraph":
        parts.push(stripInline(block.text));
        break;
      case "list":
        parts.push(block.items.map(stripInline).join(" "));
        break;
      case "steps":
        parts.push(block.items.map((s) => `${stripInline(s.title)} ${stripInline(s.text ?? "")}`).join(" "));
        break;
      case "callout":
        parts.push([block.title, block.text].filter(Boolean).map((t) => stripInline(t!)).join(" "));
        break;
      case "table":
        parts.push([...block.head, ...block.rows.flat()].map(stripInline).join(" "));
        break;
      case "code":
        parts.push(block.code);
        break;
      case "image":
        parts.push(block.alt);
        break;
      case "video":
        parts.push(block.title);
        break;
    }
  }
  return parts.join("\n").trim();
}

/** Strip inline markup (**bold**, `code`, [label](href)) down to readable text. */
export function stripInline(s: string): string {
  return s
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

export function readingTimeMinutes(article: Pick<HelpArticle, "blocks">): number {
  const words = articleBodyText(article).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function isPublicArticle(a: HelpArticle): boolean {
  return a.status === "published" && a.visibility === "public";
}
