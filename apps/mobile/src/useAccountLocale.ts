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
 *
 * Waves 7+8 additions (the logic itself lives in ./localeReconciliation, pure):
 *   • PROMOTION — when the account has NO stored row (`stored:false`) but the device holds an
 *     anonymous pre-sign-in selection, that selection is promoted to the account exactly once
 *     per signed-in user, as `source:"device_hint"` and touching ONLY `uiLocale`. When
 *     `stored:true`, the server value wins and the cache is overwritten, never the reverse.
 *   • NO STARTUP FLASH — the server value is applied only when it DIFFERS from what is
 *     already active (`shouldApplyLocale`); agreement re-caches silently.
 *   • TELEMETRY — every decision records its provenance ("device" | "anonymous-cache" |
 *     "account" | "organization-policy") through `localeTelemetry`, which feeds the same
 *     product-analytics locale field App.tsx initializes at cold start.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLanguagePreferences,
  setLanguagePreference,
  LocaleApiError,
  type LanguagePreferencesPayload,
  type UserLocaleField,
} from "@/lib/api/locale";
import {
  coerceToSupported,
  isRTL,
  NO_LANGUAGE_PREFERENCE_CAPABILITIES,
  type LanguagePreferenceCapabilities,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { clearAnonymousChoice, getAnonymousChoice } from "./anonymousChoice";
import {
  buildPromotionPatch,
  decideLocaleSource,
  planPromotion,
  shouldApplyLocale,
} from "./localeReconciliation";
import {
  lastLocaleDecision,
  onLocaleDecision,
  recordLocaleDecision,
  type LocaleDecisionSource,
} from "./localeTelemetry";

export interface AccountLocaleState {
  /** The server's answer, or null when signed out / not yet loaded. */
  data: LanguagePreferencesPayload | null;
  loading: boolean;
  /** Stable code of the last failure, for `language.error.*`. Null when clean. */
  errorCode: string | null;
  savingField: UserLocaleField | null;
  savedField: UserLocaleField | null;
  /**
   * What the payload's owner may do — server-computed guardianship. The deny-all
   * set until a payload carrying capabilities arrives; absence stays deny-all.
   */
  capabilities: LanguagePreferenceCapabilities;
  /** How the ACTIVE locale was decided, for telemetry assertions and debugging. */
  localeSource: LocaleDecisionSource | null;
  save: (field: UserLocaleField, locale: SupportedLocale | null) => Promise<boolean>;
  reload: () => Promise<void>;
}

export interface UseAccountLocaleOptions {
  /** Truthy once the user is authenticated; hydration waits for it. */
  userId?: string | null;
  /** Applies a locale to the running app (the LocaleProvider's `setLocale`). */
  setLocale: (locale: string) => void;
  /** The locale currently rendered — lets hydration skip a same-value re-apply. */
  activeLocale?: string | null;
  /** Mirrors the value into SecureStore. Best-effort; a cache write must never fail a save. */
  cacheLocale?: (locale: SupportedLocale) => Promise<void>;
  /**
   * Reads the EXPLICIT anonymous selection marker (`aivo_locale_choice`) — NOT the locale
   * cache. The cache (`LOCALE_STORAGE_KEY`) is written by hydration itself, so reading it
   * here would promote the server-RESOLVED locale back to the account as a fake "choice"
   * for every account without a stored row. Injectable for tests; defaults to SecureStore.
   */
  getCachedLocale?: () => Promise<string | null | undefined>;
}

const defaultGetCachedLocale = () => getAnonymousChoice();

/**
 * Promotion dedup across HOOK INSTANCES: the shell-level AccountLocaleSync and the Settings
 * screen each mount this hook; a per-instance ref alone would let both PATCH the same
 * anonymous choice. Module scope makes "exactly once per signed-in user" hold app-wide;
 * a failed write removes the id so the next hydration retries.
 */
const promotedUsers = new Set<string>();

/** Test-only reset for the module-scope promotion guard. */
export function __resetPromotionGuardForTests() {
  promotedUsers.clear();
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
  activeLocale,
  cacheLocale,
  getCachedLocale,
}: UseAccountLocaleOptions): AccountLocaleState {
  const [data, setData] = useState<LanguagePreferencesPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [savingField, setSavingField] = useState<UserLocaleField | null>(null);
  const [savedField, setSavedField] = useState<UserLocaleField | null>(null);
  const [localeSource, setLocaleSource] = useState<LocaleDecisionSource | null>(
    () => lastLocaleDecision()?.source ?? null,
  );
  const hydratedFor = useRef<string | null>(null);
  const promotedFor = useRef<string | null>(null);
  const activeLocaleRef = useRef<string | null | undefined>(activeLocale);
  activeLocaleRef.current = activeLocale;

  // Provider-side decisions (device detection, anonymous-cache hydration)
  // surface through the same telemetry seam; mirror them into hook state.
  useEffect(
    () =>
      onLocaleDecision((decision) => {
        setLocaleSource(decision.source);
      }),
    [],
  );

  /**
   * Apply a server-resolved locale to the running app and refresh the cache.
   *
   * The change takes effect IMMEDIATELY — no restart, no "your language will apply next
   * time". The one thing a restart is still needed for is the native RTL layout flip, which
   * `LocaleProvider` surfaces separately as `needsRestart` so the app can explain it rather
   * than silently render Arabic text in a left-to-right layout.
   *
   * Anti-flash: `setLocale` runs only when the value actually differs from what is on
   * screen — hydration that AGREES with the SecureStore-seeded render must not flip state.
   */
  const apply = useCallback(
    (locale: SupportedLocale, source: LocaleDecisionSource) => {
      if (shouldApplyLocale(activeLocaleRef.current, locale)) {
        setLocale(locale);
      }
      recordLocaleDecision(source, locale);
      setLocaleSource(source);
      void cacheLocale?.(locale).catch(() => {
        /* cache is best-effort — the account is the record */
      });
    },
    [cacheLocale, setLocale],
  );

  /**
   * Promote a pre-sign-in anonymous selection to the account — once per
   * signed-in user, only when the server has no stored row, only `uiLocale`,
   * always `source:"device_hint"`. Failure is silent: the anonymous cache is
   * still in effect locally, and the next hydration retries naturally.
   */
  const maybePromote = useCallback(
    async (payload: LanguagePreferencesPayload, forUser: string) => {
      if (promotedFor.current === forUser || promotedUsers.has(forUser)) return;
      if (payload.stored) {
        // The account already answered — a marker left over from a previous device session
        // is stale and must not promote later against a future gap.
        void clearAnonymousChoice().catch(() => {});
        return;
      }
      let cached: string | null | undefined = null;
      try {
        cached = await (getCachedLocale ?? defaultGetCachedLocale)();
      } catch {
        cached = null;
      }
      const plan = planPromotion(payload, cached);
      if (!plan.promote || !plan.locale) return;
      promotedFor.current = forUser;
      promotedUsers.add(forUser);
      try {
        const next = await setLanguagePreference(buildPromotionPatch(plan.locale));
        setData(next);
        apply(coerceToSupported(next.effective.uiLocale), decideLocaleSource(next));
        // The choice is on the account now; the marker's job is done.
        void clearAnonymousChoice().catch(() => {});
      } catch {
        // Leave the anonymous choice in charge; a later hydration retries.
        promotedFor.current = null;
        promotedUsers.delete(forUser);
      }
    },
    [apply, getCachedLocale],
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await getLanguagePreferences();
      setData(payload);
      setErrorCode(null);
      apply(coerceToSupported(payload.effective.uiLocale), decideLocaleSource(payload));
      if (hydratedFor.current) void maybePromote(payload, hydratedFor.current);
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
  }, [apply, maybePromote]);

  useEffect(() => {
    if (!userId) {
      hydratedFor.current = null;
      promotedFor.current = null;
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
        if (field === "uiLocale") {
          apply(coerceToSupported(next.effective.uiLocale), decideLocaleSource(next));
        }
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

  return {
    data,
    loading,
    errorCode,
    savingField,
    savedField,
    capabilities: data?.capabilities ?? NO_LANGUAGE_PREFERENCE_CAPABILITIES,
    localeSource,
    save,
    reload,
  };
}

/** True when switching to `locale` needs the native RTL flip the OS only applies on relaunch. */
export function needsRtlRestart(current: string, next: string): boolean {
  return isRTL(current) !== isRTL(next);
}
