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
