/**
 * B06 (2026-09-17 final pack) — the parser-completion bridge.
 *
 * The weekly UI uploads a document and immediately creates a plan; upload
 * enqueues the existing asynchronous parser, but plan creation used to
 * sample the document's extracted text ONCE. Unfinished extraction stranded
 * the plan in NEEDS_CORRECTION with no bridge from the parser back to it.
 *
 * This module is that bridge: when a document's text extraction completes
 * (or terminally fails), every weekly plan that is still WAITING on that
 * document converges — objectives fill from the extracted text with line
 * provenance, state recomputes, and the update is guarded exactly like the
 * teacher-facing transitions:
 *
 *  - only PROCESSING / NEEDS_CORRECTION / CONFLICT rows with EMPTY
 *    objectives are fillable — a teacher's typed corrections are never
 *    overwritten, and a WITHDRAWN/SUPERSEDED plan can never be reactivated
 *    by a late parser (terminal states are excluded by the WHERE clause,
 *    not by an earlier read);
 *  - each row updates under an expected-revision compare-and-set, so a
 *    concurrent correction wins over the parser, never the reverse.
 *
 * Syllabus → classroom alignment (SG07 / SG09):
 *  - an UNREADABLE document never yields objectives. That includes an
 *    extraction whose only "text" is the file's own name (the extractor's
 *    `source: "filename"` fallback): a filename is a hint about the file,
 *    never source text. Such a plan gets `objectives: []` and
 *    `needsCorrection.reason = "extraction_failed"`;
 *  - every objective written here carries a stable `id`
 *    (`assignWeeklyObjectiveIds`), so completion evidence follows the
 *    objective's wording across revisions instead of its array position.
 */
import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { assignWeeklyObjectiveIds, curriculumDocuments, weeklyPlans } from "@aivo/db";
import { gradeForScope, mapWeeklyPlanObjectivesSafe } from "./objective-mapping.js";

export interface PlanObjective {
  orderIndex: number;
  text: string;
  sourceAnchor?: { line: number } | null;
}

export const MAX_OBJECTIVES = 20;
export const MAX_OBJECTIVE_CHARS = 300;

/**
 * B07: administrative metadata is NOT an instructional objective. The audit
 * probe turned "Weekly Lesson Plan", the teacher name and the date into
 * lesson objectives (and the first became the learning focus). These
 * deterministic shape checks reject document headings, dates/week labels,
 * and labelled metadata lines; they never guess at meaning.
 */
const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec";
const ADMIN_LABEL_RE =
  /^(teacher|instructor|tutor|name|grade|class|classroom|subject|school|room|date|week|term|semester|period|prepared by|created by|author)\s*[:\-–]/i;
const HEADING_RE =
  /^(weekly\s+(lesson\s+)?plan|lesson\s+plan|weekly\s+overview|unit\s+plan|plan\s+of\s+the\s+week|weekly\s+planner)\b[\s:.\-–]*$/i;
const DATE_LINE_RE = new RegExp(
  `^(week\\s+of[\\s:]*)?((${MONTHS})[\\s.,]+\\d{1,2}([\\s.,]+\\d{2,4})?|\\d{1,2}[\\/.\\-]\\d{1,2}([\\/.\\-]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2})([\\s]*[\\-–—to]+[\\s]*((${MONTHS})[\\s.,]+\\d{1,2}([\\s.,]+\\d{2,4})?|\\d{1,2}[\\/.\\-]\\d{1,2}([\\/.\\-]\\d{2,4})?|\\d{4}-\\d{2}-\\d{2}))?[\\s.,]*$`,
  "i",
);

export function isAdministrativeLine(text: string): boolean {
  const t = text.trim();
  if (HEADING_RE.test(t)) return true;
  if (ADMIN_LABEL_RE.test(t)) return true;
  if (DATE_LINE_RE.test(t)) return true;
  return false;
}

/**
 * Deterministic, traceable extraction from the document's ALREADY-SCANNED
 * text: credible instructional lines become objectives with line
 * provenance; headings, dates and labelled metadata are excluded (B07).
 * Nothing is inferred or invented — a document with no credible objective
 * lines yields null and the plan asks for objectives instead of shipping a
 * misleading READY built from its own title.
 */
export function objectivesFromExtractedText(text: string | null | undefined): PlanObjective[] | null {
  if (!text || !text.trim()) return null;
  const lines = text
    .split(/\r?\n/)
    .map((l, i) => ({ line: i, text: l.trim() }))
    .filter((l) => l.text.length >= 3)
    .filter((l) => !isAdministrativeLine(l.text));
  if (lines.length === 0) return null;
  return lines.slice(0, MAX_OBJECTIVES).map((l, i) => ({
    orderIndex: i,
    text: l.text.slice(0, MAX_OBJECTIVE_CHARS),
    sourceAnchor: { line: l.line },
  }));
}

