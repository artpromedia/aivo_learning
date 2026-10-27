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
 * AI output is a PROPOSAL only: the produced version lands in NEEDS_REVIEW,
 * standard codes are attached `pending` (validated separately against
 * curriculum-svc; invalid codes block publication), and nothing here can
 * publish or assign. Unit confidence is a deterministic estimate of parse
 * quality (structure completeness) — labeled as such, never an LLM claim.
 */
import { and, asc, eq, lte, sql } from "drizzle-orm";
import {
  curriculumDocuments,
  curriculumParseJobs,
  curriculumUnitObjectives,
  curriculumObjectiveStandards,
  curriculumVersionUnits,
  curriculumVersions,
} from "@aivo/db";
import { extractSyllabusText } from "./syllabus-alignment.js";
import { readCurriculumDocument } from "./curriculum-storage.js";
import { bridgeDocumentIntoWeeklyPlans } from "./weekly-plan-parse-bridge.js";
import { dedupeStandardCodes, isFragmentOf } from "./objective-mapping.js";

const AI_SVC_URL = process.env.AI_SVC_URL || "http://localhost:3004";
const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || "dev-tutor-svc-internal";

const RETRY_BACKOFF_MS = [30_000, 5 * 60_000, 30 * 60_000];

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

interface ParsedTermUnit {
  title: string;
  duration_weeks?: number;
  topics?: string[];
  learning_objectives?: string[];
  standards_addressed?: string[];
  key_vocabulary?: string[];
  objectives?: ParsedTermObjective[];
  objective_standards?: string[][];
}

interface ParsedTerm {
  term_number: number;
  title?: string | null;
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
  });
  if (!res.ok) {
    throw new Error(`parse-term ${res.status}`);
  }
  return (await res.json()) as ParseTermResult;
}

/**
 * Enqueue (idempotently) a parse job for a document. Duplicate enqueues for
 * the same content are no-ops thanks to the idempotency key.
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
  const existing = await db
    .select({ id: curriculumParseJobs.id })
    .from(curriculumParseJobs)
    .where(eq(curriculumParseJobs.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing.length > 0) return { jobId: existing[0].id, deduped: true };
  const [row] = await db
    .insert(curriculumParseJobs)
    .values({
      documentId: input.documentId,
      tenantId: input.tenantId,
      idempotencyKey,
      status: "pending",
      requestedBy: input.requestedBy,
    })
    .returning({ id: curriculumParseJobs.id });
  await db
    .update(curriculumDocuments)
    .set({ parseStatus: "queued", updatedAt: new Date() })
    .where(eq(curriculumDocuments.id, input.documentId));
  return { jobId: row?.id ?? null, deduped: false };
}

/**
 * Run one due parse job (if any). Returns what happened so callers/tests can
 * assert; a scheduler or the post-upload kick loops it. Claim-by-update
 * keeps two replicas off the same job without table locks.
 */
export async function runOneParseJob(
  db: any,
  now: Date = new Date(),
): Promise<
  | { ran: false }
  | { ran: true; jobId: string; outcome: "succeeded" | "retry" | "dead_letter"; versionId?: string; error?: string }
