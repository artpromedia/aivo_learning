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
 * next-intl is web-only, so this stays a tiny ICU-lite shim with the surface the components
 * rely on: `useTranslations(ns)` -> `t(key, vals)` + `t.raw(key)`. The provider is OPTIONAL —
 * without it, `useTranslations` resolves against English, so existing screens never break.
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
import { formatMessage } from "./i18n-format";
import { recordLocaleDecision } from "./localeTelemetry";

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

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** Every supported catalog, keyed by locale id. English is the source/fallback. */
const CATALOGS: Record<SupportedLocale, unknown> = { en, es, fr, de, pt, zh, ja, ko, ar, hi };

function lookupIn(catalog: unknown, path: string): Json | undefined {
  return path.split(".").reduce<Json | undefined>((o, k) => {
    if (o && typeof o === "object" && !Array.isArray(o)) return (o as Record<string, Json>)[k];
    return undefined;
  }, catalog as Json);
}

/** Look a key up in the active locale, falling back to English when it is missing/blank. */
function lookup(locale: SupportedLocale, path: string): Json | undefined {
  const primary = lookupIn(CATALOGS[locale], path);
  if (primary !== undefined && primary !== "") return primary;
  return lookupIn(CATALOGS.en, path);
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
  const localeRef = useRef(locale);
  localeRef.current = locale;

  // Hydrate from the stored preference once (overrides device detection if present).
  // Telemetry: the hydration outcome IS the boot-time locale decision — a stored
  // value means the anonymous cache decided, its absence means device detection
  // did. Recording here (not in render) keeps the provider side-effect free.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await getStoredLocale?.();
        if (cancelled) return;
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
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getStoredLocale]);

  // Apply RTL for the active locale. forceRTL only fully mirrors after a reload, so flag it.
  useEffect(() => {
    const wantRTL = isRTL(locale);
    try {
      I18nManager.allowRTL(true);
      if (I18nManager.isRTL !== wantRTL) {
        I18nManager.forceRTL(wantRTL);
        setNeedsRestart(true);
      } else {
        setNeedsRestart(false);
      }
    } catch {
      /* I18nManager unavailable (e.g. web preview) — ignore */
    }
  }, [locale]);

  const setLocale = useCallback(
    (next: string) => {
      const normalized = coerceToSupported(next);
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

export type TFn = ((key: string, vals?: Record<string, string | number>) => string) & {
  raw: <T = Json>(key: string) => T;
};

export function useTranslations(ns?: string): TFn {
  const { locale } = useLocale();
  const base = ns ? ns + "." : "";
  const t = ((key: string, vals?: Record<string, string | number>) => {
    const v = lookup(locale, base + key);
    return typeof v === "string" ? formatMessage(v, locale, vals) : base + key;
  }) as TFn;
  t.raw = <T,>(key: string) => lookup(locale, base + key) as T;
  return t;
}
