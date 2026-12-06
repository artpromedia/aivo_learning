/**
 * Curated AAC core-word vocabulary.
 *
 * Core words are the small set of high-frequency, topic-independent words that
 * make up the majority of everyday communication ("want", "more", "stop", "go",
 * …). Best practice is to anchor every AAC user's board in core vocabulary and
 * layer fringe (topic-specific) words on top — so a freshly provisioned learner
 * board is never empty.
 *
 * `symbolKey` is the stable identifier within the configured symbol set; the
 * image URL is resolved at board-build time via {@link resolveSymbolUrl} so the
 * symbol set / CDN can change without a data migration.
 */

export interface CoreWord {
  label: string;
  symbolKey: string;
  /** 0-based position in the canonical core grid. */
  row: number;
  col: number;
  /** Colour by word class: see {@link AAC_COLOUR_CONVENTION}. */
  backgroundColor: string;
}

/** Canonical core grid width. */
export const CORE_GRID_COLS = 4;

/**
 * The one colour convention every AIVO board uses: the modified Fitzgerald
 * key, by word class. Safety words share one colour so a child (and the
 * adult beside them) can find "hurt" or "bathroom" at a glance.
 */
export const AAC_COLOUR_CONVENTION = {
  people: "#FFF2A8", // yellow: pronouns and people
  action: "#B7E1A1", // green: verbs
  describing: "#A9CCE3", // blue: adjectives and adverbs
  social: "#F5B7D2", // pink: social words and questions
  negation: "#F4A6A6", // red: no, stop, not
  things: "#F9CB9C", // orange: nouns
  safety: "#D7BDE2", // purple: fixed safety words
} as const;

const C = AAC_COLOUR_CONVENTION;

type CoreSlot = Omit<CoreWord, "label"> & { labels: Record<CoreVocabularyLocale, string> };
export type CoreVocabularyLocale = "en" | "es";

/**
 * 16 core words (4x4), ordered for motor-planning stability: positions are
 * fixed in every language so a learner keeps their muscle memory.
 */
const CORE_SLOTS: CoreSlot[] = [
  { symbolKey: "i", row: 0, col: 0, backgroundColor: C.people, labels: { en: "I", es: "yo" } },
  { symbolKey: "you", row: 0, col: 1, backgroundColor: C.people, labels: { en: "you", es: "tú" } },
  { symbolKey: "want", row: 0, col: 2, backgroundColor: C.action, labels: { en: "want", es: "quiero" } },
  { symbolKey: "go", row: 0, col: 3, backgroundColor: C.action, labels: { en: "go", es: "ir" } },
  { symbolKey: "more", row: 1, col: 0, backgroundColor: C.describing, labels: { en: "more", es: "más" } },
  { symbolKey: "stop", row: 1, col: 1, backgroundColor: C.negation, labels: { en: "stop", es: "para" } },
  { symbolKey: "help", row: 1, col: 2, backgroundColor: C.action, labels: { en: "help", es: "ayuda" } },
  { symbolKey: "like", row: 1, col: 3, backgroundColor: C.action, labels: { en: "like", es: "me gusta" } },
  { symbolKey: "yes", row: 2, col: 0, backgroundColor: C.social, labels: { en: "yes", es: "sí" } },
  { symbolKey: "no", row: 2, col: 1, backgroundColor: C.negation, labels: { en: "no", es: "no" } },
  { symbolKey: "all_done", row: 2, col: 2, backgroundColor: C.describing, labels: { en: "all done", es: "terminé" } },
  { symbolKey: "play", row: 2, col: 3, backgroundColor: C.action, labels: { en: "play", es: "jugar" } },
  { symbolKey: "it", row: 3, col: 0, backgroundColor: C.people, labels: { en: "it", es: "eso" } },
  { symbolKey: "that", row: 3, col: 1, backgroundColor: C.people, labels: { en: "that", es: "ese" } },
  { symbolKey: "what", row: 3, col: 2, backgroundColor: C.social, labels: { en: "what", es: "qué" } },
  { symbolKey: "feel", row: 3, col: 3, backgroundColor: C.action, labels: { en: "feel", es: "siento" } },
];

/** Fixed safety words on every board, always in the same place ("all done" is in the core grid). */
const SAFETY_SLOTS: CoreSlot[] = [
  { symbolKey: "hurt", row: 4, col: 0, backgroundColor: C.safety, labels: { en: "hurt", es: "me duele" } },
  { symbolKey: "bathroom", row: 4, col: 1, backgroundColor: C.safety, labels: { en: "bathroom", es: "baño" } },
  { symbolKey: "sick", row: 4, col: 2, backgroundColor: C.safety, labels: { en: "sick", es: "enfermo" } },
  { symbolKey: "scared", row: 4, col: 3, backgroundColor: C.safety, labels: { en: "scared", es: "tengo miedo" } },
  { symbolKey: "break", row: 5, col: 0, backgroundColor: C.safety, labels: { en: "break", es: "descanso" } },
  { symbolKey: "too_loud", row: 5, col: 1, backgroundColor: C.safety, labels: { en: "too loud", es: "mucho ruido" } },
];

