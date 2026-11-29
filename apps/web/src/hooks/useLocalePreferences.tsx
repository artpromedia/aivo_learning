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
import { useLocale, useTranslations } from "next-intl";
import {
  getLanguagePreferences,
  getPublicLocaleOptions,
  setLanguagePreference,
  LocaleApiError,
  type LanguagePreferencesPayload,
  type UserLocaleField,
} from "@/lib/api/locale";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  NO_LANGUAGE_PREFERENCE_CAPABILITIES,
  dirForLocale,
  isSupportedLocale,
  publicLocaleOptions,
  type LanguagePreferenceCapabilities,
  type LocaleOption,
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
  // Stamped with a monotonically increasing id so an IDENTICAL sentence announced twice
  // still mutates the DOM (rendered under key={id}) — React would otherwise skip the
  // unchanged text node and screen readers would stay silent on the second change.
  const seq = React.useRef(0);
  const [polite, setPolite] = React.useState<(Announcement & { id: number }) | null>(null);
  const [assertive, setAssertive] = React.useState<(Announcement & { id: number }) | null>(
    null,
  );

  const announce = React.useCallback((a: Announcement) => {
    const stamped = { ...a, id: ++seq.current };
    if (a.assertive) setAssertive(stamped);
    else setPolite(stamped);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div
        role="status"
        aria-live="polite"
        data-testid="lp-live-polite"
        className="sr-only"
        lang={polite?.lang}
      >
        {polite ? <span key={polite.id}>{polite.text}</span> : null}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        data-testid="lp-live-assertive"
        className="sr-only"
        lang={assertive?.lang}
      >
        {assertive ? <span key={assertive.id}>{assertive.text}</span> : null}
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

/** The device's cookie choice, when it is a locale this build ships. */
function readCookieLocale(): SupportedLocale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`));
  const value = match ? decodeURIComponent(match[1]!) : null;
  return value && isSupportedLocale(value) ? value : null;
}

/**
 * Module-level: many components mount this hook on one page, and the device→account seeding
 * write must happen at most once per page load — never once per switcher instance.
 */
let deviceSeedAttempted = false;

/** Test-only reset. */
export function __resetDeviceSeedForTests() {
  deviceSeedAttempted = false;
}

export interface LocalePreferencesState {
  data: LanguagePreferencesPayload | null;
  loading: boolean;
  /**
   * The rows a switcher may render, ALWAYS non-empty. Sourced in overlay order: the
   * authenticated payload when present (stored preference, org availability, policy locks);
   * otherwise the public endpoint; otherwise the registry bundled with this client. A 401
   * from the account endpoint therefore means "anonymous options", never an empty picker.
   */
  options: LocaleOption[];
  /** What the account may do. The deny-all default until an authenticated payload proves more. */
  capabilities: LanguagePreferenceCapabilities;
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
export function useLocalePreferences(
  { fetchAccount = true }: { fetchAccount?: boolean } = {},
): LocalePreferencesState {
  const t = useTranslations("language");
  const displayLocale = useLocale();
  const announce = useLocaleAnnouncer();
  const [data, setData] = React.useState<LanguagePreferencesPayload | null>(null);
  const [loading, setLoading] = React.useState(fetchAccount);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [savingField, setSavingField] = React.useState<UserLocaleField | null>(null);
  const [savedField, setSavedField] = React.useState<UserLocaleField | null>(null);
  const [fetchedPublic, setFetchedPublic] = React.useState<LocaleOption[] | null>(null);

  const active: SupportedLocale = isSupportedLocale(displayLocale)
    ? displayLocale
    : DEFAULT_LOCALE;

  // The registry bundled with this client — synchronously available, so a picker opened
  // before ANY request resolves (or with the network down) still has its ten rows.
  const registryOptions = React.useMemo(() => publicLocaleOptions(active), [active]);

  // The public endpoint refines the bundled rows (readiness may be newer than this bundle).
  // A failure keeps the registry rows: degraded exonyms, never an empty list.
  React.useEffect(() => {
    let cancelled = false;
    getPublicLocaleOptions(active)
      .then((res) => {
        if (!cancelled && res.options.length > 0) setFetchedPublic(res.options);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active]);

  const reload = React.useCallback(async () => {
    if (!fetchAccount) {
      setData(null);
      setErrorCode(null);
      setLoading(false);
      return;
    }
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
  }, [fetchAccount]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  // Seed the account from the device's pre-auth choice — once, and only into a GAP. A signed-in
  // account with NO stored row and a cookie choice gets that choice written as `device_hint`
  // (`explicit: false`), which an organization default may still override and a later real
  // choice replaces. A stored preference is NEVER overwritten — the server value wins — and
  // seeding is not a user action, so it makes no announcement and never moves the document.
  React.useEffect(() => {
    if (loading || !data || data.stored || deviceSeedAttempted) return;
    const cookieLocale = readCookieLocale();
    if (!cookieLocale) return;
    deviceSeedAttempted = true;
    setLanguagePreference({ uiLocale: cookieLocale, source: "device_hint" })
      .then((next) => setData(next))
      .catch(() => {
        // Best-effort: the cookie continues to carry the choice on this device.
      });
  }, [loading, data]);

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

  const options =
    data && data.options.length > 0 ? data.options : (fetchedPublic ?? registryOptions);

  return {
    data,
    loading,
    options,
    capabilities: data?.capabilities ?? NO_LANGUAGE_PREFERENCE_CAPABILITIES,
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
