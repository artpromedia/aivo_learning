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
  safetyGloss?: string;
  compositionLabels?: readonly string[];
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

type CoreSlot = Omit<CoreWord, "label"> & {
  labels: Record<CoreVocabularyLocale, string | { shared: string }>;
};
export type CoreVocabularyLocale = "en" | "es";

const neutralSpanishDemonstrative = { shared: "eso" };
const slotLabel = (label: CoreSlot["labels"][CoreVocabularyLocale]): string =>
  typeof label === "string" ? label : label.shared;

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
  { symbolKey: "stop", row: 1, col: 1, backgroundColor: C.negation, labels: { en: "stop", es: "¡Para!" } },
  { symbolKey: "help", row: 1, col: 2, backgroundColor: C.action, labels: { en: "help", es: "ayuda" } },
  { symbolKey: "like", row: 1, col: 3, backgroundColor: C.action, labels: { en: "like", es: "me gusta" } },
  { symbolKey: "yes", row: 2, col: 0, backgroundColor: C.social, labels: { en: "yes", es: "sí" } },
  { symbolKey: "no", row: 2, col: 1, backgroundColor: C.negation, labels: { en: "no", es: "no" } },
  { symbolKey: "all_done", row: 2, col: 2, backgroundColor: C.describing, labels: { en: "all done", es: "terminé" } },
  { symbolKey: "play", row: 2, col: 3, backgroundColor: C.action, labels: { en: "play", es: "jugar" } },
  { symbolKey: "it", row: 3, col: 0, backgroundColor: C.people, labels: { en: "it", es: neutralSpanishDemonstrative } },
  { symbolKey: "that", row: 3, col: 1, backgroundColor: C.people, labels: { en: "that", es: neutralSpanishDemonstrative } },
  { symbolKey: "what", row: 3, col: 2, backgroundColor: C.social, labels: { en: "what", es: "qué" } },
  { symbolKey: "feel", row: 3, col: 3, backgroundColor: C.action, labels: { en: "feel", es: "me siento" } },
];

