"use client";
/**
 * Language-preference state for the web client.
 *
 * Plain React on purpose: apps/web does not ship a data-fetching library, and adding one for
 * four endpoints would be a dependency the rest of the app does not share.
 *
 * Three behaviours here are contractual rather than stylistic:
 *
 *   1. **A failed write reverts, visibly.** The optimistic update rolls back and the error is
 *      announced in the PREVIOUS language — the one the user can still read. A failure
 *      announced in the language that failed to load is a failure the user cannot understand.
 *   2. **`html[lang]` and `html[dir]` move in the same frame as the content.** Updating them
 *      later leaves a frame of Arabic text in a left-to-right layout.
 *   3. **Exactly one announcement per user-initiated change.** Never a toast AND a live region
 *      for the same event; screen-reader users would hear it twice.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  getLanguagePreferences,
  setLanguagePreference,
  LocaleApiError,
  type LanguagePreferencesPayload,
  type UserLocaleField,
} from "@/lib/api/locale";
import {
  DEFAULT_LOCALE,
  dirForLocale,
  isSupportedLocale,
  type SupportedLocale,
} from "@aivo/i18n-contract";

/* ------------------------------------------------------------------ live region */

interface Announcement {
  text: string;
  /** The language the message is IN — set on the region so the voice switches with it. */
  lang: string;
  assertive: boolean;
}

const AnnouncerContext = React.createContext<(a: Announcement) => void>(() => {});

/**
 * Mount once near the app root.
 *
 * Two regions, not one: a success is `polite` (it waits for the user to finish what they are
 * doing), a failure is `assertive` (the user is about to act on a screen that did not
 * change). Collapsing them into one region would make every language change interrupt.
 */
export function LocaleLiveRegion({ children }: { children?: React.ReactNode }) {
  const [polite, setPolite] = React.useState<Announcement | null>(null);
  const [assertive, setAssertive] = React.useState<Announcement | null>(null);

  const announce = React.useCallback((a: Announcement) => {
    if (a.assertive) setAssertive(a);
    else setPolite(a);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div role="status" aria-live="polite" className="sr-only" lang={polite?.lang}>
        {polite?.text}
      </div>
      <div role="alert" aria-live="assertive" className="sr-only" lang={assertive?.lang}>
        {assertive?.text}
      </div>
    </AnnouncerContext.Provider>
  );
}

export function useLocaleAnnouncer() {
  return React.useContext(AnnouncerContext);
}

/* --------------------------------------------------------------------- document */

/**
 * Move `lang` and `dir` on the document element.
 *
 * Both, always, and together. Setting `lang` without `dir` leaves Arabic laid out
 * left-to-right; setting `dir` without `lang` leaves a screen reader pronouncing Arabic with
 * an English voice.
 */
export function applyDocumentLocale(locale: SupportedLocale) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.lang = locale;
  el.dir = dirForLocale(locale);
}

/* ----------------------------------------------------------------------- state */

export interface LocalePreferencesState {
  data: LanguagePreferencesPayload | null;
  loading: boolean;
  /** The stable code of the last failure, for `language.error.*`. Null when clean. */
  errorCode: string | null;
  /** Which field is mid-flight, so a row can show its own spinner. */
  savingField: UserLocaleField | null;
  /** The field that last saved, for its own "Saved" chip. */
  savedField: UserLocaleField | null;
  save: (field: UserLocaleField, locale: SupportedLocale | null) => Promise<boolean>;
  reload: () => Promise<void>;
  clearError: () => void;
}

/**
 * Load and write the signed-in user's language preferences.
 *
 * Returns `data: null` while loading and after an unauthenticated read — the caller renders
 * its signed-out affordance rather than a fabricated set of preferences.
 */
