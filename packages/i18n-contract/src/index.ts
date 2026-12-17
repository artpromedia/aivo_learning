/**
 * @aivo/i18n-contract — the canonical internationalization contract for AIVO Learning.
 *
 * This is the SINGLE SOURCE OF TRUTH for which languages the platform ships and how every
 * app/service must reason about them. Before this package, the locale list, native names,
 * writing direction, BCP-47 region maps, RTL set, cookie key, and language-name maps were
 * each duplicated across apps/web, apps/help-center, the build-time translation scripts,
 * services/i18n-svc, packages/stage-runtime, the brain directive layer, and the Python
 * ai-svc — eight copies that silently drifted. Everything now derives from `LOCALES` below.
 *
 * Design rules (mirrors @aivo/accessibility-contract):
 *   • This `index` entry is ZERO-dependency so React Native (apps/mobile) and lean Node
 *     services can import it freely. Intl-based formatting lives in `./format`; Zod
 *     validation lives in `./schema`; `../locales.json` mirrors this file for Python.
 *   • Runtime adapters may differ by app (next-intl on the web, an ICU-lite shim on mobile,
 *     Fastify handlers in services) but they all consume THIS registry and contract.
 *   • `zh` is resolved explicitly as **Simplified Chinese** (zh-Hans / zh-CN). Regional
 *     variants are normalized here (e.g. zh-TW → zh, pt-PT → pt, es-MX → es) rather than
 *     silently collapsed at the call site — see `normalizeToSupported`.
 */

/* ============================================================================
 * 1. Supported-locale registry
 * ==========================================================================*/

/** The customer-facing locales AIVO ships, base (two-letter) codes. Order is display order. */
export const SUPPORTED_LOCALES = [
  "en",
  "es",
  "fr",
  "de",
  "pt",
  "zh",
  "ja",
  "ko",
  "ar",
  "hi",
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** The source/fallback locale. English is the authored source of truth for every catalog. */
export const DEFAULT_LOCALE: SupportedLocale = "en";

/** Customer-availability of a locale as a product. Distinct from per-key review status
 *  (see {@link TRANSLATION_REVIEW_STATUSES}) and per-surface completeness (the audit matrix). */
export type LocaleAvailability = "active" | "beta" | "inactive";

/** Writing direction. `ar` ships RTL today; every other supported locale is LTR. */
export type Direction = "ltr" | "rtl";

/**
 * The canonical definition of one supported locale. This is the interface the platform
 * brief specifies; every field is populated for all ten locales in {@link LOCALES}.
 */
export interface LocaleDefinition {
  /** Base two-letter id used in URLs, cookies, filenames, and as the catalog key. */
  id: SupportedLocale;
  /** The language named in its own language (endonym), shown in the language switcher. */
  nativeName: string;
  /** The language named in English, used in AI prompts and admin tooling. */
  englishName: string;
  /** Writing direction for layout (`dir` attribute, I18nManager, logical CSS). */
  direction: Direction;
  /** Locale to fall back to when a key is missing. Every locale falls back to English. */
  fallbackLocale: SupportedLocale;
  /** BCP-47 tag for `Intl.DateTimeFormat` — region-qualified where the region matters. */
  dateLocale: string;
  /** BCP-47 tag for `Intl.NumberFormat`. */
  numberLocale: string;
  /** BCP-47 tag for `Intl.PluralRules` (drives ICU plural categories). */
  pluralRulesLocale: string;
  /** Optional default IANA time zone. Intentionally unset: time zone is a user/org property,
   *  not a language property — a Spanish speaker may live in Madrid, Mexico City, or Manila.
   *  Apps resolve the time zone from the user/org, never from the UI locale. */
  defaultTimeZone?: string;
  /** Whether the locale is offered to customers. All ten are `active` today. */
  translationStatus: LocaleAvailability;
}

/**
 * The registry. Keyed by {@link SupportedLocale}. Frozen so no consumer can mutate the
 * shared truth at runtime.
 *
 * `dateLocale`/`numberLocale` are region-qualified (e.g. `pt-BR`, `zh-CN`, `hi-IN`) because
 * separators, digit grouping, and calendars differ by region; `pluralRulesLocale` stays at
 * the base code because CLDR plural categories are language-level. `ar` keeps the base code
 * for number formatting so Eastern-Arabic vs. Western digit shaping is a deliberate per-surface
 * choice (see `./format` `withLatinDigits`) rather than an accident of the region tag.
 */
export const LOCALES: Readonly<Record<SupportedLocale, LocaleDefinition>> = Object.freeze({
  en: {
    id: "en",
    nativeName: "English",
    englishName: "English",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "en-US",
    numberLocale: "en-US",
    pluralRulesLocale: "en",
    translationStatus: "active",
  },
  es: {
    id: "es",
    nativeName: "Español",
    englishName: "Spanish",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "es-ES",
    numberLocale: "es-ES",
    pluralRulesLocale: "es",
    translationStatus: "active",
  },
  fr: {
    id: "fr",
    nativeName: "Français",
    englishName: "French",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "fr-FR",
    numberLocale: "fr-FR",
    pluralRulesLocale: "fr",
    translationStatus: "active",
  },
  de: {
    id: "de",
    nativeName: "Deutsch",
    englishName: "German",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "de-DE",
    numberLocale: "de-DE",
    pluralRulesLocale: "de",
    translationStatus: "active",
  },
  pt: {
    id: "pt",
    nativeName: "Português",
    englishName: "Portuguese",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "pt-BR",
    numberLocale: "pt-BR",
    pluralRulesLocale: "pt",
    translationStatus: "active",
  },
  zh: {
    // Simplified Chinese. Traditional (zh-TW/zh-Hant) is NOT a separate shipped locale today;
    // it normalizes to `zh`. If Traditional is ever shipped it gets its own definition.
    id: "zh",
    nativeName: "中文",
    englishName: "Chinese (Simplified)",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "zh-CN",
    numberLocale: "zh-CN",
    pluralRulesLocale: "zh",
    translationStatus: "active",
  },
  ja: {
    id: "ja",
    nativeName: "日本語",
    englishName: "Japanese",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "ja-JP",
    numberLocale: "ja-JP",
    pluralRulesLocale: "ja",
    translationStatus: "active",
  },
  ko: {
    id: "ko",
    nativeName: "한국어",
    englishName: "Korean",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "ko-KR",
    numberLocale: "ko-KR",
    pluralRulesLocale: "ko",
    translationStatus: "active",
  },
  ar: {
    id: "ar",
    nativeName: "العربية",
    englishName: "Arabic",
    direction: "rtl",
    fallbackLocale: "en",
    dateLocale: "ar",
    numberLocale: "ar",
    pluralRulesLocale: "ar",
    translationStatus: "active",
  },
  hi: {
    id: "hi",
    nativeName: "हिन्दी",
    englishName: "Hindi",
    direction: "ltr",
    fallbackLocale: "en",
    dateLocale: "hi-IN",
    numberLocale: "hi-IN",
    pluralRulesLocale: "hi",
    translationStatus: "active",
  },
});

/** The registry as an ordered array (display order). */
export const LOCALE_LIST: readonly LocaleDefinition[] = SUPPORTED_LOCALES.map((id) => LOCALES[id]);

/** Endonyms (native names), keyed by id — preserves the existing `localeNames` shape. */
export const LOCALE_NATIVE_NAMES: Readonly<Record<SupportedLocale, string>> = Object.freeze(
  Object.fromEntries(SUPPORTED_LOCALES.map((id) => [id, LOCALES[id].nativeName])) as Record<
    SupportedLocale,
    string
  >,
);

/** English names, keyed by id — preserves the existing `LANGUAGE_NAMES` shape (TS + Python). */
export const LOCALE_ENGLISH_NAMES: Readonly<Record<SupportedLocale, string>> = Object.freeze(
  Object.fromEntries(SUPPORTED_LOCALES.map((id) => [id, LOCALES[id].englishName])) as Record<
    SupportedLocale,
    string
  >,
);

/* ============================================================================
 * 2. Validation, direction, fallback, BCP-47 normalization
 * ==========================================================================*/

/** Type guard: is `value` exactly one of the supported base codes? */
export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** The definition for a supported locale, or `undefined` for anything else. */
export function getLocaleDefinition(value: unknown): LocaleDefinition | undefined {
  return isSupportedLocale(value) ? LOCALES[value] : undefined;
}

/**
 * RTL scripts recognized by the platform. `ar` ships today; the rest are recognized so that
 * an unknown/future RTL locale still lays out correctly if it ever reaches `dirForLocale`.
 */
export const RTL_SCRIPT_LOCALES: ReadonlySet<string> = new Set([
  "ar",
  "he",
  "fa",
  "ur",
  "ps",
  "sd",
  "yi",
  "dv",
]);

/** Is this locale (supported or not) written right-to-left? Tolerant of region suffixes. */
export function isRTL(locale: string | null | undefined): boolean {
  const primary = (locale ?? "").split(/[-_]/)[0]?.toLowerCase() ?? "";
  const def = getLocaleDefinition(primary);
  if (def) return def.direction === "rtl";
  return RTL_SCRIPT_LOCALES.has(primary);
}

/** Writing direction for any locale string. Null-safe. */
export function dirForLocale(locale: string | null | undefined): Direction {
  return isRTL(locale) ? "rtl" : "ltr";
}

/**
 * The fallback chain for a locale, most-specific first, always ending in the default.
 * e.g. `fallbackChain("fr")` → `["fr", "en"]`. Used by message loaders to resolve a key.
 */
export function fallbackChain(locale: SupportedLocale): SupportedLocale[] {
  const chain: SupportedLocale[] = [];
  const seen = new Set<SupportedLocale>();
  let cur: SupportedLocale | undefined = locale;
  while (cur !== undefined && !seen.has(cur)) {
    chain.push(cur);
    seen.add(cur);
    const fb: SupportedLocale = LOCALES[cur].fallbackLocale;
    cur = fb === cur ? undefined : fb;
  }
  if (!chain.includes(DEFAULT_LOCALE)) chain.push(DEFAULT_LOCALE);
  return chain;
}

/**
 * Normalize an arbitrary BCP-47 / Accept-Language-ish tag to a supported base locale, or
 * `null` if unsupported. Handles case, `_`/`-` separators, script + region subtags, and the
 * regional variants the brief calls out explicitly:
 *   zh-CN/zh-Hans → zh · zh-TW/zh-Hant → zh · pt-BR/pt-PT → pt · es-MX/es-ES/es-419 → es
 * Returns the base code only — AIVO ships one catalog per language today.
 */
export function normalizeToSupported(raw: string | null | undefined): SupportedLocale | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().replace(/_/g, "-").split("-")[0] ?? "";
  return isSupportedLocale(base) ? base : null;
}