/** Fixed safety words on every board, always in the same place ("all done" is in the core grid). */
const SAFETY_SLOTS: CoreSlot[] = [
  { symbolKey: "hurt", row: 4, col: 0, backgroundColor: C.safety, labels: { en: "hurt", es: "me duele" } },
  { symbolKey: "bathroom", row: 4, col: 1, backgroundColor: C.safety, labels: { en: "bathroom", es: "baño" } },
  { symbolKey: "sick", row: 4, col: 2, backgroundColor: C.safety, labels: { en: "sick", es: "me siento mal" } },
  { symbolKey: "scared", row: 4, col: 3, backgroundColor: C.safety, labels: { en: "scared", es: "tengo miedo" } },
  { symbolKey: "break", row: 5, col: 0, backgroundColor: C.safety, labels: { en: "break", es: "descanso" } },
  { symbolKey: "too_loud", row: 5, col: 1, backgroundColor: C.safety, labels: { en: "too loud", es: "demasiado ruido" } },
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
 * Review state of each core set (D13 as amended 2026-12-06, owner direction:
 * agent review and automated checks instead of waiting on a person).
 *   reviewed              signed by a person
 *   agent_checked         written by one agent run, reviewed by a separate
 *                         agent run (`CORE_VOCABULARY_AGENT_REVIEW`), and it
 *                         passes `coreVocabularyFindings`; a bilingual SLP
 *                         samples it after release
 *   pending_agent_review  not served unless the locale is explicitly enabled
 * Safety slots (hurt, bathroom, sick, scared, break, too loud) in an
 * agent-checked locale also show the English word until a person signs
 * them, because safety content keeps a person (amended D13).
 */
export type CoreVocabularyReviewStatus = "reviewed" | "agent_checked" | "pending_agent_review";

export const CORE_VOCABULARY_REVIEW: Readonly<Record<CoreVocabularyLocale, CoreVocabularyReviewStatus>> = {
  en: "reviewed",
  es: "pending_agent_review",
};

export interface CoreVocabularyAgentReview {
  writer: string;
  reviewer: string;
  reviewedAt: string;
  batch: string;
}

/** The separate agent review behind each `agent_checked` set; writer and reviewer must differ. */
export const CORE_VOCABULARY_AGENT_REVIEW: Readonly<Partial<Record<CoreVocabularyLocale, CoreVocabularyAgentReview>>> = {};

/** Locales whose safety-slot labels a person has signed. */
export const CORE_SAFETY_LABELS_SIGNED: readonly CoreVocabularyLocale[] = ["en"];

const MAX_LABEL_WORDS = 3;
/** Words spelled the same in English and the locale (not a sign of an untranslated label). */
const SHARED_SPELLINGS: Readonly<Record<string, readonly string[]>> = { es: ["no"] };

/**
 * Automated checks on a locale's core set: every slot has a label, labels are
 * at most three words, no unintended duplicate labels, and no label is the
 * English word left untranslated. Empty means it passes.
 */
export function coreVocabularyFindings(locale: CoreVocabularyLocale): string[] {
  const findings: string[] = [];
  const slots = [...CORE_SLOTS, ...SAFETY_SLOTS, ...LARGE_SLOTS];
  const seen = new Map<string, CoreSlot>();
  for (const slot of slots) {
    const translation = slot.labels[locale];
    const label = slotLabel(translation).trim();
    if (!label) {
      findings.push(`${slot.symbolKey}: no ${locale} label`);
      continue;
    }
    if (label.split(/\s+/).length > MAX_LABEL_WORDS) findings.push(`${slot.symbolKey}: label over ${MAX_LABEL_WORDS} words`);
    const key = label.toLowerCase();
    const duplicate = seen.get(key);
    if (duplicate && (typeof translation === "string" || duplicate.labels[locale] !== translation)) {
      findings.push(`${slot.symbolKey}: same label as ${duplicate.symbolKey}`);
    }
    seen.set(key, slot);
    if (locale !== "en" && key === slotLabel(slot.labels.en).toLowerCase() && !(SHARED_SPELLINGS[locale] ?? []).includes(key)) {
      findings.push(`${slot.symbolKey}: label is the untranslated English word`);
    }
  }
  return findings;
}

function agentReviewValid(review: CoreVocabularyAgentReview | undefined): boolean {
  if (!review) return false;
  const filled = [review.writer, review.reviewer, review.reviewedAt, review.batch].every((v) => typeof v === "string" && v.trim());
  return filled && !Number.isNaN(Date.parse(review.reviewedAt)) && review.writer.trim().toLowerCase() !== review.reviewer.trim().toLowerCase();
}

/** Whether a locale's set may be served without an explicit enable. */
export function coreVocabularyServable(locale: CoreVocabularyLocale): boolean {
  const status = CORE_VOCABULARY_REVIEW[locale];
  if (status === "reviewed") return true;
  if (status !== "agent_checked") return false;
  return agentReviewValid(CORE_VOCABULARY_AGENT_REVIEW[locale]) && coreVocabularyFindings(locale).length === 0;
}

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
  reviewStatus: CoreVocabularyReviewStatus;
  words: CoreWord[];
}

function baseLanguage(locale: string): string {
  return (locale || "en").trim().toLowerCase().split(/[-_]/)[0] ?? "en";
}

export function resolveCoreVocabulary(requestedLocale: string, options: CoreVocabularyOptions = {}): ResolvedCoreVocabulary {
  const base = baseLanguage(requestedLocale);
  const enabled = new Set((options.unreviewedLocalesEnabled ?? []).map(baseLanguage));
  const known = base === "en" || base === "es";
  const servable = known && (coreVocabularyServable(base as CoreVocabularyLocale) || enabled.has(base));
  const locale: CoreVocabularyLocale = servable ? (base as CoreVocabularyLocale) : "en";
  const slots = [...CORE_SLOTS, ...SAFETY_SLOTS, ...(options.grid === "large" ? LARGE_SLOTS : [])];
  const safetyKeys = new Set(AAC_SAFETY_SYMBOL_KEYS);
  const safetySigned = CORE_SAFETY_LABELS_SIGNED.includes(locale);
  return {
    locale,
    requestedLocale,
    fallbackToEnglish: base !== "en" && locale === "en",
    reviewStatus: CORE_VOCABULARY_REVIEW[locale],
    words: slots.map(({ labels, ...slot }) => ({
      ...slot,
      label: slotLabel(labels[locale]),
      ...(!safetySigned && safetyKeys.has(slot.symbolKey) ? { safetyGloss: slotLabel(labels.en) } : {}),
      ...(locale === "es" && slot.symbolKey === "little" ? { compositionLabels: ["pequeño", "pequeña"] } : {}),
    })),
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
