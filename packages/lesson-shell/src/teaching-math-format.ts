function displayNumber(value: number): string {
  return Number.isFinite(value) ? Number(value.toFixed(3)).toString() : String(value);
}

function superscript(value: number): string {
  return String(value).replace(/\d/g, (digit) =>
    ({ "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" })[digit] ?? digit);
}

export interface MathCopyTerm {
  coefficient: number;
  variable?: string;
  exponent?: number;
}

interface RationalValue {
  numerator: bigint;
  denominator: bigint;
}

function reduceRational(numerator: bigint, denominator: bigint): RationalValue {
  const sign = denominator < 0n ? -1n : 1n;
  let n = numerator * sign;
  let d = denominator * sign;
  let a = n < 0n ? -n : n;
  let b = d;
  while (b !== 0n) [a, b] = [b, a % b];
  const divisor = a || 1n;
  n /= divisor;
  d /= divisor;
  return { numerator: n, denominator: d };
}

function rationalValue(value: number): RationalValue {
  const [mantissa, exponentText] = value.toString().toLowerCase().split("e");
  const exponent = Number(exponentText ?? 0);
  const [integerPart, decimalPart = ""] = mantissa!.split(".");
  const numerator = BigInt(`${integerPart}${decimalPart}`);
  const decimalPlaces = decimalPart.length;
  const power = exponent - decimalPlaces;
  return reduceRational(
    power > 0 ? numerator * 10n ** BigInt(power) : numerator,
    power < 0 ? 10n ** BigInt(-power) : 1n,
  );
}

function ratioValue(numerator: number, denominator: number): RationalValue | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const left = rationalValue(numerator);
  const right = rationalValue(denominator);
  return reduceRational(left.numerator * right.denominator, left.denominator * right.numerator);
}

export function fraction(numerator: number, denominator: number): string {
  const ratio = ratioValue(numerator, denominator);
  if (!ratio) return displayNumber(numerator / denominator);
  const sign = ratio.numerator < 0n ? "−" : "";
  const absoluteNumerator = ratio.numerator < 0n ? -ratio.numerator : ratio.numerator;
  return ratio.denominator === 1n
    ? `${sign}${absoluteNumerator}`
    : `${sign}${absoluteNumerator}/${ratio.denominator}`;
}

export function formatExactRatio(numerator: number, denominator: number): string {
  const ratio = ratioValue(numerator, denominator);
  if (!ratio) return displayNumber(numerator / denominator);

  let remaining = ratio.denominator;
  let twos = 0n;
  let fives = 0n;
  while (remaining % 2n === 0n) {
    remaining /= 2n;
    twos += 1n;
  }
  while (remaining % 5n === 0n) {
    remaining /= 5n;
    fives += 1n;
  }
  if (remaining !== 1n) return fraction(numerator, denominator);

  const places = twos > fives ? twos : fives;
  const scale = 10n ** places;
  const scaled = ratio.numerator * (scale / ratio.denominator);
  const sign = scaled < 0n ? "−" : "";
  const absolute = scaled < 0n ? -scaled : scaled;
  const whole = absolute / scale;
  const decimal = places > 0n
    ? (absolute % scale).toString().padStart(Number(places), "0").replace(/0+$/, "")
    : "";
  return `${sign}${whole}${decimal ? `.${decimal}` : ""}`;
}

export function formatRatioCoefficientTerm(numerator: number, denominator: number, variable = ""): string {
  return formatMathTextExpression([{ coefficient: formatExactRatio(numerator, denominator), variable }]);
}

export function formatCoefficientTerm(coefficient: number, variable = "", exponent = 1): string {
  if (coefficient === 0) return "0";
  const magnitude = Math.abs(coefficient);
  const variableText = variable ? `${variable}${exponent > 1 ? superscript(exponent) : ""}` : "";
  const coefficientText = variableText && magnitude === 1 ? "" : displayNumber(magnitude);
  return `${coefficient < 0 ? "−" : ""}${coefficientText}${variableText}`;
}

export function formatSignedTerm(value: number): string {
  if (value < 0) return `− ${displayNumber(Math.abs(value))}`;
  if (value > 0) return `+ ${displayNumber(value)}`;
  return "";
}

export function formatMathExpression(terms: readonly MathCopyTerm[]): string {
  const nonzero = terms.filter((term) => term.coefficient !== 0);
  if (!nonzero.length) return "0";
  return nonzero.map((term, index) => {
    const magnitude = formatCoefficientTerm(Math.abs(term.coefficient), term.variable ?? "", term.exponent ?? 1);
    if (index === 0) return term.coefficient < 0 ? `−${magnitude}` : magnitude;
    return term.coefficient < 0 ? ` − ${magnitude}` : ` + ${magnitude}`;
  }).join("");
}

export function formatMathTextExpression(terms: readonly { coefficient: string; variable?: string; exponent?: number }[]): string {
  const nonzero = terms.filter((term) => term.coefficient !== "0" && term.coefficient !== "");
  if (!nonzero.length) return "0";
  return nonzero.map((term, index) => {
    const negative = /^[−-]/.test(term.coefficient);
    const magnitude = term.coefficient.replace(/^[−-]/, "");
    const variable = term.variable ?? "";
    const variableText = variable ? `${variable}${(term.exponent ?? 1) > 1 ? superscript(term.exponent!) : ""}` : "";
    const coefficient = variableText && magnitude === "1" ? "" : magnitude;
    const rendered = `${coefficient}${variableText}`;
    if (index === 0) return negative ? `−${rendered}` : rendered;
    return negative ? ` − ${rendered}` : ` + ${rendered}`;
  }).join("");
}
