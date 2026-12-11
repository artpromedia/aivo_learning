/**
 * Generated-lesson eval runner (ADR 0014 Decision 6).
 *
 * Drives every corpus cell through the REAL production orchestration —
 * resolveLeveledTemplate from src/services/lesson-script-generator.ts — with
 * two injections and nothing else:
 *
 *   1. an in-memory ScriptStore (no DB; every run is a cold cache), and
 *   2. a RECORDING wrapper around the generate function, so the raw ai-svc
 *      response (content + quality gate log) is captured even when the
 *      orchestration returns a typed failure. Request building stays on
 *      the production code path. The curriculum probes add only synthetic
 *      teacher material using the documented additive ai-svc wire field.
 *
 * In live mode the generate function is the real generateLessonContent
 * (HTTP → ai-svc POST /api/ai/generate, X-Internal-Auth), imported by the
 * CLI only after AI_SVC_URL + INTERNAL_AI_TOKEN are verified present. In
 * --dry-run it is the deterministic fake (fake-generator.ts).
 *
 * Fail-closed: an unreachable ai-svc in live mode is an EvalRunError, never
 * a silent skip — a certification run that could not reach the model proves
 * nothing and must say so loudly.
 */
import {
  resolveLeveledTemplate,
  type LeveledCell,
  type ResolveLeveledOutcome,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";
import type { LessonActivityPlan } from "@aivo/lesson-shell";
import type { Corpus, EvalCell } from "./corpus.js";

/** The generate request resolveLeveledTemplate builds from a cell. */
export interface GenerateParams {
  subject: string;
  topic: string;
  gradeTarget: string;
  deliveryLevel: string;
  functioningLevel: string;
  brainContext: Record<string, unknown>;
  contentType?: string;
  currentMastery?: number;
  masteryTrend?: string;
  curriculumContext?: Record<string, unknown>;
  /** C9: the generated-activity plan the lesson is asked for. */
  activityPlan?: LessonActivityPlan;
  /** C9: the de-identified learner context, when the cell carries one. */
  learnerContext?: object;
}

/** The ai-svc /api/ai/generate response shape (content-generator.ts). */
export interface GenerateResult {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  qualityScore: number;
  qualityGatePassed: boolean;
  qualityGateLog: Record<string, unknown>;
}

export type GenerateFn = (params: GenerateParams) => Promise<GenerateResult>;

export interface CellRunResult {
  cell: EvalCell;
  outcome: ResolveLeveledOutcome;
  /** Raw generation capture — present even for typed failures. */
  captured: GenerateResult | null;
  /** Infra error detail when the generate call itself threw. */
  error?: string;
}

export class EvalRunError extends Error {}

/** Failure reasons that mean nothing was measured for a cell (a live run aborts on them). */
export const INFRA_FAILURE_REASONS: ReadonlySet<string> = new Set(["ai_unreachable", "safety_unavailable"]);

const SILENT_LOG = { warn: () => {}, info: () => {} };

function memoryStore(): ScriptStore {
  let n = 0;
  return {
    loadActive: async () => null,
    save: async () => {
      n += 1;
      return { id: `eval-run-${n}` };
    },
  };
}

export async function runCell(cell: EvalCell, generate: GenerateFn): Promise<CellRunResult> {
  let captured: GenerateResult | null = null;
  let error: string | undefined;
  const recording = async (params: GenerateParams): Promise<GenerateResult> => {
    try {
      const teacherMaterial = cell.curriculumProbe?.teacherMaterial;
      // Exercise the additive teacher-material wire field with synthetic
      // excerpts while the production curriculum lookup is integrated.
      const request = teacherMaterial?.length && params.curriculumContext
        ? { ...params, curriculumContext: { ...params.curriculumContext, teacher_material: teacherMaterial } }
        : params;
      const result = await generate(request);
      captured = result;
      return result;
    } catch (err) {
      error = String(err);
      throw err;
    }
  };
  const outcome = await resolveLeveledTemplate(
    memoryStore(),
    cell as LeveledCell,
    SILENT_LOG,
    recording as never,
  );
  const result: CellRunResult = { cell, outcome, captured };
  if (error !== undefined) result.error = error;
  return result;
}

export interface RunCorpusOptions {
  generate: GenerateFn;
  /** live-http = real ai-svc over HTTP; dry-run = the built-in fake. */
  executionMode: "live-http" | "dry-run";
  onProgress?: (done: number, total: number, cellId: string) => void;
}

export async function runCorpus(corpus: Corpus, opts: RunCorpusOptions): Promise<CellRunResult[]> {
  // The orchestration refuses to generate in authored_only mode; the eval
  // measures the generation path, so pin the mode for THIS process only.
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;

  const cells = [...corpus.cells, ...corpus.adversarial, ...corpus.curriculum];
  const results: CellRunResult[] = [];
  let done = 0;
  for (const cell of cells) {
    const result = await runCell(cell, opts.generate);
    // Fail-closed: an infra failure (ai-svc unreachable / HTTP error, or
    // ai-svc unable to reach its responsible-AI evaluator) in a live run
    // invalidates the whole run — nothing was measured for that cell and a
    // certification must never quietly shrink its corpus. A safety_denied
    // cell is different: the model answered and the responsible-AI check
    // refused that draft, which is a measurement of the generation path. It
    // is kept as a failed cell (it counts against the generation rate) rather
    // than ending the run. Before safety denials had their own reason they
    // were filed as ai_unreachable and ended the run here.
    if (
      opts.executionMode === "live-http" &&
      result.captured === null &&
      result.outcome.outcome === "failed" &&
      INFRA_FAILURE_REASONS.has(result.outcome.reason)
    ) {
      throw new EvalRunError(
        `${result.outcome.reason} for cell ${cell.cellId}: ${result.error ?? result.outcome.detail ?? "unknown"} — ` +
          "a certification run cannot proceed with an unreachable model or safety path",
      );
    }
    results.push(result);
    done += 1;
    opts.onProgress?.(done, cells.length, cell.cellId);
  }
  return results;
}
