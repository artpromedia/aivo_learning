/**
 * Per-run cost and volume (K-T2 step 7): the run summary a live run writes
 * to `data/translation-runs/<runId>.json`, and the reader K-T0's coverage
 * section uses (`readTranslationRuns` + `summarizeTranslationRuns`).
 *
 * Tokens and cost come only from the gateway's `usage`; the fake reports
 * zero. A dry run writes its summary to its report directory only, so the
 * data directory holds live runs.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { VariantIssue } from "../../types.js";
import { DEFAULT_DATA_DIR } from "../store.js";
import { isIsoTime, isRecord } from "../util.js";

export const TRANSLATION_RUN_SCHEMA = "aivo.content-variants.translation-run/1" as const;
export const TRANSLATION_FAILURES_SCHEMA = "aivo.content-variants.translation-failures/1" as const;
export const TRANSLATION_DRAFTS_SCHEMA = "aivo.content-variants.translation-drafts/1" as const;
/** Under the data directory. */
export const TRANSLATION_RUNS_DIR = "translation-runs";

/** Volume and cost counters, per run and per cell. */
export const RUN_COUNTERS = [
  "units",
  "fieldDrafts",
  "passed",
  "failed",
  "markedStale",
  "draftCalls",
  "backTranslationCalls",
  "sourceCharacters",
  "promptTokens",
  "completionTokens",
  "costCents",
] as const;
export type RunCounter = (typeof RUN_COUNTERS)[number];
export type RunCounters = Record<RunCounter, number>;

/** One locale × domain × subject of a run. `layer` is K-T0's (skill_text, items, lessons). */
export interface TranslationRunCell extends RunCounters {
  locale: string;
  domain: string;
  layer: string;
  subject: string | null;
}

export interface TranslationRunSummary {
  schema: typeof TRANSLATION_RUN_SCHEMA;
  runId: string;
  mode: "live" | "dry-run";
  provider: string;
  startedAt: string;
  finishedAt: string;
  limits: { units: number | null; maxCostCents: number | null; selfHostedOnly: boolean };
  /** Why the run ended before its queue did, or null. */
  stoppedBy: "limit" | "max_cost" | "provider_refused" | null;
  totals: RunCounters & {
    unitsQueued: number;
    skipped: Record<string, number>;
    failedByCheck: Record<string, number>;
    /** Variants this run marked reviewed or gave a reviewer: always 0, or the run aborts. */
    reviewWrites: number;
  };
  cells: TranslationRunCell[];
}

export function emptyCounters(): RunCounters {
  return Object.fromEntries(RUN_COUNTERS.map((k) => [k, 0])) as RunCounters;
}

function counterProblems(value: unknown, where: string): string[] {
  if (!isRecord(value)) return [`${where} must be an object`];
  return RUN_COUNTERS.filter((k) => !(typeof value[k] === "number" && Number.isFinite(value[k] as number) && (value[k] as number) >= 0)).map(
    (k) => `${where}.${k} must be a non-negative number`,
  );
}

/** Shape-check one run summary. */
export function parseTranslationRunSummary(raw: unknown, file: string): { summary: TranslationRunSummary | null; issues: VariantIssue[] } {
  const problems: string[] = [];
  if (!isRecord(raw)) problems.push("a run summary must be an object");
  else {
    if (raw.schema !== TRANSLATION_RUN_SCHEMA) problems.push(`schema must be ${TRANSLATION_RUN_SCHEMA}`);
    if (typeof raw.runId !== "string" || raw.runId.length === 0) problems.push("runId must be a string");
    if (raw.mode !== "live" && raw.mode !== "dry-run") problems.push("mode must be live or dry-run");
    if (typeof raw.provider !== "string") problems.push("provider must be a string");
    if (!isIsoTime(raw.startedAt) || !isIsoTime(raw.finishedAt)) problems.push("startedAt and finishedAt must be ISO times");
    problems.push(...counterProblems(raw.totals, "totals"));
    if (isRecord(raw.totals) && raw.totals.reviewWrites !== 0) problems.push("totals.reviewWrites must be 0: a translation run never reviews");
    if (!Array.isArray(raw.cells)) problems.push("cells must be a list");
    else {
      raw.cells.forEach((cell, i) => {
        problems.push(...counterProblems(cell, `cells[${i}]`));
        if (isRecord(cell) && (typeof cell.locale !== "string" || typeof cell.domain !== "string" || typeof cell.layer !== "string")) {
          problems.push(`cells[${i}] needs locale, domain and layer`);
        }
      });
    }
  }
  if (problems.length > 0) {
    return { summary: null, issues: problems.map((detail) => ({ code: "run_summary_shape", severity: "error", detail, file })) };
  }
  return { summary: raw as unknown as TranslationRunSummary, issues: [] };
}

/** Every run summary under `<dataDir>/translation-runs`, oldest first. */
export function readTranslationRuns(dataDir = DEFAULT_DATA_DIR): { runs: TranslationRunSummary[]; issues: VariantIssue[] } {
  const dir = join(dataDir, TRANSLATION_RUNS_DIR);
  const runs: TranslationRunSummary[] = [];
  const issues: VariantIssue[] = [];
  if (!existsSync(dir)) return { runs, issues };
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    const file = `${TRANSLATION_RUNS_DIR}/${name}`;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(join(dir, name), "utf8"));
    } catch (error) {
      issues.push({ code: "run_summary_unreadable", severity: "error", detail: (error as Error).message, file });
      continue;
    }
    const parsed = parseTranslationRunSummary(raw, file);
    issues.push(...parsed.issues);
    if (parsed.summary) runs.push(parsed.summary);
  }
  runs.sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0));
  return { runs, issues };
}

export interface TranslationRunsReport {
  runs: number;
  lastRunAt: string | null;
  totals: RunCounters;
  /** Per locale × subject × layer, summed over the runs. */
  cells: Array<Omit<TranslationRunCell, "domain">>;
}

/** Aggregate run summaries for the coverage report (live runs only unless asked). */
export function summarizeTranslationRuns(
  runs: readonly TranslationRunSummary[],
  options: { includeDryRuns?: boolean } = {},
): TranslationRunsReport {
  const chosen = runs.filter((r) => options.includeDryRuns || r.mode === "live");
  const totals = emptyCounters();
  const cells = new Map<string, Omit<TranslationRunCell, "domain">>();
  for (const run of chosen) {
    for (const k of RUN_COUNTERS) totals[k] += run.totals[k];
    for (const cell of run.cells) {
      const key = `${cell.locale}\u0000${cell.subject ?? ""}\u0000${cell.layer}`;
      let into = cells.get(key);
      if (!into) {
        into = { locale: cell.locale, subject: cell.subject, layer: cell.layer, ...emptyCounters() };
        cells.set(key, into);
      }
      for (const k of RUN_COUNTERS) into[k] += cell[k];
    }
  }
  const sorted = [...cells.values()].sort(
    (a, b) => a.locale.localeCompare(b.locale) || (a.subject ?? "").localeCompare(b.subject ?? "") || a.layer.localeCompare(b.layer),
  );
  return { runs: chosen.length, lastRunAt: chosen.length ? chosen[chosen.length - 1].finishedAt : null, totals, cells: sorted };
}