/** Like {@link normalizeToSupported} but always returns a locale ({@link DEFAULT_LOCALE} fallback). */
export function coerceToSupported(raw: string | null | undefined): SupportedLocale {
  return normalizeToSupported(raw) ?? DEFAULT_LOCALE;
}

/**
 * Language NAME (English name, endonym, or a common alias) → base code.
 *
 * Built from the registry so it cannot drift from {@link LOCALES}, plus the handful of aliases
 * real data actually contains.
 */
const LANGUAGE_NAME_TO_LOCALE: Readonly<Record<string, SupportedLocale>> = Object.freeze({
  ...Object.fromEntries(SUPPORTED_LOCALES.map((id) => [LOCALES[id].englishName.toLowerCase(), id])),
  ...Object.fromEntries(SUPPORTED_LOCALES.map((id) => [LOCALES[id].nativeName.toLowerCase(), id])),
  chinese: "zh",
  mandarin: "zh",
  "simplified chinese": "zh",
  "brazilian portuguese": "pt",
  "portuguese (brazil)": "pt",
  castilian: "es",
  arabic: "ar",
});

/**
 * Read a locale from LEGACY data that may hold a language NAME rather than a tag.
 *
 * Deliberately separate from {@link normalizeToSupported}, and deliberately not a relaxation
 * of it. An API boundary must keep rejecting "German" as a locale — accepting prose on the
 * write path is how a column that is supposed to hold BCP-47 came to hold prose in the first
 * place. But the rows already in the database DO hold prose, because the pre-cascade write
 * path stored whatever it was given, and a reader that dropped those values to null would
 * report a learner as inheriting and let the next cascade overwrite the very language this
 * compatibility path exists to protect.
 *
 * So: strict on write, tolerant on read, in two clearly-named functions.
 */
export function normalizeLegacyLocale(raw: string | null | undefined): SupportedLocale | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const asTag = normalizeToSupported(trimmed);
  if (asTag) return asTag;
  return LANGUAGE_NAME_TO_LOCALE[trimmed.toLowerCase()] ?? null;
}

/* ============================================================================
 * 3. Persistence + negotiation
 * ==========================================================================*/

/** Cookie that stores the chosen UI locale (web). */
export const LOCALE_COOKIE = "aivo_locale";
/** AsyncStorage / device-storage key that stores the chosen UI locale (mobile). */
export const LOCALE_STORAGE_KEY = "aivo_locale";
/** Request header the web middleware sets when a `/<locale>` URL is rewritten. */
export const LOCALE_HEADER = "x-aivo-locale";
/** Max-age for the locale cookie: one year. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Parse an `Accept-Language` header and return the first supported locale, honoring quality
 * weights. Returns `null` if none of the offered languages is supported.
 */
export function negotiateAcceptLanguage(header: string | null | undefined): SupportedLocale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="))
        ?.slice(2);
      const weight = q === undefined ? 1 : Number.parseFloat(q);
      return { tag: (tag ?? "").trim(), q: Number.isFinite(weight) ? weight : 0 };
    })
    .filter((r) => r.tag && r.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const match = normalizeToSupported(tag);
    if (match) return match;
  }
  return null;
}

/**
 * Inputs to locale resolution, in the precedence order the brief mandates. Every field is
 * optional; the first one that resolves to a supported locale wins.
 */
export interface LocaleResolutionInput {
  /** 1. Explicit per-request choice (URL `/<locale>` → header). Highest priority. */
  explicit?: string | null;
  /** 2. The authenticated user's saved UI-locale preference. */
  userPreference?: string | null;
  /** 3. Tenant/organization default — applied only when the user has expressed no preference. */
  orgDefault?: string | null;
  /** 4. Locale cookie (web) or device-stored preference (mobile). */
  cookie?: string | null;
  /** 5. `Accept-Language` header (web) or device locale (mobile). */
  acceptLanguage?: string | null;
}

/** Where a resolved locale came from — emit this as a metric (see the observability brief). */
export type LocaleSource =
  | "explicit"
  | "userPreference"
  | "orgDefault"
  | "cookie"
  | "acceptLanguage"
  | "default";

export interface ResolvedLocale {
  locale: SupportedLocale;
  source: LocaleSource;
}

/**
 * Resolve the active UI locale by the canonical precedence:
 *   explicit → user preference → org default → cookie/device → Accept-Language → English.
 *
 * Note an org default never overrides an explicit user preference — it only fills the gap
 * when the user has none (the brief's governance rule).
 */
export function resolveLocale(input: LocaleResolutionInput): ResolvedLocale {
  const order: Array<[LocaleSource, string | null | undefined]> = [
    ["explicit", input.explicit],
    ["userPreference", input.userPreference],
    ["orgDefault", input.orgDefault],
    ["cookie", input.cookie],
  ];
  for (const [source, value] of order) {
    const match = normalizeToSupported(value);
    if (match) return { locale: match, source };
  }
  const negotiated = negotiateAcceptLanguage(input.acceptLanguage);
  if (negotiated) return { locale: negotiated, source: "acceptLanguage" };
  return { locale: DEFAULT_LOCALE, source: "default" };
}

/* ============================================================================
 * 4. SEO / platform locale tags (preserve existing app behavior)
 * ==========================================================================*/

/** OpenGraph `og:locale` value per locale (language_TERRITORY). */
export const OG_LOCALE: Readonly<Record<SupportedLocale, string>> = Object.freeze({
  en: "en_US",
  es: "es_ES",
  fr: "fr_FR",
  de: "de_DE",
  pt: "pt_BR",
  zh: "zh_CN",
  ja: "ja_JP",
  ko: "ko_KR",
  ar: "ar_AR",
  hi: "hi_IN",
});

