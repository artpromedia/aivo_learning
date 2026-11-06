/**
 * What a translation provider is sent (K-T2 steps 1 and 2), and the proof
 * that it is content only.
 *
 * A request is built from one K-T1 unit: the English of its translatable
 * fields, their never-translate spans and context, the unit's subject,
 * grade band, title and target language, nearby English for meaning, and
 * glossary terms. Nothing else exists to send: the pipeline never reads a
 * learner record. `assertContentOnlyRequest` checks every key and every
 * string of a request against the unit it was built from, and the run calls
 * it before every provider call.
 */
import { LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { TARGET_LOCALES, type ContentDomain, type ContentUnit, type UnitField } from "../../types.js";
import { renderingsFor, type GlossaryRendering } from "./glossary.js";
import { formatNumber } from "./numbers.js";
import { READING_LEVEL_MIN_WORDS, estimateReadingLevel } from "./reading-level.js";
import { letterWords } from "./text.js";

/** At most this many fields, and this many English characters, per request. */
export const MAX_FIELDS_PER_REQUEST = 20;
export const MAX_SOURCE_CHARS_PER_REQUEST = 3000;
const MAX_CONTEXT_ENTRIES = 12;
const MAX_CONTEXT_CHARS = 2000;

export interface DraftFieldRequest {
  path: string;
  /** The English. */
  text: string;
  /** Never-translate span texts, kept verbatim. */
  keep: string[];
  audience: "learner" | "adult";
  key: string;
  stepId: string | null;
  stepKind: string | null;
  stage: string | null;
  functioningLevel: string | null;
  /** English reading-level estimate (Flesch-Kincaid), when the field is long enough. */
  readingGrade: number | null;
}

export interface RequestUnit {
  domain: ContentDomain;
  unitId: string;
  subject: string | null;
  gradeBand: string | null;
  title: string | null;
  targetLanguage: string | null;
  /** A math unit that teaches US money: its money stays US money. */
  teachesUsMoney: boolean;
}

export interface DraftRequest {
  kind: "draft";
  locale: SupportedLocale;
  unit: RequestUnit;
  glossary: { keep: string[]; renderings: GlossaryRendering[] };
  fields: DraftFieldRequest[];
  /** Nearby English for meaning only (same lesson step or pack activity); not translated. */
  context: Array<{ path: string; text: string }>;
}

export interface BackTranslateRequest {
  kind: "back_translate";
  locale: SupportedLocale;
  unit: { domain: ContentDomain; unitId: string };
  /** The drafts just produced, to translate back to English. */
  fields: Array<{ path: string; text: string }>;
}

export type ProviderRequest = DraftRequest | BackTranslateRequest;

const US_MONEY = /\$\s?\d|¢|\b(?:dollars?|cents?|quarters?|dimes?|nickels?|pennies|penny)\b/i;

function translatableFields(unit: ContentUnit): UnitField[] {
  return unit.fields.filter((f) => f.role === "translatable");
}

/** Whether a unit teaches US money (a math unit whose copy names US money). */
export function teachesUsMoney(unit: ContentUnit): boolean {
  return unit.subject === "math" && translatableFields(unit).some((f) => US_MONEY.test(f.source));
}

export function requestUnit(unit: ContentUnit): RequestUnit {
  return {
    domain: unit.domain,
    unitId: unit.unitId,
    subject: unit.subject,
    gradeBand: unit.gradeBand,
    title: unit.title,
    targetLanguage: unit.targetLanguage,
    teachesUsMoney: teachesUsMoney(unit),
  };
}

function englishGrade(text: string): number | null {
  if (letterWords(text).length < READING_LEVEL_MIN_WORDS) return null;
  const grade = estimateReadingLevel(text, "en").grade;
  return grade === null ? null : Math.round(grade * 10) / 10;
}

function fieldRequest(field: UnitField): DraftFieldRequest {
  return {
    path: field.path,
    text: field.source,
    keep: [...new Set(field.protected.map((s) => s.text))],
    audience: field.audience,
    key: field.context.key,
    stepId: field.context.stepId ?? null,
    stepKind: field.context.stepKind ?? null,
    stage: field.context.stage ?? null,
    functioningLevel: field.context.functioningLevel ?? null,
    readingGrade: englishGrade(field.source),
  };
}

/** The lesson step, pack activity or whole unit a field belongs to. */
function groupOf(unit: ContentUnit, field: UnitField): string {
  if (unit.domain === "lessons") return field.context.stepId ? `step:${field.context.stepId}` : "lesson";
  if (unit.domain === "packs") {
    const activity = /^activities\[[^\]]*\]/.exec(field.path);
    return activity ? activity[0] : "pack";
  }
  return "unit";
}

