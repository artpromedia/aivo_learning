import rawSkillIdMap from "./skill-id-map.generated.json";

type TutorSkillMapEntry = {
  exact: readonly string[];
  aliases: Readonly<Record<string, string>>;
};

type SkillIdMapFile = {
  generatedFrom: string;
  byTutor: Readonly<Record<string, TutorSkillMapEntry>>;
};

const RAW = (rawSkillIdMap as SkillIdMapFile).byTutor;

const EXACT_SETS = new Map<string, ReadonlySet<string>>();
for (const [slug, entry] of Object.entries(RAW)) {
  EXACT_SETS.set(slug, new Set(entry.exact));
}

/**
 * Resolve a catalogue or crosswalk skill id for a given internal tutor slug
 * onto the exact `walkGraphFor(subject)` node id accepted by lesson-shell
 * prepare (`objectiveGraphSkillId`).
 *
 * Returns `undefined` when the id is blank, unknown, or belongs to a different
 * subject so callers fall back cleanly to the normal next lesson with no error.
 */
export function resolveSubjectSkillId(
  tutorSlug: string | null | undefined,
  rawSkillId: string | null | undefined,
): string | undefined {
  if (!tutorSlug || typeof rawSkillId !== "string") return undefined;
  const slug = tutorSlug.trim().toLowerCase();
  const trimmed = rawSkillId.trim().slice(0, 200);
  if (!slug || !trimmed) return undefined;

  const exactSet = EXACT_SETS.get(slug);
  const entry = RAW[slug];
  if (!exactSet || !entry) return undefined;

  if (exactSet.has(trimmed)) return trimmed;
  const directAlias = entry.aliases[trimmed];
  if (directAlias && exactSet.has(directAlias)) return directAlias;
  const lowerAlias = entry.aliases[trimmed.toLowerCase()];
  if (lowerAlias && exactSet.has(lowerAlias)) return lowerAlias;
  return undefined;
}
