/**
 * BK-F2: readable skill data from the skill catalogue, server side only —
 * the family-svc twin of learning-svc's src/services/skill-catalogue.ts
 * (services share no code outside packages; the two stay identical until
 * the lookup can move to a skill-graphs server entry, see
 * docs/adaptive-learning/bk-f2-readable-skills-design.md, open decision 5).
 *
 * The catalogue is `@aivo/skill-graphs/data/catalogue.generated.json` — the
 * exported form of the seed graphs (label, canonical subject, sub-domain,
 * grade band, framework refs), kept in sync by CI (`export:check`) and read
 * the same way by mastery-svc's skill registry. It is read lazily, once,
 * through the installed package directory, with `node:fs`; clients only
 * ever receive the five per-row fields.
 *
 * Ids are matched after `normalizeCurriculumSkillId`. A key that is not in
 * the catalogue (most brain-state mastery keys are lesson topics today) gets
 * null for every field — never a guessed label.
 */
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { normalizeCurriculumSkillId } from "@aivo/skill-graphs";

export interface CatalogueFrameworkRef {
  framework: string;
  code: string;
  label?: string;
}

/** One catalogue record, reduced to what the adult read models serve. */
export interface CatalogueSkill {
  id: string;
  label: string;
  subject: string;
  subDomain: string | null;
  gradeBand: string;
  frameworkRefs: CatalogueFrameworkRef[];
}

/** The five fields every adult skill row carries (null = not in the catalogue). */
export interface SkillCatalogueFields {
  label: string | null;
  subject: string | null;
  subDomain: string | null;
  gradeBand: string | null;
  frameworkRefs: CatalogueFrameworkRef[] | null;
}

export const NO_CATALOGUE_FIELDS: Readonly<SkillCatalogueFields> = Object.freeze({
  label: null,
  subject: null,
  subDomain: null,
  gradeBand: null,
  frameworkRefs: null,
});

export type SkillCatalogueState = "available" | "unavailable";

export interface SkillCatalogue {
  readonly state: SkillCatalogueState;
  /** Every record, in catalogue order. */
  readonly skills: readonly CatalogueSkill[];
  /** The record for a row's skill id (any casing / seed form), or null. */
  get(skillId: string): CatalogueSkill | null;
  /** The five per-row fields; NO_CATALOGUE_FIELDS when the id is unknown. */
  fieldsFor(skillId: string): SkillCatalogueFields;
}

export function normalizeSkillId(skillId: string): string {
  return normalizeCurriculumSkillId(String(skillId ?? ""));
}

function toRecord(raw: unknown): CatalogueSkill | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.label !== "string" || typeof r.subject !== "string" || typeof r.gradeBand !== "string") {
    return null;
  }
  const refs = Array.isArray(r.frameworkRefs)
    ? (r.frameworkRefs as unknown[]).flatMap((ref) => {
        if (!ref || typeof ref !== "object") return [];
        const f = ref as Record<string, unknown>;
        if (typeof f.framework !== "string" || typeof f.code !== "string") return [];
        return [{ framework: f.framework, code: f.code, ...(typeof f.label === "string" ? { label: f.label } : {}) }];
      })
    : [];
  return {
    id: r.id,
    label: r.label,
    subject: r.subject,
    subDomain: typeof r.subDomain === "string" && r.subDomain.length > 0 ? r.subDomain : null,
    gradeBand: r.gradeBand,
    frameworkRefs: refs,
  };
}

/** Build a catalogue from records (pure; tests pass fixtures). */
export function createSkillCatalogue(
  records: readonly unknown[],
  state: SkillCatalogueState = "available",
): SkillCatalogue {
  const skills: CatalogueSkill[] = [];
  const byId = new Map<string, CatalogueSkill>();
  for (const raw of records) {
    const rec = toRecord(raw);
    if (!rec) continue;
    const key = normalizeSkillId(rec.id);
    if (byId.has(key)) continue; // first definition wins, as in the exporter
    byId.set(key, rec);
    skills.push(rec);
  }
  const get = (skillId: string) => (skillId ? byId.get(normalizeSkillId(skillId)) ?? null : null);
  return {
    state,
    skills,
    get,
    fieldsFor(skillId: string): SkillCatalogueFields {
      const rec = get(skillId);
      if (!rec) return { ...NO_CATALOGUE_FIELDS };
      return {
        label: rec.label,
        subject: rec.subject,
        subDomain: rec.subDomain,
        gradeBand: rec.gradeBand,
        frameworkRefs: rec.frameworkRefs.map((ref) => ({ ...ref })),
      };
    },
  };
}

export const UNAVAILABLE_SKILL_CATALOGUE: SkillCatalogue = createSkillCatalogue([], "unavailable");

/** Where the installed @aivo/skill-graphs keeps the generated catalogue. */
export function defaultCataloguePath(): string | null {
  try {
    const entry = createRequire(import.meta.url).resolve("@aivo/skill-graphs");
    // Walk up from whichever file the package root points at to the package
    // directory itself, so a change of entry file (BK-F1) does not move it.
    let dir = dirname(entry);
    for (let i = 0; i < 8; i += 1) {
      const pkg = join(dir, "package.json");
      if (existsSync(pkg)) {
        const name = (JSON.parse(readFileSync(pkg, "utf8")) as { name?: string }).name;
        if (name === "@aivo/skill-graphs") return join(dir, "data", "catalogue.generated.json");
      }
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  } catch {
    /* unresolvable package → caller reports unavailable */
  }
  return null;
}

/** Read a catalogue file; unreadable → the unavailable catalogue. */
export function loadSkillCatalogue(
  path: string | null,
  warn: (msg: string, detail: Record<string, unknown>) => void = (msg, detail) =>
    console.warn(JSON.stringify({ level: "warn", msg, ...detail })),
): SkillCatalogue {
  if (!path) {
    warn("skill_catalogue_unavailable", { reason: "package_not_resolved" });
    return UNAVAILABLE_SKILL_CATALOGUE;
  }
  try {
    const doc = JSON.parse(readFileSync(path, "utf8")) as { skills?: unknown };
    if (!Array.isArray(doc.skills)) throw new Error("catalogue has no skills array");
    return createSkillCatalogue(doc.skills);
  } catch (err) {
    warn("skill_catalogue_unavailable", { reason: (err as Error)?.message ?? "read_failed", path });
    return UNAVAILABLE_SKILL_CATALOGUE;
  }
}

let cached: SkillCatalogue | null = null;

/** The process-wide catalogue, read on first use. */
export function getSkillCatalogue(): SkillCatalogue {
  if (!cached) cached = loadSkillCatalogue(defaultCataloguePath());
  return cached;
}

/** Test seam: replace (or with null, reset) the process-wide catalogue. */
export function setSkillCatalogueForTests(catalogue: SkillCatalogue | null): void {
  cached = catalogue;
}
