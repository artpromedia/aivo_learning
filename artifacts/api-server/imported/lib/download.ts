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

/** Build + download a CSV from a header row and data rows (values are quote-escaped). */
export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  downloadBlob(filename, "∩╗┐" + csv, "text/csv;charset=utf-8");
}

/**
 * Generate a minimal but valid single-page PDF containing the given lines of text.
 * Enough to produce a real, openable .pdf for receipts/reports without a PDF library.
 */
export function downloadPdf(filename: string, title: string, lines: string[]): void {
  const esc = (s: string) => s.replace(/([\\()])/g, "\\$1");
  const body: string[] = [];
  body.push("BT", "/F1 18 Tf", "72 720 Td", `(${esc(title)}) Tj`, "0 -28 Td", "/F1 11 Tf");
  for (const line of lines) {
    body.push(`(${esc(line)}) Tj`, "0 -16 Td");
  }
  body.push("ET");
  const stream = body.join("\n");

  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  downloadBlob(filename, pdf, "application/pdf");
}