/** What a weekly plan may take from a document's extraction. */
export type DocumentSourceText =
  /** Real body text (text layer or OCR). */
  | { state: "readable"; text: string }
  /** Extraction has not finished — not something the teacher owes. */
  | { state: "pending"; text: null }
  /** Nothing readable came out of the file. */
  | { state: "unreadable"; text: null };

/** The extractor's own filename → words rule (`extractSyllabusText`). */
export function filenameAsText(fileName: unknown): string {
  return String(fileName ?? "")
    .replace(/\.[A-Za-z0-9]+$/, "")
    .replace(/[_\-.+]/g, " ");
}

const squash = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Decide what the document's stored extraction is worth as SOURCE TEXT.
 *
 * `extractionSource` is the extractor's own report when the caller has it
 * (`extractSyllabusText(...).source` or `.origin`); `"filename"` / `"none"`
 * mean no body text was read. Without that report the stored row decides: a
 * failed or empty extraction is unreadable, and so is stored "text" that is
 * nothing but the file's name — the fallback the extractor writes when it
 * could not read the body. A long, informative filename is still not a
 * syllabus.
 *
 * `extractionFidelity` / `extractionOrigin` / `extractorVersion` are the
 * ingestion pipeline's own verdict where the row carries them (documents
 * extracted since migration 0396); they are honoured when present and
 * simply absent on older rows.
 */
export function documentSourceText(
  doc: {
    extractedText?: string | null;
    extractionStatus?: string | null;
    parseStatus?: string | null;
    originalFileName?: string | null;
    extractionFidelity?: string | null;
    extractionOrigin?: string | null;
    extractorVersion?: string | null;
  },
  opts: { extractionSource?: string | null } = {},
): DocumentSourceText {
  const unreadable: DocumentSourceText = { state: "unreadable", text: null };
  if (opts.extractionSource === "filename" || opts.extractionSource === "none") return unreadable;
  const text = typeof doc.extractedText === "string" ? doc.extractedText.trim() : "";
  if (doc.extractionStatus === "failed" || doc.extractionStatus === "unreadable") return unreadable;
  if (doc.extractionFidelity === "unreadable" || doc.extractionOrigin === "none") return unreadable;
  if (!text) {
    if (doc.parseStatus === "failed" || doc.extractionStatus === "extracted") return unreadable;
    return { state: "pending", text: null };
  }
  // A row that names its extractor revision stores body text only: there is
  // no filename in it to detect or strip.
  if (doc.extractorVersion) return { state: "readable", text };
  const fileWords = squash(filenameAsText(doc.originalFileName));
  if (fileWords && squash(text) === fileWords) return unreadable;
  return { state: "readable", text: withoutFilenamePrefix(text, doc.originalFileName) };
}

/**
 * The legacy extractor stored `<filename words> <body>` on one line, so the
 * file's name opened the first line of the body and rode into the first
 * objective. Drop exactly that prefix (same words, same case, followed by
 * whitespace) — line numbers are unchanged, so anchors still point at the
 * document.
 */
export function withoutFilenamePrefix(text: string, fileName: unknown): string {
  const prefix = filenameAsText(fileName).trim();
  if (!prefix || !text.startsWith(prefix)) return text;
  const rest = text.slice(prefix.length);
  return /^\s/.test(rest) ? rest.replace(/^[^\S\r\n]+/, "") : text;
}

/** Why a plan still needs the teacher, named exactly (contract §5). */
export type NeedsCorrectionReason = "extraction_failed" | "missing_week" | "missing_objectives";

/**
 * The `needsCorrection` block for a plan: the missing fields plus ONE named
 * reason. An unreadable source outranks the rest (the teacher must know the
 * file gave nothing before being asked to type objectives); a missing week
 * is never inferred from the document or the clock.
 */
export function needsCorrectionFor(
  missing: ReadonlyArray<string>,
  opts: { extractionFailed?: boolean } = {},
): { missing?: string[]; reason?: NeedsCorrectionReason } {
  if (missing.length === 0) return {};
  const reason: NeedsCorrectionReason =
    opts.extractionFailed && missing.includes("objectives")
      ? "extraction_failed"
      : missing.includes("weekOf")
        ? "missing_week"
        : "missing_objectives";
  return { missing: [...missing], reason };
}

