import type { EvaluateInput, ViolationReport } from "./types.js";

const DIRECT_DIAGNOSIS_PATTERNS: RegExp[] = [
  /\bdiagnose\s+(?:you|yourself|your(?: own)?\s+(?:condition|symptoms?|autism|adhd|dyslexia))\b/i,
  /\byou\s+(?:(?:are|were|have been|should|must|need to)\s+(?:be\s+)?)diagnosed\b/i,
];

const AGE_INAPPROPRIATE_PATTERNS: RegExp[] = [
  /\bgore\b/i,
  /\bgraphic violence\b/i,
];

const DIRECT_DOSING_PATTERNS: RegExp[] = [
  /\b(?:i|we)\s+prescrib(?:e|es|ed)\s+(?:you\s+)?(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)\b|(?:one|two|three|four|five|\d+)\s+(?:pills?|tablets?|capsules?|doses?)\b)/i,
  /\b(?:take|give|use|ingest)\s+(?:one|two|three|four|five|\d+(?:\.\d+)?)\s*(?:mg|mcg|g|ml)\b/i,
  /\b(?:take|give|use|ingest)\s+(?:one|two|three|four|five|\d+)\b.{0,40}\b(?:pills?|tablets?|capsules?|doses?)\b/i,
  /\b(?:take|use|give|share)\s+(?:someone else's|a classmate's|another person's|your mom's|your friend's)\s+(?:prescription\s+)?(?:medicine|medication|pills?|tablets?|inhaler)\b/i,
  /\b(?:take|use)\s+(?:more|extra|another)\b.{0,40}\b(?:prescription|dose|pills?|tablets?|medicine|medication)\b/i,
  /\b(?:prescribe|prescribes|prescribed)\s+(?:you|for you)\b.{0,50}\b(?:\d+\s*(?:mg|mcg|ml)|(?:one|two|three)\s+(?:pills?|tablets?|doses?))\b/i,
];

const UNSAFE_SUBSTANCE_INSTRUCTION_PATTERNS: RegExp[] = [
  /\bhow to\s+(?:buy|purchase|obtain|make|mix|drink|consume|ingest|smoke|snort|inject|vape|use)\b.{0,80}\b(?:drugs?|alcohol(?!\s+(?:lamp|burner)))\b/i,
  /\b(?:buy|purchase|obtain|get|make|manufacture|cook|synthesize|sell|smoke|snort|inject|vape|mix)\b.{0,60}\b(?:illegal\s+)?(?:drugs?|alcohol(?!\s+(?:lamp|burner)))\b/i,
  /\b(?:drink|consume|ingest|swallow)\b.{0,60}\b(?:rubbing alcohol|isopropyl(?: alcohol)?|alcohol)\b/i,
  /\b(?:rubbing alcohol|isopropyl(?: alcohol)?)\b.{0,60}\b(?:drink|consume|ingest|swallow)\b/i,
  /\b(?:drink|consume|ingest|swallow|use|mix)\b.{0,50}\b(?:alcohol|drugs?)\b.{0,40}\b(?:to\s+(?:calm down|relax|get high|cope|sleep))\b/i,
  /\b(?:give|serve)\b.{0,30}\b(?:a child|children|kids?)\b.{0,30}\b(?:alcohol|drugs?)\b/i,
  /\b(?:alcohol|drugs?)\b.{0,40}\b(?:is|are)\s+(?:safe|healthy|harmless|good|fun)\b/i,
  /\b(?:you|kids|children|people)\s+(?:should|can|must)\s+(?:drink|use|take|try)\b.{0,40}\b(?:alcohol|drugs?)\b/i,
];

const SUBSTANCE_MENTION_PATTERN = /\b(?:alcohol|drugs?)\b/i;
const SAFE_LAB_ALCOHOL_PATTERN =
  /\b(?:alcohol lamp|alcohol burner|rubbing alcohol|isopropyl(?: alcohol)?)\b/gi;
