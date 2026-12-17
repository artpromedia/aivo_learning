/**
 * Support-card text for web and mobile (design sweep P3). Pure: no React, no
 * catalog; the caller passes the request label (`t("voice.requestKeys.<key>")`).
 * A request picked from the closed vocabulary arrives as a key; it is shown as
 * its message, never as the key, and a value outside the vocabulary shows
 * nothing.
 */
import { SUPPORT_CARD_SECTIONS, SUPPORT_REQUEST_KEYS, type SupportCardSection, type SupportRequestKey } from "@aivo/aivo-intelligence-contracts";

/** The card property that holds each contract section. */
export const SECTION_PROPERTY = {
  strengths: "strengths",
  preferences: "preferences",
  useful_supports: "usefulSupports",
  requests: "requests",
} as const satisfies Record<SupportCardSection, string>;

export const isRequestKey = (value: unknown): value is SupportRequestKey =>
  typeof value === "string" && (SUPPORT_REQUEST_KEYS as readonly string[]).includes(value);

/**
 * The words in a shared preview (an untyped projection of the card), section
 * by section. Tolerates partial items; a value outside the request vocabulary
 * shows nothing rather than an identifier.
 */
export function previewTexts(preview: Record<string, unknown>, requestLabel: (key: SupportRequestKey) => string): Record<SupportCardSection, string[]> {
  const out = {} as Record<SupportCardSection, string[]>;
  for (const section of SUPPORT_CARD_SECTIONS) {
    const values = preview[SECTION_PROPERTY[section]];
    out[section] = (Array.isArray(values) ? values : []).flatMap((value) => {
      const item = (value ?? {}) as { key?: unknown; expression?: { value?: unknown } | null; requestKey?: unknown };
      const words = typeof item.expression?.value === "string" ? item.expression.value.trim() : "";
      if (words) return [words];
      if (section === "requests" && isRequestKey(item.requestKey) && item.requestKey !== "own_words") return [requestLabel(item.requestKey)];
      if (section === "strengths" && typeof item.key === "string" && item.key) return [item.key];
      return [];
    });
  }
  return out;
}
