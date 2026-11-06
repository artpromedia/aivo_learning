export type LocaleNumberResult =
  | { ok: true; value: number }
  | { ok: false; reason: "empty" | "invalid" };

/** Maps Arabic-Indic, Persian, Devanagari, Bengali and full-width digits to ASCII. */
export function normalizeDigits(input: string): string {
  return Array.from(input, (char) => {
    const code = char.codePointAt(0)!;
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
    if (code >= 0xff10 && code <= 0xff19) return String(code - 0xff10);
    if (code === 0xff0e) return ".";
    if (code === 0xff0c) return ",";
    if (code === 0xff0d) return "-";
    return char;
  }).join("");
}

export function parseLocaleNumber(input: string, locale = "en"): LocaleNumberResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: "empty" };

  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  const decimal = parts.find((part) => part.type === "decimal")?.value ?? ".";
  const group = parts.find((part) => part.type === "group")?.value;
  let normalized = normalizeDigits(trimmed)
    .replace(/[−﹣]/g, "-")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\u066c/g, "")
    .replace(/\u066b/g, ".");

  if (group) normalized = normalized.split(group).join("");
  if (decimal !== ".") normalized = normalized.split(decimal).join(".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { ok: false, reason: "invalid" };
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: "invalid" };
}

export function formatLocaleNumber(
  value: number,
  locale = "en",
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}