export function useLocalePreferences(): LocalePreferencesState {
  const t = useTranslations("language");
  const announce = useLocaleAnnouncer();
  const [data, setData] = React.useState<LanguagePreferencesPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [savingField, setSavingField] = React.useState<UserLocaleField | null>(null);
  const [savedField, setSavedField] = React.useState<UserLocaleField | null>(null);

  const reload = React.useCallback(async () => {
    setLoading(true);
    try {
      setData(await getLanguagePreferences());
      setErrorCode(null);
    } catch (err) {
      // A signed-out read is not an error the user needs to see — the panel simply shows its
      // "sign in to keep this" note instead.
      if (!(err instanceof LocaleApiError) || err.code !== "UNAUTHENTICATED") {
        setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const localeName = React.useCallback(
    (locale: string | null | undefined, from: LanguagePreferencesPayload | null) =>
      from?.options.find((o) => o.tag === locale)?.nativeName ?? locale ?? "",
    [],
  );

  const save = React.useCallback(
    async (field: UserLocaleField, locale: SupportedLocale | null): Promise<boolean> => {
      const previous = data;
      const previousUi = previous?.effective.uiLocale ?? DEFAULT_LOCALE;

      setSavingField(field);
      setSavedField(null);
      setErrorCode(null);

      // Optimistic: the chrome and the document move together, before the round trip, so the
      // switch feels immediate. Both are undone below if the write fails.
      if (field === "uiLocale" && locale && isSupportedLocale(locale)) {
        applyDocumentLocale(locale);
      }

      try {
        const next = await setLanguagePreference({ [field]: locale });
        setData(next);
        setSavedField(field);
        if (field === "uiLocale") {
          applyDocumentLocale(next.effective.uiLocale);
          // Authored IN THE NEW LANGUAGE. The catalog for it is already loaded on the server
          // render that follows; until then next-intl falls back per key.
          announce({
            text: t("switcher.announceChanged", {
              locale: localeName(next.effective.uiLocale, next),
            }),
            lang: next.effective.uiLocale,
            assertive: false,
          });
        } else {
          announce({
            text: t("prefs.announceSaved", {
              scope: t(field === "notificationLocale" ? "prefs.notificationLabel" : "prefs.contentLabel"),
              locale: localeName(locale, next),
            }),
            lang: next.effective.uiLocale,
            assertive: false,
          });
        }
        return true;
      } catch (err) {
        const code = err instanceof LocaleApiError ? err.code : "UNKNOWN";
        setErrorCode(code);
        setData(previous);
        applyDocumentLocale(previousUi);
        // Announced assertively, in the language still in effect — the user must be able to
        // read the sentence telling them the change did not happen.
        announce({
          text: t("switcher.announceFailed", { locale: localeName(previousUi, previous) }),
          lang: previousUi,
          assertive: true,
        });
        return false;
      } finally {
        setSavingField(null);
      }
    },
    [announce, data, localeName, t],
  );

  return {
    data,
    loading,
    errorCode,
    savingField,
    savedField,
    save,
    reload,
    clearError: React.useCallback(() => setErrorCode(null), []),
  };
}

/**
 * Render a stable error code as a sentence in the reader's language.
 *
 * The fallback is `error.UNKNOWN` rather than the raw code: a code shown to a user is both
 * meaningless and English. Every code the language APIs can return has an entry in the
 * catalog, and this is the single place that mapping happens.
 */
export function useLocaleErrorMessage() {
  const t = useTranslations("language.error");
  return React.useCallback(
    (code: string | null, currentLocaleName: string) => {
      if (!code) return null;
      const known = [
        "LOCALE_UNSUPPORTED",
        "LOCALE_NOT_ENABLED_FOR_ORG",
        "LOCALE_NOT_CERTIFIED_FOR_SCOPE",
        "LOCKED_BY_ORG_POLICY",
        "LANGUAGE_PREFERENCE_FORBIDDEN",
        "LEARNER_NOT_IN_FAMILY",
        "CASCADE_UNDO_EXPIRED",
        "CASCADE_BATCH_NOT_FOUND",
        "CASCADE_ALREADY_UNDONE",
        "ORG_POLICY_INVALID",
        "NETWORK",
      ];
      const key = known.includes(code) ? code : "UNKNOWN";
      return t(key, { locale: currentLocaleName });
    },
    [t],
  );
}
