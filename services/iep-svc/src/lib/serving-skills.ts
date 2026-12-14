/**
 * DV2-11 (SE-03): Single-source read-only catalog over `@aivo/skill-graphs`'s
 * `SERVING_GRAPHS` for IEP goal/objective skill picking and write validation.
 *
 * Every `(skillGraphId, skillId)` pair comes directly from `SERVING_GRAPHS` —
 * the exact same graphs `learning-svc`'s `graphSkillRefsFor` uses when
 * emitting lesson mastery evidence — so there is one mapping, never a copy.
 */
import { SERVING_GRAPHS } from "@aivo/skill-graphs";

export interface ServingSkillEntry {
  skillGraphId: string;
  skillId: string;
  title: string;
  subject: string;
  gradeBand: string;
  standardCodes: string[];
  searchHaystack: string;
}

export interface ServingSkillWire {
  skillGraphId: string;
  skillId: string;
  title: string;
  subject: string;
  gradeBand: string;
  standardCodes: string[];
}

export interface SkillRefInput {
  skillGraphId: string;
  skillId: string;
}

export interface ResolvedSkillRefWire {
  skillGraphId: string;
  skillId: string;
  valid: boolean;
  title: string | null;
  subject: string | null;
  gradeBand: string | null;
  standardCodes: string[];
}

function refKey(skillGraphId: string, skillId: string): string {
  return `${skillGraphId}\0${skillId}`;
}

const CATALOG_ENTRIES: readonly ServingSkillEntry[] = Object.freeze(
  SERVING_GRAPHS.flatMap((graph) =>
    graph.skills.map((skill) => ({
      skillGraphId: graph.id,
      skillId: skill.id,
      title: skill.title,
      subject: graph.subject,
      gradeBand: skill.gradeBand,
      standardCodes: skill.frameworkRefs.map((ref) => `${ref.framework}:${ref.code}`),
      searchHaystack: [
        skill.id,
        skill.title,
        graph.subject,
        skill.gradeBand,
        skill.subDomain ?? "",
        ...skill.frameworkRefs.flatMap((ref) => [ref.framework, ref.code, ref.label ?? ""]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    })),
  ),
);

const CATALOG_BY_KEY: Readonly<Record<string, ServingSkillEntry>> = Object.freeze(
  Object.fromEntries(CATALOG_ENTRIES.map((entry) => [refKey(entry.skillGraphId, entry.skillId), entry])),
);

export const SERVING_SKILL_SUBJECTS: readonly string[] = Object.freeze(
  [...new Set(SERVING_GRAPHS.map((g) => g.subject))].sort(),
);

export const SERVING_SKILL_GRADE_BANDS: readonly string[] = Object.freeze(
  [...new Set(CATALOG_ENTRIES.map((e) => e.gradeBand))].sort(),
);

function toWire(entry: ServingSkillEntry): ServingSkillWire {
  return {
    skillGraphId: entry.skillGraphId,
    skillId: entry.skillId,
    title: entry.title,
    subject: entry.subject,
    gradeBand: entry.gradeBand,
    standardCodes: entry.standardCodes,
  };
}

export function isServingSkillRef(ref: SkillRefInput): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOG_BY_KEY, refKey(ref.skillGraphId, ref.skillId));
}

export function resolveServingSkillRefs(refs: readonly SkillRefInput[]): ResolvedSkillRefWire[] {
  return refs.map((ref) => {
    const key = refKey(ref.skillGraphId, ref.skillId);
    const found = Object.prototype.hasOwnProperty.call(CATALOG_BY_KEY, key) ? CATALOG_BY_KEY[key] : undefined;
    if (!found) {
      return {
        skillGraphId: ref.skillGraphId,
        skillId: ref.skillId,
        valid: false,
        title: null,
        subject: null,
        gradeBand: null,
        standardCodes: [],
      };
    }
    return {
      skillGraphId: found.skillGraphId,
      skillId: found.skillId,
      valid: true,
      title: found.title,
      subject: found.subject,
      gradeBand: found.gradeBand,
      standardCodes: found.standardCodes,
    };
  });
}

export function listServingSkills(args: {
  subject?: string;
  gradeBand?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): {
  skills: ServingSkillWire[];
  total: number;
  limit: number;
  offset: number;
  subjects: readonly string[];
  gradeBands: readonly string[];
} {
  const subjectFilter = (args.subject ?? "").trim().toLowerCase();
  const gradeBandFilter = (args.gradeBand ?? "").trim().toLowerCase();
  const q = (args.q ?? "").trim().toLowerCase();
  const limit = Math.max(1, Math.min(100, Number.isFinite(args.limit) ? Math.trunc(args.limit!) : 50));
  const offset = Math.max(0, Number.isFinite(args.offset) ? Math.trunc(args.offset!) : 0);

  const matched = CATALOG_ENTRIES.filter((entry) => {
    if (subjectFilter && entry.subject.toLowerCase() !== subjectFilter) return false;
    if (gradeBandFilter && entry.gradeBand.toLowerCase() !== gradeBandFilter) return false;
    if (q && !entry.searchHaystack.includes(q)) return false;
    return true;
  });

  return {
    skills: matched.slice(offset, offset + limit).map(toWire),
    total: matched.length,
    limit,
    offset,
    subjects: SERVING_SKILL_SUBJECTS,
    gradeBands: SERVING_SKILL_GRADE_BANDS,
  };
}

export function allServingSkillEntries(): readonly ServingSkillEntry[] {
  return CATALOG_ENTRIES;
}

/**
 * Find any new or changed `skillRefs` not in `SERVING_GRAPHS`.
 * References already present on `existingRefs` and sent back unchanged are
 * accepted so legacy goals remain editable without rewriting signed plans.
 */
export function findInvalidNewSkillRefs(
  incomingRefs: readonly SkillRefInput[] | undefined,
  existingRefs: readonly SkillRefInput[] = [],
): SkillRefInput[] {
  if (!incomingRefs || incomingRefs.length === 0) return [];
  const existingKeys = new Set(existingRefs.map((r) => refKey(r.skillGraphId, r.skillId)));
  const invalid: SkillRefInput[] = [];
  for (const ref of incomingRefs) {
    const key = refKey(ref.skillGraphId, ref.skillId);
    if (existingKeys.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(CATALOG_BY_KEY, key)) {
      invalid.push({ skillGraphId: ref.skillGraphId, skillId: ref.skillId });
    }
  }
  return invalid;
}
