/**
 * Numbers in a draft (K-T2 check `numbers`): every number the English shows
 * outside protected spans must appear in the draft with the same value,
 * written the way the target locale writes numbers.
 *
 * The locale's separators come from `Intl.NumberFormat` with the locale's
 * `numberLocale` (@aivo/i18n-contract). Digits may be Western for every
 * locale; `ar` may also use Arabic-Indic digits and `hi` Devanagari digits.
 * fr's narrow no-break space, no-break space and plain space are the same
 * group separator. A token is parsed with the locale's separators, so an
 * English-style "3.5" in a de draft reads as 3 and 5, and the value 3.5 is
 * reported missing. Full-width digits are an input form, not a format any
 * of the locales prints, so they do not count.
 */
import { LOCALES, type SupportedLocale } from "@aivo/i18n-contract";

const DIGIT_SETS: Record<string, { zero: number; system: string }> = {
  arab: { zero: 0x0660, system: "arab" },
  arabext: { zero: 0x06f0, system: "arabext" },
  deva: { zero: 0x0966, system: "deva" },
};

/** Numbering systems a locale's drafts may use, besides Western digits. */
const EXTRA_NUMBERING: Partial<Record<SupportedLocale, string[]>> = {
  ar: ["arab"],
  hi: ["deva"],
};

interface Separators {
  decimal: string;
  group: string;
}

const separatorCache = new Map<string, Separators>();

function separators(tag: string): Separators {
  let found = separatorCache.get(tag);
  if (found) return found;
  const parts = new Intl.NumberFormat(tag, { useGrouping: true }).formatToParts(1234567.5);
  const decimal = parts.find((p) => p.type === "decimal")?.value ?? ".";
  const rawGroup = parts.find((p) => p.type === "group")?.value ?? ",";
  found = { decimal, group: /\s/u.test(rawGroup) ? " " : rawGroup };
  separatorCache.set(tag, found);
  return found;
}

function localeTag(locale: string): string {
  return LOCALES[locale as SupportedLocale]?.numberLocale ?? locale;
}

/** Map Arabic-Indic, extended Arabic-Indic and Devanagari digits to ASCII; record which system was seen. */
function asciiDigits(text: string): { text: string; systems: Set<string> } {
  const systems = new Set<string>();
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    let mapped = ch;
    for (const set of Object.values(DIGIT_SETS)) {
      if (cp >= set.zero && cp <= set.zero + 9) {
        mapped = String(cp - set.zero);
        systems.add(set.system);
      }
    }
    out += mapped;
  }
  return { text: out, systems };
}

export interface NumberToken {
  /** The token as written. */
  raw: string;
  value: number;
  /** Digits after the decimal separator. */
  decimals: number;
  /** UTF-16 offset of `raw` in the text. */
  start: number;
  /** True when the token used a locale group or decimal separator. */
  separated: boolean;
}

/** Western grouping (1,234,567) or Indian grouping (12,34,567). */
function validGrouping(groups: string[], indian: boolean): boolean {
  if (groups.length < 2) return true;
  if (groups[0].length < 1 || groups[0].length > 3) return false;
  const rest = groups.slice(1);
  if (rest.every((g) => g.length === 3)) return true;
  if (!indian) return false;
  // Indian: the last group has 3 digits, the ones before it 2.
  return rest[rest.length - 1].length === 3 && rest.slice(0, -1).every((g) => g.length === 2) && groups[0].length <= 2;
}

/**
 * The numbers in `text` read with `locale`'s separators. Arabic-Indic and
 * Devanagari digits are read too (with `٫` and `٬` as Arabic separators);
 * whether they are allowed is the caller's decision.
 */
