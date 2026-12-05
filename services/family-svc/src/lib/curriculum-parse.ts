/**
 * Curriculum parse-job runner (GEN-ED Curriculum Alignment, ADR 0013).
 *
 * upload → (this) extract text → ai-svc term parser → DRAFT-side curriculum
 * version + units + objectives, review-gated. Jobs live in
 * `curriculum_parse_jobs` with bounded retries and a dead-letter terminal
 * state (outbox mechanics): a poison document never blocks the queue and
 * every failure is visible in the document's parse_status + the platform
 * ingestion console.
 *
 * Source fidelity (syllabus → classroom alignment, SG01–SG04):
 *  - Only the document's BODY text is parsed. A filename is a hint for the
 *    legacy subject matcher and never becomes syllabus text; a document
 *    whose body cannot be read is `unreadable` and produces no version, no
 *    units and no objectives.
 *  - What was read is stored with the document (fidelity, origin, coverage,
 *    omitted regions) and snapshotted on the draft it produced.
 *  - A claimed job holds a lease that a heartbeat renews. A job whose worker
 *    died is reclaimed once the lease expires (bounded by max_attempts).
 *  - The draft tree (version, units, objectives, standards) and the job /
 *    document success are ONE transaction guarded by the lease: there is
 *    either a complete draft and a succeeded job, or neither.
 *
 * AI output is a PROPOSAL only: the produced version lands in NEEDS_REVIEW,
 * standard codes are attached `pending` (validated separately against
 * curriculum-svc; invalid codes block publication), and nothing here can
 * publish or assign. Unit confidence is a deterministic estimate of parse
 * quality (structure completeness) — labeled as such, never an LLM claim.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createHash, randomUUID } from "node:crypto";
import os from "node:os";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import {
  curriculumDocuments,
  curriculumParseJobs,
  curriculumUnitObjectives,
  curriculumObjectiveStandards,
  curriculumRequests,
  curriculumVersionUnits,
  curriculumVersions,
} from "@aivo/db";
import { sendCurriculumParseFailureNotices } from "./curriculum-notify.js";
import { extractSyllabusText, type ExtractedSyllabusText } from "./syllabus-alignment.js";
import {
  buildSourceAnchor,
  cleanCoverage,
  cleanOmitted,
  codePointOffsets,
  inertLine,
  type StoredSourceAnchor,
} from "./source-fidelity.js";
import { readCurriculumDocument, scanForMalware } from "./curriculum-storage.js";
import { bridgeDocumentIntoWeeklyPlans } from "./weekly-plan-parse-bridge.js";
import { dedupeStandardCodes, isFragmentOf, mapCurriculumVersionObjectives } from "./objective-mapping.js";
import { familyRouteLog } from "./route-log.js";

const AI_SVC_URL = process.env.AI_SVC_URL || "http://localhost:3004";
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

const RETRY_BACKOFF_MS = [30_000, 5 * 60_000, 30 * 60_000];

function envMs(name: string, fallback: number, min: number): number {
  const v = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(v) && v >= min ? v : fallback;
}

/** How long a claim lasts without a heartbeat before another worker may take the job. */
const LEASE_MS = () => envMs("CURRICULUM_PARSE_LEASE_MS", 120_000, 1_000);
/** Deadline for the ai-svc term-parser call. */
const PARSE_TIMEOUT_MS = () => envMs("CURRICULUM_PARSE_TIMEOUT_MS", 300_000, 1_000);
/** OCR bounds for one extraction; pages outside them are stored as omitted. */
const OCR_MAX_PAGES = () => envMs("CURRICULUM_OCR_MAX_PAGES", 40, 1);
const OCR_BUDGET_MS = () => envMs("CURRICULUM_OCR_BUDGET_MS", 240_000, 1_000);

