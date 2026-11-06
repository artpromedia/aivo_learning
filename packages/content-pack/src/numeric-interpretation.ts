import {
  foldDigitScripts,
  foldNumeralInput,
  isNonEnglishNumeralContext,
  numeralConventionFor,
  parseLocaleNumeral,
  type NumeralDigitScript,
  type NumeralLocaleContext,
} from "@aivo/i18n-contract/numerals";

export type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";

/** N1: whole-response, item-owned numeric grammar. Never infer grammar from UI locale. */
export const NUMERIC_INTERPRETATION_VERSION =
  "numeric-interpretation/v1" as const;

export interface NumericGrammar {
  version: "numeric/v1";
  decimal: "." | "," | "٫";
  grouping?: "," | "." | "٬" | "space";
  fraction?: boolean;
  exponent?: boolean;
  /** Only reviewed, explicitly enumerated conversions; no inferred units. */
  units?: Array<{ label: string; multiplier: number }>;
  canonicalUnit?: string;
  percent?: boolean;
}

export interface NumericInterpretation {
  version: typeof NUMERIC_INTERPRETATION_VERSION;
  raw: number | string | null;
  grammar: NumericGrammar;
  status: "valid" | "invalid" | "ambiguous" | "unsupported";
  reason: string;
  value: number | null;
  unit: string | null;
  /**
   * K-T3: the answer locale the response was read in. Present only when a
   * non-English language input was given; English interpretations are
   * unchanged and carry no `locale`.
   */
  locale?: string;
}

const DEFAULT_GRAMMAR: NumericGrammar = { version: "numeric/v1", decimal: "." };
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Approved digits in every item: ASCII, Arabic-Indic, Eastern Arabic-Indic and full-width. */
const APPROVED_DIGITS: readonly NumeralDigitScript[] = ["arab", "arabext", "fullwide"];

/**
 * Fold approved digits and sign/space variants. With a non-English language
 * input (K-T3) every digit script the platform reads (Devanagari, Bengali …),
 * full-width IME forms and RTL bidi marks are folded first, through the
 * shared normaliser; without one this is the original fold, character for
 * character.
 */
function normalize(raw: string, locale?: NumeralLocaleContext): string {
  const text = locale ? foldNumeralInput(raw) : raw;
  return foldDigitScripts(text, APPROVED_DIGITS)
    .replace(/−/g, "-")
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
}

/**
 * Interpret a whole typed response against the item's numeric grammar.
 *
 * `locale` (K-T3) names the expected answer's locale and the learner's
 * response language. With English or no locale the item grammar alone decides,
 * exactly as before. With a non-English answer locale and NO authored grammar,
 * separators are read in the answer locale through the shared normaliser
 * (`@aivo/i18n-contract/numerals`); an authored grammar always wins.
 */