/**
 * The draft requests for `paths` of one unit in one locale, in unit field
 * order, chunked to stay inside the gateway's size caps.
 */
export function buildDraftRequests(
  unit: ContentUnit,
  locale: SupportedLocale,
  paths: readonly string[],
  renderings: readonly GlossaryRendering[] = [],
): DraftRequest[] {
  const wanted = new Set(paths);
  const all = translatableFields(unit);
  const fields = all.filter((f) => wanted.has(f.path));
  const chunks: UnitField[][] = [];
  let current: UnitField[] = [];
  let chars = 0;
  for (const field of fields) {
    if (current.length > 0 && (current.length >= MAX_FIELDS_PER_REQUEST || chars + field.source.length > MAX_SOURCE_CHARS_PER_REQUEST)) {
      chunks.push(current);
      current = [];
      chars = 0;
    }
    current.push(field);
    chars += field.source.length;
  }
  if (current.length > 0) chunks.push(current);

  const meta = requestUnit(unit);
  return chunks.map((chunk) => {
    const inChunk = new Set(chunk.map((f) => f.path));
    const groups = new Set(chunk.map((f) => groupOf(unit, f)));
    const context: DraftRequest["context"] = [];
    let contextChars = 0;
    for (const field of all) {
      if (inChunk.has(field.path) || !groups.has(groupOf(unit, field))) continue;
      if (context.length >= MAX_CONTEXT_ENTRIES || contextChars + field.source.length > MAX_CONTEXT_CHARS) break;
      context.push({ path: field.path, text: field.source });
      contextChars += field.source.length;
    }
    const keep = [...new Set(chunk.flatMap((f) => f.protected.filter((s) => s.kind === "glossary").map((s) => s.text)))];
    const applicable = renderings.filter((r) => chunk.some((f) => renderingsFor(f.source, [r]).length > 0));
    return { kind: "draft", locale, unit: meta, glossary: { keep, renderings: applicable }, fields: chunk.map(fieldRequest), context };
  });
}

export function buildBackTranslateRequest(unit: ContentUnit, locale: SupportedLocale, drafts: ReadonlyMap<string, string>): BackTranslateRequest {
  return {
    kind: "back_translate",
    locale,
    unit: { domain: unit.domain, unitId: unit.unitId },
    fields: [...drafts].map(([path, text]) => ({ path, text })),
  };
}

// ─────────────────────────────── the proof ───────────────────────────────

