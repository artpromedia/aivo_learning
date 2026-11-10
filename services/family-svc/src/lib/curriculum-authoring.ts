/**
 * Exact-revision authoring helpers for the teacher curriculum workspace
 * (Syllabus → classroom alignment, SG05; contract §1 and §3).
 *
 * Pure projection / normalisation / diff logic plus two defensive reads.
 * The ingestion columns (migration 0392: objective source anchors, teacher
 * constraints, the source's own term label and dates, document extraction
 * fidelity) are read from `to_jsonb(row)` trees, so everything here works
 * whether or not that migration is applied: an absent column or value is
 * `null` / `"unknown"`, never a guessed success.
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { RawCurriculumUnit } from "@aivo/db";
import { readSkillRefs } from "./objective-mapping.js";

type RawRow = Record<string, unknown>;

// ---------------------------------------------------------------------------
// expectedRevision
// ---------------------------------------------------------------------------

export type ExpectedRevision = { ok: true; value: number | null } | { ok: false };

/** `undefined` / `null` → not supplied; otherwise it must be an integer ≥ 1. */
export function parseExpectedRevision(raw: unknown): ExpectedRevision {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) return { ok: false };
  return { ok: true, value: raw };
}

// ---------------------------------------------------------------------------
// Request-body normalisation (shared by the save and the conflict diff)
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface NormalizedStandard {
  code: string;
  framework: string | null;
  /** The client marked the code unit-level (it can only ever downgrade). */
  unitLevel: boolean;
}
export interface NormalizedObjective {
  id: string | null;
  orderIndex: number;
  text: string;
  requirement: "required" | "optional";
  cognitiveLevel: string | null;
  standards: NormalizedStandard[];
  /** Present only when the request carried the key. */
  teacherConstraints?: string[];
}
export interface NormalizedUnit {
  id: string | null;
  termNumber: number;
  title: string;
  durationWeeks: number;
  topics: unknown[];
  vocabulary: unknown[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  /** Present only when the request carried the key. */
  termLabel?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  teacherConstraints?: string[];
  objectives: NormalizedObjective[];
}

export type NormalizedUnits = { ok: true; units: NormalizedUnit[] } | { ok: false; error: string };

function constraintLines(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const text =
      typeof item === "string"
        ? item
        : item && typeof item === "object" && typeof (item as RawRow).text === "string"
          ? String((item as RawRow).text)
          : "";
    const line = text.trim().slice(0, 500);
    if (line) out.push(line);
    if (out.length >= 25) break;
  }
  return out;
}

function optionalDate(raw: unknown, field: string): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: null };
  const s = String(raw).slice(0, 10);
  if (!ISO_DATE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) {
    return { ok: false, error: `${field} must be a YYYY-MM-DD date` };
  }
  return { ok: true, value: s };
}

