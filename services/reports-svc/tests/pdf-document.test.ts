/**
 * The dependency-free text-PDF writer behind role-report exports (round 2 / D2).
 */
import { describe, expect, it } from "vitest";
import { extractPdfText, renderTextPdf } from "../src/runners/pdf-document.js";

describe("text PDF writer", () => {
  it("round-trips WinAnsi text, escapes delimiters and counts unencodable characters", () => {
    const out = renderTextPdf({
      title: "T",
      createdAt: "2026-11-02T00:00:00.000Z",
      lines: [{ text: "Avg mastery: —" }, { text: "a (b) \\ c" }, { text: "Zoë – café" }, { text: "漢字" }],
    });
    expect(out.buffer.subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
    expect(out.replacedChars).toBe(2);
    const text = extractPdfText(out.buffer);
    expect(text).toEqual(["Avg mastery: —", "a (b) \\ c", "Zoë – café", "??", "Page 1 of 1"]);
    // Deterministic for identical input.
    const again = renderTextPdf({ title: "T", createdAt: "2026-11-02T00:00:00.000Z", lines: [{ text: "Avg mastery: —" }, { text: "a (b) \\ c" }, { text: "Zoë – café" }, { text: "漢字" }] });
    expect(again.buffer.equals(out.buffer)).toBe(true);
  });

  it("paginates and keeps a valid xref", () => {
    const out = renderTextPdf({ title: "Long", createdAt: "2026-11-02T00:00:00.000Z", lines: Array.from({ length: 200 }, (_, i) => ({ text: `Row ${i}` })) });
    expect(out.pages).toBeGreaterThan(1);
    const src = out.buffer.toString("latin1");
    const xrefAt = Number(/startxref\n(\d+)/.exec(src)![1]);
    expect(src.slice(xrefAt, xrefAt + 4)).toBe("xref");
    // Every xref offset points at "<n> 0 obj".
    const entries = [...src.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    entries.forEach((off, i) => expect(src.slice(off).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
});
