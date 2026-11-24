/**
 * abc-design §A — server-held scorer registry for banked domain items.
 *
 * Keyed by domain-task schema. Each scorer receives the learner's
 * `domainResponse.value` and the item's server-only `answer_key` and returns
 * one of the closed result vocabulary:
 *
 *   correct | incorrect | malformed | invalid | inconclusive | access_barrier
 *
 * Only correct/incorrect feed mastery (through the existing evidence path —
 * the answer route converts them into a scored outcome); every other result
 * advances the attempt like an unscored step with zero mastery/stars.
 *
 * C6: for CAD-NOTE / CAD-BEAT / SAGE-COMP / ECHO-COMM / HAR-ID the bank reads
 * the submitted value against the item first (banked-domain-response.ts)
 * and hands these scorers only a readable answer, in the shape they read
 * here; what was not an answer is recorded with its own reason there and
 * never reaches a scorer. The scorers themselves are unchanged.
 *
 * SCORER_VERSION is stamped on every persisted response row so a scorer
 * change is auditable against historical results. (The C6 reading is
 * versioned separately, on the row's evidence: BANKED_RESPONSE_INTERPRETATION_VERSION.)
 */
import {
  WHOLE_LEARNER_PAYLOAD_SCHEMAS,
  WHOLE_LEARNER_SCHEMAS,
  WHOLE_LEARNER_UNSCORED,
  WHOLE_LEARNER_VALUE_SCHEMAS,
  evaluateWholeLearnerAnswer,
  type WholeLearnerSchema,
} from "@aivo/lesson-shell";
import { scoreRhythmTiming } from "./entry-check/policy.js";
import { isNonEnglishNumeralContext, localeNumeralsEqual, type NumeralLocaleContext } from "@aivo/i18n-contract/numerals";
import {
  codeRunSourceDigest,
  isCodeRunLanguage,
  judgeCodeRunReceipt,
  normalizeDeclaredCases,
  parseCodeRunReceipt,
} from "@aivo/security";

/**
 * v3 (B10): adds PIXEL-CODE@v1 — scored from a verified assessed-code
 * receipt, never from execution output alone. v2 added the P8 whole-learner
 * families and the `not_yet` result.
 */
export const SCORER_VERSION = "domain-scorer@v3";

export const PIXEL_CODE_SCHEMA = "PIXEL-CODE@v1";

export type DomainScoreResult =
  | "correct"
  | "incorrect"
  /** P8: keep the learner's work and offer a hint; zero mastery/stars, never shown as wrong. */
  | "not_yet"
  | "malformed"
  | "invalid"
  | "inconclusive"
  | "access_barrier";