/** Same clamps the wholesale save has always applied, in one place. */
export function normalizeUnitsBody(rawUnits: unknown): NormalizedUnits {
  if (!Array.isArray(rawUnits) || rawUnits.length === 0) return { ok: false, error: "units must be a non-empty array" };
  if (rawUnits.length > 100) return { ok: false, error: "Too many units" };
  const units: NormalizedUnit[] = [];
  for (let u = 0; u < rawUnits.length; u++) {
    const unit = (rawUnits[u] ?? {}) as Record<string, any>;
    const dates: Record<string, string | null> = {};
    for (const key of ["pacingStart", "pacingEnd", "startDate", "endDate"] as const) {
      const d = optionalDate(unit[key], `units[${u}].${key}`);
      if (!d.ok) return { ok: false, error: d.error };
      dates[key] = d.value;
    }
    const rawObjectives = Array.isArray(unit.objectives) ? unit.objectives.slice(0, 50) : [];
    const objectives: NormalizedObjective[] = [];
    for (let i = 0; i < rawObjectives.length; i++) {
      const obj = rawObjectives[i];
      const text = String(obj?.text || "").trim();
      if (!text) continue;
      const standards: NormalizedStandard[] = [];
      const codes = Array.isArray(obj?.standards) ? obj.standards.slice(0, 25) : [];
      for (const c of codes) {
        const code = String(typeof c === "string" ? c : c?.code || "").trim();
        if (!code) continue;
        standards.push({
          code: code.slice(0, 64),
          framework: c?.framework ? String(c.framework).slice(0, 64) : null,
          unitLevel:
            typeof c === "object" && c !== null && (c.attribution === "unit" || c.validationEvidence?.attribution === "unit"),
        });
      }
      objectives.push({
        id: typeof obj?.id === "string" ? obj.id : null,
        orderIndex: i,
        text: text.slice(0, 4000),
        requirement: obj?.requirement === "optional" ? "optional" : "required",
        cognitiveLevel: obj?.cognitiveLevel ? String(obj.cognitiveLevel).slice(0, 32) : null,
        standards,
        ...(obj && typeof obj === "object" && "teacherConstraints" in obj
          ? { teacherConstraints: constraintLines(obj.teacherConstraints) }
          : {}),
      });
    }
    units.push({
      id: typeof unit.id === "string" ? unit.id : null,
      termNumber: Math.max(1, Number(unit.termNumber) || 1),
      title: String(unit.title || `Unit ${u + 1}`).slice(0, 255),
      durationWeeks: Math.max(1, Number(unit.durationWeeks) || 1),
      topics: Array.isArray(unit.topics) ? unit.topics.slice(0, 50) : [],
      vocabulary: Array.isArray(unit.vocabulary) ? unit.vocabulary.slice(0, 100) : [],
      pacingStart: dates.pacingStart ?? null,
      pacingEnd: dates.pacingEnd ?? null,
      confidence: typeof unit.confidence === "number" ? unit.confidence : null,
      ...("termLabel" in unit ? { termLabel: unit.termLabel ? String(unit.termLabel).trim().slice(0, 160) || null : null } : {}),
      ...("startDate" in unit ? { startDate: dates.startDate ?? null } : {}),
      ...("endDate" in unit ? { endDate: dates.endDate ?? null } : {}),
      ...("teacherConstraints" in unit ? { teacherConstraints: constraintLines(unit.teacherConstraints) } : {}),
      objectives,
    });
  }
  return { ok: true, units };
}

export const VERSION_META_FIELDS = ["title", "subject", "gradeLevel", "academicYear", "term", "courseName"] as const;
export type VersionMetaField = (typeof VERSION_META_FIELDS)[number];

/** The metadata columns a request changes (the clamps the PATCH route has always applied). */
export function normalizeMetaBody(body: Record<string, any>): Partial<Record<VersionMetaField, string | null>> {
  const update: Partial<Record<VersionMetaField, string | null>> = {};
  if (body.title) update.title = String(body.title).slice(0, 255);
  if (body.subject) update.subject = String(body.subject).slice(0, 64).toLowerCase();
  if (body.gradeLevel !== undefined) update.gradeLevel = body.gradeLevel ? String(body.gradeLevel).slice(0, 20) : null;
  if (body.academicYear !== undefined) update.academicYear = body.academicYear ? String(body.academicYear).slice(0, 20) : null;
  if (body.term !== undefined) update.term = body.term ? String(body.term).slice(0, 32) : null;
  if (body.courseName !== undefined) update.courseName = body.courseName ? String(body.courseName).slice(0, 255) : null;
  return update;
}

// ---------------------------------------------------------------------------
// Detail projection (GET detail shape) from the stored tree
// ---------------------------------------------------------------------------

export interface SourceAnchor {
  label: string;
  page: number | null;
  locator: string | null;
}

function asObject(v: unknown): RawRow | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as RawRow) : null;
}

function intOrNull(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) ? n : null;
}

