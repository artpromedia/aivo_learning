/**
 * The automated draft checks (K-T2 step 3). A draft is saved as
 * `machine_draft` only when every check passes; otherwise it goes to the
 * failure report. The review console (FE-T3) can run the same checks on a
 * person's edit.
 *
 * Design: docs/i18n/kt2-translation-pipeline-design.md, section 4.
 */
import type { ContentUnit, ProtectedKind, UnitField } from "../../types.js";
import { missingProtectedSpans } from "../protect.js";
import { glossaryProblems, type GlossaryRendering } from "./glossary.js";
import { languageProblem } from "./language.js";
import { displayWidth, lengthBudget } from "./length.js";
import { placeholderProblems } from "./markup.js";
import { compareNumbers } from "./numbers.js";
import { judgeReadingLevel } from "./reading-level.js";
import { judgeBackTranslation } from "./similarity.js";
import { maskTexts } from "./text.js";

export const CHECK_IDS = [
  "placeholders",
  "math_code",
  "target_language_text",
  "numbers",
  "glossary",
  "length",
  "reading_level",
  "language",
  "back_translation",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** Failures that are not a check: the provider gave no text, or could not be reached. */
export const DRAFT_FAILURES = ["no_output", "provider_unavailable", "route_not_allowed", "invalid_record"] as const;
export type DraftFailure = (typeof DRAFT_FAILURES)[number];

export interface CheckResult {
  id: CheckId;
  passed: boolean;
  detail: string;
}

export interface CheckContext {
  unit: Pick<ContentUnit, "gradeBand">;
  field: Pick<UnitField, "path" | "source" | "protected" | "context">;
  locale: string;
  /** Approved domain-term renderings for the locale (`approvedGlossaryRenderings`). */
  renderings?: readonly GlossaryRendering[];
}

function spansOf(field: CheckContext["field"], kinds: readonly ProtectedKind[]) {
  return field.protected.filter((s) => kinds.includes(s.kind));
}

function spanCheck(id: CheckId, field: CheckContext["field"], draft: string, kinds: readonly ProtectedKind[], what: string): CheckResult {
  const spans = spansOf(field, kinds);
  const missing = missingProtectedSpans(draft, spans);
  if (missing.length === 0) return { id, passed: true, detail: spans.length === 0 ? `no ${what} spans` : `${spans.length} ${what} span(s) kept` };
  return { id, passed: false, detail: missing.map((s) => `the ${s.kind} span "${s.text}" must appear verbatim`).join("; ") };
}

/** Every check except `back_translation`, in CHECK_IDS order. */
export function runDraftChecks(ctx: CheckContext, draft: string): CheckResult[] {
  const { field, locale } = ctx;
  const protectedTexts = field.protected.map((s) => s.text);
  const results: CheckResult[] = [];

  const markup = [
    ...placeholderProblems(field.source, draft),
    ...missingProtectedSpans(draft, spansOf(field, ["placeholder"])).map((s) => `placeholder "${s.text}" must appear verbatim`),
  ];
  results.push({ id: "placeholders", passed: markup.length === 0, detail: markup.length === 0 ? "placeholders, ICU and markup intact" : markup.join("; ") });

  results.push(spanCheck("math_code", field, draft, ["math", "variable", "code"], "math, variable or code"));
  results.push(spanCheck("target_language_text", field, draft, ["target_language"], "target-language"));

  const numbers = compareNumbers(maskTexts(field.source, protectedTexts), maskTexts(draft, protectedTexts), locale);
  results.push({
    id: "numbers",
    passed: numbers.passed,
    detail: numbers.passed
      ? "numbers preserved"
      : [
          ...numbers.missing.map((n) => `${n.raw} is missing or not written the ${locale} way`),
          ...numbers.foreignDigits.map((raw) => `${raw} uses digits ${locale} does not write`),
        ].join("; "),
  });

  const glossary = glossaryProblems(field.source, draft, spansOf(field, ["glossary"]).map((s) => s.text), ctx.renderings ?? []);
  results.push({ id: "glossary", passed: glossary.length === 0, detail: glossary.length === 0 ? "glossary terms used" : glossary.join("; ") });

  const budget = lengthBudget(field);
  const width = displayWidth(draft);
  results.push({
    id: "length",
    passed: width <= budget.max,
    detail: `${width} of ${budget.max} columns (${budget.kind}; English ${displayWidth(field.source)})`,
  });

  const reading = judgeReadingLevel(field.source, draft, locale, ctx.unit.gradeBand);
  results.push({ id: "reading_level", passed: reading.passed, detail: reading.detail });

  const language = languageProblem(field.source, draft, locale, protectedTexts);
  results.push({ id: "language", passed: language === null, detail: language ?? `written in ${locale}` });

  return results;
}

/** The `back_translation` check. */
export function backTranslationCheck(field: Pick<UnitField, "source">, backTranslation: string): CheckResult {
  const verdict = judgeBackTranslation(field.source, backTranslation);
  return { id: "back_translation", passed: verdict.passed, detail: verdict.detail };
}
