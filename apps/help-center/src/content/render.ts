import { stripInline, type ArticleBlock } from "./types";

export function slugify(s: string): string {
  return stripInline(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** Heading anchor id (explicit id wins; else slugified text). */
export function headingId(block: Extract<ArticleBlock, { type: "heading" }>): string {
  return block.id ?? slugify(block.text);
}

export interface TocEntry { id: string; text: string }

/** Top-level (h2) table-of-contents entries with de-duplicated anchor ids. */
export function tocEntries(blocks: ArticleBlock[]): TocEntry[] {
  const seen = new Set<string>();
  const out: TocEntry[] = [];
  for (const b of blocks) {
    if (b.type === "heading" && b.level === 2) {
      let id = headingId(b);
      let n = 2;
      while (seen.has(id)) id = `${headingId(b)}-${n++}`;
      seen.add(id);
      out.push({ id, text: stripInline(b.text) });
    }
  }
  return out;
}
