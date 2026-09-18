/**
 * L-C1 — publication metadata is bound to the exact document content.
 *
 * The legal pages render version/effective chips and change summaries from
 * the publication registry, not from the markdown, so this test is what
 * prevents drift: revising a document without updating its record (hash,
 * version, lastUpdated) fails here, and a registry claim about a version
 * that the document header does not carry fails here too.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_KEYS, LEGAL_PUBLICATION } from "@/content/legal/publication";

const LEGAL_DIR = path.join(process.cwd(), "src/content/legal");

describe("legal publication metadata ↔ document binding", () => {
  for (const key of LEGAL_KEYS) {
    const record = LEGAL_PUBLICATION[key];
    const file = path.join(LEGAL_DIR, `${key}.md`);

    it(`${key}: file exists and contentSha256 matches`, () => {
      const raw = fs.readFileSync(file);
      const sha = crypto.createHash("sha256").update(raw).digest("hex");
      expect(sha).toBe(record.contentSha256);
    });

    it(`${key}: header version and last-updated match the registry`, () => {
      const md = fs.readFileSync(file, "utf8");
      const meta = md.split("\n").find((l) => /^\*\*Version:/.test(l.trim())) ?? "";
      expect(meta).toContain(`**Version:** ${record.version}`);
      expect(meta).toContain(`**Last updated:** ${record.lastUpdated}`);
    });
  }

  it("every markdown document in the directory has a publication record", () => {
    const files = fs
      .readdirSync(LEGAL_DIR)
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.replace(/\.md$/, ""))
      .sort();
    expect(files).toEqual([...LEGAL_KEYS].sort());
  });

  it("change summaries are only claimed for documents revised on a later date", () => {
    for (const key of LEGAL_KEYS) {
      const r = LEGAL_PUBLICATION[key];
      if (r.changeSummary.length > 0) {
        // A change box requires the revision date it describes.
        expect(r.lastUpdated).not.toBe("August 15, 2026");
      }
    }
  });
});
