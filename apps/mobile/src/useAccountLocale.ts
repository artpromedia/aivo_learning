/**
 * Account-backed locale for the mobile app.
 *
 * SecureStore is an OFFLINE CACHE, not the system of record. Before this, the device store was
 * the only thing that had ever recorded a language, so a parent who chose Spanish on the web
 * opened the app in English and had to choose again — and a reinstall lost the choice
 * entirely. The account is now authoritative: after sign-in the app hydrates from
 * `/api/account/language-preferences`, applies whatever the server says, and writes the value
 * back to SecureStore so the next cold start (and any offline launch) opens in the right
 * language before the network answers.
 *
 * Write ordering is deliberate and is the mirror of the web switcher: the server write happens
 * FIRST, the local locale and cache follow only on success. A cache written ahead of the
 * server would leave the device showing a language the account does not have — the exact
 * divergence this workstream exists to remove.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLanguagePreferences,
  setLanguagePreference,
  LocaleApiError,
  type LanguagePreferencesPayload,
  type UserLocaleField,
} from "@/lib/api/locale";
import { coerceToSupported, isRTL, type SupportedLocale } from "@aivo/i18n-contract";

export interface AccountLocaleState {
  /** The server's answer, or null when signed out / not yet loaded. */
  data: LanguagePreferencesPayload | null;
  loading: boolean;
  /** Stable code of the last failure, for `language.error.*`. Null when clean. */
  errorCode: string | null;
  savingField: UserLocaleField | null;
  savedField: UserLocaleField | null;
  save: (field: UserLocaleField, locale: SupportedLocale | null) => Promise<boolean>;
  reload: () => Promise<void>;
}

export interface UseAccountLocaleOptions {
  /** Truthy once the user is authenticated; hydration waits for it. */
  userId?: string | null;
  /** Applies a locale to the running app (the LocaleProvider's `setLocale`). */
  setLocale: (locale: string) => void;
  /** Mirrors the value into SecureStore. Best-effort; a cache write must never fail a save. */
  cacheLocale?: (locale: SupportedLocale) => Promise<void>;
}

/**
 * Hydrate from the account and write changes back.
 *
 * Hydration runs once per signed-in user id, not on every render: re-applying the server value
 * continuously would fight a locale the user has just changed locally and had not yet saved.
 */
export function useAccountLocale({
  userId,
  setLocale,
  cacheLocale,
}: UseAccountLocaleOptions): AccountLocaleState {
  const [data, setData] = useState<LanguagePreferencesPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [savingField, setSavingField] = useState<UserLocaleField | null>(null);
  const [savedField, setSavedField] = useState<UserLocaleField | null>(null);
  const hydratedFor = useRef<string | null>(null);

  /**
   * Apply a server-resolved locale to the running app and refresh the cache.
   *
   * The change takes effect IMMEDIATELY — no restart, no "your language will apply next
   * time". The one thing a restart is still needed for is the native RTL layout flip, which
   * `LocaleProvider` surfaces separately as `needsRestart` so the app can explain it rather
   * than silently render Arabic text in a left-to-right layout.
   */
  const apply = useCallback(
    (locale: SupportedLocale) => {
      setLocale(locale);
      void cacheLocale?.(locale).catch(() => {
        /* cache is best-effort — the account is the record */
      });
    },
    [cacheLocale, setLocale],
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await getLanguagePreferences();
      setData(payload);
      setErrorCode(null);
      apply(coerceToSupported(payload.effective.uiLocale));
    } catch (err) {
      // Signed out, or offline. Either way the cached locale stays in effect: an offline
      // launch must not revert a family to English because the network was unreachable.
      if (!(err instanceof LocaleApiError) || err.code !== "UNAUTHENTICATED") {
        setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
      }
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    if (!userId) {
      hydratedFor.current = null;
      return;
    }
    if (hydratedFor.current === userId) return;
    hydratedFor.current = userId;
    void reload();
  }, [reload, userId]);

  const save = useCallback(
    async (field: UserLocaleField, locale: SupportedLocale | null): Promise<boolean> => {
      const previous = data;
      setSavingField(field);
      setSavedField(null);
      setErrorCode(null);
      try {
        const next = await setLanguagePreference({ [field]: locale });
        setData(next);
        setSavedField(field);
        // Only now does the device follow. Applying optimistically and reverting would flash
        // the whole app through a language the account never accepted.
        if (field === "uiLocale") apply(coerceToSupported(next.effective.uiLocale));
        return true;
      } catch (err) {
        setErrorCode(err instanceof LocaleApiError ? err.code : "UNKNOWN");
        setData(previous);
        return false;
      } finally {
        setSavingField(null);
      }
    },
    [apply, data],
  );

  return { data, loading, errorCode, savingField, savedField, save, reload };
}

/** True when switching to `locale` needs the native RTL flip the OS only applies on relaunch. */
export function needsRtlRestart(current: string, next: string): boolean {
  return isRTL(current) !== isRTL(next);
}
