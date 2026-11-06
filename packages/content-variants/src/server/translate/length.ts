/**
 * Length budgets (K-T2 check `length`).
 *
 * No renderer defines a character limit for a translatable field (checked:
 * lesson-shell `stepSchema`, content-pack `sceneSpecSchema` and the item
 * bank schema cap arrays, identifiers and science notation, never support
 * copy). The English already fits its renderer, so K-T2 budgets a draft
 * relative to its English, in display columns. These budgets are K-T2's,
 * provisional until FE-T1 measures the renderers (design note, open
 * decision 5).
 */
import type { UnitField } from "../../types.js";
import { letterWords } from "./text.js";

export const LENGTH_BUDGETS = {
  /** Labels, choices, titles, chips, or English of 3 words or fewer. */
  short: { factor: 1.6, slack: 12 },
  /** Prompts, hints, feedback, descriptions. */
  prose: { factor: 2.0, slack: 24 },
} as const;

/** Field keys rendered as labels, chips or buttons. */
const SHORT_KEYS = new Set([
  "title", "label", "sublabel", "t", "micLabel", "labels", "options", "categories", "outcomeLabel",
  "dominantLabel", "recessiveLabel", "fromLabel", "toLabel", "xLabel", "yLabel", "unit", "category",
]);

function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/**
 * Display columns: East Asian wide and fullwidth characters and emoji are 2,
 * combining marks, zero-width characters and variation selectors 0,
 * everything else 1.
 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (/[\p{M}​-‍︀-️]/u.test(ch)) continue;
    if (/\p{Extended_Pictographic}/u.test(ch) || isWide(cp)) width += 2;
    else width += 1;
  }
  return width;
}

export function lengthBudget(field: Pick<UnitField, "source" | "context">): { kind: keyof typeof LENGTH_BUDGETS; max: number } {
  const kind = SHORT_KEYS.has(field.context.key) || letterWords(field.source).length <= 3 ? "short" : "prose";
  const { factor, slack } = LENGTH_BUDGETS[kind];
  const english = displayWidth(field.source);
  return { kind, max: Math.max(Math.ceil(english * factor), english + slack) };
}
