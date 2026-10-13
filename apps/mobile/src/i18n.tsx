/**
 * Locale-aware i18n for React Native that reads the SAME message catalogs as the web app
 * (apps/web/messages/*.json) and the SAME canonical locale registry (@aivo/i18n-contract).
 *
 * Previously this shim imported only `en.json`, so the mobile app was hard-wired to English
 * regardless of the device language. It now:
 *   • loads every supported catalog and looks a key up in the active locale, falling back to
 *     English per-key (the same deep-merge-fallback semantics next-intl gives the web);
 *   • detects the device language on first launch (zero-dependency, via Intl) and lets a
 *     stored preference override it;
 *   • mirrors the UI for RTL (Arabic) through React Native's I18nManager, and signals when a
 *     reload is needed for the native layout flip to fully apply.
 *
 * next-intl is web-only, so this stays a small shim with the surface the components rely on:
 * `useTranslations(ns)` -> `t(key, vals)` + `t.raw(key)`. The provider is OPTIONAL — without
 * it, `useTranslations` resolves against English, so existing screens never break.
 *
 * `t` CANNOT return a translation key. A key that resolves to nothing, or to an object, or to
 * a message whose arguments do not resolve, goes to ./i18n-resolve's defect path: it throws in
 * development and tests, and in production records the defect and renders independent recovery
 * copy. That closes the route by which `parent.curriculum.title` could appear on a button.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { I18nManager } from "react-native";
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALE_NATIVE_NAMES,
  coerceToSupported,
  isRTL,
  type SupportedLocale,
} from "@aivo/i18n-contract";
import { type Vals } from "./i18n-format";
import { recordLocaleDecision } from "./localeTelemetry";
// Lookup + defect recovery live in ./i18n-resolve (pure, node-testable), so
// the test suite exercises the code the app actually runs.
import { lookupMessage, resolveMessage as resolve, type Json } from "./i18n-resolve";

import en from "@messages/en.json";
import es from "@messages/es.json";
import fr from "@messages/fr.json";
import de from "@messages/de.json";
import pt from "@messages/pt.json";
import zh from "@messages/zh.json";
import ja from "@messages/ja.json";
import ko from "@messages/ko.json";
import ar from "@messages/ar.json";
import hi from "@messages/hi.json";

/** Every supported catalog, keyed by locale id. English is the source/fallback. */
const CATALOGS: Record<SupportedLocale, unknown> = { en, es, fr, de, pt, zh, ja, ko, ar, hi };

/** Look a key up in the active locale, falling back to English per key. */
function lookup(locale: SupportedLocale, path: string): Json | undefined {
  return lookupMessage(CATALOGS, locale, path);
}

// Formatting lives in ./i18n-format (pure, node-testable): full CLDR plural
// support — other-only (ja/zh/ko), multi-branch (ar), `=N` — via
// Intl.PluralRules, replacing the old one/other-only regex that rendered
// every other legal ICU plural as raw source on device.

/** Zero-dependency device-language detection (Hermes Intl). Falls back to English. */
export function detectDeviceLocale(): SupportedLocale {
  try {
    const tag = new Intl.DateTimeFormat().resolvedOptions().locale;
    return coerceToSupported(tag);
  } catch {
    return DEFAULT_LOCALE;
  }
}

/* ------------------------------- locale context ------------------------------ */

export interface LocaleContextValue {
  locale: SupportedLocale;
  setLocale: (locale: string) => void;
  dir: "ltr" | "rtl";
  /** True when the desired RTL state differs from the native one — a reload is needed for the
   *  layout flip to fully apply (RN limitation). Show a localized restart prompt when true. */
  needsRestart: boolean;
  supportedLocales: readonly SupportedLocale[];
  nativeName: (locale: SupportedLocale) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  dir: "ltr",
  needsRestart: false,
  supportedLocales: SUPPORTED_LOCALES,
  nativeName: (l) => LOCALE_NATIVE_NAMES[l],
});

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

export interface LocaleProviderProps {
  children: ReactNode;
  /** Explicit initial locale; defaults to the device language. */
  initialLocale?: string;
  /** Optional async persistence (e.g. expo-secure-store). Best-effort — failures are ignored. */
  getStoredLocale?: () => Promise<string | null | undefined>;
  setStoredLocale?: (locale: SupportedLocale) => Promise<void>;
}

/**
 * Wrap the app to enable locale switching, device-language detection, persisted preference,
 * and RTL mirroring. Optional: without it, `useTranslations` still works (English).
 */
export function LocaleProvider({
  children,
  initialLocale,
  getStoredLocale,
  setStoredLocale,
}: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() =>
    initialLocale ? coerceToSupported(initialLocale) : detectDeviceLocale(),
  );
  const [needsRestart, setNeedsRestart] = useState(false);
  const [localeReady, setLocaleReady] = useState(!getStoredLocale);
  const localeRevision = useRef(0);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  // Hydrate from the stored preference once (overrides device detection if present).
  // Telemetry: the hydration outcome IS the boot-time locale decision — a stored
  // value means the anonymous cache decided, its absence means device detection
  // did. Recording here (not in render) keeps the provider side-effect free.
  useEffect(() => {
    let cancelled = false;
    const revision = localeRevision.current;
    (async () => {
      try {
        const stored = await getStoredLocale?.();
        if (cancelled || revision !== localeRevision.current) return;
        if (stored) {
          const normalized = coerceToSupported(stored);
          // Same-value hydration must not visibly flip state (React bails on
          // identical values, but the telemetry distinction still matters).
          setLocaleState(normalized);
          recordLocaleDecision("anonymous-cache", normalized);
        } else {
          recordLocaleDecision("device", localeRef.current);
        }
      } catch {
        /* best-effort */
      } finally {
        if (!cancelled && getStoredLocale) setLocaleReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getStoredLocale]);

  // Native direction is persisted; do not overwrite it with the device fallback before hydration.
  useEffect(() => {
    if (!localeReady) return;
    const wantRTL = isRTL(locale);
    try {
      I18nManager.allowRTL(true);
      I18nManager.forceRTL(wantRTL);
      setNeedsRestart(I18nManager.isRTL !== wantRTL);
    } catch {
      /* I18nManager unavailable (e.g. web preview) — ignore */
    }
  }, [locale, localeReady]);

  const setLocale = useCallback(
    (next: string) => {
      const normalized = coerceToSupported(next);
      localeRevision.current += 1;
      setLocaleReady(true);
      setLocaleState(normalized);
      void setStoredLocale?.(normalized).catch(() => {});
    },
    [setStoredLocale],
  );

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      dir: isRTL(locale) ? "rtl" : "ltr",
      needsRestart,
      supportedLocales: SUPPORTED_LOCALES,
      nativeName: (l) => LOCALE_NATIVE_NAMES[l],
    }),
    [locale, setLocale, needsRestart],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/* --------------------------------- translations ------------------------------ */

export type TFn = ((key: string, vals?: Vals) => string) & {
  raw: <T = Json>(key: string) => T;
};

export function useTranslations(ns?: string): TFn {
  const { locale } = useLocale();
  const base = ns ? ns + "." : "";
  const t = ((key: string, vals?: Vals) => resolve(CATALOGS, locale, base + key, vals)) as TFn;
  t.raw = <T,>(key: string) => lookup(locale, base + key) as T;
  return t;
}