const MAX_CONSTRAINTS = 24;
const MAX_CONSTRAINT_CHARS = 400;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** This process's identity as a lease owner. */
const WORKER_ID = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`.slice(0, 128);

/**
 * BX06: per-objective standards when the parser can attribute them. Either
 * a structured `objectives` list, or `objective_standards` aligned by index
 * with `learning_objectives`. Absent both, codes found verbatim inside an
 * objective's text attach to that objective. A unit code no objective
 * claims is never piled onto the first objective: with one objective it is
 * that objective's; with several it is kept as a UNIT-LEVEL code on each
 * (`attribution: 'unit'` evidence) — review-gated, it may only propose and
 * is never the basis of a confirmed mapping.
 */
interface ParsedTermObjective {
  text: string;
  standards_addressed?: string[];
  standard_codes?: string[];
}

/** Code-point offsets into the text sent to the parser. */
interface ParsedSpan {
  char_start: number;
  char_end: number;
}

interface ParsedTermUnit {
  title: string;
  duration_weeks?: number;
  topics?: string[];
  learning_objectives?: string[];
  standards_addressed?: string[];
  key_vocabulary?: string[];
  objectives?: ParsedTermObjective[];
  objective_standards?: string[][];
  /** Index-aligned with `learning_objectives`; null = not placed in the text. */
  objective_anchors?: Array<ParsedSpan | null>;
  /** The teacher's method / material lines for the unit, verbatim. */
  teacher_constraints?: string[];
  source_span?: ParsedSpan | null;
  heading?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  dates_text?: string | null;
}

interface ParsedTerm {
  term_number: number;
  title?: string | null;
  /** The document's own term heading; null/absent when the term is inferred. */
  label?: string | null;
  explicit?: boolean;
  start_date?: string | null;
  end_date?: string | null;
  dates_text?: string | null;
  units: ParsedTermUnit[];
}

export interface ParseTermResult {
  subject?: string | null;
  total_terms: number;
  unit_count: number;
  terms: ParsedTerm[];
  /** BX06 contract E: 'model' (self-hosted aivo model) | 'heuristic'. */
  parse_mode?: string | null;
  /** Legacy label ('llm' | 'heuristic') — read when parse_mode is absent. */
  parser?: string | null;
  /** Why the model path was not taken (e.g. 'self_hosted_unavailable'). */
  llm_skipped_reason?: string | null;
  /** 'explicit' = the document's own terms; 'inferred' = an even split. */
  term_boundaries?: string | null;
  document_constraints?: string[];
  parser_version?: string | null;
  coverage?: {
    chars_total?: number | null;
    chunks_total?: number | null;
    chunks_model?: number | null;
    chunks_heuristic?: number | null;
    omitted?: Array<{ label?: string; reason?: string }>;
  } | null;
}

export type ParseMode = "model" | "heuristic";

/** The stored parse mode for a parser answer; null when it did not say. */
export function parseModeOf(parsed: Pick<ParseTermResult, "parse_mode" | "parser">): ParseMode | null {
  const mode = typeof parsed.parse_mode === "string" ? parsed.parse_mode.trim().toLowerCase() : "";
  if (mode === "model" || mode === "heuristic") return mode;
  const legacy = typeof parsed.parser === "string" ? parsed.parser.trim().toLowerCase() : "";
  if (legacy === "llm" || legacy === "model") return "model";
  if (legacy === "heuristic") return "heuristic";
  return null;
}

function cleanCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const c of raw) {
    const code = typeof c === "string" ? c.trim().slice(0, 64) : "";
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

function codeAppearsIn(text: string, code: string): boolean {
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9.])${escaped}($|[^A-Za-z0-9])`, "i").test(text);
}

export interface DistributedObjective {
  text: string;
  /** The objective's OWN codes (attributed to it by the parser or its text). */
  codes: string[];
  /**
   * Unit codes the parser could not place on one of several objectives:
   * stored on every objective of the unit as `attribution: 'unit'` (so no
   * code is dropped), proposal-only. Present only when non-empty.
   */
  unitCodes?: string[];
}

/**
 * BX06 task 4: the objectives of a parsed unit, each with ITS OWN standard
 * codes. Structured per-objective info wins; then index-aligned
 * `objective_standards`; then codes that appear verbatim in an objective's
 * text. Unattributed codes go to the only objective when there is one, and
 * otherwise become unit-level codes on every objective (never all onto the
 * first objective — BX06 coverage parser gap 3), so no code is dropped.
 */
export function distributeUnitStandards(unit: ParsedTermUnit): DistributedObjective[] {
  return distributeUnitStandardsRaw(unit).map((o) => {
    const codes = dedupeStandardCodes(o.codes);
    const unitCodes = dedupeStandardCodes(o.unitCodes ?? []).filter(
      (c) => !codes.some((own) => own.toLowerCase() === c.toLowerCase() || isFragmentOf(c, own)),
    );
    return unitCodes.length > 0 ? { text: o.text, codes, unitCodes } : { text: o.text, codes };
  });
}

/** Place unit codes no objective claimed (see distributeUnitStandards). */
function placeUnclaimed(objectives: DistributedObjective[], rest: string[]): void {
  if (rest.length === 0 || objectives.length === 0) return;
  if (objectives.length === 1) {
    objectives[0]!.codes.push(...rest);
    return;
  }
  for (const o of objectives) o.unitCodes = [...(o.unitCodes ?? []), ...rest];
}

/**
 * Unit-level codes, deduped (normalised), with every grade-less fragment
 * dropped when the unit also lists its grade-prefixed form: the heuristic
 * parser could emit "NBT.A.1" next to "3.NBT.A.1", and the fragment alone
 * would otherwise land on the unit's first objective as a second,
 * grade-less standard (BX06 coverage defect 1).
 */
function unitCodesOf(unit: ParsedTermUnit): string[] {
  return dedupeStandardCodes(cleanCodes(unit.standards_addressed));
}

