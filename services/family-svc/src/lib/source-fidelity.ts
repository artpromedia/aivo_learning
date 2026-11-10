/**
 * Source fidelity shapes for the curriculum workspace (syllabus → classroom
 * alignment, CONTRACT.md §2/§3): what was read from the teacher's document,
 * where an objective sits in it, and the excerpt at that place.
 *
 * Pure functions over rows the parse worker (lib/curriculum-parse.ts)
 * writes. Everything here is DATA about an untrusted document: labels and
 * excerpts are plain text for inert rendering, never markup or instructions.
 * An unknown or malformed stored value reads as `unknown` / null — never as
 * `full`, never as a made-up anchor.
 */
import { createHash } from "node:crypto";

export type ExtractionStatus = "full" | "partial" | "unreadable" | "unknown";
export type ExtractionOrigin = "text" | "ocr" | "none";
export interface ExtractionCoverage {
  unitsRead: number | null;
  unitsTotal: number | null;
  unit: "page" | "sheet" | "char";
}
export interface OmittedRegion {
  label: string;
  reason: string;
}
export interface ExtractionInfo {
  status: ExtractionStatus;
  origin: ExtractionOrigin;
  coverage: ExtractionCoverage | null;
  omitted: OmittedRegion[];
}
export interface SourceInfo {
  documentId: string | null;
  fileName: string | null;
  extraction: ExtractionInfo;
}
export interface SourceAnchor {
  label: string;
  page: number | null;
  locator: string | null;
}
/** What the worker stores: the wire anchor plus offsets into the extracted text. */
export interface StoredSourceAnchor extends SourceAnchor {
  charStart: number;
  charEnd: number;
}

const STATUSES: readonly ExtractionStatus[] = ["full", "partial", "unreadable", "unknown"];
const ORIGINS: readonly ExtractionOrigin[] = ["text", "ocr", "none"];
const COVERAGE_UNITS = ["page", "sheet", "char"] as const;
export const MAX_OMITTED_REGIONS = 60;
export const MAX_EXCERPT_CHARS = 2000;

const countOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;

/** Plain, single-line, bounded text (control characters removed). */
export function inertLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanCoverage(raw: unknown): ExtractionCoverage | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const unit = COVERAGE_UNITS.find((u) => u === r.unit);
  if (!unit) return null;
  return { unitsRead: countOrNull(r.unitsRead), unitsTotal: countOrNull(r.unitsTotal), unit };
}

export function cleanOmitted(raw: unknown): OmittedRegion[] {
  if (!Array.isArray(raw)) return [];
  const out: OmittedRegion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const label = inertLine((item as Record<string, unknown>).label, 160);
    const reason = String((item as Record<string, unknown>).reason ?? "");
    if (!label || !/^[a-z][a-z0-9_]{0,47}$/.test(reason)) continue;
    if (out.some((o) => o.label === label && o.reason === reason)) continue;
    out.push({ label, reason });
    if (out.length >= MAX_OMITTED_REGIONS) break;
  }
  return out;
}

const UNKNOWN_EXTRACTION: ExtractionInfo = { status: "unknown", origin: "none", coverage: null, omitted: [] };

function extractionFrom(raw: {
  status?: unknown;
  origin?: unknown;
  coverage?: unknown;
  omitted?: unknown;
}): ExtractionInfo {
  const status = STATUSES.find((s) => s === raw.status) ?? "unknown";
  const origin = ORIGINS.find((o) => o === raw.origin) ?? "none";
  return { status, origin, coverage: cleanCoverage(raw.coverage), omitted: cleanOmitted(raw.omitted) };
}

/**
 * CONTRACT §2 `extraction` for a `curriculum_documents` row. A row extracted
 * before migration 0392 was never measured: `unknown`, not `full`.
 */
export function documentExtractionInfo(
  doc:
    | {
        extractionFidelity?: unknown;
        extractionOrigin?: unknown;
        extractionCoverage?: unknown;
        extractionOmitted?: unknown;
      }
    | null
    | undefined,
): ExtractionInfo {
  if (!doc) return { ...UNKNOWN_EXTRACTION };
  return extractionFrom({
    status: doc.extractionFidelity,
    origin: doc.extractionOrigin,
    coverage: doc.extractionCoverage,
    omitted: doc.extractionOmitted,
  });
}

/**
 * CONTRACT §2 `source` for a version. Prefers the extraction snapshot the
 * parse stored on the version (a later re-extraction of the document must
 * not rewrite what THIS draft was built from) and adds what the parse itself
 * left out; anything left out makes a `full` extraction `partial`.
 */
