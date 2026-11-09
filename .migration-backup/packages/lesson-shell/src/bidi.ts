const STRONG_RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const DIGITS = "0-9\u0660-\u0669\u06f0-\u06f9\u0966-\u096f";
const DIGIT = new RegExp(`[${DIGITS}]`);
const OPERATOR = /[+\-\u2212\u00d7\u00f7=<>\u2264\u2265/%^\u221a]/;
const MATH_RUN = new RegExp(`[${DIGITS}(\u221a\u2212-][${DIGITS}.,()+\\-\u2212\u00d7\u00f7=<>\u2264\u2265/%^\u00b2\u00b3\u221a\u03c0 ]*`, "g");
const LRI = "\u2066";
const PDI = "\u2069";

/** True when the text contains a strong right-to-left character (Hebrew, Arabic and related scripts). */
export function hasStrongRtl(text: string): boolean {
  return STRONG_RTL.test(text);
}

/**
 * Wraps math expressions inside right-to-left text in Unicode LTR isolates
 * (LRI…PDI), so "3 + 4 = ?" keeps its order in an Arabic sentence. Text with
 * no right-to-left characters is returned unchanged.
 */
export function isolateMathRuns(text: string): string {
  if (!text || !hasStrongRtl(text)) return text;
  return text.replace(MATH_RUN, (run) => {
    const expression = run.replace(/[\s.,]+$/, "");
    if (!DIGIT.test(expression) || !OPERATOR.test(expression)) return run;
    return `${LRI}${expression}${PDI}${run.slice(expression.length)}`;
  });
}
