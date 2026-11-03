/**
 * Self-regulation support vocabulary for `self_regulation_support_add` (D-F).
 *
 * Pedagogy reads a learner's regulation supports from the governing
 * revision's `synthesis_profile.regulationSupports` (@aivo/pedagogy
 * resolveInstructionalContext → `sel.supports`). The profile synthesizer
 * (assessment-svc profile-synthesizer.ts) fills that list with the Discovery
 * questionnaire's own option labels — REG-01 "Effective supports" and
 * REG-02 "Strategies that work" (apps/web lib/assessment/constructs.ts) — and
 * the family / care-team surfaces show those labels to adults verbatim. An
 * approved recommendation therefore proposes and writes THOSE labels, so a
 * recommendation-added support is indistinguishable in kind from a reported
 * one (and dedupes against it).
 *
 * "Movement breaks" is also a token of @aivo/pedagogy's support catalog
 * (`breaks`, via normalizeSupportToken) and the synthesizer's own
 * requiresSensoryBreaks trigger — it is the default when a legacy proposal
 * carried the placeholder "on".
 */

/** REG-01 options ("Which supports actually help … settle and re-focus?"). */
const REG_01_SUPPORTS = [
  "Movement breaks",
  "Quiet space",
  "Visual timer",
  "First–then board",
  "Fidget tool",
  "Music or headphones",
  "Deep pressure",
  "Warning before changes",
] as const;

/** REG-02 options ("Which strategies work …?"). */
const REG_02_STRATEGIES = [
  "Set routines",
  "A choice between two options",
  "Countdown warnings",
  "Breaks before hard tasks",
  "Praise & rewards",
  "Doing it together first",
] as const;

export const REGULATION_SUPPORT_VOCABULARY: readonly string[] = [...REG_01_SUPPORTS, ...REG_02_STRATEGIES];

/** Homework frustration / heavy erasing: a break before the hard part, then a modelled first step. */
export const HOMEWORK_REGULATION_SUPPORTS: readonly string[] = ["Breaks before hard tasks", "Doing it together first"];

/** Care-team reported focus drop / regulation difficulty: settle-and-refocus supports. */
export const CARE_TEAM_REGULATION_SUPPORTS: readonly string[] = ["Movement breaks", "Visual timer"];

/** What a legacy placeholder proposal ("on") resolves to — breaks, which both legacy summaries named. */
export const DEFAULT_REGULATION_SUPPORTS: readonly string[] = ["Movement breaks"];

/** Placeholder values the pre-D-F generator proposed instead of a support. */
const PLACEHOLDERS: ReadonlySet<string> = new Set(["on", "off", "true", "false", "yes", "no", "enabled", "disabled"]);

/** At most this many supports per recommendation (each is one brain delta; the owner caps deltas at 8). */
export const MAX_REGULATION_SUPPORTS_PER_RECOMMENDATION = 4;

function key(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/&/g, "and")
    .replace(/[\s_-]+/g, "_");
}

const LABEL_BY_KEY: ReadonlyMap<string, string> = new Map(REGULATION_SUPPORT_VOCABULARY.map((l) => [key(l), l]));

/** The vocabulary label a token names ("quiet_space" → "Quiet space"); other text is kept as written. */
export function canonicalRegulationSupport(token: string): string {
  return LABEL_BY_KEY.get(key(token)) ?? token.trim();
}

/** True when two supports name the same thing (vocabulary-aware, case/spacing-insensitive). */
export function sameRegulationSupport(a: string, b: string): boolean {
  return key(canonicalRegulationSupport(a)) === key(canonicalRegulationSupport(b));
}

/**
 * The concrete supports a proposal names: a string, a string[] or
 * `{ supports: string[] }` / `{ value: string }`. Each is mapped onto its
 * vocabulary label; a placeholder ("on") or an empty proposal resolves to
 * DEFAULT_REGULATION_SUPPORTS. Returns null only for a proposal of the
 * wrong type (an object with no usable field, a number…).
 */
export function resolveRegulationSupports(proposed: unknown): string[] | null {
  let raw: unknown[];
  if (proposed == null) raw = [];
  else if (typeof proposed === "string") raw = [proposed];
  else if (Array.isArray(proposed)) raw = proposed;
  else if (typeof proposed === "object" && Array.isArray((proposed as { supports?: unknown }).supports)) {
    raw = (proposed as { supports: unknown[] }).supports;
  } else if (typeof proposed === "object" && typeof (proposed as { value?: unknown }).value === "string") {
    raw = [(proposed as { value: string }).value];
  } else {
    return null;
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > 120 || PLACEHOLDERS.has(trimmed.toLowerCase())) continue;
    const label = canonicalRegulationSupport(trimmed);
    if (!out.some((s) => sameRegulationSupport(s, label))) out.push(label);
  }
  const supports = out.length > 0 ? out : [...DEFAULT_REGULATION_SUPPORTS];
  return supports.slice(0, MAX_REGULATION_SUPPORTS_PER_RECOMMENDATION);
}