export class ContentOnlyViolation extends Error {
  constructor(detail: string) {
    super(`translation request is not content-only: ${detail}`);
    this.name = "ContentOnlyViolation";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exactKeys(value: unknown, keys: readonly string[], where: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ContentOnlyViolation(`${where} must be an object`);
  const extra = Object.keys(value).filter((k) => !keys.includes(k));
  const missing = keys.filter((k) => !(k in value));
  if (extra.length > 0) throw new ContentOnlyViolation(`${where} has unexpected key(s) ${extra.join(", ")}`);
  if (missing.length > 0) throw new ContentOnlyViolation(`${where} is missing ${missing.join(", ")}`);
  return value;
}

const DRAFT_KEYS = ["kind", "locale", "unit", "glossary", "fields", "context"] as const;
const BACK_KEYS = ["kind", "locale", "unit", "fields"] as const;
const UNIT_KEYS = ["domain", "unitId", "subject", "gradeBand", "title", "targetLanguage", "teachesUsMoney"] as const;
const FIELD_KEYS = ["path", "text", "keep", "audience", "key", "stepId", "stepKind", "stage", "functioningLevel", "readingGrade"] as const;

/**
 * Throws `ContentOnlyViolation` unless every key of `request` is in its
 * closed shape and every string is the unit's own English (or metadata, a
 * protected span, a glossary rendering given in `renderings`, or, for a
 * back-translation, the draft given in `drafts`).
 */
export function assertContentOnlyRequest(
  request: unknown,
  unit: ContentUnit,
  options: { renderings?: readonly GlossaryRendering[]; drafts?: ReadonlyMap<string, string> } = {},
): void {
  if (!isRecord(request)) throw new ContentOnlyViolation("request must be an object");
  const byPath = new Map(translatableFields(unit).map((f) => [f.path, f]));
  if (!(TARGET_LOCALES as readonly unknown[]).includes(request.locale)) throw new ContentOnlyViolation("locale must be a target locale");

  if (request.kind === "back_translate") {
    exactKeys(request, BACK_KEYS, "request");
    const meta = exactKeys(request.unit, ["domain", "unitId"], "unit");
    if (meta.domain !== unit.domain || meta.unitId !== unit.unitId) throw new ContentOnlyViolation("unit does not match");
    if (!Array.isArray(request.fields) || request.fields.length === 0) throw new ContentOnlyViolation("fields must be a non-empty list");
    for (const raw of request.fields) {
      const entry = exactKeys(raw, ["path", "text"], "field");
      if (typeof entry.path !== "string" || !byPath.has(entry.path)) throw new ContentOnlyViolation(`${String(entry.path)} is not a translatable field`);
      if (options.drafts?.get(entry.path) !== entry.text) throw new ContentOnlyViolation(`${entry.path} is not the draft just produced`);
    }
    return;
  }

  if (request.kind !== "draft") throw new ContentOnlyViolation("kind must be draft or back_translate");
  exactKeys(request, DRAFT_KEYS, "request");
  const meta = exactKeys(request.unit, UNIT_KEYS, "unit");
  const expected = requestUnit(unit);
  for (const key of UNIT_KEYS) {
    if (meta[key] !== expected[key]) throw new ContentOnlyViolation(`unit.${key} does not match the content unit`);
  }
  if (!Array.isArray(request.fields) || request.fields.length === 0) throw new ContentOnlyViolation("fields must be a non-empty list");
  for (const raw of request.fields) {
    const entry = exactKeys(raw, FIELD_KEYS, "field");
    const field = typeof entry.path === "string" ? byPath.get(entry.path) : undefined;
    if (!field) throw new ContentOnlyViolation(`${String(entry.path)} is not a translatable field of ${unit.unitId}`);
    const want = fieldRequest(field);
    for (const key of FIELD_KEYS) {
      if (key === "keep") continue;
      if (entry[key] !== want[key]) throw new ContentOnlyViolation(`${field.path}.${key} is not the unit's content`);
    }
    const spans = new Set(field.protected.map((s) => s.text));
    if (!Array.isArray(entry.keep) || entry.keep.some((t) => typeof t !== "string" || !spans.has(t))) {
      throw new ContentOnlyViolation(`${field.path}.keep may hold only the field's protected spans`);
    }
  }
  if (!Array.isArray(request.context)) throw new ContentOnlyViolation("context must be a list");
  for (const raw of request.context) {
    const entry = exactKeys(raw, ["path", "text"], "context entry");
    const field = typeof entry.path === "string" ? byPath.get(entry.path) : undefined;
    if (!field || entry.text !== field.source) throw new ContentOnlyViolation(`context ${String(entry.path)} is not the unit's English`);
  }
  const glossary = exactKeys(request.glossary, ["keep", "renderings"], "glossary");
  const glossarySpans = new Set(unit.fields.flatMap((f) => f.protected.filter((s) => s.kind === "glossary").map((s) => s.text)));
  if (!Array.isArray(glossary.keep) || glossary.keep.some((t) => typeof t !== "string" || !glossarySpans.has(t))) {
    throw new ContentOnlyViolation("glossary.keep may hold only the unit's glossary spans");
  }
  const allowed = options.renderings ?? [];
  if (!Array.isArray(glossary.renderings)) throw new ContentOnlyViolation("glossary.renderings must be a list");
  for (const raw of glossary.renderings) {
    const entry = exactKeys(raw, ["term", "text"], "glossary rendering");
    if (!allowed.some((r) => r.term === entry.term && r.text === entry.text)) throw new ContentOnlyViolation("glossary rendering is not from the glossary");
  }
}

// ─────────────────────────────── prompts ───────────────────────────────

const CURRENCY: Partial<Record<SupportedLocale, string>> = {
  es: "the euro (€)",
  fr: "the euro (€)",
  de: "the euro (€)",
  pt: "the Brazilian real (R$)",
  zh: "the yuan (¥)",
  ja: "the yen (¥)",
  ko: "the won (₩)",
  ar: "the reader's local currency",
  hi: "the Indian rupee (₹)",
};

function languageName(locale: SupportedLocale): string {
  const def = LOCALES[locale];
  return `${def.englishName} (${def.nativeName})`;
}

/** The draft prompt. Everything is in the user prompt: a self-hosted model never sees the system prompt. */
export function buildDraftPrompt(request: DraftRequest): string {
  const locale = request.locale;
  const def = LOCALES[locale];
  const numberExample = formatNumber(1234.5, 1, locale);
  const dateExample = new Intl.DateTimeFormat(def.dateLocale, { timeZone: "UTC" }).format(new Date(Date.UTC(2026, 2, 14)));
  const money = request.unit.teachesUsMoney
    ? "This unit teaches US money: keep dollars, cents and coin names as US money and never convert amounts."
    : `If an example uses money, use ${CURRENCY[locale] ?? "the local currency"} written the local way, without changing the numbers.`;
  const renderings = request.glossary.renderings.length
    ? request.glossary.renderings.map((r) => `"${r.term}" → "${r.text}"`).join(", ")
    : "none";
  const payload = {
    unit: request.unit,
    keepEverywhere: request.glossary.keep,
    context: request.context,
    fields: request.fields,
  };
  return [
    `Translate learning content for AIVO, a K-12 learning platform for children, from English into ${languageName(locale)}.`,
    "",
    "Rules:",
    `1. Write child-appropriate, plain ${def.englishName} at the same reading level as the English: short sentences, everyday words, the same number of sentences. Each field gives its English grade estimate (readingGrade) and the unit gives its grade band.`,
    `2. Copy every text in a field's "keep" list exactly as written: maths expressions, code, variable names, do-not-translate names and the words in another language that the lesson teaches.`,
    `3. Approved glossary renderings: ${renderings}.`,
    `4. Numbers: keep every number as digits, written the ${def.englishName} way (for example ${numberExample}); never spell a number out. Dates: the ${def.englishName} format (for example ${dateExample}).`,
    "5. Examples: keep them culturally neutral. You may adapt an illustrative name or food so it is familiar; never change the names of real people, places or events, and keep social studies content as it is.",
    `6. Money: ${money}`,
    "7. Placeholders such as {name} and tags such as <b> stay exactly as they are.",
    `8. audience "learner" is read by a child; "adult" by a parent or teacher. A functioningLevel field is the variant for a learner at that support level: keep it as short and concrete as the English.`,
    `9. "context" is nearby English, for meaning only: do not translate it.`,
    `Return ONLY a JSON object that maps each field "path" to its translation. No other text.`,
    "",
    JSON.stringify(payload),
  ].join("\n");
}

export function buildBackTranslatePrompt(request: BackTranslateRequest): string {
  return [
    `Translate each field from ${languageName(request.locale)} back into plain English, literally, without improving it. Keep numbers as digits.`,
    `Return ONLY a JSON object that maps each field "path" to its English. No other text.`,
    "",
    JSON.stringify({ fields: request.fields }),
  ].join("\n");
}

/** Read a provider's answer: a JSON object of path → text, tolerating code fences and surrounding prose. */
export function parseProviderJson(text: string, paths: readonly string[]): Record<string, string> {
  let body = text.trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(body);
  if (fence) body = fence[1].trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.slice(start, end + 1));
  } catch {
    return {};
  }
  const out: Record<string, string> = {};
  if (!isRecord(parsed)) return out;
  for (const path of paths) {
    const value = parsed[path];
    if (typeof value === "string" && value.trim().length > 0) out[path] = value.trim();
  }
  return out;
}