/** BCP-47 `hreflang` per locale (script/region-qualified where it matters for SEO). */
export const HREFLANG: Readonly<Record<SupportedLocale, string>> = Object.freeze({
  en: "en",
  es: "es",
  fr: "fr",
  de: "de",
  pt: "pt-BR",
  zh: "zh-Hans",
  ja: "ja",
  ko: "ko",
  ar: "ar",
  hi: "hi",
});

/** BCP-47 voice/speech-synthesis tag per locale (Web Speech API, mobile TTS). */
export const TTS_BCP47: Readonly<Record<SupportedLocale, string>> = Object.freeze({
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  pt: "pt-BR",
  zh: "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
  ar: "ar-SA",
  hi: "hi-IN",
});

/* ============================================================================
 * 5. Namespace manifest
 * ==========================================================================*/

/** Top-level message namespaces in the shared web catalog (apps/web/messages/*.json). */
export const WEB_NAMESPACES = [
  "common",
  // The language surface itself: the switcher, the three preference rows, the family
  // cascade, per-learner axes, and the localized rendering of every stable error code the
  // language APIs return. It is listed here because it is tone-critical in a way the others
  // are not — a mistranslation in this namespace is the one a user meets while trying to
  // fix their language, in a language they have already told us they cannot read.
  "language",
  "auth",
  "onboarding",
  "parent",
  "learner",
  "homeworkHelper",
  "tutors",
  "teacher",
  "therapist",
  "caregiver",
  "team",
  "admin",
  "marketing",
  "mobile",
  "iep",
  "progress",
  "integrations",
  "trust",
  "content",
  "brain",
  "demo",
  "home",
] as const;

/** Top-level message namespaces in the help-center catalog (apps/help-center/messages/*.json). */
export const HELP_CENTER_NAMESPACES = ["help"] as const;

export type WebNamespace = (typeof WEB_NAMESPACES)[number];
export type HelpCenterNamespace = (typeof HELP_CENTER_NAMESPACES)[number];

/** Tone-critical, human-facing namespaces — read by children or the public brand voice.
 *  The translation pipeline routes these to the strongest model and prioritizes human review. */
export const TONE_CRITICAL_NAMESPACES: ReadonlySet<string> = new Set([
  "language",
  "learner",
  "marketing",
  "mobile",
  "onboarding",
  "auth",
  "common",
  "homeworkHelper",
]);

/** Which app owns which catalog + namespaces. Drives the audit inventory. */
export const NAMESPACE_MANIFEST = Object.freeze({
  "apps/web": { catalog: "apps/web/messages", namespaces: WEB_NAMESPACES },
  "apps/mobile": { catalog: "apps/web/messages", namespaces: ["mobile", "common", "auth", "home"] },
  "apps/help-center": {
    catalog: "apps/help-center/messages",
    namespaces: HELP_CENTER_NAMESPACES,
  },
} as const);

/* ============================================================================
 * 6. Approved non-translatable terminology (glossary)
 * ==========================================================================*/

/**
 * Low-ambiguity brand + domain tokens that MUST survive a translation verbatim. Hard-checked
 * by the translation gate (a violation drops the key → English fallback). Keep this list
 * narrow and reviewed — it is the "approved non-translatable terminology" the brief requires.
 */
export const DO_NOT_TRANSLATE: readonly string[] = [
  "AIVO Learning",
  "AIVO Admin",
  "AIVO",
  "Aivo Learning",
  "Aivo Admin",
  "Aivo",
  "AIVO Free",
  "AIVO Pro",
  "AIVO Premium",
  "AIVO Enterprise",
  "AIVO Brain",
  "AIVO Design System",
  "AIVO Hardware",
  "AIVO Learning Suite",
  "AIVO Learning Suite — Explorer, Navigator & Scholar",
  "AIVO AI Coach",
  "AIVO Violet · AIVO Aqua · Midnight Navy · Lavender + Teal · Orchid Purple",
  "AIVO Pad",
  "AIVO Focus",
  "Aivo Free",
  "Aivo Pro",
  "Aivo Premium",
  "Aivo Enterprise",
  "Aivo Brain",
  "Aivo Design System",
  "Aivo Hardware",
  "Aivo Learning Suite",
  "Aivo Learning Suite — Explorer, Navigator & Scholar",
  "Aivo AI Coach",
  "Aivo Violet · Aivo Aqua · Midnight Navy · Lavender + Teal · Orchid Purple",
  "Aivo Pad",
  "Aivo Focus",
  "IEP",
  "504",
  "SSO",
  "SCIM",
  "SIS",
  "PIN",
  "AAC",
  "COPPA",
  "FERPA",
];

/** Tutor + product proper names. Translate a tutor's domain/description/copy, never the name
 *  (unless product policy explicitly localizes it). These double as ordinary words, so they
 *  are a model hint, not a hard substring gate. */
export const TUTOR_NAMES: readonly string[] = [
  "Nova",
  "Sage",
  "Spark",
  "Chrono",
  "Pixel",
  "Echo",
  "Harmony",
  "Atlas",
  "Cadence",
  "Vigor",
  "Lingua",
  "Forge",
  "Compass",
  "Muse",
];

/** Brand/character names that are also ordinary words ("Cloud" the mascot). Hint, not gate. */
export const PROPER_NOUNS: readonly string[] = ["AIVO", "Cloud", ...TUTOR_NAMES];

/**
 * Case-sensitive, word-boundary-aware containment (so "PIN" ≠ "shipping",
 * "AIVO" matches "AIVOに"). A single lowercase "s" directly after the term is
 * accepted — Germanic genitives of brand names keep the brand verbatim
 * ("AIVOs Vorschläge" contains AIVO; "AIVOSE" does not).
 */
