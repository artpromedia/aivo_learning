/**
 * Dependency-free PDF writer for text reports (round 2 / D2 role reports).
 *
 * The admin-report path (./pdf.ts) renders HTML through an optional
 * Playwright worker and falls back to HTML bytes when no browser is present —
 * so it cannot promise a PDF. A role-report export is promised as a PDF, so
 * this module writes one directly: PDF 1.4, A4 portrait, the standard
 * Helvetica / Helvetica-Bold fonts (no embedding needed), uncompressed
 * content streams, one text line per row, paginated.
 *
 * Text is encoded as WinAnsi (Latin-1 subset): characters outside it are
 * replaced by "?" and recorded, never silently dropped. Output is
 * deterministic for identical input (no clock reads here: the caller passes
 * every timestamp), so it is snapshot-testable, and every line is a literal
 * `(…) Tj` string a text extractor can read back.
 */

export interface PdfLine {
  text: string;
  /** "title" (18pt bold), "heading" (13pt bold), "body" (10pt), "muted" (9pt). */
  style?: "title" | "heading" | "body" | "muted";
  /** Extra space before the line, in points. */
  spaceBefore?: number;
}

export interface PdfDocumentInput {
  /** Optional producing service for signed or governed exports. */
  producer?: string;
  /** Document info Title. */
  title: string;
  lines: PdfLine[];
  /** Fixed creation instant (ISO) for the document info; never read from the clock here. */
  createdAt: string;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const STYLE: Record<NonNullable<PdfLine["style"]>, { font: "F1" | "F2"; size: number; leading: number }> = {
  title: { font: "F2", size: 18, leading: 26 },
  heading: { font: "F2", size: 13, leading: 20 },
  body: { font: "F1", size: 10, leading: 14 },
  muted: { font: "F1", size: 9, leading: 13 },
};
/** Rough Helvetica average advance (em fraction) used only to wrap long lines. */
const AVG_ADVANCE = 0.52;

/** WinAnsiEncoding code points in 0x80–0x9F that differ from Latin-1 (PDF 32000-1, Annex D). */
const WIN_ANSI_HIGH: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
  0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const WIN_ANSI_BACK: Record<number, number> = Object.fromEntries(
  Object.entries(WIN_ANSI_HIGH).map(([cp, byte]) => [byte, Number(cp)]),
);

/**
 * WinAnsi literal string body: escapes the three delimiters, writes every
 * non-ASCII byte as an octal escape (so "—" survives as WinAnsi 0x97), and
 * replaces code points WinAnsi cannot encode with "?" (counted in `replaced`).
 */
export function pdfLiteral(text: string): { literal: string; replaced: number } {
  let replaced = 0;
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === "\\" || ch === "(" || ch === ")") {
      out += `\\${ch}`;
      continue;
    }
    if (code >= 0x20 && code <= 0x7e) {
      out += ch;
      continue;
    }
    const byte = code >= 0xa0 && code <= 0xff ? code : WIN_ANSI_HIGH[code];
    if (byte === undefined) {
      out += "?";
      replaced += 1;
    } else out += `\\${byte.toString(8).padStart(3, "0")}`;
  }
  return { literal: out, replaced };
}

function wrap(text: string, size: number): string[] {
  const maxChars = Math.max(20, Math.floor((PAGE_W - 2 * MARGIN) / (size * AVG_ADVANCE)));
  if (text.length <= maxChars) return [text];
  const out: string[] = [];
  let rest = text;
  while (rest.length > maxChars) {
    let cut = rest.lastIndexOf(" ", maxChars);
    if (cut <= 0) cut = maxChars;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^ /, "");
  }
  if (rest) out.push(rest);
  return out;
}

export interface RenderedPdf {
  buffer: Buffer;
  pages: number;
  /** Characters replaced by "?" because WinAnsi cannot encode them. */
  replacedChars: number;
}

export function renderTextPdf(input: PdfDocumentInput): RenderedPdf {
  // 1. Lay lines out onto pages.
  const pages: string[][] = [[]];
  let y = PAGE_H - MARGIN;
  let replacedChars = 0;
  for (const line of input.lines) {
    const style = STYLE[line.style ?? "body"];
    for (const [i, piece] of wrap(line.text, style.size).entries()) {
      const advance = style.leading + (i === 0 ? line.spaceBefore ?? 0 : 0);
      if (y - advance < MARGIN) {
        pages.push([]);
        y = PAGE_H - MARGIN;
      }
      y -= advance;
      const { literal, replaced } = pdfLiteral(piece);
      replacedChars += replaced;
      pages[pages.length - 1].push(`BT /${style.font} ${style.size} Tf ${MARGIN} ${y.toFixed(2)} Td (${literal}) Tj ET`);
    }
  }

  // 2. Objects: 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then (page, content) pairs.
  const objects: string[] = [];
  const pageIds: number[] = [];
  const firstPageObj = 6;
  pages.forEach((_, i) => pageIds.push(firstPageObj + i * 2));
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  const created = new Date(input.createdAt);
  const pdfDate = `D:${created.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
  objects[5] = `<< /Title (${pdfLiteral(input.title).literal}) /Producer (${pdfLiteral(input.producer ?? "AIVO reports-svc").literal}) /CreationDate (${pdfDate}) >>`;
  pages.forEach((ops, i) => {
    const pageId = firstPageObj + i * 2;
    const contentId = pageId + 1;
    const footer = `BT /F1 8 Tf ${MARGIN} ${(MARGIN / 2).toFixed(2)} Td (Page ${i + 1} of ${pages.length}) Tj ET`;
    const stream = [...ops, footer].join("\n");
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`;
  });

  // 3. Serialize with a byte-accurate xref table.
  let body = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(body, "latin1");
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) body += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return { buffer: Buffer.from(body, "latin1"), pages: pages.length, replacedChars };
}

/**
 * Read the text lines back out of a PDF this module wrote (tests, and the
 * integrity check that the KPI values in a stored artifact are the ones the
 * job recorded). Not a general PDF parser.
 */
export function extractPdfText(buffer: Buffer): string[] {
  const src = buffer.toString("latin1");
  const out: string[] = [];
  const re = /\((?<s>(?:\\.|[^\\)])*)\) Tj/g;
  for (const m of src.matchAll(re)) {
    const raw = m.groups!.s;
    out.push(
      raw.replace(/\\([0-7]{3}|.)/g, (_all: string, esc: string) => {
        if (!/^[0-7]{3}$/.test(esc)) return esc;
        const byte = parseInt(esc, 8);
        return String.fromCodePoint(WIN_ANSI_BACK[byte] ?? byte);
      }),
    );
  }
  return out;
}
