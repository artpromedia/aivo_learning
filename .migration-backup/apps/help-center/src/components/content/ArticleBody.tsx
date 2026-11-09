import * as React from "react";
import { Info, Lightbulb, AlertTriangle, ShieldCheck } from "lucide-react";
import type { ArticleBlock } from "@/content/types";
import { headingId } from "@/content/render";
import { InlineText } from "./InlineText";

const CALLOUT_STYLES = {
  note: { icon: Info, cls: "border-default bg-surface text-ink-2", label: "Note" },
  tip: { icon: Lightbulb, cls: "border-[var(--status-ok-fg)] bg-[var(--status-ok-bg)] text-[var(--status-ok-fg)]", label: "Tip" },
  warning: { icon: AlertTriangle, cls: "border-[var(--status-warn-fg)] bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]", label: "Warning" },
  privacy: { icon: ShieldCheck, cls: "border-default bg-surface text-ink-2", label: "Privacy" },
} as const;

/** Render a structured article body to accessible HTML. */
export function ArticleBody({ blocks }: { blocks: ArticleBlock[] }) {
  // De-duplicate heading anchor ids in render order (mirrors tocEntries()).
  const seen = new Set<string>();
  const idFor = (b: Extract<ArticleBlock, { type: "heading" }>) => {
    let id = headingId(b);
    let n = 2;
    while (seen.has(id)) id = `${headingId(b)}-${n++}`;
    seen.add(id);
    return id;
  };

  return (
    <div className="prose-help mx-auto max-w-3xl text-base leading-7 text-ink-2">
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading": {
            const id = idFor(block);
            return block.level === 2 ? (
              <h2 key={i} id={id}><InlineText text={block.text} /></h2>
            ) : (
              <h3 key={i} id={id}><InlineText text={block.text} /></h3>
            );
          }
          case "paragraph":
            return <p key={i}><InlineText text={block.text} /></p>;
          case "list":
            return block.ordered ? (
              <ol key={i}>{block.items.map((it, j) => <li key={j}><InlineText text={it} /></li>)}</ol>
            ) : (
              <ul key={i}>{block.items.map((it, j) => <li key={j}><InlineText text={it} /></li>)}</ul>
            );
          case "steps":
            return (
              <ol key={i} className="!list-none !ps-0">
                {block.items.map((s, j) => (
                  <li key={j} className="mb-3 flex gap-3 !mb-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-action hover:bg-action-hover text-sm font-bold text-action-fg" aria-hidden>{j + 1}</span>
                    <span><strong className="font-extrabold text-ink"><InlineText text={s.title} /></strong>{s.text ? <> — <InlineText text={s.text} /></> : null}</span>
                  </li>
                ))}
              </ol>
            );
          case "callout": {
            const { icon: Cmp, cls, label } = CALLOUT_STYLES[block.variant];
            return (
              <div key={i} role="note" aria-label={block.title ?? label} className={`my-6 flex gap-3 rounded-md border p-5 ${cls}`}>
                <Cmp className="mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="text-base leading-relaxed text-ink-2">
                  <span className="font-extrabold">{block.title ?? label}: </span>
                  <InlineText text={block.text} />
                </div>
              </div>
            );
          }
          case "table":
            return (
              <div key={i} className="overflow-x-auto">
                <table>
                  {block.caption ? <caption className="mb-1 text-left text-sm text-muted">{block.caption}</caption> : null}
                  <thead><tr>{block.head.map((h, j) => <th key={j} scope="col"><InlineText text={h} /></th>)}</tr></thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r}>{row.map((cell, c) => <td key={c}><InlineText text={cell} /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return <pre key={i}><code>{block.code}</code></pre>;
          case "image":
            return (
              <figure key={i} className="my-4">
                <img src={block.src} alt={block.alt} className="rounded-lg border border-subtle" loading="lazy" />
                {block.caption ? <figcaption className="mt-1.5 text-sm text-muted">{block.caption}{block.reviewedAt ? ` · UI as of ${block.reviewedAt}` : ""}</figcaption> : null}
              </figure>
            );
          case "video":
            return (
              <figure key={i} className="my-4">
                <div className="relative aspect-video overflow-hidden rounded-lg border border-subtle">
                  <iframe src={block.src} title={block.title} className="absolute inset-0 h-full w-full" allowFullScreen loading="lazy" />
                </div>
              </figure>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
