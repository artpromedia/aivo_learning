/**
 * Deliberate recovery for message defects — the last line between a broken
 * catalog reference and a dotted internal identifier on a parent's screen.
 *
 * Two things live here, both intentionally INDEPENDENT of the main catalogs:
 *
 *  1. `RECOVERY_COPY` — a tiny, hand-checked table of the only strings that
 *     may be rendered when the normal lookup fails. It is a plain literal, not
 *     a catalog read, so a resolver failure cannot recurse into the resolver.
 *     Every supported locale is present with a real translation; there is no
 *     fallback path out of it and nothing here interpolates.
 *
 *  2. `reportMessageDefect` — a bounded, PII-free ring of what failed, so a
 *     defect that reaches production is observable instead of invisible. The
 *     key and the reason are recorded; interpolation VALUES never are (they
 *     carry learner names).
 *
 * Policy (`shouldThrowOnMessageDefect`): in development and under test a defect
 * THROWS, so it is diagnosable and fails the suite at the call site that caused
 * it. In production it degrades to the recovery copy above. A defect is never
 * answered with an empty string — an unlabelled control is a worse outcome than
 * an honest "Unavailable", and a blank button cannot be reported by the person
 * looking at it.
 */
// Type-only: this module must stay free of runtime imports so the node suite
// can load it directly, and so a catalog failure can never recurse into it.
import type { SupportedLocale } from "@aivo/i18n-contract";

/** The complete set of strings a message-defect recovery may render. */
export type RecoveryKey =
  /** Stands in for an unresolvable inline label. */
  | "unavailable"
  /** Title of the screen-level recovery state. */
  | "defectTitle"
  /** Body of the screen-level recovery state. */
  | "defectBody"
  /** The action that retries/reloads the surface. */
  | "defectAction";

type RecoveryTable = Record<RecoveryKey, string>;

/**
 * Reviewed recovery copy, one complete table per supported locale. These are
 * deliberately plain and short: they must survive in a screen whose normal copy
 * is already known to be broken, at any text size, in either direction.
 */
export const RECOVERY_COPY: Record<SupportedLocale, RecoveryTable> = {
  en: {
    unavailable: "Unavailable",
    defectTitle: "This text didn’t load",
    defectBody: "Some wording on this screen is missing. Your data is safe.",
    defectAction: "Reload",
  },
  es: {
    unavailable: "No disponible",
    defectTitle: "Este texto no se cargó",
    defectBody: "Falta parte del texto de esta pantalla. Tus datos están a salvo.",
    defectAction: "Volver a cargar",
  },
  fr: {
    unavailable: "Indisponible",
    defectTitle: "Ce texte ne s’est pas chargé",
    defectBody: "Une partie du texte de cet écran est manquante. Vos données sont intactes.",
    defectAction: "Recharger",
  },
  de: {
    unavailable: "Nicht verfügbar",
    defectTitle: "Dieser Text wurde nicht geladen",
    defectBody: "Ein Teil des Textes auf diesem Bildschirm fehlt. Ihre Daten sind sicher.",
    defectAction: "Neu laden",
  },
  pt: {
    unavailable: "Indisponível",
    defectTitle: "Este texto não carregou",
    defectBody: "Falta parte do texto desta tela. Os seus dados estão seguros.",
    defectAction: "Recarregar",
  },
  zh: {
    unavailable: "不可用",
    defectTitle: "此文本未能加载",
    defectBody: "此屏幕上的部分文字缺失。您的数据是安全的。",
    defectAction: "重新加载",
  },
  ja: {
    unavailable: "利用できません",
    defectTitle: "このテキストを読み込めませんでした",
    defectBody: "この画面の一部の文言が表示されていません。データは安全です。",
    defectAction: "再読み込み",
  },
  ko: {
    unavailable: "사용할 수 없음",
    defectTitle: "이 텍스트를 불러오지 못했습니다",
    defectBody: "이 화면의 일부 문구가 없습니다. 데이터는 안전합니다.",
    defectAction: "다시 불러오기",
  },
  ar: {
    unavailable: "غير متاح",
    defectTitle: "تعذّر تحميل هذا النص",
    defectBody: "بعض النصوص في هذه الشاشة مفقودة. بياناتك آمنة.",
    defectAction: "إعادة التحميل",
  },
  hi: {
    unavailable: "उपलब्ध नहीं",
    defectTitle: "यह पाठ लोड नहीं हुआ",
    defectBody: "इस स्क्रीन का कुछ पाठ मौजूद नहीं है। आपका डेटा सुरक्षित है।",
    defectAction: "फिर से लोड करें",
  },
};

/** Recovery copy for a locale. Never throws, never returns an empty string. */
export function recoveryCopy(locale: string, key: RecoveryKey): string {
  // English is this TABLE's own source language, not a reference to the locale
  // registry — recovery must not depend on anything that can itself fail.
  const table = RECOVERY_COPY[locale as SupportedLocale] ?? RECOVERY_COPY.en;
  return table[key];
}

/* ------------------------------- observability ----------------------------- */

export type MessageDefectReason =
  /** No catalog (target or English) has a string at this path. */
  | "missing-key"
  /** The path resolves to an object/array — it is a namespace, not a message. */
  | "not-a-string"
  /** The message exists but could not be formatted (see MessageFormatError). */
  | "format-failed";

export interface MessageDefect {
  /** Fully-qualified catalog path, e.g. "parent.curriculum.title". */
  key: string;
  reason: MessageDefectReason;
  locale: string;
  /** The formatter's own reason, when `reason` is "format-failed". */
  detail?: string;
  at: string;
}

const RING_MAX = 50;
const ring: MessageDefect[] = [];
const listeners = new Set<(defect: MessageDefect) => void>();

/**
 * True when a message defect should throw rather than degrade. Development and
 * automated tests must fail loudly; shipped builds must recover.
 */
export function shouldThrowOnMessageDefect(): boolean {
  try {
    if (typeof __DEV__ !== "undefined" && __DEV__) return true;
    const env = typeof process !== "undefined" ? process.env?.NODE_ENV : undefined;
    return env === "test" || env === "development";
  } catch {
    return false;
  }
}

/**
 * Record a message defect. Bounded, PII-free (no interpolation values), and
 * never throwing — reporting a defect must not become a second defect.
 */
export function reportMessageDefect(defect: Omit<MessageDefect, "at">): MessageDefect {
  const recorded: MessageDefect = { ...defect, at: new Date().toISOString() };
  ring.push(recorded);
  if (ring.length > RING_MAX) ring.shift();
  for (const listener of listeners) {
    try {
      listener(recorded);
    } catch {
      /* a bad listener never breaks recording */
    }
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    // eslint-disable-next-line no-console
    console.warn(`[i18n] ${recorded.reason} "${recorded.key}" (${recorded.locale})`);
  }
  return recorded;
}

/** All recorded defects, oldest first — read by tests and crash breadcrumbs. */
export function recentMessageDefects(): readonly MessageDefect[] {
  return ring;
}

/** Subscribe to future defects (screens use this to enter a recovery state). */
export function onMessageDefect(listener: (defect: MessageDefect) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test/reset hook. */
export function _resetMessageDefects(): void {
  ring.length = 0;
  listeners.clear();
}
