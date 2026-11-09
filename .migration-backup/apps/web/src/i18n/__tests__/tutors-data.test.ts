import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { TUTORS } from "@/lib/tutors";

/**
 * Drift guard: the English `marketing.tutorsData` catalog (the localization source that the 9
 * translated catalogs mirror) must stay byte-for-byte in step with the localizable fields in
 * src/lib/tutors.ts. If you edit a tutor's copy in one place, this fails until both agree.
 */
const en = JSON.parse(readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8"));
const data = en.marketing.tutorsData as Record<string, unknown>;

describe("marketing.tutorsData mirrors src/lib/tutors.ts", () => {
  it("has exactly one entry per tutor", () => {
    expect(Object.keys(data).sort()).toEqual(TUTORS.map((t) => t.slug).sort());
  });

  for (const t of TUTORS) {
    it(`${t.slug}: localizable fields match the source of truth`, () => {
      expect(data[t.slug]).toEqual({
        subject: t.subject,
        tagline: t.tagline,
        summary: t.summary,
        adapts: t.adapts,
        focus: t.focus,
        example: { prompt: t.example.prompt, reply: t.example.reply },
      });
    });
  }
});
