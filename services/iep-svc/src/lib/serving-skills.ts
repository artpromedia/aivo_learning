/**
 * DV2-11 (SE-03): Single-source index over `@aivo/skill-graphs`'s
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

const ALL_SERVING_SKILLS: ServingSkillEntry[] = [];
const BY_KEY = new Map<string, ServingSkillEntry>();
const SUBJECT_SET = new Set<string>();
const GRADE_BAND_SET = new Set<string>();

function refKey(skillGraphId: string, skillId: string): string {
  return `${skillGraphId}\0${skillId}`;
}

for (const graph of SERVING_GRAPHS) {
  SUBJECT_SET.add(graph.subject);
  for (const skill of graph.skills) {
    GRADE_BAND_SET.add(skill.gradeBand);
    const standardCodes = skill.frameworkRefs.map((ref) => `${ref.framework}:${ref.code}`);
    const entry: ServingSkillEntry = {
      skillGraphId: graph.id,
      skillId: skill.id,
      title: skill.title,
      subject: graph.subject,
      gradeBand: skill.gradeBand,
      standardCodes,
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
    };
    ALL_SERVING_SKILLS.push(entry);
    BY_KEY.set(refKey(graph.id, skill.id), entry);
  }
}

export const SERVING_SKILL_SUBJECTS: readonly string[] = [...SUBJECT_SET].sort();
export const SERVING_SKILL_GRADE_BANDS: readonly string[] = [...GRADE_BAND_SET].sort();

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
  return BY_KEY.has(refKey(ref.skillGraphId, ref.skillId));
}

export function resolveServingSkillRefs(refs: readonly SkillRefInput[]): ResolvedSkillRefWire[] {
  return refs.map((ref) => {
    const found = BY_KEY.get(refKey(ref.skillGraphId, ref.skillId));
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

  const matched = ALL_SERVING_SKILLS.filter((entry) => {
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
  return ALL_SERVING_SKILLS;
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
    if (!BY_KEY.has(key)) {
      invalid.push({ skillGraphId: ref.skillGraphId, skillId: ref.skillId });
    }
  }
  return invalid;
}