export function sourceInfoForVersion(
  version: { documentId?: unknown; provenance?: unknown } | null | undefined,
  doc: ({ id?: unknown; originalFileName?: unknown } & Parameters<typeof documentExtractionInfo>[0]) | null | undefined,
): SourceInfo {
  const provenance = (version?.provenance ?? {}) as Record<string, any>;
  const snapshot = provenance.extraction && typeof provenance.extraction === "object" ? provenance.extraction : null;
  const extraction = snapshot ? extractionFrom(snapshot) : documentExtractionInfo(doc);
  const parseOmitted = cleanOmitted(provenance.parseCoverage?.omitted);
  if (parseOmitted.length > 0) {
    extraction.omitted = cleanOmitted([...extraction.omitted, ...parseOmitted]);
    if (extraction.status === "full") extraction.status = "partial";
  }
  const documentId = typeof doc?.id === "string" ? doc.id : typeof version?.documentId === "string" ? version.documentId : null;
  return {
    documentId,
    fileName: typeof doc?.originalFileName === "string" ? doc.originalFileName : null,
    extraction,
  };
}

function storedAnchor(raw: unknown): StoredSourceAnchor | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const label = inertLine(r.label, 160);
  const charStart = countOrNull(r.charStart);
  const charEnd = countOrNull(r.charEnd);
  if (!label || charStart === null || charEnd === null || charEnd <= charStart) return null;
  const page = countOrNull(r.page);
  const locator = inertLine(r.locator, 64);
  return { label, page: page && page > 0 ? page : null, locator: locator || null, charStart, charEnd };
}

/** CONTRACT §2 `sourceAnchor` from the stored jsonb; null when there is none. */
export function objectiveSourceAnchor(raw: unknown): SourceAnchor | null {
  const a = storedAnchor(raw);
  return a ? { label: a.label, page: a.page, locator: a.locator } : null;
}

/** sha256 of the extracted text an anchor's offsets index (stored as `provenance.inputHash`). */
export function sourceTextHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * CONTRACT §3 excerpt: the lines of the extracted text the anchor points at,
 * plain text, at most MAX_EXCERPT_CHARS. Null when there is no anchor, or
 * when the document's text is no longer the text the anchor was made
 * against (`expectedHash` = the version's `provenance.inputHash`) — a
 * re-extracted document must never be quoted at stale offsets.
 */
export function sourceExcerptFor(
  extractedText: string | null | undefined,
  rawAnchor: unknown,
  expectedHash?: string | null,
): { anchor: SourceAnchor; excerpt: string } | null {
  const a = storedAnchor(rawAnchor);
  if (!a || !extractedText || a.charEnd > extractedText.length) return null;
  if (expectedHash && sourceTextHash(extractedText) !== expectedHash) return null;
  let from = extractedText.lastIndexOf("\n", a.charStart - 1) + 1;
  let to = extractedText.indexOf("\n", a.charEnd);
  if (to === -1) to = extractedText.length;
  if (to - from > MAX_EXCERPT_CHARS) {
    from = a.charStart;
    to = Math.min(a.charEnd, from + MAX_EXCERPT_CHARS);
  }
  // eslint-disable-next-line no-control-regex
  const excerpt = extractedText.slice(from, to).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
  if (!excerpt) return null;
  return { anchor: { label: a.label, page: a.page, locator: a.locator }, excerpt };
}

/**
 * Build the stored anchor for a span of the extracted text. `paged` = the
 * text carries form-feed page breaks (PDF / image sources), so the page is
 * known; otherwise it stays null. The locator is a 1-based line number of
 * the extracted text (`line:14`).
 */
export function buildSourceAnchor(
  text: string,
  charStart: number,
  charEnd: number,
  label: string,
  paged: boolean,
): StoredSourceAnchor | null {
  if (!Number.isInteger(charStart) || !Number.isInteger(charEnd)) return null;
  if (charStart < 0 || charEnd <= charStart || charEnd > text.length) return null;
  const cleanLabel = inertLine(label, 160);
  if (!cleanLabel) return null;
  const before = text.slice(0, charStart);
  let line = 1;
  let page = 1;
  for (let i = 0; i < before.length; i++) {
    const c = before.charCodeAt(i);
    if (c === 10) line++;
    else if (c === 12) page++;
  }
  return { label: cleanLabel, page: paged ? page : null, locator: `line:${line}`, charStart, charEnd };
}

/**
 * ai-svc reports offsets in Unicode code points; JS strings index UTF-16
 * code units. Returns a converter for `text` (identity when it has no
 * astral characters).
 */
export function codePointOffsets(text: string): (offset: number) => number {
  if (!/[\uD800-\uDBFF]/.test(text)) return (o) => o;
  const map: number[] = [];
  for (let i = 0; i < text.length; ) {
    map.push(i);
    i += text.codePointAt(i)! > 0xffff ? 2 : 1;
  }
  map.push(text.length);
  return (o) => (Number.isInteger(o) && o >= 0 && o < map.length ? map[o]! : -1);
}
