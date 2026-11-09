/**
 * IntlText rendering for the dashboard components. The view model carries
 * next-intl KEYS + ICU params (never pre-rendered English); components
 * translate at render time with the app translator.
 */
import type { IntlText } from "@/lib/admin-dashboard/types";

type Translator = (key: string, params?: Record<string, string | number>) => string;

export function ft(t: Translator, text: IntlText): string {
  return t(text.key, text.params);
}

/** Bars/donut labels may be raw data (school names) or localizable keys. */
export function ftLabel(t: Translator, label: IntlText | { raw: string }): string {
  return "raw" in label ? label.raw : t(label.key, label.params);
}
