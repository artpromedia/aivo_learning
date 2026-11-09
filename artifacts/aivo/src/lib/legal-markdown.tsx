import * as React from "react";
import Link from "next/link";

/** The hand-off docs link to public slugs (`/privacy-policy`); our routes are short (`/privacy`). */
const LINK_MAP: Record<string, string> = {
  "/privacy-policy": "/privacy",
  "/terms-of-service": "/terms",
  "/cookie-policy": "/cookie",
  "/coppa-compliance": "/coppa",
  "/ferpa-compliance": "/ferpa",
  "/accessibility-statement": "/accessibility",
  "/trust-center": "/trust",
};
const remap = (href: string) => LINK_MAP[href] ?? href;

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Inline formatting: **bold**, *italic*, `code`, [text](href). Recurses so bold-wrapped links (`**[x](/y)**`) and formatted link text parse correctly. */
function inline(text: string, key: string): React.ReactNode {
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*([^*\n]+)\*/g;
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${key}-${n}`} className="font-bold text-ink">{inline(m[1], `${key}-${n}b`)}</strong>);
    else if (m[2] !== undefined) out.push(<code key={`${key}-${n}`} className="rounded bg-[#F4F1FB] px-1.5 py-0.5 text-sm font-semibold text-[#6B5E9E]">{m[2]}</code>);
    else if (m[3] !== undefined) {
      const href = remap(m[4]);
      const internal = href.startsWith("/");
      const label = inline(m[3], `${key}-${n}l`);
      out.push(
        internal
          ? <Link key={`${key}-${n}`} href={href} className="font-semibold text-action hover:underline">{label}</Link>
          : <a key={`${key}-${n}`} href={href} className="font-semibold text-action hover:underline" target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{label}</a>,
      );
    } else if (m[5] !== undefined) out.push(<em key={`${key}-${n}`} className="italic">{inline(m[5], `${key}-${n}i`)}</em>);
    last = re.lastIndex;
    n++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const splitRow = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const isBlockStart = (t: string) =>
  /^(#{1,6}\s|---+$|\||[-*]\s|\d+\.\s|>\s|<a id=)/.test(t);

export interface ParsedLegal {
  title: string;
  meta: string;
  toc: { id: string; label: string }[];
  body: React.ReactNode;
}

/** Parse a hand-off legal markdown doc into a title, meta line, section TOC, and styled body. */
export function parseLegalMarkdown(md: string, options: { tableRegionLabel?: string } = {}): ParsedLegal {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let title = "";
  let meta = "";
  const body: string[] = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!title && /^#\s+/.test(t)) { title = t.replace(/^#\s+/, "").replace(/\*/g, ""); continue; }
    // The meta line must carry a real date; drafts with placeholder dates are
    // refused upstream by the publication gate (src/content/legal/publication.ts).
    if (!meta && /^\*\*(Version|Last updated|Effective)/i.test(t)) { meta = t.replace(/\*\*/g, ""); continue; }
    body.push(raw);
  }

  const toc: { id: string; label: string }[] = [];
  const nodes: React.ReactNode[] = [];
  let pendingId: string | null = null;
  let i = 0;
  let k = 0;
  while (i < body.length) {
    const t = body[i].trim();
    if (t === "") { i++; continue; }

    const anchor = t.match(/^<a id="([^"]+)"><\/a>$/);
    if (anchor) { pendingId = anchor[1]; i++; continue; }
    if (/^\*\*(Quick navigation|Contents|Jump to|In this document):/i.test(t)) { i++; continue; } // replaced by the sidebar TOC
    if (/^---+$/.test(t)) { nodes.push(<hr key={k++} className="my-9 border-t border-[#ECE7F6]" />); i++; continue; }

    const h = t.match(/^(#{2,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const label = h[2].replace(/\*/g, "").trim();
      const id = pendingId ?? slug(label);
      pendingId = null;
      if (level === 2) {
        toc.push({ id, label });
        nodes.push(<h2 key={k++} id={id} className="scroll-mt-28 mt-11 mb-3 font-heading text-xl font-bold text-ink">{label}</h2>);
      } else if (level === 3) {
        nodes.push(<h3 key={k++} id={id} className="scroll-mt-28 mt-7 mb-2 font-heading text-lg font-bold text-ink">{label}</h3>);
      } else {
        nodes.push(<h4 key={k++} id={id} className="scroll-mt-28 mt-5 mb-1.5 text-base font-extrabold text-[#3A2E5E]">{label}</h4>);
      }
      i++; continue;
    }

    // table
    if (t.startsWith("|") && i + 1 < body.length && /^\|[\s:|-]+\|?$/.test(body[i + 1].trim())) {
      const header = splitRow(t);
      i += 2;
      const rows: string[][] = [];
      while (i < body.length && body[i].trim().startsWith("|")) { rows.push(splitRow(body[i].trim())); i++; }
      nodes.push(
        <div
          key={k++}
          tabIndex={0}
          role={options.tableRegionLabel ? "region" : undefined}
          aria-label={options.tableRegionLabel}
          className="my-5 overflow-x-auto rounded-lg border border-[#EAE4F7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--action-bg)]"
        >
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#F4F1FB]">
                {header.map((c, ci) => <th key={ci} className="border-b border-[#EAE4F7] px-3.5 py-2.5 text-left align-top font-bold text-ink">{inline(c, `th-${k}-${ci}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={ri % 2 ? "bg-[#FBFAFE]" : "bg-white"}>
                  {r.map((c, ci) => <td key={ci} className="border-t border-[#EFEAF8] px-3.5 py-2.5 align-top text-[#3A3553]">{inline(c, `td-${k}-${ri}-${ci}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // blockquote → callout
    if (/^>\s?/.test(t)) {
      const quote: string[] = [];
      while (i < body.length && /^>\s?/.test(body[i].trim())) { quote.push(body[i].trim().replace(/^>\s?/, "")); i++; }
      nodes.push(
        <div key={k++} className="my-5 rounded-r-lg border-l-[3px] border-action bg-[color-mix(in_srgb,var(--action-bg)_5%,transparent)] px-4 py-3 text-sm leading-relaxed text-[#3A3553]">
          {inline(quote.join(" "), `bq-${k}`)}
        </div>,
      );
      continue;
    }

    // lists (ordered / unordered)
    const li = t.match(/^(\d+\.|[-*])\s+/);
    if (li) {
      const ordered = /^\d+\./.test(t);
      const items: string[] = [];
      while (i < body.length && /^(\d+\.|[-*])\s+/.test(body[i].trim())) {
        items.push(body[i].trim().replace(/^(\d+\.|[-*])\s+/, ""));
        i++;
      }
      const cls = "my-3 flex flex-col gap-2 pl-5 text-base leading-[1.7] text-[#3A3553]";
      nodes.push(
        ordered
          ? <ol key={k++} className={`list-decimal ${cls}`}>{items.map((it, ii) => <li key={ii} className="pl-1">{inline(it, `oli-${k}-${ii}`)}</li>)}</ol>
          : <ul key={k++} className={`list-disc ${cls}`}>{items.map((it, ii) => <li key={ii} className="pl-1">{inline(it, `uli-${k}-${ii}`)}</li>)}</ul>,
      );
      continue;
    }

    // paragraph
    const para = [body[i]];
    i++;
    while (i < body.length && body[i].trim() !== "" && !isBlockStart(body[i].trim())) { para.push(body[i]); i++; }
    nodes.push(<p key={k++} className="my-3 text-base leading-[1.78] text-[#3A3553]">{inline(para.join(" ").trim(), `p-${k}`)}</p>);
  }

  return { title, meta, toc, body: <>{nodes}</> };
}
