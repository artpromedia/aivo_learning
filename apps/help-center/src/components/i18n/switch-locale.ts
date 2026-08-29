/**
 * The commit half of the Help Center language switch, extracted from the component so its
 * contract is directly testable: pin the aivo_locale cookie, navigate to the target locale's
 * URL while preserving path + query + hash, and announce the completed change EXACTLY ONCE —
 * in the NEW language (next-intl still holds the old locale during the transition, so the
 * announcement sentence is loaded from the target locale's own catalog, not from context).
 */
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_NATIVE_NAMES,
  type LocaleOption,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import type { LanguageAnnouncement } from "@aivo/language-picker";
import { localePath, stripLocalePrefix } from "@/i18n/config";

/** `{var}` interpolation for a raw catalog string (the announcement is read straight from the
 *  target locale's JSON, outside next-intl, so we fill the placeholder ourselves). */
function fill(template: string, values: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{${key}}`).join(value);
  }
  return out;
}

interface CatalogShape {
  language?: { switcher?: { announceChanged?: string } };
}

/**
 * Build the success announcement for a switch to `tag`, IN that language: the sentence comes
 * from the target locale's own catalog and the region is tagged `lang={tag}` so screen-reader
 * voices switch with it. Falls back to the English source string if the key is ever absent.
 */
export async function announcementFor(tag: SupportedLocale): Promise<LanguageAnnouncement> {
  let template: string | undefined;
  try {
    const catalog = (await import(`../../../messages/${tag}.json`)) as { default: CatalogShape };
    template = catalog.default.language?.switcher?.announceChanged;
  } catch {
    template = undefined;
  }
  if (!template) {
    // The English chunk can fail to load for the same reasons the target chunk can (offline,
    // a mid-deploy stale asset map) — an announcement helper must never take the commit down.
    try {
      const en = (await import("../../../messages/en.json")) as { default: CatalogShape };
      template = en.default.language?.switcher?.announceChanged ?? "{locale}";
    } catch {
      template = "{locale}";
    }
  }
  return { text: fill(template, { locale: LOCALE_NATIVE_NAMES[tag] }), lang: tag, assertive: false };
}

/** Everything the commit needs from the environment, injectable so tests can observe it. */
export interface LocaleCommitContext {
  /** The locale the UI is currently rendered in. */
  activeLocale: SupportedLocale;
  /** Current pathname (locale-prefixed or not), e.g. "/es/articles/foo". */
  pathname: string;
  /** Current query string including its leading "?", or "". */
  search: string;
  /** Current fragment including its leading "#", or "". */
  hash: string;
  /** Persist the cookie string (browser: `document.cookie = ...`). */
  persist: (cookie: string) => void;
  /** Navigate to the target URL (browser: `router.push`). */
  navigate: (url: string) => void;
  /** The ONE live-region announce function (from useLanguageAnnouncer). */
  announce: (announcement: LanguageAnnouncement) => void;
}

/**
 * Commit a language change with the Help Center's existing persistence semantics:
 * aivo_locale cookie (path=/, 1 year, lax) + locale-prefixed navigation (default locale
 * unprefixed), preserving the logical route, query string, and hash. Announces exactly once
 * per completed commit; a disabled row never commits and never announces. Re-selecting the
 * current language re-pins the cookie and confirms via the announcement without navigating.
 */
export async function commitLocaleChange(
  option: LocaleOption,
  ctx: LocaleCommitContext,
): Promise<void> {
  // Reasoned rows stay visible but can never commit — mirror of the picker's own guard.
  if (!option.enabledForOrg || option.disabledReason) return;

  ctx.persist(
    `${LOCALE_COOKIE}=${option.tag}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`,
  );

  // Build the announcement BEFORE navigating so the sentence is ready in the new language.
  const announcement = await announcementFor(option.tag);

  if (option.tag !== ctx.activeLocale) {
    const { path: logical } = stripLocalePrefix(ctx.pathname || "/");
    ctx.navigate(`${localePath(option.tag, logical)}${ctx.search}${ctx.hash}`);
  }

  // Exactly one live-region announcement per completed change — success in the NEW language.
  ctx.announce(announcement);
}