function distributeUnitStandardsRaw(unit: ParsedTermUnit): DistributedObjective[] {
  if (Array.isArray(unit.objectives) && unit.objectives.length > 0) {
    const structured: DistributedObjective[] = unit.objectives
      .filter((o) => o && typeof o.text === "string" && o.text.trim())
      .map((o) => ({
        text: o.text.trim(),
        codes: cleanCodes([...(o.standards_addressed ?? []), ...(o.standard_codes ?? [])]),
      }));
    if (structured.length > 0) {
      const attributed = new Set(structured.flatMap((o) => o.codes));
      const rest: string[] = [];
      for (const c of unitCodesOf(unit)) {
        if (attributed.has(c) || [...attributed].some((a) => isFragmentOf(c, a))) continue;
        const owners = structured.filter((o) => codeAppearsIn(o.text, c));
        if (owners.length > 0) for (const o of owners) o.codes.push(c);
        else rest.push(c);
        attributed.add(c);
      }
      placeUnclaimed(structured, rest);
      return structured;
    }
  }
  const raw = unit.learning_objectives ?? [];
  const aligned = Array.isArray(unit.objective_standards) && unit.objective_standards.length === raw.length;
  const objectives: DistributedObjective[] = [];
  raw.forEach((o, i) => {
    if (!o || !o.trim()) return;
    objectives.push({ text: o.trim(), codes: aligned ? cleanCodes(unit.objective_standards![i]) : [] });
  });
  const unitCodes = unitCodesOf(unit);
  if (objectives.length === 0) {
    // A unit that lists standards but no objective sentence keeps its
    // codes: one review-gated objective carrying the unit's own title (the
    // teacher's words, never generated text). Without codes there is
    // nothing to keep and no objective is made up.
    const title = typeof unit.title === "string" ? unit.title.trim() : "";
    if (unitCodes.length > 0 && title) return [{ text: title, codes: unitCodes }];
    return objectives;
  }
  const attributed = new Set(objectives.flatMap((o) => o.codes));
  const rest: string[] = [];
  for (const code of unitCodes) {
    if (attributed.has(code) || [...attributed].some((a) => isFragmentOf(code, a))) continue;
    const owners = objectives.filter((o) => codeAppearsIn(o.text, code));
    if (owners.length > 0) {
      for (const o of owners) o.codes.push(code);
    } else {
      rest.push(code);
    }
    attributed.add(code);
  }
  placeUnclaimed(objectives, rest);
  return objectives;
}

/**
 * Deterministic parse-quality confidence for a unit: how structurally
 * complete the extraction is. NOT a claim about pedagogical correctness —
 * anything under the review threshold renders amber in the review UI.
 */
export function unitConfidence(unit: ParsedTermUnit): number {
  let score = 0.4; // has a title (guaranteed by the parser contract)
  if ((unit.learning_objectives?.length ?? 0) > 0 || (unit.objectives?.length ?? 0) > 0) score += 0.25;
  if ((unit.topics?.length ?? 0) > 0) score += 0.15;
  if ((unit.standards_addressed?.length ?? 0) > 0) score += 0.15;
  if ((unit.duration_weeks ?? 0) > 0) score += 0.05;
  return Math.min(0.95, Math.round(score * 100) / 100);
}

export async function callTermParser(
  text: string,
  subject: string | null,
  termCount: number,
  tenantId: string | null = null,
  timeoutMs: number = PARSE_TIMEOUT_MS(),
): Promise<ParseTermResult> {
  const res = await fetch(`${AI_SVC_URL}/api/ai/curriculum/parse-term`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-auth": INTERNAL_AI_TOKEN,
    },
    body: JSON.stringify({
      text,
      subject: subject || undefined,
      term_count: Math.min(4, Math.max(1, termCount || 1)),
      use_llm: true,
      // CC-07 follow-up: ai-svc attributes hosted spend to the verified tenant;
      // without it the parser falls back to the local heuristic (reported).
      tenant_id: tenantId ?? undefined,
    }),
    // A parser that never answers must not hold the job forever.
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`parse-term ${res.status}`);
  }
  return (await res.json()) as ParseTermResult;
}

/**
 * Enqueue (idempotently) a parse job for a document. The idempotency key is
 * UNIQUE (migration 0403), so concurrent enqueues for the same content
 * collapse to one row: the loser of the race gets the winner's job id.
 */
export async function enqueueParseJob(
  db: any,
  input: {
    documentId: string;
    tenantId: string | null;
    sha256: string;
    requestedBy: string | null;
  },
): Promise<{ jobId: string | null; deduped: boolean }> {
  const idempotencyKey = `parse|${input.documentId}|${input.sha256}`.slice(0, 128);
  const [row] = await db
    .insert(curriculumParseJobs)
    .values({
      documentId: input.documentId,
      tenantId: input.tenantId,
      idempotencyKey,
      status: "pending",
      requestedBy: input.requestedBy,
    })
    .onConflictDoNothing({ target: curriculumParseJobs.idempotencyKey })
    .returning({ id: curriculumParseJobs.id });
  if (!row) {
    const [existing] = await db
      .select({ id: curriculumParseJobs.id })
      .from(curriculumParseJobs)
      .where(eq(curriculumParseJobs.idempotencyKey, idempotencyKey))
      .limit(1);
    return { jobId: existing?.id ?? null, deduped: true };
  }
  await db
    .update(curriculumDocuments)
    .set({ parseStatus: "queued", updatedAt: new Date() })
    .where(eq(curriculumDocuments.id, input.documentId));
  return { jobId: row.id, deduped: false };
}

