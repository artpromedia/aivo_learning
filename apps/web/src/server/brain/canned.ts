/**
 * Localized deterministic tutor utterances (the degradation-ladder floor).
 *
 * These are the safe, canned lines the orchestrator delivers when the model is
 * unavailable, the turn is degraded, or guardrails block a generation. English
 * is the source of truth; German is the first fully-translated locale. Any
 * locale without a populated set falls back to English here — the LLM language
 * DIRECTIVE still drives free-text generation in-language, so the only gap for
 * an unpopulated locale is the deterministic fallback text, not the live tutor.
 *
 * Keep `en` byte-identical to the legacy inline templates so existing behaviour
 * (and tests) are unchanged when no language is selected.
 */
import type { AgentAction } from "./tutors";
import { DEFAULT_LOCALE, normalizeLocale } from "./language";

type CannedSet = Record<AgentAction, (name: string) => string>;

const en: CannedSet = {
  offer_break: (n) => `Nice effort, ${n}. Let's take a quick movement break and come back fresh. 🌿`,
  insert_scaffold: () => `Let's break this into a smaller step. Watch how I start, then you try the next part.`,
  switch_modality: () => `Let's try this a different way — here's a picture-based version.`,
  remediate: () => `Let's revisit this one together. We'll go slower and use what you already know.`,
  advance: (n) => `You've got this, ${n}! Ready for the next one? ⭐`,
  present_surface: () => `Here's your next practice. Take your time.`,
  end_early: (n) => `Great work today, ${n}. We'll pick this up next time.`,
  say: (n) => `Keep going, ${n} — you're doing great.`,
};

const de: CannedSet = {
  offer_break: (n) => `Schöne Arbeit, ${n}. Machen wir eine kurze Bewegungspause und kommen frisch zurück. 🌿`,
  insert_scaffold: () => `Teilen wir das in einen kleineren Schritt auf. Schau zu, wie ich anfange, und versuch dann den nächsten Teil.`,
  switch_modality: () => `Probieren wir es einmal anders — hier ist eine bildbasierte Version.`,
  remediate: () => `Schauen wir uns das gemeinsam noch einmal an. Wir gehen langsamer vor und nutzen, was du schon kannst.`,
  advance: (n) => `Das schaffst du, ${n}! Bereit für die nächste Aufgabe? ⭐`,
  present_surface: () => `Hier ist deine nächste Übung. Lass dir ruhig Zeit.`,
  end_early: (n) => `Großartige Arbeit heute, ${n}. Wir machen beim nächsten Mal weiter.`,
  say: (n) => `Weiter so, ${n} — du machst das großartig.`,
};

const CANNED_BY_LOCALE: Record<string, CannedSet> = { en, de };

/**
 * The canned utterance for `action` in `locale`, interpolating the learner's
 * name. Unknown actions fall back to `say`; unpopulated locales fall back to
 * English. `locale` is normalised first so "de-DE"/"German"-derived codes work.
 */
export function cannedUtterance(locale: string, action: string, name: string): string {
  const set = CANNED_BY_LOCALE[normalizeLocale(locale)] ?? CANNED_BY_LOCALE[DEFAULT_LOCALE];
  const fn = (set as Record<string, (n: string) => string>)[action] ?? set.say;
  return fn(name);
}

/** Locales with a fully-populated canned set (English fallback covers the rest). */
export const CANNED_LOCALES = Object.keys(CANNED_BY_LOCALE);