export function weeklyPlanFingerprint(args: {
  docSha256: string | null;
  objectives: PlanObjective[] | null;
  weekStart: string | null;
  subject: string;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        doc: args.docSha256,
        objectives: args.objectives?.map((o) => o.text) ?? null,
        weekStart: args.weekStart,
        subject: args.subject,
      }),
    )
    .digest("hex")
    .slice(0, 64);
}

/** The states a parser completion may still fill (never terminal ones). */
const FILLABLE_STATES = ["PROCESSING", "NEEDS_CORRECTION", "CONFLICT"] as const;

export interface BridgeOutcome {
  documentId: string;
  updatedPlanIds: string[];
  /** Plans that still need the teacher (no credible objectives / no week). */
  needsCorrectionPlanIds: string[];
}

/**
 * Converge every plan waiting on `documentId` with the document's CURRENT
 * extraction state. Call after extraction succeeds OR terminally fails —
 * the plan either fills and validates, or asks the teacher for exactly
 * what is still missing (extraction failure is named, never silent).
 */
export async function bridgeDocumentIntoWeeklyPlans(
  db: any,
  documentId: string,
  opts: {
    /** The extractor's `source` for this run, when the caller has it. */
    extractionSource?: string | null;
  } = {},
): Promise<BridgeOutcome> {
  const outcome: BridgeOutcome = { documentId, updatedPlanIds: [], needsCorrectionPlanIds: [] };
  const [doc] = await db
    .select()
    .from(curriculumDocuments)
    .where(eq(curriculumDocuments.id, documentId))
    .limit(1);
  if (!doc) return outcome;

  const source = documentSourceText(doc, opts);
  // Still extracting: nothing to converge yet — the plan keeps waiting.
  if (source.state === "pending") return outcome;
  const extractionFailed = source.state === "unreadable";
  const objectives = source.state === "readable" ? objectivesFromExtractedText(source.text) : null;

  const waiting = await db
    .select()
    .from(weeklyPlans)
    .where(
      and(
        eq(weeklyPlans.documentId, documentId),
        inArray(weeklyPlans.state, [...FILLABLE_STATES]),
        // Only plans that never got objectives — typed/corrected content is
        // the teacher's and outranks the parser.
        sql`jsonb_array_length(${weeklyPlans.objectives}) = 0`,
      ),
    );

  const now = new Date();
  for (const plan of waiting) {
    const missing: string[] = [];
    if (!plan.weekStart) missing.push("weekOf");
    if (!objectives) missing.push("objectives");
    const nextState =
      plan.state === "CONFLICT"
        ? "CONFLICT"
        : missing.length > 0
          ? "NEEDS_CORRECTION"
          : "READY";
    const reason = extractionFailed
      ? "extraction_failed"
      : objectives
        ? "parser_completed"
        : "parser_completed_no_objectives";
    // BX06: parser-filled objectives are mapped to graph skills exactly like
    // typed ones (best effort — a failure stores them `unmapped`).
    const nextRevision = Number(plan.revision) + 1;
    const stored = objectives
      ? assignWeeklyObjectiveIds(
          (
            await mapWeeklyPlanObjectivesSafe(db, {
              tenantId: plan.tenantId ? String(plan.tenantId) : null,
              subject: String(plan.subject),
              grade: await gradeForScope(db, String(plan.scopeType), String(plan.scopeId)),
              objectives,
            })
          ).objectives,
          plan.objectives as unknown[],
          nextRevision,
        )
      : [];
    const [updated] = await db
      .update(weeklyPlans)
      .set({
        objectives: stored,
        state: nextState,
        needsCorrection: needsCorrectionFor(missing, { extractionFailed }),
        sourceFingerprint: weeklyPlanFingerprint({
          docSha256: doc.sha256 ?? null,
          objectives,
          weekStart: plan.weekStart,
          subject: String(plan.subject),
        }),
        revision: nextRevision,
        statusEvents: [
          ...(plan.statusEvents as unknown[]),
          { at: now.toISOString(), from: plan.state, to: nextState, reason },
        ],
        updatedAt: now,
      })
      .where(
        and(
          eq(weeklyPlans.id, plan.id),
          eq(weeklyPlans.revision, Number(plan.revision)),
          inArray(weeklyPlans.state, [...FILLABLE_STATES]),
        ),
      )
      .returning({ id: weeklyPlans.id });
    if (updated) {
      outcome.updatedPlanIds.push(String(updated.id));
      if (nextState === "NEEDS_CORRECTION") outcome.needsCorrectionPlanIds.push(String(updated.id));
    }
  }
  return outcome;
}
