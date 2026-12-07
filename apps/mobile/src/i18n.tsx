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
import { I18nManager, View } from "react-native";
import { setSpeechLocale } from "./speak";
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
import {
  lookupMessage,
  mergeCatalogOverlay,
  resolveMessage as resolve,
  type Json,
} from "./i18n-resolve";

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
import mobileEn from "./messages/en.json";
import mobileEs from "./messages/es.json";
import mobileFr from "./messages/fr.json";
import mobileDe from "./messages/de.json";
import mobilePt from "./messages/pt.json";
import mobileZh from "./messages/zh.json";
import mobileJa from "./messages/ja.json";
import mobileKo from "./messages/ko.json";
import mobileAr from "./messages/ar.json";
import mobileHi from "./messages/hi.json";
import accountEntry from "./messages/account-entry/catalog.json";

function mobileCatalog(locale: SupportedLocale, shared: unknown, overlay: { mobile: Record<string, unknown> }) {
  return mergeCatalogOverlay(shared, {
    ...overlay,
    mobile: { ...overlay.mobile, accountEntry: accountEntry[locale] },
  });
}

/** Every supported catalog, keyed by locale id. English is the source/fallback. */
const CATALOGS: Record<SupportedLocale, unknown> = {
  en: mobileCatalog("en", en, mobileEn), es: mobileCatalog("es", es, mobileEs), fr: mobileCatalog("fr", fr, mobileFr),
  de: mobileCatalog("de", de, mobileDe), pt: mobileCatalog("pt", pt, mobilePt), zh: mobileCatalog("zh", zh, mobileZh),
  ja: mobileCatalog("ja", ja, mobileJa), ko: mobileCatalog("ko", ko, mobileKo), ar: mobileCatalog("ar", ar, mobileAr), hi: mobileCatalog("hi", hi, mobileHi),
};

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
  localeReady: boolean;
  locale: SupportedLocale;
  setLocale: (locale: string) => void;
  dir: "ltr" | "rtl";
  /** Rendered root direction, held until the next hydrated launch. */
  layoutDirection: "ltr" | "rtl";
  /** True when the requested direction differs from the rendered root; a native restart is needed. */
  needsRestart: boolean;
  awaitPersistedLocale: () => Promise<void>;
  supportedLocales: readonly SupportedLocale[];
  nativeName: (locale: SupportedLocale) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  localeReady: true,
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  dir: "ltr",
  layoutDirection: I18nManager?.isRTL ? "rtl" : "ltr",
  needsRestart: false,
  awaitPersistedLocale: async () => {},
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
  const localeWrites = useRef<Promise<void>>(Promise.resolve());
  const [layoutDirection, setLayoutDirection] = useState<"ltr" | "rtl">(
    I18nManager?.isRTL ? "rtl" : "ltr",
  );
  const layoutInitialized = useRef(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  useEffect(() => {
    setSpeechLocale?.(locale);
  }, [locale]);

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
    const targetDirection = wantRTL ? "rtl" : "ltr";
    // Expo reloads JS without recreating the native root. Pin its inherited Yoga direction
    // once hydration settles; later choices keep the current layout until restart.
    if (!layoutInitialized.current) {
      layoutInitialized.current = true;
      setLayoutDirection(targetDirection);
      setNeedsRestart(false);
    } else {
      setNeedsRestart(layoutDirection !== targetDirection);
    }
    try {
      I18nManager.allowRTL(wantRTL);
      I18nManager.forceRTL(wantRTL);
    } catch {
      /* I18nManager unavailable (e.g. web preview) — ignore */
    }
  }, [locale, localeReady, layoutDirection]);

  const setLocale = useCallback(
    (next: string) => {
      const normalized = coerceToSupported(next);
      localeRevision.current += 1;
      setLocaleReady(true);
      setLocaleState(normalized);
      localeWrites.current = localeWrites.current
        .catch(() => {})
        .then(() => setStoredLocale?.(normalized));
    },
    [setStoredLocale],
  );
  const awaitPersistedLocale = useCallback(() => localeWrites.current, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      localeReady,
      dir: isRTL(locale) ? "rtl" : "ltr",
      layoutDirection,
      needsRestart,
      awaitPersistedLocale,
      supportedLocales: SUPPORTED_LOCALES,
      nativeName: (l) => LOCALE_NATIVE_NAMES[l],
    }),
    [locale, localeReady, setLocale, needsRestart, layoutDirection, awaitPersistedLocale],
  );

  return (
    <LocaleContext.Provider value={value}>
      <View testID="locale-layout-root" style={{ flex: 1, direction: layoutDirection }}>
        {children}
      </View>
    </LocaleContext.Provider>
  );
}

/* --------------------------------- translations ------------------------------ */

export type TFn = ((key: string, vals?: Vals) => string) & {
  raw: <T = Json>(key: string) => T;
};

export function useTranslations(ns?: string): TFn {
  const { locale } = useLocale();
  // A stable identity per (locale, namespace): consumers hold `t` in hook
  // dependency lists (the adult-journey port memo, effects in useAdultJourney),
  // and a translator that changed on every render would re-run them each time.
  return useMemo(() => {
    const base = ns ? ns + "." : "";
    const t = ((key: string, vals?: Vals) => resolve(CATALOGS, locale, base + key, vals)) as TFn;
    t.raw = <T,>(key: string) => lookup(locale, base + key) as T;
    return t;
  }, [locale, ns]);
}