export const AAC_SAFETY_SYMBOL_KEYS: readonly string[] = [...SAFETY_SLOTS.map((s) => s.symbolKey), "all_done"];

/** The optional larger core grid: eight more high-frequency words below the safety rows. */
const LARGE_SLOTS: CoreSlot[] = [
  { symbolKey: "eat", row: 6, col: 0, backgroundColor: C.action, labels: { en: "eat", es: "comer" } },
  { symbolKey: "drink", row: 6, col: 1, backgroundColor: C.action, labels: { en: "drink", es: "beber" } },
  { symbolKey: "open", row: 6, col: 2, backgroundColor: C.action, labels: { en: "open", es: "abrir" } },
  { symbolKey: "look", row: 6, col: 3, backgroundColor: C.action, labels: { en: "look", es: "mira" } },
  { symbolKey: "big", row: 7, col: 0, backgroundColor: C.describing, labels: { en: "big", es: "grande" } },
  { symbolKey: "little", row: 7, col: 1, backgroundColor: C.describing, labels: { en: "little", es: "pequeño" } },
  { symbolKey: "again", row: 7, col: 2, backgroundColor: C.describing, labels: { en: "again", es: "otra vez" } },
  { symbolKey: "where", row: 7, col: 3, backgroundColor: C.social, labels: { en: "where", es: "dónde" } },
];

/**
 * Review state of each core set. A set that is not reviewed is served only
 * when its locale is explicitly enabled (a flag that stays off until the
 * bilingual speech-language pathologist signs, D5 and D13).
 */
export const CORE_VOCABULARY_REVIEW: Readonly<Record<CoreVocabularyLocale, "reviewed" | "pending_bilingual_slp_review">> = {
  en: "reviewed",
  es: "pending_bilingual_slp_review",
};

export interface CoreVocabularyOptions {
  /** Locales whose unreviewed core set may be served (from a flag that defaults off). */
  unreviewedLocalesEnabled?: readonly string[];
  grid?: "standard" | "large";
}

export interface ResolvedCoreVocabulary {
  /** The language the labels are actually in; English is never stored under another locale. */
  locale: CoreVocabularyLocale;
  requestedLocale: string;
  /** True when the child's language has no servable set and the board is English, labelled as English. */
  fallbackToEnglish: boolean;
  reviewStatus: "reviewed" | "pending_bilingual_slp_review";
  words: CoreWord[];
}

function baseLanguage(locale: string): string {
  return (locale || "en").trim().toLowerCase().split(/[-_]/)[0] ?? "en";
}

export function resolveCoreVocabulary(requestedLocale: string, options: CoreVocabularyOptions = {}): ResolvedCoreVocabulary {
  const base = baseLanguage(requestedLocale);
  const enabled = new Set((options.unreviewedLocalesEnabled ?? []).map(baseLanguage));
  const known = base === "en" || base === "es";
  const servable = known && (CORE_VOCABULARY_REVIEW[base as CoreVocabularyLocale] === "reviewed" || enabled.has(base));
  const locale: CoreVocabularyLocale = servable ? (base as CoreVocabularyLocale) : "en";
  const slots = [...CORE_SLOTS, ...SAFETY_SLOTS, ...(options.grid === "large" ? LARGE_SLOTS : [])];
  return {
    locale,
    requestedLocale,
    fallbackToEnglish: base !== "en" && locale === "en",
    reviewStatus: CORE_VOCABULARY_REVIEW[locale],
    words: slots.map(({ labels, ...slot }) => ({ ...slot, label: labels[locale] })),
  };
}

/** Returns the servable core words for a locale (never empty; English unless the locale's set is servable). */
export function coreWordsForLocale(locale: string, options: CoreVocabularyOptions = {}): CoreWord[] {
  return resolveCoreVocabulary(locale, options).words;
}

/**
 * Resolve a symbol image URL from its key against the configured symbol set
 * (D2). With no configured set there is no URL: a client shows the label
 * rather than a path that does not exist.
 */
export function resolveSymbolUrl(symbolKey: string, baseUrl: string | null | undefined): string | undefined {
  const trimmed = (baseUrl ?? "").trim().replace(/\/$/, "");
  if (!trimmed) return undefined;
  return `${trimmed}/${encodeURIComponent(symbolKey)}.svg`;
}