export function interpretNumeric(
  raw: number | string | undefined,
  construct: "count" | "range",
  supplied?: NumericGrammar,
  locale?: NumeralLocaleContext,
): NumericInterpretation {
  const grammar = supplied ?? DEFAULT_GRAMMAR;
  const localized = isNonEnglishNumeralContext(locale) ? locale : undefined;
  const answerLocale = localized ? numeralConventionFor(localized.answerLocale).locale : undefined;
  const result = (
    status: NumericInterpretation["status"],
    reason: string,
    value: number | null = null,
    unit: string | null = null,
  ): NumericInterpretation => ({
    version: NUMERIC_INTERPRETATION_VERSION,
    raw: raw ?? null,
    grammar,
    status,
    reason,
    value,
    unit,
    ...(answerLocale ? { locale: answerLocale } : {}),
  });
  if (
    grammar.version !== "numeric/v1" ||
    ![".", ",", "٫"].includes(grammar.decimal) ||
    grammar.decimal === grammar.grouping
  ) {
    return result("unsupported", "grammar_unavailable");
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return result("invalid", "non_finite");
    if (
      (Number.isInteger(raw) && !Number.isSafeInteger(raw)) ||
      (construct === "count" && !Number.isSafeInteger(raw))
    )
      return result("unsupported", "precision_or_integer_required");
    // Units/percent require the original string so the representation is known.
    if (grammar.units?.length || grammar.percent)
      return result("unsupported", "representation_required");
    return result(
      "valid",
      "parsed",
      Object.is(raw, -0) ? 0 : raw,
      grammar.canonicalUnit ?? null,
    );
  }
  if (typeof raw !== "string" || !raw.trim()) return result("invalid", "empty");
  if (raw.length > 128) return result("unsupported", "representation_too_long");
  let text = normalize(raw, localized);
  let multiplier = 1;
  if (grammar.units?.length) {
    const matched = [...grammar.units]
      .sort((a, b) => b.label.length - a.label.length)
      .find((u) => u.label.length > 0 && text.endsWith(u.label));
    if (
      !matched ||
      !Number.isFinite(matched.multiplier) ||
      matched.multiplier <= 0
    )
      return result("unsupported", "unit_not_approved");
    text = text.slice(0, -matched.label.length).trim();
    multiplier = matched.multiplier;
  }
  if (text.endsWith("%") || text.endsWith("٪")) {
    if (!grammar.percent || construct === "count")
      return result("unsupported", "percent_not_approved");
    text = text.slice(0, -1).trim();
    multiplier /= 100;
  }
  if (text.includes("/")) {
    if (!grammar.fraction || construct === "count")
      return result("unsupported", "fraction_not_approved");
    const m = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(text);
    if (
      !m ||
      !Number.isSafeInteger(Number(m[1])) ||
      !Number.isSafeInteger(Number(m[2])) ||
      Number(m[2]) === 0
    )
      return result("invalid", "invalid_fraction");
    const value = (Number(m[1]) / Number(m[2])) * multiplier;
    return Number.isFinite(value) && !(value === 0 && Number(m[1]) !== 0)
      ? result(
          "valid",
          "parsed",
          value === 0 ? 0 : value,
          grammar.canonicalUnit ?? null,
        )
      : result("unsupported", "precision_overflow");
  }
  if (/[eE]/.test(text) && (!grammar.exponent || construct === "count"))
    return result("unsupported", "exponent_not_approved");
  // K-T3: no authored grammar and a non-English answer locale — the answer
  // locale's separators are read by the shared normaliser, and the canonical
  // ASCII number then meets the same construct/precision rules below.
  if (!supplied && localized && answerLocale !== "en") {
    const read = parseLocaleNumeral(text, localized);
    if (read.status === "ambiguous") return result("ambiguous", read.reason);
    if (read.status !== "valid") return result("invalid", "malformed_number");
    text = read.canonical;
  }
  const grouping = grammar.grouping === "space" ? " " : grammar.grouping;
  // Unknown separators cannot be guessed as decimal points or stripped away.
  if (
    [",", ".", "٫", "٬"].some(
      (s) => text.includes(s) && s !== grammar.decimal && s !== grouping,
    )
  )
    return result("ambiguous", "separator_not_declared");
  const d = escape(grammar.decimal);
  const integer = grouping
    ? `(?:\\d+|\\d{1,3}(?:${escape(grouping)}\\d{3})+)`
    : "\\d+";
  const decimal = construct === "range" ? `(?:${d}\\d+)?` : "";
  const exponent =
    grammar.exponent && construct === "range" ? "(?:[eE][+-]?\\d{1,3})?" : "";
  if (!new RegExp(`^[+-]?${integer}${decimal}${exponent}$`).test(text))
    return result("invalid", "malformed_number");
  let canonical = grouping ? text.split(grouping).join("") : text;
  canonical = canonical.replace(grammar.decimal, ".");
  const mantissa = canonical.split(/[eE]/)[0];
  if (
    mantissa.includes(".") &&
    mantissa
      .replace(/^[+-]?0*/, "")
      .replace(".", "")
      .replace(/0+$/, "").length > 15
  )
    return result("unsupported", "precision_exceeds_contract");
  const parsed = Number(canonical);
  const value = parsed * multiplier;
  if (
    !Number.isFinite(value) ||
    (value === 0 && /[1-9]/.test(canonical.split(/[eE]/)[0]))
  )
    return result("unsupported", "precision_overflow_or_underflow");
  if (Number.isInteger(value) && !Number.isSafeInteger(value))
    return result("unsupported", "precision_overflow");
  if (construct === "count" && !Number.isSafeInteger(value))
    return result("invalid", "integer_required");
  return result(
    "valid",
    "parsed",
    value === 0 ? 0 : value,
    grammar.canonicalUnit ?? null,
  );
}