/**
 * The stored objective anchor in the contract shape, or null when the
 * column is absent, empty, or names no place at all. Never derived from the
 * objective text or a filename.
 */
export function readSourceAnchor(raw: unknown): SourceAnchor | null {
  const a = asObject(raw);
  if (!a) return null;
  const page = intOrNull(a.page);
  const locator = typeof a.locator === "string" && a.locator.trim() ? a.locator.trim().slice(0, 200) : null;
  const line = intOrNull(a.line);
  const hasOffsets = intOrNull(a.charStart) !== null && intOrNull(a.charEnd) !== null;
  let label = typeof a.label === "string" ? a.label.trim().slice(0, 200) : "";
  if (!label) {
    if (page !== null) label = `p. ${page}`;
    else if (line !== null) label = `line ${line}`;
    else if (locator) label = locator;
  }
  if (!label && page === null && !locator && !hasOffsets) return null;
  return { label, page, locator };
}

export type CatalogueStatus = "valid" | "invalid" | "pending" | "unknown";
export type SkillMatchStatus = "matched" | "needs_review" | "unmatched" | "unknown";

/**
 * Do the objective's standard codes exist in the catalogue — from the stored
 * verdicts only. No codes, or a verdict value this code does not know, is
 * `unknown` (neutral), never `valid`.
 */
export function catalogueStatusOf(standards: ReadonlyArray<{ validationStatus?: unknown }>): CatalogueStatus {
  if (standards.length === 0) return "unknown";
  const statuses = standards.map((s) => String(s.validationStatus ?? ""));
  if (statuses.includes("invalid")) return "invalid";
  if (statuses.some((s) => s !== "valid" && s !== "pending")) return "unknown";
  if (statuses.includes("pending")) return "pending";
  return "valid";
}

/**
 * Is the objective mapped to a teachable skill — a separate question from
 * the catalogue verdict. `unmatched` is only reported when someone decided
 * it (a teacher's no-match, or a mapping run that stamped the row and found
 * nothing); an objective no mapping has looked at yet is `unknown`.
 */
export function skillMatchStatusOf(row: {
  mappingStatus?: unknown;
  mappingSource?: unknown;
  mappedAt?: unknown;
  skillRefs?: unknown;
}): SkillMatchStatus {
  const refs = readSkillRefs(row.skillRefs);
  switch (row.mappingStatus) {
    case "confirmed":
      return refs.length > 0 ? "matched" : "unmatched";
    case "proposed":
      return refs.length > 0 ? "needs_review" : "unknown";
    case "unmapped":
      return row.mappingSource === "teacher" || row.mappedAt ? "unmatched" : "unknown";
    default:
      return "unknown";
  }
}

function dateOrNull(v: unknown): string | null {
  return typeof v === "string" && ISO_DATE.test(v.slice(0, 10)) ? v.slice(0, 10) : null;
}