export interface DomainScorer {
  /** `locale` (K-T3): the answer locale and response language; absent = English rules. */
  (value: unknown, answerKey: Record<string, unknown>, locale?: NumeralLocaleContext): DomainScoreResult;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asStringArray(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
}

/** CHR-SEQ: the submitted order must equal the keyed order exactly. */
const chrSeq: DomainScorer = (value, key) => {
  const submitted = isRecord(value) ? asStringArray(value.order ?? value.sequence) : null;
  const expected = asStringArray(key.order ?? key.sequence);
  if (!expected) return "invalid";
  if (!submitted) return "malformed";
  if (submitted.length !== expected.length) return "incorrect";
  return submitted.every((s, i) => s === expected[i]) ? "correct" : "incorrect";
};

/** ATL-MAP: the submitted route node ids must equal the keyed route. */
const atlMap: DomainScorer = (value, key) => {
  const submitted = isRecord(value) ? asStringArray(value.route ?? value.nodeIds) : null;
  const expected = asStringArray(key.route ?? key.nodeIds);
  if (!expected) return "invalid";
  if (!submitted) return "malformed";
  if (submitted.length !== expected.length) return "incorrect";
  return submitted.every((s, i) => s === expected[i]) ? "correct" : "incorrect";
};

/** CAD-BEAT: reuse the entry-check rhythm scorer — taps + calibrated latency. */
const cadBeat: DomainScorer = (value, _key) => {
  if (!isRecord(value)) return "malformed";
  const taps = Array.isArray(value.tapOffsetsMs) && value.tapOffsetsMs.every((x) => typeof x === "number")
    ? (value.tapOffsetsMs as number[])
    : null;
  if (!taps) return "malformed";
  const latency = typeof value.latencyMs === "number" ? value.latencyMs : null;
  const verdict = scoreRhythmTiming(taps, latency);
  if (verdict === null) return "inconclusive";
  return verdict ? "correct" : "incorrect";
};

/** CAD-NOTE: the submitted note id must equal the keyed note. */
const cadNote: DomainScorer = (value, key) => {
  const submitted = isRecord(value) && typeof value.noteId === "string" ? value.noteId : null;
  const expected = typeof key.noteId === "string" ? key.noteId : null;
  if (!expected) return "invalid";
  if (submitted === null) return "malformed";
  return submitted === expected ? "correct" : "incorrect";
};

/**
 * NOVA-RATIO: keyed cells compared with the key's numeric tolerance. In a
 * non-English lesson (K-T3) a cell typed as text ("0,5") is read in the
 * answer locale; an unreadable or ambiguous cell stays incorrect, as before.
 */
/**
 * B12 — safe rational/numeric answer reading. Accepts an integer, a decimal
 * ("0.5", ".5", "-1.25"), a simple fraction ("1/2", "2/4", "-3/4") or a mixed
 * number ("1 1/2") typed as text, and returns its exact numeric value, or
 * null when the text is not one of those shapes. Pure string parsing: no
 * eval, no Function, no locale guessing (non-English contexts go through
 * the locale numeral reader instead). A zero denominator is not a number.
 */
export function parseRationalAnswer(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text || text.length > 40) return null;
  const mixed = /^([+-])?(\d{1,9}) (\d{1,9})\/(\d{1,9})$/.exec(text);
  if (mixed) {
    const sign = mixed[1] === "-" ? -1 : 1;
    const den = Number(mixed[4]);
    if (den === 0) return null;
    return sign * (Number(mixed[2]) + Number(mixed[3]) / den);
  }
  const fraction = /^([+-])?(\d{1,9})\/(\d{1,9})$/.exec(text);
  if (fraction) {
    const den = Number(fraction[3]);
    if (den === 0) return null;
    return (fraction[1] === "-" ? -1 : 1) * (Number(fraction[2]) / den);
  }
  if (/^[+-]?(\d{1,12}(\.\d{1,12})?|\.\d{1,12})$/.test(text)) {
    const n = Number(text);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Item-defined precision → the comparison tolerance: an explicit
 * `tolerance` wins; otherwise `precision` (decimal places) means "equal
 * when rounded to that many places" (half a unit in the last place); with
 * neither, exact equality within floating-point noise (1e-9) so 2/4 and
 * 0.5 compare equal to 1/2.
 */
export function ratioTolerance(key: Record<string, unknown>): number {
  if (typeof key.tolerance === "number" && Number.isFinite(key.tolerance) && key.tolerance >= 0) return key.tolerance;
  if (typeof key.precision === "number" && Number.isInteger(key.precision) && key.precision >= 0 && key.precision <= 12) {
    return 0.5 * Math.pow(10, -key.precision);
  }
  return 1e-9;
}

/**
 * Whether a submitted numeric/rational cell equals the keyed number under
 * the item's precision. Numbers and English-context strings go through the
 * safe rational reader; a locale context reads typed numerals in that
 * locale. Unreadable text is simply not equal.
 */
export function ratioCellEquals(got: unknown, expected: number, key: Record<string, unknown>, locale?: NumeralLocaleContext): boolean {
  const tolerance = ratioTolerance(key);
  if (typeof got === "string" && isNonEnglishNumeralContext(locale)) {
    if (localeNumeralsEqual(got, expected, locale!, tolerance) === true) return true;
    // A fraction typed in a non-English lesson ("1/2") is still a fraction.
    if (!/\//.test(got)) return false;
  }
  const value = parseRationalAnswer(got);
  if (value === null) return false;
  return Math.abs(value - expected) <= tolerance + 1e-12;
}

const novaRatio: DomainScorer = (value, key, locale) => {
  if (!isRecord(value)) return "malformed";
  const cells = isRecord(value.cells) ? (value.cells as Record<string, unknown>) : null;
  const expected = isRecord(key.cells) ? (key.cells as Record<string, unknown>) : null;
  if (!expected) return "invalid";
  if (!cells) return "malformed";
  for (const [k, exp] of Object.entries(expected)) {
    const got = cells[k];
    if (typeof exp === "number") {
      if (got === undefined || got === null || (typeof got !== "number" && typeof got !== "string")) return "malformed";
      if (!ratioCellEquals(got, exp, key, locale)) return "incorrect";
    } else if (typeof exp === "string" && typeof got === "string") {
      // A keyed fraction string ("1/2") accepts any equivalent rational form.
      const expValue = parseRationalAnswer(exp);
      if (expValue !== null) {
        if (!ratioCellEquals(got, expValue, key, locale)) return "incorrect";
      } else if (got !== exp) {
        return "incorrect";
      }
    } else if (got !== exp) {
      return "incorrect";
    }
  }
  return "correct";
};

/** SAGE-COMP: choice questions only — every keyed choice must match. */
const sageComp: DomainScorer = (value, key) => {
  if (!isRecord(value)) return "malformed";
  const answers = isRecord(value.answers) ? (value.answers as Record<string, unknown>) : null;
  const expected = isRecord(key.answers) ? (key.answers as Record<string, unknown>) : null;
  if (!expected) return "invalid";
  if (!answers) return "malformed";
  for (const [qid, exp] of Object.entries(expected)) {
    if (answers[qid] !== exp) return "incorrect";
  }
  return "correct";
};

/** HAR-ID: set equality on identified ids; `share` is skippable — its
 *  presence/absence never affects the verdict (safety flow owns it). */
const harId: DomainScorer = (value, key) => {
  if (!isRecord(value)) return "malformed";
  const submitted = asStringArray(value.ids ?? value.identified);
  const expected = asStringArray(key.ids ?? key.identified);
  if (!expected) return "invalid";
  if (!submitted) return "malformed";
  const a = new Set(submitted);
  const b = new Set(expected);
  if (a.size !== b.size) return "incorrect";
  for (const s of b) if (!a.has(s)) return "incorrect";
  return "correct";
};

/** ECHO-COMM: only comprehension-mode items score — expressive AAC is
 *  never right/wrong and returns inconclusive (recorded, no mastery). */
const echoComm: DomainScorer = (value, key) => {
  if (key.mode !== "comprehension") return "inconclusive";
  const submitted = isRecord(value) && typeof value.choiceId === "string" ? value.choiceId : null;
  const expected = typeof key.choiceId === "string" ? key.choiceId : null;
  if (!expected) return "invalid";
  if (submitted === null) return "malformed";
  return submitted === expected ? "correct" : "incorrect";
};

/**
 * PIXEL-CODE (B10): the item's SERVER-SIDE key declares
 * `tests: [{ caseId, stdin?, expectedStdout | expectedTokens }]` (and
 * optionally `language`). The scored value is the learner's `program` plus
 * the receipt the bank layer obtained from tutor-svc's sandboxed runner for
 * THIS submission (`receipt`, @aivo/security assessed-code-receipt). Rules:
 *
 *   key without valid tests                              → invalid
 *   no program / no receipt / receipt fails its digest /
 *   receipt is for other source or another language     → malformed
 *   runner unavailable (bank marks `runnerUnavailable`)  → inconclusive
 *   every declared case recorded, none timed out, every
 *   recorded output matches                             → correct
 *   a recorded output does not match                    → incorrect
 *   a declared case timed out (no definite miss)        → inconclusive
 *
 * The verdict is recomputed from the receipt's recorded outputs with the
 * shared comparison rule; a runner `passed` flag that disagrees is
 * malformed, never trusted. Binding to the task/item/version/session is
 * checked by the bank layer, which knows the scope; the scorer is pure.
 */
const pixelCode: DomainScorer = (value, key) => {
  const declared = normalizeDeclaredCases(key.tests);
  if (!declared) return "invalid";
  if (typeof key.language === "string" && !isCodeRunLanguage(key.language)) return "invalid";
  if (!isRecord(value)) return "malformed";
  if (value.runnerUnavailable === true) return "inconclusive";
  if (typeof value.program !== "string" || value.program.trim() === "") return "malformed";
  const receipt = parseCodeRunReceipt(value.receipt);
  if (!receipt) return "malformed";
  if (receipt.sourceDigest !== codeRunSourceDigest(value.program)) return "malformed";
  if (typeof key.language === "string" && receipt.language !== key.language) return "malformed";
  if (typeof value.language === "string" && receipt.language !== value.language) return "malformed";
  return judgeCodeRunReceipt(receipt, declared);
};

const WHOLE_LEARNER_ALWAYS_UNSCORED: ReadonlySet<string> = new Set(WHOLE_LEARNER_UNSCORED);

/**
 * P8 whole-learner families. The item's server-only `answer_key.payload` is
 * the complete validated payload. Reflective / participation constructs
 * (Harmony, Muse, VIG-MOVE, VIG-FEEL) are ALWAYS inconclusive, even when the
 * item metadata wrongly claims they are scored.
 */
const wholeLearnerScorer = (schema: WholeLearnerSchema): DomainScorer => (value, key) => {
  const payload = WHOLE_LEARNER_PAYLOAD_SCHEMAS[schema].safeParse(key.payload);
  if (!payload.success) return "invalid";
  const parsed = WHOLE_LEARNER_VALUE_SCHEMAS[schema].safeParse(value);
  if (!parsed.success) return "malformed";
  if (WHOLE_LEARNER_ALWAYS_UNSCORED.has(schema)) return "inconclusive";
  const result = evaluateWholeLearnerAnswer(schema, payload.data, parsed.data);
  if (result.nextAction === "unavailable") return "access_barrier";
  if (result.status === "unscored") return "inconclusive";
  return result.status === "accepted" ? "correct" : "not_yet";
};

export const DOMAIN_SCORERS: Record<string, DomainScorer> = {
  ...Object.fromEntries(WHOLE_LEARNER_SCHEMAS.map((schema) => [schema, wholeLearnerScorer(schema)])),
  "CHR-SEQ@v1": chrSeq,
  "ATL-MAP@v1": atlMap,
  "CAD-BEAT@v1": cadBeat,
  "CAD-NOTE@v1": cadNote,
  "NOVA-RATIO@v1": novaRatio,
  "SAGE-COMP@v1": sageComp,
  "HAR-ID@v1": harId,
  "ECHO-COMM@v1": echoComm,
  [PIXEL_CODE_SCHEMA]: pixelCode,
};

export function domainScorerFor(schema: string): DomainScorer | null {
  return DOMAIN_SCORERS[schema] ?? null;
}
