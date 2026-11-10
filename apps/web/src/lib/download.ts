/**
 * Client-side file download helpers. The app is mock-backed (no file server), so "download"
 * actions generate the file in the browser and save it via an object URL. Real, working
 * downloads with zero backend. Client-only ΓÇö call from event handlers.
 */

/** Trigger a browser download of arbitrary text/binary content. */
export function downloadBlob(filename: string, content: BlobPart, mime: string): void {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke on the next tick so the navigation has started.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const downloadText = (filename: string, text: string) =>
  downloadBlob(filename, text, "text/plain;charset=utf-8");

export const downloadJson = (filename: string, data: unknown) =>
  downloadBlob(filename, JSON.stringify(data, null, 2), "application/json;charset=utf-8");

/** Build + download a CSV from a header row and data rows (values are quote-escaped and formula-sanitized). */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  downloadBlob(filename, "\uFEFF" + csv, "text/csv;charset=utf-8");
}

function wrapReportLine(text: string, maxChars = 84): string[] {
  const cleaned = text.replace(/\r?\n/g, " ").trim();
  if (cleaned.length <= maxChars) return [cleaned];
  const words = cleaned.split(/\s+/);
  const out: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      out.push(current);
      current = w;
    }
  }
  if (current) out.push(current);
  return out;
}

function toPdfSafeText(input: string): string {
  // Normalize accented characters where possible and encode non-ASCII characters
  // using octal escapes or readable transliteration so byte offsets remain exact.
  const normalized = input.normalize("NFKD");
  let out = "";
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code >= 0x0300 && code <= 0x036f) continue; // strip combining marks after NFKD base char
    if (code === 0x2013 || code === 0x2014) {
      out += "-";
    } else if (code === 0x2022 || code === 0x00b7) {
      out += "*";
    } else if (code === 0x2018 || code === 0x2019) {
      out += "'";
    } else if (code === 0x201c || code === 0x201d) {
      out += '"';
    } else if (code >= 32 && code <= 126) {
      if (code === 0x5c || code === 0x28 || code === 0x29) {
        out += `\\${String.fromCharCode(code)}`;
      } else {
        out += String.fromCharCode(code);
      }
    } else if (code >= 160 && code <= 255) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      out += `\\u${code.toString(16).padStart(4, "0")}`;
    }
  }
  return out;
}

/** Parse RFC 5987 / quoted filename from Content-Disposition header (F5 / PR-04). */
export function parseFilenameFromDisposition(header: string | null | undefined, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(header);
  if (quotedMatch?.[1]) return quotedMatch[1].trim();
  const bareMatch = /filename\s*=\s*([^;\r\n]+)/i.exec(header);
  if (bareMatch?.[1]) return bareMatch[1].trim();
  return fallback;
}

/**
 * Stream an authenticated export directly from a server endpoint, falling back
 * cleanly or propagating typed errors (F5 / PR-04).
 */
export async function downloadFromApi(url: string, fallbackFilename: string, init?: RequestInit): Promise<string> {
  const res = await fetch(url, { credentials: "include", ...init });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const filename = parseFilenameFromDisposition(res.headers.get("content-disposition"), fallbackFilename);
  downloadBlob(filename, blob, blob.type || "application/octet-stream");
  return filename;
}

/**
 * Pure PDF builder: generates paginated, line-wrapped, byte-accurate PDF bytes
 * with repeated headers and `Page X of Y` footers (PR-07).
 */
export function buildPdfBytes(title: string, lines: string[]): Uint8Array {
  const wrappedLines: string[] = [];
  for (const rawLine of lines) {
    for (const seg of wrapReportLine(rawLine, 84)) {
      wrappedLines.push(seg);
    }
  }
  const LINES_PER_PAGE = 36;
  const pages: string[][] = [];
  if (wrappedLines.length === 0) {
    pages.push([""]);
  } else {
    for (let i = 0; i < wrappedLines.length; i += LINES_PER_PAGE) {
      pages.push(wrappedLines.slice(i, i + LINES_PER_PAGE));
    }
  }

  const encoder = new TextEncoder();
  const byteLen = (s: string) => encoder.encode(s).byteLength;

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3: Font Helvetica
  // For each page p (0..pages.length-1):
  //   pageObjId = 4 + p * 2
  //   contentObjId = 5 + p * 2
  const pageObjIds = pages.map((_, idx) => 4 + idx * 2);
  const objs: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];

  pages.forEach((pageLines, pageIdx) => {
    const contentObjId = 5 + pageIdx * 2;
    const body: string[] = [
      "BT",
      "/F1 16 Tf",
      "54 736 Td",
      `(${toPdfSafeText(title)}) Tj`,
      "0 -22 Td",
      "/F1 10 Tf",
    ];
    for (const line of pageLines) {
      body.push(`(${toPdfSafeText(line)}) Tj`, "0 -16 Td");
    }
    body.push(`(Page ${pageIdx + 1} of ${pages.length}) Tj`, "ET");
    const stream = body.join("\n");
    objs.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    );
    objs.push(`<< /Length ${byteLen(stream)} >>\nstream\n${stream}\nendstream`);
  });

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(byteLen(pdf));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = byteLen(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return encoder.encode(pdf);
}

/**
 * Generate a paginated, line-wrapped, byte-accurate PDF containing the given
 * title and lines of text, with repeated headers and Page X of Y footers (PR-07).
 */
export function downloadPdf(filename: string, title: string, lines: string[]): void {
  const bytes = buildPdfBytes(title, lines);
  downloadBlob(filename, new Uint8Array(bytes), "application/pdf");
}
