/**
 * Glossary terms (K-T2 check `glossary`, and the prompt's glossary block).
 *
 * docs/i18n/translation-glossary.json has two halves:
 * - `doNotTranslate` and `tutorNames`: kept verbatim. K-T1 turns them into
 *   `glossary` protected spans; the check requires each span.
 * - `domainTerms`: each with a per-locale `translations` slot. A slot
 *   counts only when it is `{ "text": "…", "status": "approved" | "published" }`
 *   (K-T2's reading of the empty slots; design note, open decision 6). Every
 *   slot is empty today, so this half has nothing to enforce yet.
 */
import { countOccurrences } from "../protect.js";

export interface GlossaryRendering {
  /** The English term. */
  term: string;
  /** The approved rendering in the locale. */
  text: string;
}

/** Statuses of a domain-term slot that make it binding. */
export const BINDING_GLOSSARY_STATUSES = ["approved", "published"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The approved domain-term renderings for one locale. */
export function approvedGlossaryRenderings(glossary: unknown, locale: string): GlossaryRendering[] {
  if (!isRecord(glossary) || !Array.isArray(glossary.domainTerms)) return [];
  const out: GlossaryRendering[] = [];
  for (const entry of glossary.domainTerms) {
    if (!isRecord(entry) || typeof entry.en !== "string" || !isRecord(entry.translations)) continue;
    const slot = entry.translations[locale];
    if (!isRecord(slot) || typeof slot.text !== "string" || slot.text.trim() === "") continue;
    if (!(BINDING_GLOSSARY_STATUSES as readonly unknown[]).includes(slot.status)) continue;
    out.push({ term: entry.en, text: slot.text });
  }
  return out;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whether `text` uses the English `term` (case-insensitive, whole words, an optional plural s). */
export function usesTerm(text: string, term: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?:s|es)?(?![\\p{L}\\p{N}])`, "iu").test(text);
}

/** The renderings that apply to an English string. */
export function renderingsFor(english: string, renderings: readonly GlossaryRendering[]): GlossaryRendering[] {
  return renderings.filter((r) => usesTerm(english, r.term));
}

/** Problems with the draft's glossary use. `keep` are the field's glossary span texts. */
export function glossaryProblems(english: string, draft: string, keep: readonly string[], renderings: readonly GlossaryRendering[]): string[] {
  const problems: string[] = [];
  const counts = new Map<string, number>();
  for (const term of keep) counts.set(term, (counts.get(term) ?? 0) + 1);
  for (const [term, count] of counts) {
    if (countOccurrences(draft, term) < count) problems.push(`"${term}" must stay as it is`);
  }
  const lower = draft.toLocaleLowerCase();
  for (const rendering of renderingsFor(english, renderings)) {
    if (!lower.includes(rendering.text.toLocaleLowerCase())) problems.push(`"${rendering.term}" must be rendered "${rendering.text}"`);
  }
  return problems;
}