/**
 * The body of a row extracted before the filename was kept out of
 * `extracted_text` (it was stored as "<filename words> <body>"). Returns
 * the body alone; "" when the stored text was nothing but the filename.
 */
export function legacyBodyText(extractedText: string, originalFileName: string): string {
  const hint = originalFileName.replace(/\.[A-Za-z0-9]+$/, "").replace(/[_\-.+]/g, " ");
  const text = extractedText.trim();
  if (!hint.trim()) return text;
  if (text === hint.trim()) return "";
  return text.startsWith(`${hint} `) ? text.slice(hint.length + 1).trim() : text;
}

function cleanConstraints(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const line = inertLine(item, MAX_CONSTRAINT_CHARS);
    if (line && !out.includes(line)) out.push(line);
    if (out.length >= MAX_CONSTRAINTS) break;
  }
  return out;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return null;
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? null : value;
}

const collapse = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Turns the parser's spans into stored anchors, checked against the text
 * itself: an objective anchor is kept only when the text at that span IS the
 * objective (ignoring case / spacing). A span that does not check out is
 * dropped — an anchor is never guessed.
 */
function anchorBuilder(text: string, paged: boolean) {
  const toUtf16 = codePointOffsets(text);
  const span = (raw: ParsedSpan | null | undefined): [number, number] | null => {
    if (!raw || !Number.isInteger(raw.char_start) || !Number.isInteger(raw.char_end)) return null;
    const start = toUtf16(raw.char_start);
    const end = toUtf16(raw.char_end);
    return start >= 0 && end > start && end <= text.length ? [start, end] : null;
  };
  return {
    unit(raw: ParsedSpan | null | undefined, label: string): StoredSourceAnchor | null {
      const s = span(raw);
      return s ? buildSourceAnchor(text, s[0], s[1], label, paged) : null;
    },
    objective(raw: ParsedSpan | null | undefined, objectiveText: string, label: string): StoredSourceAnchor | null {
      const s = span(raw);
      if (!s || collapse(text.slice(s[0], s[1])) !== collapse(objectiveText)) return null;
      return buildSourceAnchor(text, s[0], s[1], label, paged);
    },
  };
}

export interface ParseRunOptions {
  /** Lease owner id (defaults to this process). */
  workerId?: string;
  leaseMs?: number;
  /** Extraction boundary (tests inject an OCR-free / failing extractor). */
  extract?: typeof extractSyllabusText;
  /** Scanner boundary (tests inject deterministic scan verdicts). */
  scan?: typeof scanForMalware;
  /** Called after the parser answered, before the draft tree is committed. */
  beforeCommit?: () => Promise<void> | void;
  /**
   * Claim only jobs of these tenants. Omitted (every production caller): any
   * due job. A suite on a shared or reused database passes its own tenants,
   * so a job another suite or a killed run left due is neither parsed
   * through its stub nor counted against it.
   */
  tenantIds?: readonly string[];
}

export type ParseRunResult =
  | { ran: false }
  | {
      ran: true;
      jobId: string;
      /** `lease_lost`: another worker took the job; this run wrote nothing. */
      outcome: "succeeded" | "retry" | "dead_letter" | "lease_lost";
      versionId?: string;
      error?: string;
    };

/**
 * Run one due parse job (if any). Returns what happened so callers/tests can
 * assert; a scheduler or the post-upload kick loops it. Claim-by-update
 * keeps two replicas off the same job without table locks; the claim is a
 * lease, so a `running` job whose worker died is picked up again here once
 * the lease expires.
 */