/** The stored tree in the GET-detail shape (existing fields unchanged, contract §2/§3 fields added). */
export function projectDetailUnits(tree: ReadonlyArray<RawCurriculumUnit>) {
  return tree.map((unit) => ({
    id: String(unit.id),
    termNumber: Number(unit.term_number ?? 1),
    orderIndex: Number(unit.order_index ?? 0),
    title: String(unit.title ?? ""),
    durationWeeks: Number(unit.duration_weeks ?? 1),
    topics: unit.topics ?? [],
    vocabulary: unit.vocabulary ?? [],
    pacingStart: dateOrNull(unit.pacing_start),
    pacingEnd: dateOrNull(unit.pacing_end),
    confidence: typeof unit.confidence === "number" ? unit.confidence : null,
    // The source's own term heading and stated dates (never re-balanced);
    // null when the source states none or the column is not there yet.
    termLabel: typeof unit.term_label === "string" && unit.term_label ? unit.term_label : null,
    startDate: dateOrNull(unit.source_start_date),
    endDate: dateOrNull(unit.source_end_date),
    teacherConstraints: constraintLines(unit.teacher_constraints),
    objectives: unit.objectives.map((obj) => {
      const standards = obj.standards.map((s) => ({
        id: String(s.id),
        code: String(s.standard_code ?? ""),
        framework: (s.framework as string | null) ?? null,
        validationStatus: String(s.validation_status ?? "pending"),
        validationEvidence: s.validation_evidence ?? {},
      }));
      return {
        id: String(obj.id),
        orderIndex: Number(obj.order_index ?? 0),
        text: String(obj.objective_text ?? ""),
        requirement: String(obj.requirement ?? "required"),
        cognitiveLevel: (obj.cognitive_level as string | null) ?? null,
        confidence: typeof obj.confidence === "number" ? obj.confidence : null,
        // BX06: the graph skill(s) this objective teaches and how that was
        // decided (see GET …/mappings for the review screen).
        skillRefs: readSkillRefs(obj.skill_refs),
        mappingSource: (obj.mapping_source as string | null) ?? null,
        mappingStatus: String(obj.mapping_status ?? "unmapped"),
        mappingConfidence: typeof obj.mapping_confidence === "number" ? obj.mapping_confidence : null,
        sourceAnchor: readSourceAnchor(obj.source_anchor),
        teacherConstraints: constraintLines(obj.teacher_constraints),
        // Two separate statuses: catalogue existence vs. teachable-skill match.
        catalogueStatus: catalogueStatusOf(standards),
        skillMatchStatus: skillMatchStatusOf({
          mappingStatus: obj.mapping_status,
          mappingSource: obj.mapping_source,
          mappedAt: obj.mapped_at,
          skillRefs: obj.skill_refs,
        }),
        standards,
      };
    }),
  }));
}

export type DetailUnit = ReturnType<typeof projectDetailUnits>[number];

// ---------------------------------------------------------------------------
// RevisionConflict field diff: request body ("mine") vs stored ("theirs")
// ---------------------------------------------------------------------------

export interface FieldDiff {
  path: string;
  label: string;
  mine: string | null;
  theirs: string | null;
}

const META_LABELS: Record<VersionMetaField, string> = {
  title: "Title",
  subject: "Subject",
  gradeLevel: "Grade level",
  academicYear: "Academic year",
  term: "Term",
  courseName: "Course name",
};

const MAX_DIFF_ENTRIES = 200;
const MAX_DIFF_VALUE = 500;

function show(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(", ") : String(v);
  if (s === "") return null;
  return s.length > MAX_DIFF_VALUE ? `${s.slice(0, MAX_DIFF_VALUE - 1)}…` : s;
}

function standardsShown(codes: ReadonlyArray<{ code: string; framework?: string | null }>): string | null {
  return show(
    codes
      .map((c) => (c.framework ? `${c.code} (${c.framework})` : c.code))
      .sort((a, b) => a.localeCompare(b)),
  );
}

/**
 * Field-level differences between what the request wanted to save and what
 * is stored. Units and objectives are paired by id when the request carries
 * a stored id, else by position. `units[i]…` paths index the REQUEST body;
 * `stored.units[j]…` paths index the stored `units` returned beside the
 * diff (rows the request does not contain). Only fields the request
 * actually sends are compared.
 */