export function numberTokens(text: string, locale: string): Array<NumberToken & { systems: Set<string> }> {
  const sep = separators(localeTag(locale));
  // Normalise the space variants used as group separators, then digit
  // systems and the Arabic separators. Every replacement is one UTF-16 unit
  // for one, so offsets into `normalized` stay valid.
  const normalized = text.replace(/[  ]/gu, " ");
  const scan = asciiDigits(normalized).text.replace(/٫/gu, sep.decimal).replace(/٬/gu, sep.group);
  const g = sep.group === " " ? " " : sep.group.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const d = sep.decimal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![0-9])[0-9]+(?:${g}[0-9]+)*(?:${d}[0-9]+)?(?![0-9])`, "gu");
  const indian = locale === "hi";
  const out: Array<NumberToken & { systems: Set<string> }> = [];
  for (const match of scan.matchAll(pattern)) {
    const start = match.index ?? 0;
    const rawOriginal = normalized.slice(start, start + match[0].length);
    const systems = asciiDigits(rawOriginal).systems;
    const [intPart, fracPart] = match[0].includes(sep.decimal) ? splitOnce(match[0], sep.decimal) : [match[0], null];
    const groups = intPart.includes(sep.group) ? intPart.split(sep.group) : [intPart];
    if (!validGrouping(groups, indian)) {
      // Not a number in this locale's format: read each digit run on its own.
      let offset = start;
      for (const piece of match[0].split(new RegExp(`${g}|${d}`, "u"))) {
        const at = scan.indexOf(piece, offset);
        out.push({ raw: normalized.slice(at, at + piece.length), value: Number(piece), decimals: 0, start: at, separated: false, systems });
        offset = at + piece.length;
      }
      continue;
    }
    const value = Number(`${groups.join("")}${fracPart !== null ? `.${fracPart}` : ""}`);
    out.push({
      raw: rawOriginal,
      value,
      decimals: fracPart?.length ?? 0,
      start,
      separated: groups.length > 1 || fracPart !== null,
      systems,
    });
  }
  return out;
}

function splitOnce(text: string, separator: string): [string, string] {
  const at = text.indexOf(separator);
  return [text.slice(0, at), text.slice(at + separator.length)];
}

/** The numbers of an English string (read with en separators). */
export function englishNumbers(text: string): NumberToken[] {
  return numberTokens(text, "en").map(({ systems: _systems, ...token }) => token);
}

const formatterCache = new Map<string, Intl.NumberFormat>();

/** `value` written the locale's way (`useGrouping` "auto" unless given). */
export function formatNumber(
  value: number,
  decimals: number,
  locale: string,
  options: { numbering?: string; grouping?: "auto" | "always" | false } = {},
): string {
  const numbering = options.numbering ?? "latn";
  const grouping = options.grouping ?? "auto";
  const key = `${locale}|${numbering}|${String(grouping)}|${decimals}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(`${localeTag(locale)}-u-nu-${numbering}`, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: grouping as unknown as boolean,
    });
    formatterCache.set(key, formatter);
  }
  return formatter.format(value).replace(/[  ]/gu, " ");
}

/** Numbering systems allowed in `locale`'s drafts. */
export function allowedNumbering(locale: string): string[] {
  return ["latn", ...(EXTRA_NUMBERING[locale as SupportedLocale] ?? [])];
}

export interface NumberCheck {
  passed: boolean;
  missing: NumberToken[];
  /** Draft tokens in a numbering system the locale does not use. */
  foreignDigits: string[];
}

/**
 * Compare the English numbers with the draft's. Both texts must already
 * have their protected spans masked.
 */
export function compareNumbers(maskedEnglish: string, maskedDraft: string, locale: string): NumberCheck {
  const wanted = englishNumbers(maskedEnglish);
  const allowed = new Set(allowedNumbering(locale));
  const found = numberTokens(maskedDraft, locale);
  const foreignDigits = found.filter((t) => [...t.systems].some((s) => !allowed.has(s))).map((t) => t.raw);
  const pool = found.filter((t) => [...t.systems].every((s) => allowed.has(s))).map((t) => t.value);
  const missing: NumberToken[] = [];
  for (const number of wanted) {
    const at = pool.findIndex((v) => Math.abs(v - number.value) < 1e-9);
    if (at >= 0) pool.splice(at, 1);
    else missing.push(number);
  }
  return { passed: missing.length === 0 && foreignDigits.length === 0, missing, foreignDigits };
}
