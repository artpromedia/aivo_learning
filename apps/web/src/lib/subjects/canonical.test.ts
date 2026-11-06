import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  SUBJECT_IDS,
  SUBJECT_NAME_KEYS,
  normalizeSubjectId,
  subjectDisplayName,
  subjectNameKey,
} from "./canonical";
import { SUBJECT_OPTIONS, subjectLabel, subjectOptionFor } from "@/components/teacher/curriculum/shared";
import { ASSESSMENT_SECTIONS } from "@/lib/assessment/instrument";

const MESSAGES_DIR = join(__dirname, "../../../messages");
const catalogs = readdirSync(MESSAGES_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => [f, JSON.parse(readFileSync(join(MESSAGES_DIR, f), "utf8")).subjectNames as Record<string, string>] as const);
const en = Object.fromEntries(catalogs)["en.json"];
const tsn = (key: string) => en[key] ?? `MISSING:${key}`;
const tCurriculum = (key: string) => (key === "subjects.other" ? "Other" : `MISSING:${key}`);

const LEGACY = [
  "ela", "history", "social_studies", "sel", "pe", "pe_health", "languages", "world_languages",
  "stem", "stem_engineering", "creative", "creative_arts", "life_skills", "life-skills", "lifeSkills",
  "executive_function", "mathematics", "english",
];

describe("canonical subject vocabulary", () => {
  it("has a label for every SubjectId (plus combined ELA) in every locale catalog", () => {
    expect(catalogs.length).toBe(10);
    for (const [file, names] of catalogs) {
      for (const key of [...Object.values(SUBJECT_NAME_KEYS), "readingWriting"]) {
        expect(names?.[key], `${file} subjectNames.${key}`).toBeTruthy();
      }
    }
  });

  it.each([...SUBJECT_IDS, ...LEGACY])("never shows the raw slug for %s", (raw) => {
    const label = subjectDisplayName(raw, tsn);
    expect(label).not.toMatch(/MISSING|_/);
    expect(label).not.toBe(raw);
    expect(subjectLabel(raw, tCurriculum, tsn)).toBe(label);
  });

  it("keeps writing and life skills separate from reading and executive function", () => {
    expect(subjectNameKey("writing")).toBe("writing");
    expect(subjectNameKey("reading")).toBe("reading");
    expect(subjectNameKey("life_skills")).toBe("life");
    expect(subjectNameKey("executive-function")).toBe("executiveFunction");
    expect(subjectNameKey("ela")).toBe("readingWriting");
  });

  it("humanizes unknown subjects instead of rendering a slug", () => {
    expect(normalizeSubjectId("astro_physics")).toBeNull();
    expect(subjectDisplayName("astro_physics", tsn)).toBe("Astro physics");
  });

  it("teacher curriculum offers every canonical subject and maps legacy requests", () => {
    expect(SUBJECT_OPTIONS).toEqual([...SUBJECT_IDS, "other"]);
    expect(subjectOptionFor("social_studies")).toBe("social-studies");
    expect(subjectOptionFor("ela")).toBe("reading");
    expect(subjectOptionFor("woodshop")).toBe("other");
    expect(subjectLabel(null, tCurriculum, tsn)).toBe("Other");
  });

  it("assessment focus options are canonical subject ids", () => {
    const opts = ASSESSMENT_SECTIONS.flatMap((s) => s.questions).find((q) => q.id === "subjects")?.opts ?? [];
    expect(opts.length).toBeGreaterThan(0);
    for (const o of opts) expect(SUBJECT_IDS as readonly string[]).toContain(o);
  });
});
