/** Terse block constructors so article authoring reads like prose. */
import type {
  ArticleBlock, CalloutBlock, CodeBlock, HeadingBlock, ImageBlock,
  ListBlock, ParagraphBlock, StepsBlock, TableBlock, VideoBlock,
} from "./types";

export const h2 = (text: string, id?: string): HeadingBlock => ({ type: "heading", level: 2, text, id });
export const h3 = (text: string, id?: string): HeadingBlock => ({ type: "heading", level: 3, text, id });
export const p = (text: string): ParagraphBlock => ({ type: "paragraph", text });
export const ul = (...items: string[]): ListBlock => ({ type: "list", items });
export const ol = (...items: string[]): ListBlock => ({ type: "list", ordered: true, items });
export const steps = (...items: { title: string; text?: string }[]): StepsBlock => ({ type: "steps", items });
export const note = (text: string, title?: string): CalloutBlock => ({ type: "callout", variant: "note", title, text });
export const tip = (text: string, title?: string): CalloutBlock => ({ type: "callout", variant: "tip", title, text });
export const warn = (text: string, title?: string): CalloutBlock => ({ type: "callout", variant: "warning", title, text });
export const privacy = (text: string, title?: string): CalloutBlock => ({ type: "callout", variant: "privacy", title, text });
export const table = (head: string[], rows: string[][], caption?: string): TableBlock => ({ type: "table", head, rows, caption });
export const code = (codeStr: string, language?: string): CodeBlock => ({ type: "code", code: codeStr, language });
export const image = (src: string, alt: string, caption?: string, reviewedAt?: string): ImageBlock => ({ type: "image", src, alt, caption, reviewedAt });
export const video = (src: string, title: string): VideoBlock => ({ type: "video", src, title });

export type { ArticleBlock };