> {
  const [due] = await db
    .select()
    .from(curriculumParseJobs)
    .where(and(eq(curriculumParseJobs.status, "pending"), lte(curriculumParseJobs.nextAttemptAt, now)))
    .orderBy(asc(curriculumParseJobs.nextAttemptAt))
    .limit(1);
  if (!due) return { ran: false };

  const claimed = await db
    .update(curriculumParseJobs)
    .set({ status: "running", attempts: sql`${curriculumParseJobs.attempts} + 1`, updatedAt: now })
    .where(and(eq(curriculumParseJobs.id, due.id), eq(curriculumParseJobs.status, "pending")))
    .returning({ id: curriculumParseJobs.id, attempts: curriculumParseJobs.attempts });
  if (claimed.length === 0) return { ran: false };
  const attempts = claimed[0].attempts as number;

  const fail = async (message: string) => {
    const dead = attempts >= (due.maxAttempts ?? 3);
    await db
      .update(curriculumParseJobs)
      .set({
        status: dead ? "dead_letter" : "pending",
        lastError: message.slice(0, 2000),
        nextAttemptAt: dead
          ? now
          : new Date(now.getTime() + (RETRY_BACKOFF_MS[Math.min(attempts - 1, RETRY_BACKOFF_MS.length - 1)] ?? 60_000)),
        updatedAt: new Date(),
      })
      .where(eq(curriculumParseJobs.id, due.id));
    await db
      .update(curriculumDocuments)
      .set({
        parseStatus: dead ? "failed" : "queued",
        errorMeta: { code: "parse_failed", message: message.slice(0, 500), stage: "parse" },
        updatedAt: new Date(),
      })
      .where(eq(curriculumDocuments.id, due.documentId));
    if (dead) {
      // B06: plans waiting on this document must not wait forever — a
      // terminally failed extraction converges them to NEEDS_CORRECTION
      // naming the failure (never a silent PROCESSING strand).
      await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);
    }
    return { ran: true as const, jobId: due.id as string, outcome: dead ? ("dead_letter" as const) : ("retry" as const), error: message };
  };

  const [doc] = await db
    .select()
    .from(curriculumDocuments)
    .where(eq(curriculumDocuments.id, due.documentId));
  if (!doc) return fail("document_missing");
  if (doc.malwareScanStatus === "infected") return fail("document_infected");

  try {
    await db
      .update(curriculumDocuments)
      .set({ parseStatus: "parsing", updatedAt: new Date() })
      .where(eq(curriculumDocuments.id, due.documentId));

    // Extract (or reuse) the safe text body.
    let text: string = doc.extractedText || "";
    if (!text) {
      const body = await readCurriculumDocument(doc.storageKey);
      if (!body) return fail("document_body_unreadable");
      const extracted = await extractSyllabusText(body, doc.mimeType, doc.originalFileName);
      text = (extracted?.text || "").trim();
      await db
        .update(curriculumDocuments)
        .set({
          extractedText: text || null,
          extractionStatus: text ? "extracted" : "failed",
          updatedAt: new Date(),
        })
        .where(eq(curriculumDocuments.id, due.documentId));
      if (text) {
        // B06: the durable extraction just landed — converge every weekly
        // plan created against this document while it was still extracting.
        await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);
      }
    }
    if (!text || text.length < 20) return fail("extraction_empty");

    const meta = (due.resultMeta ?? {}) as Record<string, any>;
    const parsed = await callTermParser(
      text,
      (meta.subject as string) || null,
      Number(meta.termCount) || 1,
      doc.tenantId ?? null,
    );
    if (!parsed.terms?.length || !parsed.unit_count) return fail("parse_no_units");

    const subject = (meta.subject as string) || parsed.subject || "other";
    const [version] = await db
      .insert(curriculumVersions)
      .values({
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
        },
        createdBy: due.requestedBy ?? doc.uploadedBy,
      })
      .returning();

    let orderAcross = 0;
    for (const term of parsed.terms) {
      let order = 0;
      for (const unit of term.units ?? []) {
        const confidence = unitConfidence(unit);
        const [unitRow] = await db
          .insert(curriculumVersionUnits)
          .values({
            versionId: version.id,
            termNumber: term.term_number || 1,
            orderIndex: order++,
            title: (unit.title || `Unit ${++orderAcross}`).slice(0, 255),
            durationWeeks: Math.max(1, Number(unit.duration_weeks) || 1),
            topics: unit.topics ?? [],
            vocabulary: unit.key_vocabulary ?? [],
            confidence,
          })
          .returning({ id: curriculumVersionUnits.id });
        // BX06: each objective keeps ITS OWN parsed standard codes (pending
        // until validated against curriculum-svc in the review flow;
        // publishing is blocked while any code is invalid/pending-unresolved).
        const objectives = distributeUnitStandards(unit);
        for (let i = 0; i < objectives.length; i++) {
          const [obj] = await db
            .insert(curriculumUnitObjectives)
            .values({
              unitId: unitRow.id,
              orderIndex: i,
              objectiveText: objectives[i]!.text.slice(0, 4000),
              confidence,
            })
            .returning({ id: curriculumUnitObjectives.id });
          for (const code of objectives[i]!.codes) {
            await db.insert(curriculumObjectiveStandards).values({
              objectiveId: obj.id,
              standardCode: code.slice(0, 64),
              validationStatus: "pending",
            });
          }
          // Unit codes the parser could not place on one objective: kept
          // (review-gated) but marked, so they only ever propose.
          for (const code of objectives[i]!.unitCodes ?? []) {
            await db.insert(curriculumObjectiveStandards).values({
              objectiveId: obj.id,
              standardCode: code.slice(0, 64),
              validationStatus: "pending",
              validationEvidence: { attribution: "unit" },
            });
          }
        }
      }
    }

    await db
      .update(curriculumParseJobs)
      .set({
        status: "succeeded",
        resultVersionId: version.id,
        resultMeta: { ...meta, unitCount: parsed.unit_count, meanConfidence: null },
        updatedAt: new Date(),
      })
      .where(eq(curriculumParseJobs.id, due.id));
    await db
      .update(curriculumDocuments)
      .set({ parseStatus: "parsed", errorMeta: {}, updatedAt: new Date() })
      .where(eq(curriculumDocuments.id, due.documentId));

    // B06: idempotent — fills only still-empty waiting plans.
    await bridgeDocumentIntoWeeklyPlans(db, String(due.documentId)).catch(() => undefined);

    return { ran: true, jobId: due.id, outcome: "succeeded", versionId: version.id };
  } catch (err) {
    return fail((err as Error).message || "parse_error");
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
