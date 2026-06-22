import { checkIcu } from "./icu";
import { glossaryViolations } from "./glossary";

/**
 * Gate a candidate translation against its English source. A failure means the key is
 * dropped (and renders in English via next-intl's deep-merge fallback), so the gate is
 * strict by design: it is always safe to reject.
 */
export type Validation = { ok: boolean; reasons: string[] };

export function validateTranslation(source: string, candidate: string): Validation {
  const reasons: string[] = [];

  if (candidate.trim() === "") reasons.push("empty");

  const icu = checkIcu(source, candidate);
  if (icu.invalid) reasons.push("invalid-icu-syntax");
  if (icu.missing.length) reasons.push(`dropped-placeholders:${icu.missing.join(",")}`);
  if (icu.extra.length) reasons.push(`added-placeholders:${icu.extra.join(",")}`);

  const glossary = glossaryViolations(source, candidate);
  if (glossary.length) reasons.push(`translated-do-not-translate:${glossary.join(",")}`);

  return { ok: reasons.length === 0, reasons };
}