export function diffContent(
  mine: { meta?: Partial<Record<VersionMetaField, string | null>>; units?: NormalizedUnit[] },
  storedVersion: Record<string, unknown>,
  storedUnits: ReadonlyArray<DetailUnit>,
): FieldDiff[] {
  const out: FieldDiff[] = [];
  const push = (path: string, label: string, a: unknown, b: unknown) => {
    const m = show(a);
    const t = show(b);
    if (m === t) return;
    if (out.length < MAX_DIFF_ENTRIES) out.push({ path, label, mine: m, theirs: t });
  };

  for (const field of VERSION_META_FIELDS) {
    if (!mine.meta || !(field in mine.meta)) continue;
    push(field, META_LABELS[field], mine.meta[field], storedVersion[field]);
  }
  if (!mine.units) return out;

  const storedById = new Map(storedUnits.map((u, j) => [u.id, j] as const));
  const usedStored = new Set<number>();
  const pairUnit = (unit: NormalizedUnit, i: number): number | null => {
    if (unit.id && storedById.has(unit.id)) {
      const j = storedById.get(unit.id)!;
      return usedStored.has(j) ? null : j;
    }
    // A request without stored ids is compared by position.
    return unit.id === null && i < storedUnits.length && !mine.units!.some((m) => m.id === storedUnits[i]!.id) ? i : null;
  };

  mine.units.forEach((unit, i) => {
    const j = pairUnit(unit, i);
    const p = `units[${i}]`;
    const l = `Unit ${i + 1}`;
    if (j === null) {
      push(p, `${l} (not in the saved version)`, unit.title, null);
      return;
    }
    usedStored.add(j);
    const theirs = storedUnits[j]!;
    if (j !== i) push(`${p}.position`, `${l}: position`, i + 1, j + 1);
    push(`${p}.title`, `${l}: title`, unit.title, theirs.title);
    push(`${p}.termNumber`, `${l}: term`, unit.termNumber, theirs.termNumber);
    push(`${p}.durationWeeks`, `${l}: duration (weeks)`, unit.durationWeeks, theirs.durationWeeks);
    push(`${p}.topics`, `${l}: topics`, unit.topics, theirs.topics);
    push(`${p}.vocabulary`, `${l}: vocabulary`, unit.vocabulary, theirs.vocabulary);
    if ("termLabel" in unit) push(`${p}.termLabel`, `${l}: term label`, unit.termLabel, theirs.termLabel);
    if ("startDate" in unit) push(`${p}.startDate`, `${l}: start date`, unit.startDate, theirs.startDate);
    if ("endDate" in unit) push(`${p}.endDate`, `${l}: end date`, unit.endDate, theirs.endDate);
    if (unit.teacherConstraints) {
      push(`${p}.teacherConstraints`, `${l}: teacher constraints`, unit.teacherConstraints, theirs.teacherConstraints);
    }

    const theirById = new Map(theirs.objectives.map((o, k) => [o.id, k] as const));
    const usedObj = new Set<number>();
    unit.objectives.forEach((obj, k) => {
      const op = `${p}.objectives[${k}]`;
      const ol = `${l}, objective ${k + 1}`;
      let m: number | null = null;
      if (obj.id && theirById.has(obj.id)) m = theirById.get(obj.id)!;
      else if (obj.id === null && k < theirs.objectives.length && !unit.objectives.some((x) => x.id === theirs.objectives[k]!.id)) m = k;
      if (m === null || usedObj.has(m)) {
        push(op, `${ol} (not in the saved version)`, obj.text, null);
        return;
      }
      usedObj.add(m);
      const to = theirs.objectives[m]!;
      if (m !== k) push(`${op}.position`, `${ol}: position`, k + 1, m + 1);
      push(`${op}.text`, `${ol}: text`, obj.text, to.text);
      push(`${op}.requirement`, `${ol}: required/optional`, obj.requirement, to.requirement);
      push(`${op}.cognitiveLevel`, `${ol}: cognitive level`, obj.cognitiveLevel, to.cognitiveLevel);
      push(`${op}.standards`, `${ol}: standards`, standardsShown(obj.standards), standardsShown(to.standards));
      if (obj.teacherConstraints) {
        push(`${op}.teacherConstraints`, `${ol}: teacher constraints`, obj.teacherConstraints, to.teacherConstraints);
      }
    });
    theirs.objectives.forEach((to, m) => {
      if (usedObj.has(m)) return;
      push(
        `stored.units[${j}].objectives[${m}]`,
        `Unit ${j + 1}, objective ${m + 1} (only in the saved version)`,
        null,
        to.text,
      );
    });
  });
  storedUnits.forEach((theirs, j) => {
    if (usedStored.has(j)) return;
    push(`stored.units[${j}]`, `Unit ${j + 1} (only in the saved version)`, null, theirs.title);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Source document info and the objective source excerpt
// ---------------------------------------------------------------------------

export type ExtractionStatus = "full" | "partial" | "unreadable" | "unknown";
export interface SourceInfo {
  documentId: string | null;
  fileName: string | null;
  extraction: {
    status: ExtractionStatus;
    origin: "text" | "ocr" | "none";
    coverage: { unitsRead: number | null; unitsTotal: number | null; unit: "page" | "sheet" | "char" } | null;
    omitted: Array<{ label: string; reason: string }>;
  };
}

const NO_SOURCE: SourceInfo = {
  documentId: null,
  fileName: null,
  extraction: { status: "unknown", origin: "none", coverage: null, omitted: [] },
};

function firstRow(res: unknown): RawRow | null {
  const list = Array.isArray(res) ? res : ((res as { rows?: unknown[] } | null)?.rows ?? []);
  const row = (list[0] as { row?: unknown } | undefined)?.row;
  if (typeof row === "string") {
    try {
      return JSON.parse(row) as RawRow;
    } catch {
      return null;
    }
  }
  return asObject(row);
}

/**
 * What the stored document row says about its extraction. Measured fidelity
 * (migration 0392) is reported as stored; a row that was never measured is
 * `unknown` — `extraction_status = 'extracted'` alone says nothing about
 * completeness. A filename is never an origin: with no body text the origin
 * is `none`.
 */
export function sourceInfoFromDocument(doc: RawRow | null): SourceInfo {
  if (!doc) return NO_SOURCE;
  const hasText = typeof doc.extracted_text === "string" && doc.extracted_text.trim().length > 0;
  const fidelity = String(doc.extraction_fidelity ?? "");
  let status: ExtractionStatus = (["full", "partial", "unreadable", "unknown"] as const).includes(fidelity as ExtractionStatus)
    ? (fidelity as ExtractionStatus)
    : "unknown";
  if (status === "unknown" && doc.extraction_status === "failed") status = "unreadable";
  const storedOrigin = String(doc.extraction_origin ?? "");
  const origin: SourceInfo["extraction"]["origin"] = !hasText
    ? "none"
    : storedOrigin === "ocr" || storedOrigin === "text"
      ? storedOrigin
      : "text";
  const cov = asObject(doc.extraction_coverage);
  const unit = cov && (["page", "sheet", "char"] as const).find((u) => u === cov.unit);
  const omitted = Array.isArray(doc.extraction_omitted)
    ? doc.extraction_omitted
        .map((o) => asObject(o))
        .filter((o): o is RawRow => o !== null && typeof o.label === "string")
        .slice(0, 100)
        .map((o) => ({ label: String(o.label).slice(0, 200), reason: String(o.reason ?? "").slice(0, 300) }))
    : [];
  return {
    documentId: String(doc.id),
    fileName: typeof doc.original_file_name === "string" ? doc.original_file_name : null,
    extraction: {
      status,
      origin,
      coverage: cov && unit ? { unitsRead: intOrNull(cov.unitsRead), unitsTotal: intOrNull(cov.unitsTotal), unit } : null,
      omitted,
    },
  };
}

/** The version's source document row with every column it has (snake_case), or null. */
export async function loadSourceDocument(db: any, documentId: unknown): Promise<RawRow | null> {
  if (typeof documentId !== "string" || !documentId) return null;
  return firstRow(await db.execute(sql`SELECT to_jsonb(d) AS row FROM curriculum_documents d WHERE d.id = ${documentId}`));
}

export const SOURCE_EXCERPT_MAX_CHARS = 2000;

/**
 * Inert plain text: no control characters (bar newline / tab), no
 * bidirectional overrides, bounded length. The characters themselves are
 * the source's — nothing is interpreted, escaped or "cleaned up" as markup.
 */
export function plainExcerpt(raw: string): string {
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const points = Array.from(cleaned);
  return points.length > SOURCE_EXCERPT_MAX_CHARS ? points.slice(0, SOURCE_EXCERPT_MAX_CHARS).join("") : cleaned;
}

function expandToLines(text: string, start: number, end: number): [number, number] {
  const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const nl = text.indexOf("\n", end);
  return [lineStart, nl === -1 ? text.length : nl];
}

/**
 * The passage of the document's extracted body text an objective's stored
 * anchor points at: an excerpt stored on the anchor, else the anchor's
 * character span (widened to whole lines), else the objective's own wording
 * where it appears verbatim in the text. Null when none of those resolves —
 * the caller reports the excerpt as unavailable instead of inventing one.
 */
export function resolveSourceExcerpt(
  rawAnchor: unknown,
  objectiveText: string,
  extractedText: unknown,
  expectedTextHash?: unknown,
): string | null {
  const a = asObject(rawAnchor);
  if (!a) return null;
  if (typeof a.excerpt === "string" && a.excerpt.trim()) return plainExcerpt(a.excerpt) || null;
  if (typeof extractedText !== "string" || !extractedText.trim()) return null;
  const text = extractedText;
  // The draft records the sha256 of the text it was built from
  // (`provenance.inputHash`). A document re-extracted since then is not the
  // text the anchor points into: quote nothing rather than a stale offset.
  if (
    typeof expectedTextHash === "string" &&
    /^[0-9a-f]{64}$/.test(expectedTextHash) &&
    createHash("sha256").update(text, "utf8").digest("hex") !== expectedTextHash
  ) {
    return null;
  }
  let start = intOrNull(a.charStart);
  let end = intOrNull(a.charEnd);
  if ((start === null || end === null) && typeof a.locator === "string") {
    const m = /^char:(\d+)-(\d+)$/.exec(a.locator.trim());
    if (m) {
      start = Number(m[1]);
      end = Number(m[2]);
    }
  }
  if (start !== null && end !== null && start >= 0 && end > start && end <= text.length) {
    const [s, e] = expandToLines(text, start, end);
    return plainExcerpt(text.slice(s, e)) || null;
  }
  const needle = objectiveText.trim();
  if (needle.length >= 8) {
    const at = text.toLowerCase().indexOf(needle.toLowerCase());
    if (at !== -1) {
      const [s, e] = expandToLines(text, at, at + needle.length);
      return plainExcerpt(text.slice(s, e)) || null;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Optional ingestion columns (written only when they exist)
// ---------------------------------------------------------------------------

let columnProbe: { at: number; columns: Set<string> } | null = null;

/**
 * Which of the optional ingestion content columns exist (`table.column`).
 * Cached briefly; lets a save persist teacher-edited constraints / term
 * labels / stated dates once migration 0392 is applied and stay a no-op
 * before it.
 */
export async function optionalContentColumns(db: any): Promise<Set<string>> {
  if (columnProbe && Date.now() - columnProbe.at < 60_000) return columnProbe.columns;
  const res = await db.execute(sql`
    SELECT table_name || '.' || column_name AS row
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND ((table_name = 'curriculum_version_units'
            AND column_name IN ('term_label', 'source_start_date', 'source_end_date', 'teacher_constraints'))
        OR (table_name = 'curriculum_unit_objectives' AND column_name = 'teacher_constraints'))`);
  const list = Array.isArray(res) ? res : ((res as { rows?: unknown[] } | null)?.rows ?? []);
  const columns = new Set<string>(list.map((r: any) => String(r.row)));
  columnProbe = { at: Date.now(), columns };
  return columns;
}

/** Test seam: forget the cached column probe. */
export function resetOptionalContentColumnsCache(): void {
  columnProbe = null;
}
