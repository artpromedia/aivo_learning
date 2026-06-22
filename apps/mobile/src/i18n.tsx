/**
 * Lightweight i18n for React Native that reads the SAME messages/en.json catalog
 * as the web app. next-intl is web-only, so this is a tiny ICU-lite shim with the
 * same surface the components rely on: useTranslations(ns) -> t(key, vals) + t.raw(key).
 */
import en from "@messages/en.json";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

function lookup(path: string): Json | undefined {
  return path.split(".").reduce<Json | undefined>((o, k) => {
    if (o && typeof o === "object" && !Array.isArray(o)) return (o as Record<string, Json>)[k];
    return undefined;
  }, en as unknown as Json);
}

/** Replace {var} tokens; supports a minimal {n, plural, one {…} other {…}} form. */
function format(str: string, vals?: Record<string, string | number>): string {
  if (!vals) return str;
  let out = str.replace(/\{(\w+),\s*plural,\s*one\s*\{([^}]*)\}\s*other\s*\{([^}]*)\}\}/g, (_, k, one, other) => {
    const n = Number(vals[k]);
    return (n === 1 ? one : other).replaceAll("#", String(vals[k]));
  });
  out = out.replace(/\{(\w+)\}/g, (_, k) => (k in vals ? String(vals[k]) : `{${k}}`));
  return out;
}

export type TFn = ((key: string, vals?: Record<string, string | number>) => string) & {
  raw: <T = Json>(key: string) => T;
};

export function useTranslations(ns?: string): TFn {
  const base = ns ? ns + "." : "";
  const t = ((key: string, vals?: Record<string, string | number>) => {
    const v = lookup(base + key);
    return typeof v === "string" ? format(v, vals) : base + key;
  }) as TFn;
  t.raw = <T,>(key: string) => lookup(base + key) as T;
  return t;
}
