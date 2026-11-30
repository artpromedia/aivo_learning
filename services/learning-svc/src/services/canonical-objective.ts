/**
 * X-07: Canonical curriculum objective resolution (prepare → completion → export).
 *
 * Certification receipts and the K–12 coverage verifier require the canonical
 * universe objective ID (e.g. `u.math.ccss.3-nf-a-1`), never a raw framework
 * standard code (e.g. `3.NF.A.1`) or an ambiguous multi-objective guess.
 *
 * Resolution is deterministic and fail-closed:
 *   - A canonical `u.<subject>.*` ID is preserved verbatim.
 *   - A graph skill ID (raw or normalized via `normalizeCurriculumSkillId`)
 *     resolves to a canonical ID ONLY when `SEED_GRAPHS` maps it to exactly ONE
 *     `universeRefs` entry.
 *   - Multi-objective skills, unmapped identifiers, raw standard codes, or
 *     conflicting prepare/Today/completion IDs return `null` (unresolved).
 */
import { SEED_GRAPHS, normalizeCurriculumSkillId } from "@aivo/skill-graphs";

export const CANONICAL_OBJECTIVE_ID_RE = /^u\.[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/i;

export function isCanonicalObjectiveId(value: string | null | undefined): value is string {
  return typeof value === "string" && CANONICAL_OBJECTIVE_ID_RE.test(value.trim());
}

interface CanonicalObjectiveIndex {
  bySkillKey: Map<string, Set<string>>;
  knownObjectives: Set<string>;
}

let cachedIndex: CanonicalObjectiveIndex | null = null;

function skillLookupKeys(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const normalized = normalizeCurriculumSkillId(trimmed);
  const out = new Set<string>([trimmed.toLowerCase()]);
  if (normalized) out.add(normalized.toLowerCase());
  return [...out];
}

function getIndex(): CanonicalObjectiveIndex {
  if (cachedIndex) return cachedIndex;
  const bySkillKey = new Map<string, Set<string>>();
  const knownObjectives = new Set<string>();
  for (const graph of SEED_GRAPHS) {
    for (const skill of graph.skills) {
      const refs = (skill.universeRefs ?? []).filter((r): r is string => isCanonicalObjectiveId(r));
      if (refs.length === 0) continue;
      for (const ref of refs) knownObjectives.add(ref);
      for (const key of skillLookupKeys(skill.id)) {
        let set = bySkillKey.get(key);
        if (!set) {
          set = new Set<string>();
          bySkillKey.set(key, set);
        }
        for (const ref of refs) set.add(ref);
      }
    }
  }
  cachedIndex = { bySkillKey, knownObjectives };
  return cachedIndex;
}

/** All canonical `u.*` objective IDs mapped from one or more graph skill IDs. */
export function canonicalObjectiveIdsForSkills(skillIds: readonly (string | null | undefined)[]): string[] {
  const { bySkillKey } = getIndex();
  const refs = new Set<string>();
  for (const raw of skillIds) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    if (isCanonicalObjectiveId(raw)) {
      refs.add(raw.trim());
      continue;
    }
    for (const key of skillLookupKeys(raw)) {
      const mapped = bySkillKey.get(key);
      if (mapped) {
        for (const ref of mapped) refs.add(ref);
      }
    }
  }
  return [...refs].sort();
}

function resolveUniqueSkill(raw: string | null | undefined): string | null | "ambiguous" {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (isCanonicalObjectiveId(trimmed)) return trimmed;
  const { bySkillKey } = getIndex();
  const refs = new Set<string>();
  for (const key of skillLookupKeys(trimmed)) {
    const mapped = bySkillKey.get(key);
    if (mapped) {
      for (const ref of mapped) refs.add(ref);
    }
  }
  if (refs.size === 1) return [...refs][0]!;
  if (refs.size > 1) return "ambiguous";
  return null;
}

export interface ResolveCanonicalObjectiveInput {
  todayObjectiveId?: string | null;
  persistedCanonicalObjectiveId?: string | null;
  primaryGraphSkillId?: string | null;
  graphSkillIds?: readonly (string | null | undefined)[];
  skillCode?: string | null;
}

/**
 * Resolve the single canonical universe objective ID (`u.*`) for a session, or
 * `null` when absent, ambiguous, or contradictory.
 */
export function resolveCanonicalObjectiveId(input: ResolveCanonicalObjectiveInput): string | null {
  const persisted = isCanonicalObjectiveId(input.persistedCanonicalObjectiveId)
    ? input.persistedCanonicalObjectiveId.trim()
    : null;

  if (typeof input.todayObjectiveId === "string" && input.todayObjectiveId.trim().length > 0) {
    const todayResolved = resolveUniqueSkill(input.todayObjectiveId);
    if (todayResolved === "ambiguous" || todayResolved === null) return null;
    if (persisted && persisted !== todayResolved) return null;
    return todayResolved;
  }

  if (persisted) return persisted;

  if (input.primaryGraphSkillId) {
    const primary = resolveUniqueSkill(input.primaryGraphSkillId);
    if (primary === "ambiguous") return null;
    if (primary !== null) return primary;
  }

  if (input.graphSkillIds && input.graphSkillIds.length > 0) {
    const refs = canonicalObjectiveIdsForSkills(input.graphSkillIds);
    if (refs.length === 1) return refs[0]!;
    if (refs.length > 1) return null;
  }

  if (input.skillCode) {
    const fromSkill = resolveUniqueSkill(input.skillCode);
    if (fromSkill && fromSkill !== "ambiguous") return fromSkill;
  }

  return null;
}