export async function runOneParseJob(
  db: any,
  now: Date = new Date(),
  opts: ParseRunOptions = {},
): Promise<ParseRunResult> {
  const workerId = (opts.workerId ?? WORKER_ID).slice(0, 128);
  const leaseMs = opts.leaseMs ?? LEASE_MS();
  const [due] = await db
    .select()
    .from(curriculumParseJobs)
    .where(
      and(
        opts.tenantIds
          ? opts.tenantIds.length > 0
            ? inArray(curriculumParseJobs.tenantId, [...opts.tenantIds])
            : sql`FALSE`
          : undefined,
        or(
          and(eq(curriculumParseJobs.status, "pending"), lte(curriculumParseJobs.nextAttemptAt, now)),
          // A claimed job whose lease ran out (or, for rows claimed before
          // leases existed, that has not moved for a whole lease).
          and(
            eq(curriculumParseJobs.status, "running"),
            or(
              lte(curriculumParseJobs.leaseExpiresAt, now),
              and(isNull(curriculumParseJobs.leaseExpiresAt), lte(curriculumParseJobs.updatedAt, new Date(now.getTime() - leaseMs))),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(curriculumParseJobs.nextAttemptAt))
    .limit(1);
  if (!due) return { ran: false };
  const reclaimed = due.status === "running";
  // Compare-and-set on what was read: only one replica wins this row.
  const stillAsRead = and(
    eq(curriculumParseJobs.id, due.id),
    eq(curriculumParseJobs.status, due.status),
    eq(curriculumParseJobs.attempts, due.attempts),
    due.leaseOwner ? eq(curriculumParseJobs.leaseOwner, due.leaseOwner) : isNull(curriculumParseJobs.leaseOwner),
  );

  // An error text can quote the offending value (a NUL byte Postgres refuses,
  // source text): store it as one inert line so recording a failure cannot fail.
  const failDocument = async (rawMessage: string, dead: boolean, stage: "extract" | "parse", extra: Record<string, unknown> = {}) => {
    const message = inertLine(rawMessage, 500) || "parse_error";
    await db
      .update(curriculumDocuments)
      .set({
        parseStatus: dead ? "failed" : "queued",
        errorMeta: {
          code: stage === "extract" ? "extraction_unreadable" : "parse_failed",
          message: message.slice(0, 500),
          stage,
        },
        ...extra,
        updatedAt: new Date(),
      })
      .where(eq(curriculumDocuments.id, due.documentId));
    if (dead) {
      // B06: plans waiting on this document must not wait forever — a
      // terminally failed extraction converges them to NEEDS_CORRECTION
      // naming the failure (never a silent PROCESSING strand).
      await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);
      await sendCurriculumParseFailureNotices(db, familyRouteLog.logger, {
        documentId: String(due.documentId),
      }).catch((err) =>
        familyRouteLog.logger.warn({ err: (err as Error).message, documentId: due.documentId }, "parse failure notification failed"),
      );
    }
  };

  if (reclaimed && (due.attempts as number) >= (due.maxAttempts ?? 3)) {
    // The worker died on the last allowed attempt: dead-letter, visibly.
    const dead = await db
      .update(curriculumParseJobs)
      .set({
        status: "dead_letter",
        lastError: "lease_expired",
        leaseOwner: null,
        leaseExpiresAt: null,
        nextAttemptAt: now,
        updatedAt: new Date(),
      })
      .where(stillAsRead)
      .returning({ id: curriculumParseJobs.id });
    if (dead.length === 0) return { ran: false };
    await failDocument("lease_expired", true, "parse");
    return { ran: true, jobId: due.id, outcome: "dead_letter", error: "lease_expired" };
  }

  const claimed = await db
    .update(curriculumParseJobs)
    .set({
      status: "running",
      attempts: sql`${curriculumParseJobs.attempts} + 1`,
      leaseOwner: workerId,
      leaseExpiresAt: new Date(now.getTime() + leaseMs),
      heartbeatAt: now,
      ...(reclaimed ? { lastError: "lease_expired_reclaimed" } : {}),
      updatedAt: now,
    })
    .where(stillAsRead)
    .returning({ id: curriculumParseJobs.id, attempts: curriculumParseJobs.attempts });
  if (claimed.length === 0) return { ran: false };
  const attempts = claimed[0].attempts as number;

  const holdsLease = and(
    eq(curriculumParseJobs.id, due.id),
    eq(curriculumParseJobs.status, "running"),
    eq(curriculumParseJobs.leaseOwner, workerId),
  );
  let leaseLost = false;
  const heartbeat = setInterval(
    () => {
      const at = new Date();
      db.update(curriculumParseJobs)
        .set({ heartbeatAt: at, leaseExpiresAt: new Date(at.getTime() + leaseMs) })
        .where(holdsLease)
        .returning({ id: curriculumParseJobs.id })
        .then(
          (rows: unknown[]) => {
            if (rows.length === 0) leaseLost = true;
          },
          () => undefined, // a missed beat is retried on the next tick
        );
    },
    Math.max(250, Math.floor(leaseMs / 3)),
  );
  heartbeat.unref();
  const lost = { ran: true as const, jobId: due.id as string, outcome: "lease_lost" as const };

  const fail = async (
    message: string,
    o: { terminal?: boolean; stage?: "extract" | "parse"; document?: (dead: boolean) => Record<string, unknown> } = {},
  ): Promise<ParseRunResult> => {
    const dead = o.terminal === true || attempts >= (due.maxAttempts ?? 3);
    message = inertLine(message, 2000) || "parse_error";
    const released = await db
      .update(curriculumParseJobs)
      .set({
        status: dead ? "dead_letter" : "pending",
        lastError: message.slice(0, 2000),
        nextAttemptAt: dead
          ? now
          : new Date(now.getTime() + (RETRY_BACKOFF_MS[Math.min(attempts - 1, RETRY_BACKOFF_MS.length - 1)] ?? 60_000)),
        leaseOwner: null,
        leaseExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(holdsLease)
      .returning({ id: curriculumParseJobs.id });
    // Another worker holds the job now: its outcome stands, not this one.
    if (released.length === 0) return lost;
    await failDocument(message, dead, o.stage ?? "parse", o.document?.(dead) ?? {});
    return { ran: true, jobId: due.id, outcome: dead ? "dead_letter" : "retry", error: message };
  };

  try {
    const [doc] = await db
      .select()
      .from(curriculumDocuments)
      .where(eq(curriculumDocuments.id, due.documentId));
    if (!doc) return await fail("document_missing");
    if (doc.malwareScanStatus === "infected") return await fail("document_infected");
    const scanRequired = process.env.NODE_ENV === "production" || process.env.CURRICULUM_AV_REQUIRED === "true";
    if (scanRequired && doc.malwareScanStatus !== "clean") {
      let scanVerdict: "clean" | "infected" | "unavailable" = "unavailable";
      let body: Buffer | null;
      try {
        body = await readCurriculumDocument(doc.storageKey);
      } catch {
        return await fail("document_read_failed");
      }
      if (!body) {
        return await fail("stored_file_missing", {
          terminal: true,
          document: () => ({
            errorMeta: {
              code: "stored_file_missing",
              message: "Stored curriculum file is missing.",
              stage: "scan",
            },
          }),
        });
      }
      try {
        scanVerdict = await (opts.scan ?? scanForMalware)(body);
      } catch {
        scanVerdict = "unavailable";
      }
      if (leaseLost) return lost;
      if (scanVerdict === "unavailable") {
        const released = await db
          .update(curriculumParseJobs)
          .set({
            status: "pending",
            attempts: due.attempts,
            lastError: "scanner_unavailable",
            nextAttemptAt: new Date(now.getTime() + RETRY_BACKOFF_MS[0]!),
            leaseOwner: null,
            leaseExpiresAt: null,
            heartbeatAt: null,
            updatedAt: new Date(),
          })
          .where(holdsLease)
          .returning({ id: curriculumParseJobs.id });
        if (released.length === 0) return lost;
        await db
          .update(curriculumDocuments)
          .set({
            parseStatus: "scan_pending",
            errorMeta: { code: "av_unavailable", message: "Malware scanner unavailable.", stage: "scan" },
            updatedAt: new Date(),
          })
          .where(eq(curriculumDocuments.id, due.documentId));
        familyRouteLog.logger.error(
          { documentId: due.documentId, tenantId: due.tenantId, jobId: due.id },
          "curriculum malware scan unavailable; parse held",
        );
        return { ran: true, jobId: due.id, outcome: "retry", error: "scanner_unavailable" };
      }
      await db
        .update(curriculumDocuments)
        .set({ malwareScanStatus: scanVerdict, updatedAt: new Date() })
        .where(eq(curriculumDocuments.id, due.documentId));
      if (scanVerdict === "infected") {
        doc.malwareScanStatus = "infected";
        return await fail("document_infected");
      }
    }

    await db
      .update(curriculumDocuments)
      .set({ parseStatus: "parsing", updatedAt: new Date() })
      .where(eq(curriculumDocuments.id, due.documentId));

    // Extract (or reuse) the document's BODY text. A measured extraction is
    // reused; a row from before fidelity was recorded is read again from the
    // stored file so its coverage is measured and the filename is kept out.
    let text: string = doc.extractionFidelity && doc.extractionFidelity !== "unknown" ? doc.extractedText || "" : "";
    let extraction: Pick<ExtractedSyllabusText, "status" | "origin" | "coverage" | "omitted" | "extractorVersion"> = {
      status: doc.extractionFidelity ?? "unknown",
      origin: doc.extractionOrigin ?? "none",
      coverage: cleanCoverage(doc.extractionCoverage),
      omitted: cleanOmitted(doc.extractionOmitted),
      extractorVersion: doc.extractorVersion ?? "",
    };
    if (!text) {
      const body = await readCurriculumDocument(doc.storageKey);
      const legacy = doc.extractedText ? legacyBodyText(String(doc.extractedText), String(doc.originalFileName)) : "";
      if (!body && !legacy) return await fail("document_body_unreadable");
      if (body) {
        const extracted = await (opts.extract ?? extractSyllabusText)(body, doc.mimeType, doc.originalFileName, {
          maxOcrPages: OCR_MAX_PAGES(),
          ocrBudgetMs: OCR_BUDGET_MS(),
          ocrTextlessPages: true,
        });
        extraction = extracted;
        text = extracted.status === "unreadable" ? "" : extracted.bodyText;
        if (!text) {
          // Unreadable: no text is stored and nothing is parsed, so no unit
          // or objective can come from this document. Terminal unless a tool
          // failure makes another attempt worthwhile.
          const reason = extracted.omitted[0]?.reason ?? "no_text_found";
          return await fail(`extraction_unreadable:${reason}`, {
            terminal: !extracted.retryable,
            stage: "extract",
            document: (dead) => ({
              extractedText: null,
              extractionStatus: dead ? "failed" : "pending",
              extractionFidelity: dead ? "unreadable" : "unknown",
              extractionOrigin: "none",
              extractionCoverage: extracted.coverage,
              extractionOmitted: extracted.omitted,
              extractorVersion: extracted.extractorVersion,
            }),
          });
        }
      } else {
        // The stored file is gone; the earlier extraction minus its filename
        // prefix is all there is. Its coverage stays unknown.
        text = legacy;
      }
      await db
        .update(curriculumDocuments)
        .set({
          extractedText: text,
          extractionStatus: "extracted",
          extractionFidelity: extraction.status,
          extractionOrigin: body ? extraction.origin : null,
          extractionCoverage: extraction.coverage,
          extractionOmitted: extraction.omitted,
          extractorVersion: body ? extraction.extractorVersion : null,
          updatedAt: new Date(),
        })
        .where(eq(curriculumDocuments.id, due.documentId));
      // B06: the durable extraction just landed — converge every weekly
      // plan created against this document while it was still extracting.
      await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);
    }
    if (!text || text.length < 20) return await fail("extraction_empty", { stage: "extract" });
    if (leaseLost) return lost;

    const meta = (due.resultMeta ?? {}) as Record<string, any>;
    const parsed = await callTermParser(
      text,
      (meta.subject as string) || null,
      Number(meta.termCount) || 1,
      doc.tenantId ?? null,
    );
    if (!parsed.terms?.length || !parsed.unit_count) return await fail("parse_no_units");
    await opts.beforeCommit?.();

    const subject = (meta.subject as string) || parsed.subject || "other";
    const anchors = anchorBuilder(text, extraction.coverage?.unit === "page");
    const inputHash = createHash("sha256").update(text, "utf8").digest("hex");
    const parseOmitted = cleanOmitted(parsed.coverage?.omitted);
    const versionId = randomUUID();

    // ONE transaction: the whole draft tree and the job/document success
    // commit together or not at all. Its first statement re-checks (and row
    // locks) the lease, so a job another worker reclaimed writes nothing.
    const committed = await db.transaction(async (tx: any) => {
      const held = await tx
        .update(curriculumParseJobs)
        .set({ heartbeatAt: new Date() })
        .where(holdsLease)
        .returning({ id: curriculumParseJobs.id });
      if (held.length === 0) return false;

      await tx.insert(curriculumVersions).values({
        id: versionId,
        sourceId: doc.sourceId,
        tenantId: doc.tenantId,
        documentId: doc.id,
        title: (meta.title as string) || doc.originalFileName,
        academicYear: (meta.academicYear as string) || null,
        subject,
        gradeLevel: (meta.gradeLevel as string) || null,
        term: (meta.term as string) || null,
        termCount: parsed.total_terms || 1,
        status: "NEEDS_REVIEW",
        versionNumber: 1,
        // BX06 contract E: which parser path produced the draft, surfaced
        // to the teacher review screen.
        parseMode: parseModeOf(parsed),
        provenance: {
          parser: "ai_svc_term_syllabus",
          documentId: doc.id,
          parseJobId: due.id,
          unitCount: parsed.unit_count,
          curriculumRequestId: (meta.curriculumRequestId as string) || null,
          llmSkippedReason:
            typeof parsed.llm_skipped_reason === "string" ? parsed.llm_skipped_reason.slice(0, 64) : null,
          // What this draft was built from. `inputHash` is the sha256 of the
          // extracted text the anchors' offsets index.
          inputHash,
          parserVersion: inertLine(parsed.parser_version, 64) || null,
          extractorVersion: extraction.extractorVersion || null,
          extraction: {
            status: extraction.status,
            origin: extraction.origin,
            coverage: extraction.coverage,
            omitted: extraction.omitted,
          },
          // 'explicit' = the terms the document states; never re-balanced.
          termBoundaries: ["explicit", "inferred", "single"].includes(String(parsed.term_boundaries))
            ? parsed.term_boundaries
            : null,
          terms: parsed.terms.map((t) => ({
            termNumber: t.term_number || 1,
            label: t.explicit ? inertLine(t.label, 160) || null : null,
            startDate: isoDate(t.start_date),
            endDate: isoDate(t.end_date),
            datesText: inertLine(t.dates_text, 120) || null,
          })),
          documentConstraints: cleanConstraints(parsed.document_constraints),
          parseCoverage: {
            chunksTotal: parsed.coverage?.chunks_total ?? null,
            chunksModel: parsed.coverage?.chunks_model ?? null,
            chunksHeuristic: parsed.coverage?.chunks_heuristic ?? null,
            omitted: parseOmitted,
          },
        },
        createdBy: due.requestedBy ?? doc.uploadedBy,
      });

      let orderAcross = 0;
      for (const term of parsed.terms) {
        const termLabel = term.explicit ? inertLine(term.label, 160) || null : null;
        let order = 0;
        for (const unit of term.units ?? []) {
          const confidence = unitConfidence(unit);
          const unitId = randomUUID();
          const title = (unit.title || `Unit ${++orderAcross}`).slice(0, 255);
          const heading = inertLine(unit.heading, 160) || inertLine(title, 160);
          const startDate = isoDate(unit.start_date);
          const endDate = isoDate(unit.end_date);
          const unitConstraints = cleanConstraints(unit.teacher_constraints);
          await tx.insert(curriculumVersionUnits).values({
            id: unitId,
            versionId,
            termNumber: term.term_number || 1,
            orderIndex: order++,
            title,
            durationWeeks: Math.max(1, Number(unit.duration_weeks) || 1),
            topics: unit.topics ?? [],
            vocabulary: unit.key_vocabulary ?? [],
            confidence,
            sourceAnchor: anchors.unit(unit.source_span, heading) ?? {},
            termLabel,
            sourceStartDate: startDate,
            sourceEndDate: endDate && startDate && endDate >= startDate ? endDate : null,
            teacherConstraints: unitConstraints,
          });
          // Where the parser placed each objective, by its text.
          const placed = new Map<string, ParsedSpan | null>();
          (unit.learning_objectives ?? []).forEach((o, i) => {
            const key = typeof o === "string" ? o.trim() : "";
            if (key && !placed.has(key)) placed.set(key, unit.objective_anchors?.[i] ?? null);
          });
          // BX06: each objective keeps ITS OWN parsed standard codes (pending
          // until validated against curriculum-svc in the review flow;
          // publishing is blocked while any code is invalid/pending-unresolved).
          const objectives = distributeUnitStandards(unit);
          const objectiveRows = objectives.map((o, i) => ({
            id: randomUUID(),
            unitId,
            orderIndex: i,
            objectiveText: o.text.slice(0, 4000),
            confidence,
            sourceAnchor: anchors.objective(placed.get(o.text), o.text, heading),
            // The unit's method / material lines bind each of its objectives.
            teacherConstraints: unitConstraints,
          }));
          if (objectiveRows.length > 0) await tx.insert(curriculumUnitObjectives).values(objectiveRows);
          const standardRows = objectives.flatMap((o, i) => [
            ...o.codes.map((code) => ({
              objectiveId: objectiveRows[i]!.id,
              standardCode: code.slice(0, 64),
              validationStatus: "pending",
            })),
            // Unit codes the parser could not place on one objective: kept
            // (review-gated) but marked, so they only ever propose.
            ...(o.unitCodes ?? []).map((code) => ({
              objectiveId: objectiveRows[i]!.id,
              standardCode: code.slice(0, 64),
              validationStatus: "pending",
              validationEvidence: { attribution: "unit" },
            })),
          ]);
          if (standardRows.length > 0) await tx.insert(curriculumObjectiveStandards).values(standardRows);
        }
      }

      await tx
        .update(curriculumParseJobs)
        .set({
          status: "succeeded",
          resultVersionId: versionId,
          resultMeta: {
            ...meta,
            unitCount: parsed.unit_count,
            meanConfidence: null,
            inputHash,
            parserVersion: inertLine(parsed.parser_version, 64) || null,
            extractionStatus: extraction.status,
          },
          leaseOwner: null,
          leaseExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(curriculumParseJobs.id, due.id));
      await tx
        .update(curriculumDocuments)
        .set({ parseStatus: "parsed", errorMeta: {}, updatedAt: new Date() })
        .where(eq(curriculumDocuments.id, due.documentId));
      if (typeof meta.curriculumRequestId === "string") {
        const [linkedRequest] = await tx
          .select()
          .from(curriculumRequests)
          .where(
            and(
              eq(curriculumRequests.id, meta.curriculumRequestId),
              eq(curriculumRequests.linkedDocumentId, due.documentId),
              eq(curriculumRequests.status, "IN_PROGRESS"),
            ),
          )
          .for("update");
        if (linkedRequest) {
          const events = Array.isArray(linkedRequest.statusEvents) ? linkedRequest.statusEvents : [];
          await tx
            .update(curriculumRequests)
            .set({
              status: "NEEDS_REVIEW",
              linkedVersionId: versionId,
              statusEvents: [
                ...events,
                {
                  at: new Date().toISOString(),
                  from: linkedRequest.status,
                  to: "NEEDS_REVIEW",
                  actorId: due.requestedBy ?? doc.uploadedBy,
                },
              ],
              updatedAt: new Date(),
            } as any)
            .where(eq(curriculumRequests.id, linkedRequest.id));
        }
      }
      return true;
    });
    if (!committed) return lost;

    // B06: idempotent — fills only still-empty waiting plans.
    await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);
    const [version] = await db
      .select({
        id: curriculumVersions.id,
        tenantId: curriculumVersions.tenantId,
        subject: curriculumVersions.subject,
        gradeLevel: curriculumVersions.gradeLevel,
      })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, versionId))
      .limit(1);
    if (version) {
      await mapCurriculumVersionObjectives(db, {
        versionId: version.id,
        tenantId: version.tenantId,
        subject: version.subject,
        grade: version.gradeLevel,
      }).catch((err) =>
        familyRouteLog.logger.warn({ err: (err as Error).message, versionId }, "parse-time curriculum mapping failed"),
      );
    }

    return { ran: true, jobId: due.id, outcome: "succeeded", versionId };
  } catch (err) {
    const e = err as Error;
    return await fail(e.name === "TimeoutError" || e.name === "AbortError" ? "parse_timeout" : e.message || "parse_error");
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Prompt drain kick after an enqueue: reduces latency to first parse while
 * the durable job row + the boot-time sweep remain the real delivery
 * contract (a missed kick is always recovered by the sweep).
 */
export function kickParseQueue(db: any, log: { warn: (o: unknown, m?: string) => void }): void {
  setImmediate(() => {
    runOneParseJob(db).catch((err) => log.warn({ err: (err as Error).message }, "parse kick failed"));
  });
}