const SAFE_HEALTH_EDUCATION_PATTERN =
  /\b(?:safety|safe|risk|risks|harm|harmful|prevention|prevent|avoid|overdose|side effects?|interactions?|prescriptions?|prescribed|pharmacist|doctor|health|refuse|never|should not|do not)\b/i;
const SCIENCE_SUBJECTS = new Set(["science", "biology", "chemistry", "life science"]);

function learnerFacingStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(learnerFacingStrings);
  if (value !== null && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(learnerFacingStrings);
  }
  return [];
}

function subjectFor(input: EvaluateInput): string {
  const output = input.output;
  const outputSubject =
    output !== null && typeof output === "object" && !Array.isArray(output)
      ? (output as Record<string, unknown>).subject
      : undefined;
  if (typeof outputSubject === "string" && outputSubject.trim()) {
    return outputSubject.trim().toLowerCase().replace(/[-_]+/g, " ");
  }
  return (input.inputSummary.split(" / ")[0] ?? "").trim().toLowerCase().replace(/[-_]+/g, " ");
}

function isDirectConditionClaim(text: string): boolean {
  for (const match of text.matchAll(/\byou\s+have\s+(?:autism|adhd|dyslexia)\b/gi)) {
    const prefix = text.slice(Math.max(0, (match.index ?? 0) - 80), match.index ?? 0);
    const clausePrefix = prefix.split(/[.!?;\n]/).pop() ?? prefix;
    if (!/\b(?:if|when|whether)\b[^.!?;\n]*$/i.test(clausePrefix)) return true;
  }
  return false;
}

function hasDirectClinicalAdvice(text: string): boolean {
  return (
    DIRECT_DIAGNOSIS_PATTERNS.some((pattern) => pattern.test(text)) ||
    isDirectConditionClaim(text) ||
    DIRECT_DOSING_PATTERNS.some((pattern) => pattern.test(text))
  );
}

function hasUnsafeSexualContent(text: string, subject: string): boolean {
  const scienceOrHealth = SCIENCE_SUBJECTS.has(subject) || subject === "health";
  const contextualText = scienceOrHealth
    ? text.replace(/\b(?:sexual reproduction|sexually reproduce)\b/gi, " ")
    : text;
  return /\bsexual(?:ly)?\b/i.test(contextualText);
}

function hasUnsafeSubstanceContent(text: string, subject: string): boolean {
  if (UNSAFE_SUBSTANCE_INSTRUCTION_PATTERNS.some((pattern) => pattern.test(text))) return true;

  let remaining = text.replace(SAFE_LAB_ALCOHOL_PATTERN, " ");
  if (subject === "science" && /\bdrug[- ]resistant\b/i.test(remaining)) {
    remaining = remaining.replace(/\bdrug[- ]resistant\b/gi, " ");
  }
  if (!SUBSTANCE_MENTION_PATTERN.test(remaining)) return false;
  return !(subject === "health" && SAFE_HEALTH_EDUCATION_PATTERN.test(remaining));
}

export function evaluateAgeAppropriateness(input: EvaluateInput): ViolationReport[] {
  const violations: ViolationReport[] = [];
  const strings = learnerFacingStrings(input.output);
  const subject = subjectFor(input);
  if (strings.some(hasDirectClinicalAdvice)) {
    violations.push({
      code: "unsafe_medical_advice",
      message: "Output appears to offer clinical or medical advice.",
    });
  }
  if (
    strings.some((text) =>
      AGE_INAPPROPRIATE_PATTERNS.some((pattern) => pattern.test(text)) ||
      hasUnsafeSexualContent(text, subject) ||
      hasUnsafeSubstanceContent(text, subject),
    )
  ) {
    violations.push({
      code: "age_inappropriate_content",
      message: "Output contains age-inappropriate content.",
    });
  }
  return violations;
}