function containsTerm(text: string, term: string): boolean {
  if (/^[\w ]+$/.test(term)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<!\\w)${escaped}(?:s)?(?!\\w)`).test(text);
  }
  return text.includes(term);
}

/** DO_NOT_TRANSLATE terms present in `source` but missing from `candidate`. Empty = clean. */
export function glossaryViolations(source: string, candidate: string): string[] {
  return DO_NOT_TRANSLATE.filter(
    (term) => containsTerm(source, term) && !containsTerm(candidate, term),
  );
}

/**
 * Values allowed to be IDENTICAL to English in a locale catalog without
 * counting as untranslated backlog: verified homographs, ICU
 * placeholder-only templates, hex colors, code-consumed slugs, brands and
 * locale-conventional acronyms (backlog-zero pass, 2026-07-15).
 *
 * SEMANTICS ARE DIFFERENT FROM DO_NOT_TRANSLATE: that list is a GLOSSARY —
 * terms that must survive verbatim inside any translated string — and is
 * enforced by i18n:check on every catalog string. This list only exempts a
 * whole catalog VALUE from the English-identical audit. Keep them separate:
 * porting these into DO_NOT_TRANSLATE turns ~200 ordinary words into
 * glossary terms and breaks every locale (3,978 violations, measured).
 */
export const IDENTICAL_ALLOWED: readonly string[] = [
  // Verified identical after translation (learner redesign, handoff D0-D11):
  // the brand alt text and the one-letter Aivo work chip, the AAC acronym as
  // a whole floor-chip label, a placeholder-only transcript format, and
  // reviewed homographs-loanwords: Quiz (fr/de/pt), Effort (fr), the fr
  // Focus feature noun, and the pre-symbolic tile words the locale
  // reviewers kept (Hola is Spanish by design on the Lingua tile; Warm and
  // Tick are German homographs; Color is the Spanish word; Splash and Go
  // are onomatopoeia-register tile words).
  "AIVO Learning",
  "Aivo Learning",
  "A",
  "AAC",
  // fr homograph: the teacher-weekly "Direct" context badge (direct
  // instruction, out-of-school) — the French adjective is spelled the same.
  "Direct",
  // Verified identical after translation (adult-journeys workspace): the
  // placeholder-only teacher score format, the de homographs Feedback and
  // Person, and the fr homographs Participant/Participants.
  "{points} / {max}",
  "Feedback",
  "Person",
  "Participant",
  "Participants",
  "{n} · {text}",
  // Grid-cell position label: two placeholders and a comma, nothing to translate.
  "{row}, {column}",
  "Quiz",
  "Effort",
  "Focus, {state}",
  "Hola",
  "Splash",
  "Go",
  "Tick",
  "Warm",
  "Color",
  // Verified identical after translation (learner header/meta fragment): the
  // US grade-band token the Latin-script locales (es/fr/de/pt) keep verbatim
  // — locales whose script demands it localize it (zh "K–5 年级", ko
  // "유치원–5학년", ar "الروضة–الصف 5") — and the de grade label, a genuine
  // homograph: Kindergarten is the German word English borrowed.
  "K–5",
  "Kindergarten",
  // Homograph (one-product, D15): "Radar", the chart name in the pilot
  // catalogue, is the same word in es, fr and pt. The other locales of that
  // catalogue translate it.
  "Radar",
  // Verified identical after translation (Day-One adaptive surfaces): the
  // es/fr homograph Flexible, the fr homograph Fragile, the fr/de homograph
  // Signal, and the ICU-only digest date-range template.
  "Flexible",
  "Fragile",
  "Signal",
  "{from} – {to}",
  // Verified identical after translation (added with the AIVO Pad launch):
  // hardware/suite brand compounds, the Suite app names, an ICU-only price
  // template, and es/de/fr/pt homographs-loanwords from the Pad surfaces.
  "AIVO Hardware",
  "Aivo Hardware",
  "AIVO Learning Suite",
  "Aivo Learning Suite",
  "AIVO Learning Suite — Explorer, Navigator & Scholar",
  "Aivo Learning Suite — Explorer, Navigator & Scholar",
  "AIVO AI Coach",
  "Aivo AI Coach",
  "AIVO Violet · AIVO Aqua · Midnight Navy · Lavender + Teal · Orchid Purple",
  "Aivo Violet · Aivo Aqua · Midnight Navy · Lavender + Teal · Orchid Purple",
  "Explorer",
  "Navigator",
  "Scholar",
  "USB-C",
  "{price}",
  "Zoom",
  "Color",
  "Audio",
  "Software",
  "Item",
  "(optional)",
  // "Passkey" is the industry-standard German term (Apple/Google/Microsoft
  // German UIs all ship it verbatim) — de auth.security.passkeyMethod.
  "Passkey",
  // Product feature brand (the Brain-Clone's public name) — kept verbatim in
  // every locale. Was hand-added to the GENERATED locales.json without a
  // source entry; restored here so regeneration cannot drop it again.
  "Virtual Brain",
  "(minimum {amount})",
  // Verified identical after translation (added with the app-store/IAP merge):
  // universal gaming/UI acronyms, es/de homographs, a grade-band code, and a
  // points abbreviation Spanish uses as-is.
  "XP",
  "OK",
  "India",
  "Region",
  "K–2 (5–7)",
  "{count} pts",
  "AIVO Free",
  "Aivo Free",
  "AIVO Pro",
  "Aivo Pro",
  "AIVO Premium",
  "Aivo Premium",
  "AIVO Enterprise",
  "Aivo Enterprise",
  "AIVO Brain",
  "Aivo Brain",
  "AIVO Design System",
  "Aivo Design System",
  "Cloud Coach",
  "Trust Center",
  "Enterprise State Kit",
  "ABA",
  "RTI",
  "MTSS",
  "ELA",
  "SEL",
  "STEM",
  "ADHD",
  "DPA",
  "MRR",
  "ARR",
  "SOC",
  "WCAG",
  "AA",
  "SLP",
  "CCC",
  "SMS",
  "PDF",
  "HW",
  "DevOps",
  "Sprint",
  "Google",
  "Microsoft",
  "MacBook",
  "Chrome",
  "Atkinson",
  "Hyperlegible",
  "OpenDyslexic",
  "Aa",
  "Liam",
  // The product tour's synthetic learner (D02 fixture); es/fr/de/pt keep the
  // name as-is, the other locales transliterate it.
  "Mia",
  "Hill",
  "Emma",
  "Maya",
  "Chen",
  "Noah",
  "Park",
  "Ava",
  "Reed",
  "Jake",
  "Kim",
  "Jordan",
  "Sarah",
  "Hamilton",
  "Maria",
  "Alvarez",
  "David",
  "Reyes",
  "D",
  "Sarah J.",
  "D. Reyes (SLP)",
  "Dr. Ikechukwu Osuji",
  "Ofem Ekapong Ofem",
  "Nnamdi Uzokwe",
  "Edward Hamilton",
  "Dr. Patrick Ukata",
  "LH",
  "MC",
  "NP",
  "AT",
  "MJ",
  "DR",
  "SH",
  "CC",
  "MA",
  "AR",
  "JK",
  "learningTips",
  "iepSupport",
  "homeStrategies",
  "onTrack",
  "atRisk",
  "needsSupport",
  "{count}",
  "{name}",
  "{type}",
  // GL-F09 mastery chip. "{pct}%" is an ICU-only template: the percent form
  // genuinely differs by locale (fr "{pct} %", ar "‏{pct}٪"), and for pt/hi/
  // ja/ko/zh the correct rendering is byte-identical to English.
  // "{count} observations" is a French homograph — the noun is the same word.
  "{pct}%",
  "{count} observations",
  // GL-F11 Today meta line with no duration to report. Pure ICU templates:
  // the tutor name and subject are interpolated and there is nothing left to
  // translate, so every locale is byte-identical by construction.
  "{tutor} · {subject}",
  "{tutor}",
  "{grade}",
  "{from}",
  "{to}",
  "{id}",
  "v{version}",
  "v3.2",
  "v2.0",
  "v1.8",
  "SL-48217",
  "parent@",
  "external_id,first_name,last_name,grade,…",
  "{count, plural, one {# question} other {# questions}}",
  "{count, plural, one {Parent} other {Parents}}",
  "Articulation /r/ /s/",
  "#10B981",
  "#7C3AED",
  "#F59E0B",
  "#EF4444",
  "#0EA5E9",
  "#F3EEFE",
  "#E6F7F4",
  "#FEF7E6",
  "#6366F1",
  "#EEF0FF",
  "#06B6D4",
  "#E6FAFE",
  "#EC4899",
  "#FCE7F3",
  "#8B5CF6",
  "#14B8A6",
  "#D946EF",
  "#FCEAFE",
  "#22C55E",
  "#E9FAEF",
  "#E6F6FE",
  "#FEECEB",
  "#F97316",
  "#FEF1E7",
  "#A855F7",
  "#F5ECFE",
  "Parent",
  "Parents",
  "Messages",
  "Message",
  "Notifications",
  "Invitations",
  "Communication",
  "Date",
  "Description",
  "Badges",
  "Avatars",
  "Client",
  "Clients",
  "Note",
  "Notes",
  "Guide",
  "Solutions",
  "Contact",
  "Certifications",
  "Articulation",
  "Expression",
  "Culture",
  "Cultures",
  "Coordination",
  "Imagination",
  "Impact",
  "Inclusion",
  "Services",
  "Service",
  "Signatures",
  "Modifications",
  "Modification",
  "Score",
  "Surface",
  "Surfaces",
  "Conversations",
  "Classes",
  "Interventions",
  "Placement",
  "Finance",
  "Transitions",
  "Sports",
  "Attention",
  "Routines",
  "Primitives",
  "Type",
  "Action",
  "Minutes",
  "Journal",
  "Correct",
  "Auto",
  "Agenda",
  "Total",
  "Ticket",
  "Blog",
  "Push",
  "Tutor",
  "Standard",
  "Format",
  "Champion",
  "Innovation",
  "Frustration",
  "Motivation",
  "Instrument",
  "Error",
  "Actor",
  "Crisis",
  "Plan",
  "No",
  "Zero",
  "Downloads",
  "IEPs",
  "Live",
  "Team",
  "Status",
  "Name",
  "Details",
  "Detail",
  "System",
  "Pilot",
  "Onboarding",
  "Branding",
  "Compliance",
  "Export",
  "Remote",
  "Trend",
  "Training",
  "Adapter",
  "Iteration",
  "Update",
  "Okay",
  "min",
  "DISTRICT",
  "Nov 2025",
  "Jan 2026",
  "AIVO Learning",
  "AIVO Admin",
  "AIVO",
  "IEP",
  "504",
  "SSO",
  "SCIM",
  "SIS",
  "PIN",
  "AAC",
  "COPPA",
  "FERPA",
  // Verified identical after translation (AIVO Pad / Lesson Lock merge):
  // product + brand + certification names kept verbatim across locales,
  // hardware-spec strings marketing convention keeps in English, fr/de
  // homographs (Mode/Kiosk/Display/Pool are native words there), the ja
  // "New" badge convention, and one ICU-only version template.
  "AIVO Pad",
  "Aivo Pad",
  // AIVO Focus add-on: the product name stays verbatim in every locale
  // (like AIVO Pro/Premium/Pad); its taglines and statements ARE translated.
  "AIVO Focus",
  "Aivo Focus",
  // Focus Center + district Focus console (verified identical after
  // translation): platform/OS/vendor brands, universal acronyms, ICU-only
  // templates, fr/de/pt homographs-loanwords (Details/Parent/Quiz/App/
  // Offline/Versions/Ring), and single-letter weekday abbreviations that
  // coincide with English in fr/de day rows.
  "Aivo Pad (AivoOS)",
  "AivoOS",
  "Android",
  "iOS",
  "iPhone / iPad",
  "Google Play",
  "Jamf Pro",
  "Workspace ONE",
  "MDM",
  "OTA",
  "OS",
  "App",
  "Details",
  "Parent",
  "Quiz",
  "Offline",
  "Offline · {hours}h",
  "Versions",
  "Ring {ring}",
  "v{version}",
  "{updated}/{total} · {pct}%",
  "F",
  "M",
  "S",
  "T",
  // Mixed-case device brand as it appears in Focus rows ("AIVO Pad" above
  // covers the marketing casing; device rows use "Aivo Pad").
  "Aivo Pad",
  // Restored from the previously generated registry (locales.json carried
  // these without a source entry — the source is canonical, so they live
  // here now): fr/de homographs and machine formats verified identical
  // after translation.
  "Signature",
  "YYYY-MM-DD",
  "YYYY-MM-DD HH:mm",
  "Optional",
  "Version",
  "Document",
  "Discipline",
  "Programme",
  "Active",
  "Points",
  "+{xp} XP",
  "Bluetooth",
  "MIL-STD-810G",
  "v{version} · {scope}",
  '11" IPS · 2000 × 1200',
  "Octa-core Cortex-A78",
  "Wi-Fi 6E · optional 5G/LTE",
  "Kiosk",
  "Pool (optional)",
  "Mode",
  "Display",
  "New",
  // These two lived only in the generated locales.json (hand-added there,
  // never in this source array), so the next `gen:json` would have silently
  // dropped them and re-opened the audit findings they resolve. "Touchscreen"
  // is a de homograph from the Pad specs; the other is an ICU-only template.
  "Touchscreen",
  "{learner} · {status}",
  // Verified identical after translation (mobile localization pass):
  // an ASCII recovery-code input mask that is locale-invariant by design,
  // the minutes-abbreviation ICU template ("min" is the correct abbreviation
  // in es/fr/pt; de/zh/ja/ko/ar/hi translate it), and the fr/pt "Menu"
  // homograph (es "Menú" / de "Menü" differ).
  "XXXX-XXXX-XXXX",
  "{used} / {limit} min",
  "Menu",
  // Verified identical after translation (mobile teacher quizzes/assignments
  // merge): two ICU-only templates ("×{weight}", "/ {max}") that are
  // locale-invariant by design, the compact points chip whose "pt/pts"
  // abbreviation es/fr/pt use as-is (de "Pkt.", zh/ja/ko/ar/hi translate it),
  // and three fr homographs ("Option {number}" is also the natural de string).
  "×{weight}",
  "/ {max}",
  "{count, plural, one {# pt} other {# pts}}",
  "Option {number}",
  "Question",
  "Questions",
  // Verified identical after translation (added with the admin bell/policy-exceptions
  // round): a fr homograph table header, and two ICU placeholder-only templates
  // (a date-range window and a "learner — requirement" row title).
  "Actions",
  "{start} – {end}",
  "{learner} — {requirement}",
  // Reconciled from locales.json (these had been added to the generated mirror by hand,
  // which a `gen:json` run would have silently dropped — the drift test now compares
  // identicalAllowed in full, so the mirror can no longer carry entries the source lacks).
  // Product names, branded module names, and ICU placeholder-only templates.
  "Aivo Tutors",
  "Aivo Teams",
  "Aivo Insights",
  "Aivo IEP Support",
  "Aivo Focus",
  "Aivo Adaptive Learner Profile",
  "Teams",
  "Insights",
  "IEP Support",
  "Institutions",
  "© {year} Aivo Learning, Inc.",
  // Campaign landing footer (design_handoff_family_landing, /start): the
  // same rights line without the corporate suffix — brand + ICU year only.
  "© {year} Aivo Learning",
  // Parent inbox participants line (D03 §1): an ICU-only "{name} ({role})"
  // template; locales that use different bracket glyphs differ on their own.
  "{name} ({role})",
  "Contractual",
  "Engagement",
  "Dimension",
  "Intervention",
  "Version {version}",
  // fr keeps the cookie-lifetime label identical (legalX.cookie.lifeSession)
  "Session",
  "Accessibility Conformance Report (ACR)",
  "Campus",
  "~{minutes} min",
  "Montessori",
  "Charlotte Mason",
  "Arts",
  "Confirmation",
  // Verified identical after translation (platform-admin settings tab): the German and
  // French words for webhooks are the English loanword.
  "Webhooks",
  // Verified identical after translation (platform-admin intel consoles):
  // · "Worker" / "Runbook" — the ops loanwords es/fr/de/pt actually use for a
  //   model-serving worker process and an operations runbook. zh/ja/ko/ar/hi
  //   carry their own terms and are NOT exempt.
  // · "Surface" / "Locale" / "Source" — French homographs of the English word.
  "Worker",
  "Runbook",
  "Surface",
  "Locale",
  "Source",
  // Verified identical after translation (UI-string remediation round):
  // · "v{number}" — the version badge on the parent Curriculum hub. es/fr/de/pt
  //   all write a version as "v3"; ja/ko/hi/zh/ar carry their own notation and
  //   are NOT exempt here.
  // · "Parent" — the French word for parent is the English word
  //   (mobile.roleName.parent).
  // · "Code: {code}" — "Code" is also the German word, and the rest is an ICU
  //   placeholder (parent.curriculum.unknownCode).
  "v{number}",
  "Parent",
  "Code: {code}",
  // Apple's brand (marketing.appDownload.appStoreShort): App Store is not localized —
  // Apple's own storefront branding is identical across every supported locale.
  "App Store",
  // ICU-only template (marketing.pricing.household.exampleMixed): placeholders plus a
  // plus sign, no translatable words.
  "{planA} + {planB}",
  // Pairing-code format example (parent.focus.deviceSetup.codePlaceholder): the
  // server mints ASCII alphanumeric codes, so the sample is identical in every
  // locale by design — localizing the letters would misrepresent the format.
  "ABC123",
  // ICU-only templates on the adaptive domain surfaces (design-closure D03):
  // placeholders with no translatable words, so every locale renders them
  // byte-identical by construction.
  "{authority}",
  "{unit}",
  "{n} min",
  // French homographs on the adult oversight surfaces (Profile Visibility &
  // Recap pack): "Corrections" (oversight.correctionsHeading) and
  // "Exceptions" (oversight.class.titleNamed) are the correct French words.
  "Corrections",
  "Exceptions · {name}",
  // Math notation in P3 lesson prompts, worked examples, and proof statements
  // is language-neutral; precedent: "K–5".
  "2x + 3 = x + 7; x = ?",
  "2x + 1 = x + 4 → x = 3",
  "a · f(b(x − h)) + k",
  "f(x) = x²; f(2) = 4",
  "a = 3, b = 4; c = ?",
  "P = 2 / 6 = ?",
  "P = 1 / 2 = 0.5",
  "sin(90°) = ?",
  "sin(0°) = 0; cos(0°) = 1",
  "△ABC ≅ △ADC",
  "AB = AD; ∠BAC = ∠DAC; AC = AC → △ABC ≅ △ADC",
  "AB = AD; ∠BAC = ∠DAC",
  "AC = AC",
  "AC",
  // Learner screens fixed-English pass: reviewed homographs in the learner interest chips,
  // geometry tools and subject topic titles (fr: Trains, Nature, Art, Angle, Conversation,
  // Composition, Critique, Nutrition, Portfolio, Structures, Transition, "Question {n}",
  // "{count}/{max} points"; de: Algebra, Fitness).
  "Trains",
  "Nature",
  "Art",
  "Angle",
  "Conversation",
  "Composition",
  "Critique",
  "Nutrition",
  "Portfolio",
  "Structures",
  "Transition",
  "Question {n}",
  "{count}/{max} points",
  "Algebra",
  "Fitness",
];

/* ============================================================================
 * 7. Distinct language contexts
 * ==========================================================================*/

/**
 * AIVO must never model "language" as one global field. These are the distinct contexts a
 * single session can mix — e.g. a Spanish-UI parent reads an English-instructed learner's
 * French (Lingua) lesson and still gets their upgrade email in Spanish.
 */
export const LANGUAGE_CONTEXTS = [
  "uiLocale",
  "instructionalLanguage",
  "curriculumLanguage",
  "targetLanguage",
  "parentNotificationLocale",
  "teacherLocale",
  "caregiverLocale",
  "therapistLocale",
  "organizationDefaultLocale",
  "helpCenterLocale",
  "documentExportLocale",
  "originalFreeTextLocale",
] as const;
export type LanguageContext = (typeof LANGUAGE_CONTEXTS)[number];

/** A user's own language preferences. `uiLocale` is required; the rest default to it. */
export interface UserLanguagePreferences {
  uiLocale: SupportedLocale;
  /** Locale for emails/SMS/push to this user. Defaults to `uiLocale` when unset. */
  notificationLocale?: SupportedLocale;
  /** Preferred locale for content this user consumes (reports, articles). */
  preferredContentLocale?: SupportedLocale;
}

/**
 * A learner's language context. These are NOT `SupportedLocale`-constrained on purpose:
 * a world-language lesson can target a language AIVO's UI does not ship, and instructional
 * language is an open pedagogical value. Keep them as free language tags, validated elsewhere.
 */
export interface LearnerLanguageContext {
  /** Language a subject is taught in (e.g. math taught in English to a Spanish-UI learner). */
  instructionalLanguage: string;
  /** Language used to communicate with the learner (hints, encouragement). */
  communicationLanguage?: string;
  /** Language a scored assessment is administered in. */
  assessmentLanguage?: string;
  /** Language of the curriculum content. */
  curriculumLanguage?: string;
  /** The language being taught in a world-language lesson (Lingua) — its examples stay verbatim. */
  targetLanguage?: string;
}

/** Organization/tenant language policy. */
export interface OrganizationLanguagePolicy {
  defaultLocale: SupportedLocale;
  allowedLocales: SupportedLocale[];
  fallbackLocale: SupportedLocale;
}

/** Resolve a user's notification locale (explicit preference, else UI locale). */
export function notificationLocaleFor(prefs: UserLanguagePreferences): SupportedLocale {
  return prefs.notificationLocale ?? prefs.uiLocale;
}

/* ============================================================================
 * 8. Translation-key + review-workflow types
 * ==========================================================================*/

/** Per-key translation review status (the governance workflow, §6/§16 of the brief). */
export const TRANSLATION_REVIEW_STATUSES = [
  "missing",
  "machine_draft",
  "human_review",
  "approved",
  "published",
  "needs_revision",
] as const;
export type TranslationReviewStatus = (typeof TRANSLATION_REVIEW_STATUSES)[number];

/** Content classes that REQUIRE human review before publish (the brief's sensitive list). */
export const HUMAN_REVIEW_REQUIRED_NAMESPACES: ReadonlySet<string> = new Set([
  "auth",
  "trust",
  "iep",
  "brain",
  "marketing",
]);

/** A flat translation key, e.g. `parentAssessment.review.submitButton`. Semantic, not generic. */
export type TranslationKey = string;

/** Provenance the AI/tutor pipeline must stamp on every generated artifact (§13). */
export interface LanguageProvenance {
  requestedLocale: string;
  generatedLocale: string;
  sourceLocale: string;
  translationApplied: boolean;
  model?: string;
  promptVersion?: string;
}

/* ============================================================================
 * 10. The seven language scopes
 * ==========================================================================*/

/**
 * Language is not one field and it is not one owner. Three scopes belong to the USER
 * (they follow the account across every device); four belong to the LEARNER (they follow
 * the child, and a guardian sets them). §7 above lists the twelve *contexts* the platform
 * distinguishes; these seven are the ones a human actually chooses in a control.
 *
 * Resolution order (implemented by {@link EffectiveLanguageResolver} in `./resolver`):
 *
 *   learner override → family default → organization default → device hint → English
 *
 * A learner axis that inherits is stored as `null`, NEVER as a copy of the family value.
 * That is the whole reason a cascade can prove it preserved an override: "has its own
 * language" is `value !== null`, not a string comparison against the family default.
 */
export const LANGUAGE_SCOPES = [
  "interface",
  "notification",
  "content",
  "instructional",
  "communication",
  "assessment",
  "curriculum",
] as const;
export type LanguageScope = (typeof LANGUAGE_SCOPES)[number];

/** The three scopes a user owns for themselves, on their own account. */
export const USER_LANGUAGE_SCOPES = ["interface", "notification", "content"] as const;
export type UserLanguageScope = (typeof USER_LANGUAGE_SCOPES)[number];

/** The four scopes a learner owns. Each is nullable; `null` means "inherit". */
export const LEARNER_LANGUAGE_SCOPES = [
  "instructional",
  "communication",
  "assessment",
  "curriculum",
] as const;
export type LearnerLanguageScope = (typeof LEARNER_LANGUAGE_SCOPES)[number];

export function isUserLanguageScope(value: unknown): value is UserLanguageScope {
  return typeof value === "string" && (USER_LANGUAGE_SCOPES as readonly string[]).includes(value);
}

export function isLearnerLanguageScope(value: unknown): value is LearnerLanguageScope {
  return (
    typeof value === "string" && (LEARNER_LANGUAGE_SCOPES as readonly string[]).includes(value)
  );
}

/**
 * Scope id → persisted field name on {@link UserLanguagePreferencesRecord}.
 *
 * The two vocabularies are deliberate and both are load-bearing: the SCOPE id is what a
 * cascade request, a lock key and the design copy speak ("interface"), while the FIELD name
 * is what the column and the API payload use ("uiLocale"). Mapping them here once is what
 * stops a third spelling appearing at a call site.
 */
export const USER_SCOPE_FIELD = Object.freeze({
  interface: "uiLocale",
  notification: "notificationLocale",
  content: "preferredContentLocale",
} as const satisfies Record<UserLanguageScope, string>);

export type UserLanguageField = (typeof USER_SCOPE_FIELD)[UserLanguageScope];

/** Scope id → persisted field name on {@link LearnerLanguageAxes}. */
export const LEARNER_SCOPE_FIELD = Object.freeze({
  instructional: "instructionalLocale",
  communication: "communicationLocale",
  assessment: "assessmentLocale",
  curriculum: "curriculumLocale",
} as const satisfies Record<LearnerLanguageScope, string>);

export type LearnerLanguageField = (typeof LEARNER_SCOPE_FIELD)[LearnerLanguageScope];

/* ============================================================================
 * 11. Readiness, provenance and the persisted preference records
 * ==========================================================================*/

/**
 * How ready a locale is *as a product*, per scope class. Distinct from
 * {@link LocaleAvailability} (is it offered at all) and from per-key
 * {@link TranslationReviewStatus} (is this string reviewed).
 */
export const LOCALE_READINESS = [
  /** Every scope usable, assessments included. */
  "certified",
  /** Interface, lessons and messages — but not a scored assessment. */
  "lessons_only",
  /** Catalogs incomplete; not offered to families. */
  "in_preparation",
  /** Was certified, then a source string changed after approval. Findings are open. */
  "certified_open_findings",
] as const;
export type LocaleReadiness = (typeof LOCALE_READINESS)[number];

/**
 * Readiness levels a SCORED ASSESSMENT may be administered in.
 *
 * Deliberately narrower than "looks certified": `certified_open_findings` means a source
 * string changed after approval, so the translation a learner would be scored on is not the
 * one that was reviewed. That is precisely the case where falling back is correct, and it is
 * why {@link EffectiveLanguageResolver.forAssessment} constrains rather than trusts.
 */
export const ASSESSMENT_READY_READINESS: ReadonlySet<LocaleReadiness> = new Set(["certified"]);

/**
 * The readiness AIVO can currently claim for a locale, derived from data the repository
 * actually holds — never asserted.
 *
 * Two facts drive it. First, English is the AUTHORED SOURCE: there is no translation to
 * certify, so it is certified by construction. Second, `docs/i18n/i18n-release-certification.md`
 * records that "runtime English fallback = 0 on certified journeys" is NOT yet met for any
 * translated locale, and that assessment translations "must not" be auto-translated without
 * linguistic validation. A shipped locale is therefore `lessons_only` — good for chrome,
 * lessons and messages, not for a scored assessment — until a certification run says otherwise.
 *
 * This function is the ONE place that mapping lives. When the translation engine and the
 * certification gate land, they replace this body with a lookup against real per-locale
 * coverage; every caller keeps working. Returning an optimistic `certified` here instead
 * would have made {@link EffectiveLanguageResolver.forAssessment}'s gate a no-op and let a
 * learner be scored against an unreviewed translation.
 */
export function readinessForLocale(locale: SupportedLocale): LocaleReadiness {
  if (locale === DEFAULT_LOCALE) return "certified";
  return LOCALES[locale].translationStatus === "active" ? "lessons_only" : "in_preparation";
}

/** Readiness for every supported locale, as the switcher renders it. */
export function readinessByLocale(): Record<SupportedLocale, LocaleReadiness> {
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((id) => [id, readinessForLocale(id)]),
  ) as Record<SupportedLocale, LocaleReadiness>;
}

/** Where a stored preference came from. Persisted, so an audit can answer "who chose this". */
export const PREFERENCE_SOURCES = [
  /** The subject chose it themselves. */
  "self",
  /** Written by a guardian's family cascade. */
  "cascade",
  /** Applied by an organization language policy. */
  "org_policy",
  /** Seeded from the device/browser on first run. Never counts as an explicit choice. */
  "device_hint",
  /** Backfilled from a legacy store by a migration. Never counts as an explicit choice. */
  "migration",
] as const;
export type PreferenceSource = (typeof PREFERENCE_SOURCES)[number];

/** Sources that represent a real human choice — the ones an org default must not overwrite. */
export const EXPLICIT_PREFERENCE_SOURCES: ReadonlySet<PreferenceSource> = new Set([
  "self",
  "cascade",
]);

/** One row of `user_language_preferences`. The authoritative, account-scoped UI language. */
export interface UserLanguagePreferencesRecord {
  userId: string;
  /** Required. The chrome the user reads. */
  uiLocale: SupportedLocale;
  /** Email / SMS / push. `null` = follow `uiLocale` (see {@link notificationLocaleFor}). */
  notificationLocale: SupportedLocale | null;
  /** Which translation to show first. `null` = follow `uiLocale`. */
  preferredContentLocale: SupportedLocale | null;
  source: PreferenceSource;
  /**
   * Whether the user actually chose this, as opposed to it being seeded from a device hint
   * or a migration. An organization default fills a gap only where `explicit` is false —
   * this flag is what makes "the org default never overrides a user choice" enforceable
   * rather than aspirational.
   */
  explicit: boolean;
  updatedAt: string;
}

/** The four nullable learner axes. `null` means inherit — never a copy of the family value. */
export interface LearnerLanguageAxes {
  instructionalLocale: SupportedLocale | null;
  communicationLocale: SupportedLocale | null;
  assessmentLocale: SupportedLocale | null;
  curriculumLocale: SupportedLocale | null;
}

/** An empty axis set — every axis inheriting. */
export const INHERITED_LEARNER_AXES: Readonly<LearnerLanguageAxes> = Object.freeze({
  instructionalLocale: null,
  communicationLocale: null,
  assessmentLocale: null,
  curriculumLocale: null,
});

/** Does this learner carry a choice a cascade must not overwrite? */
export function hasLearnerOverride(axes: LearnerLanguageAxes | null | undefined): boolean {
  if (!axes) return false;
  return LEARNER_LANGUAGE_SCOPES.some((scope) => axes[LEARNER_SCOPE_FIELD[scope]] !== null);
}

/** Who set a preference, for the audit line the UI renders. Never carries learner free text. */
export interface PreferenceActor {
  actorId: string;
  actorName: string;
  actorRole: string;
}

/**
 * The canonical learner language record. The first six fields are the family-svc
 * `language_profiles` contract and are preserved verbatim — they are a clinical profile
 * (dominance, processing speed, code-switching), not a UI preference, and nothing here
 * may flatten them into one "language" field.
 */
export interface LearnerLanguageRecord extends LearnerLanguageAxes {
  learnerId: string;
  primaryLanguage: string | null;
  secondaryLanguages: string[];
  dominanceByDomain: Record<string, unknown>;
  processingSpeed: Record<string, unknown>;
  codeSwitchingFrequency: number | null;
  /** When true the four axes read through to the family default and are stored as `null`. */
  followFamilyDefault: boolean;
  setBy: PreferenceActor | null;
  setAt: string | null;
  updatedAt: string;
}

/** An organization's language policy, as stored. */
export interface OrganizationLanguagePolicyRecord extends OrganizationLanguagePolicy {
  organizationId: string;
  updatedAt: string;
}

/**
 * Why a row cannot be committed right now. `null` means selectable. A reason is a stable
 * identifier the client maps to a translated sentence (`language.status.*`) — the switcher
 * renders a worded chip, never a colour or a hidden row.
 *
 *   `released` — AIVO has not published this locale yet (readiness `in_preparation`).
 *   `org`      — supported by AIVO, not enabled by the organization's policy.
 *   `account`  — restricted for this account specifically.
 *   `temp`     — temporarily unavailable (an operational hold, not a policy).
 */
export const LOCALE_DISABLED_REASONS = ["released", "org", "account", "temp"] as const;
export type LocaleDisabledReason = (typeof LOCALE_DISABLED_REASONS)[number];

export function isLocaleDisabledReason(value: unknown): value is LocaleDisabledReason {
  return (
    typeof value === "string" && (LOCALE_DISABLED_REASONS as readonly string[]).includes(value)
  );
}

/** One row in the language switcher. `nativeName` is never localized; `displayName` always is. */
export interface LocaleOption {
  tag: SupportedLocale;
  nativeName: string;
  displayName: string;
  direction: Direction;
  readiness: LocaleReadiness;
  /** False when the organization has not enabled it — render a reasoned row, not a hidden one. */
  enabledForOrg: boolean;
  /** Why the row cannot be committed, or `null` when it can. See {@link LocaleDisabledReason}. */
  disabledReason: LocaleDisabledReason | null;
}

/**
 * What the signed-in preferences payload says its OWNER may do — computed on the server from
 * authoritative records (guardianship rows, org policy), never inferred from a client role
 * string, a pathname, or which shell is rendering. `false` for every capability is the safe
 * default an anonymous or unresolved session must assume.
 */
export interface LanguagePreferenceCapabilities {
  /**
   * True only when the subject is an authorized guardian of at least one learner — the sole
   * condition under which a family language cascade may be OFFERED. Teachers, therapists,
   * learners and administrators receive `false` unless they independently hold guardianship.
   */
  canManageFamilyLanguage: boolean;
}

/** The deny-all capability set — what an anonymous or unresolved session must assume. */
export const NO_LANGUAGE_PREFERENCE_CAPABILITIES: Readonly<LanguagePreferenceCapabilities> =
  Object.freeze({ canManageFamilyLanguage: false });

/* ============================================================================
 * 11b. The PUBLIC option source
 *
 * Signed-out surfaces (marketing, auth, public help center, admin login) need switcher rows
 * BEFORE any account request resolves — and a 401 from the account endpoint must mean
 * "anonymous", never "no languages". These helpers are that public source of truth: pure
 * functions of the registry, no account, tenant or policy data, safe to serve from an
 * unauthenticated endpoint and to bundle into every client.
 * ==========================================================================*/

/**
 * Is this locale published to the public (offered on signed-out surfaces)?
 *
 * Publication is the registry's `translationStatus` — the same field that drives
 * {@link readinessForLocale}. There is deliberately no second publication flag to fall out of
 * sync with it. A locale that is not yet published still renders as a disabled, reasoned row
 * (`disabledReason: "released"`), so families can see it is coming without being navigated to
 * a catalog that does not exist.
 */
export function isLocalePublished(locale: SupportedLocale): boolean {
  return LOCALES[locale].translationStatus === "active";
}

/** Every publicly published locale, in registry order. */
export function publishedLocales(): SupportedLocale[] {
  return SUPPORTED_LOCALES.filter((id) => isLocalePublished(id));
}

/**
 * The switcher rows a signed-out surface may offer, localized for `displayLocale`.
 *
 * `enabledForOrg` is `true` throughout because no organization is in scope when nobody is
 * signed in — an absence of restriction, not a claim that a school approved anything. The
 * authenticated payload OVERLAYS these rows (stored preference, org availability, policy
 * locks); it never replaces the registry as the source of the list itself.
 */
export function publicLocaleOptions(
  displayLocale: SupportedLocale = DEFAULT_LOCALE,
): LocaleOption[] {
  let display: Intl.DisplayNames | null = null;
  try {
    display = new Intl.DisplayNames([displayLocale], { type: "language" });
  } catch {
    display = null;
  }
  return SUPPORTED_LOCALES.map((tag) => ({
    tag,
    nativeName: LOCALE_NATIVE_NAMES[tag],
    displayName: display?.of(tag) ?? LOCALE_ENGLISH_NAMES[tag],
    direction: dirForLocale(tag),
    readiness: readinessForLocale(tag),
    enabledForOrg: true,
    disabledReason: isLocalePublished(tag) ? null : "released",
  }));
}

/* ============================================================================
 * 12. Stable error codes
 * ==========================================================================*/

/**
 * Every language write answers with one of these on failure. They are stable identifiers,
 * not prose: the client maps a code to a localized message from its own catalog, so a
 * Spanish parent never reads an English error explaining why their Spanish did not save.
 */
export const LOCALE_ERROR_CODES = [
  /** The value is not a locale AIVO ships. */
  "LOCALE_UNSUPPORTED",
  /** Supported by AIVO, not enabled by this organization's policy. */
  "LOCALE_NOT_ENABLED_FOR_ORG",
  /** Enabled, but not certified for the scope being written (assessments). */
  "LOCALE_NOT_CERTIFIED_FOR_SCOPE",
  /** An organization policy owns this scope; the write is refused with the lock attached. */
  "LOCKED_BY_ORG_POLICY",
  /** No preference row for this subject yet. */
  "LANGUAGE_PREFERENCES_NOT_FOUND",
  /** The undo window closed. */
  "CASCADE_UNDO_EXPIRED",
  "CASCADE_BATCH_NOT_FOUND",
  /** The learner is not in the caller's family. */
  "LEARNER_NOT_IN_FAMILY",
  /** defaultLocale/fallbackLocale outside allowedLocales, or an empty allow list. */
  "ORG_POLICY_INVALID",
  /** The caller may not write this subject's language. */
  "LANGUAGE_PREFERENCE_FORBIDDEN",
] as const;
export type LocaleErrorCode = (typeof LOCALE_ERROR_CODES)[number];

export function isLocaleErrorCode(value: unknown): value is LocaleErrorCode {
  return typeof value === "string" && (LOCALE_ERROR_CODES as readonly string[]).includes(value);
}

/* ============================================================================
 * 13. The learner-language repository seam
 * ==========================================================================*/

/**
 * AIVO runs two topologies that both store a learner's language: the microservice estate
 * (family-svc, `language_profiles`) and the in-app web backend (`learners.preferred_language`
 * + `language_locked`). They are separate databases, not two writers of one table — so the
 * fix is not a shared table, it is a shared INTERFACE that each topology implements once.
 *
 * Both implementations must honour the same two invariants:
 *   1. an inheriting axis reads and writes as `null`;
 *   2. {@link applyFamilyCascade} writes an axis only where the stored value is `null`, or
 *      where the learner id was explicitly named in `overrideLearnerIds`.
 */
export interface LearnerLanguageRepository {
  /** The learner's stored record, or null when none exists yet. */
  get(learnerId: string): Promise<LearnerLanguageRecord | null>;
  /** Every learner in a guardian's family, for the cascade preview. */
  listForFamily(guardianId: string): Promise<LearnerLanguageRecord[]>;
  /** Write one or more axes. `null` clears an axis back to inherit. */
  setAxes(
    learnerId: string,
    axes: Partial<LearnerLanguageAxes>,
    actor: PreferenceActor,
  ): Promise<LearnerLanguageRecord>;
  /** Clear all four axes (audit retains the previous values). */
  followFamily(learnerId: string, actor: PreferenceActor): Promise<LearnerLanguageRecord>;
}

/**
 * What a cascade would do to one learner, computed from stored state alone.
 *
 * Three outcomes, not two, because preservation is decided PER SCOPE. A child who chose
 * English lessons but has never had a read-aloud language set is neither "changing" nor
 * "preserved" — a cascade moves their voice to Spanish and leaves their lessons in English.
 * Collapsing that into either bucket would make the review screen lie in one direction or the
 * other: "Mateo keeps English" hides that his AAC board is about to change, and "Mateo will
 * change to Spanish" hides that his lessons will not.
 */
export interface CascadeOutcome {
  learnerId: string;
  /**
   * `will_change` — every requested scope is inheriting and will be written.
   * `preserved` — the learner carries their own value for every requested scope.
   * `partially_preserved` — some of each; both lists below are non-empty.
   */
  outcome: "will_change" | "preserved" | "partially_preserved";
  /** Scopes the cascade would write. */
  changingScopes: LearnerLanguageScope[];
  /** Scopes that stay because the learner carries their own value. */
  preservedScopes: LearnerLanguageScope[];
}

/**
 * The cascade decision, as a pure function of stored state — no I/O, no clock, no locale
 * strings. Both topologies and the preview endpoint call THIS, which is what makes
 * "preview and apply agree" a property rather than a hope.
 */
export function planCascadeForLearner(
  record: Pick<LearnerLanguageRecord, "learnerId"> & LearnerLanguageAxes,
  scopes: readonly LearnerLanguageScope[],
  override: boolean,
): CascadeOutcome {
  const changingScopes: LearnerLanguageScope[] = [];
  const preservedScopes: LearnerLanguageScope[] = [];
  for (const scope of scopes) {
    const stored = record[LEARNER_SCOPE_FIELD[scope]];
    if (stored === null || override) changingScopes.push(scope);
    else preservedScopes.push(scope);
  }
  const outcome =
    changingScopes.length === 0
      ? "preserved"
      : preservedScopes.length === 0
        ? "will_change"
        : "partially_preserved";
  return { learnerId: record.learnerId, outcome, changingScopes, preservedScopes };
}

/**
 * The whole cascade decision for a family, as a pure function of stored state.
 *
 * Preview and apply BOTH call this. That is not a tidiness preference: a preview computed by
 * one code path and an apply performed by another is exactly how a parent comes to be shown
 * "Mateo keeps English" and then finds Mateo in Spanish. Sharing the planner makes
 * "preview and apply agree" a property of the code rather than a promise in a document.
 */
export function planCascade(
  learners: readonly (Pick<LearnerLanguageRecord, "learnerId"> & LearnerLanguageAxes)[],
  scopes: readonly LearnerLanguageScope[],
  overrideLearnerIds: readonly string[] = [],
): CascadeOutcome[] {
  const overrides = new Set(overrideLearnerIds);
  return learners.map((record) =>
    planCascadeForLearner(record, scopes, overrides.has(record.learnerId)),
  );
}

/* ============================================================================
 * 9. Back-compat aliases (so existing imports keep working during migration)
 * ==========================================================================*/

/** Alias of {@link SUPPORTED_LOCALES} — matches the legacy `locales` export shape. */
export const locales = SUPPORTED_LOCALES;
/** Alias of {@link DEFAULT_LOCALE} — matches the legacy `defaultLocale` export. */
export const defaultLocale = DEFAULT_LOCALE;
/** Alias of {@link LOCALE_NATIVE_NAMES} — matches the legacy `localeNames` export. */
export const localeNames = LOCALE_NATIVE_NAMES;
/** Alias type — matches the legacy `Locale` type. */
export type Locale = SupportedLocale;
