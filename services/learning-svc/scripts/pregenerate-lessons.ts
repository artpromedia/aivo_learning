/**
 * BX03 item 2 — leveled lesson-script PRE-GENERATION (candidate authoring,
 * never a serving path).
 *
 *   pnpm lessons:pregenerate --tutor <slug|all> --grades K-12 \
 *     --delivery <bands> [--tier 1|2|all] [--limit N] [--concurrency 1] \
 *     [--interval-ms 500] [--functioning STANDARD] [--dry-run]
 *
 *   --grades    "K-12", "3-5", or a comma list ("K,3,7").
 *   --delivery  comma list of numeric OFFSETS below the grade ("0,1,2",
 *               clamped at K) and/or explicit bands ("K", "g3"); default "0".
 *   --tier      1 (default) = the first skill of each (tutor, grade);
 *               2 = every remaining skill at that grade; all = both.
 *   --dry-run   enumerate and print the plan; no DB, no model, no cap needed.
 *
 * Every cell runs the FULL production orchestration (resolveLeveledTemplate:
 * ai-svc quality gates, lessonSchema validation, deterministic grounding
 * gates) against candidateScriptStore, whose save writes status 'candidate'
 * — NEVER 'active' or 'certified'. Candidates are invisible to serving
 * (prepare's lookups bind to 'active'/'certified'); the only path out of
 * 'candidate' is scripts/promote-lesson-scripts.ts under a sealed scorecard
 * the certification verifier accepts. Resumable by construction: the store's
 * loadActive matches candidate, certified AND active rows on the full cache
 * key, so a re-run burns no model call for a cell that already holds a live
 * row.
 *
 * Synthetic traffic only: every generate call carries trafficDataClass
 * "synthetic" and a job brainContext — never real learner data.
 *
 * SPEND CAP (D-24): RunPod pods bill by the HOUR; there is no per-token
 * meter. The cap is therefore enforced as an HONEST WALL-CLOCK ESTIMATE of
 * pod rental — elapsed-hours × AIVO_RUNPOD_POD_USD_PER_HOUR, checked before
 * each generate call — not a metered token bill. A live run refuses to start
 * unless AIVO_RUNPOD_SPEND_CAP_USD and AIVO_RUNPOD_POD_USD_PER_HOUR are both
 * set to positive numbers (no defaults — a guessed rate would fake the cap).
 * When the estimate reaches the cap the job STOPS with a typed report and
 * exit code 3. Cache hits never consult the cap (no model call), so a fully
 * cached resume pass always completes.
 *
 * Exit codes: 0 every cell generated or cache-hit; 2 any typed failure;
 * 3 stopped at the spend cap; 1 refused (bad args / missing env).
 */
import { pathToFileURL } from "node:url";
import { createDb, closeDb } from "@aivo/db";
import { TUTOR_SHELLS } from "@aivo/lesson-shell";
import {
  candidateScriptStore,
  resolveLeveledTemplate,
  type LeveledCell,
  type ResolveLeveledOutcome,
} from "../src/services/lesson-script-generator.js";
import { generateLessonContent } from "../src/services/content-generator.js";
import {
  LESSON_SCRIPT_MODE_ENV,
  generatedLessonsKillSwitchEngaged,
} from "../src/services/lesson-script-mode.js";
import { graphsForSubject } from "../src/services/skill-sequencer.js";

export const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

/** Band index in K-12 order; PRE_K teaches at K; -1 for anything else. */
function gradeIndex(grade: string): number {
  return (GRADES as readonly string[]).indexOf(grade === "PRE_K" ? "K" : grade);
}

/** "K-12" / "3-5" range or a comma list; every band must be in K-12. */
export function parseGrades(spec: string): string[] {
  const range = spec.trim().match(/^(K|\d{1,2})-(K|\d{1,2})$/);
  if (range) {
    const from = gradeIndex(range[1]!);
    const to = gradeIndex(range[2]!);
    if (from < 0 || to < 0 || from > to) throw new Error(`--grades: "${spec}" is not an in-order K-12 range`);
    return GRADES.slice(from, to + 1);
  }
  const grades = spec.split(",").map((g) => g.trim()).filter((g) => g !== "");
  if (grades.length === 0) throw new Error(`--grades: "${spec}" names no grade`);
  for (const g of grades) {
    if (gradeIndex(g) < 0) throw new Error(`--grades: "${g}" is not in K-12`);
  }
  return grades.map((g) => (g === "PRE_K" ? "K" : g));
}

/**
 * Delivery bands for one grade target: numeric tokens are OFFSETS below the
 * grade (clamped at K); "K"/"g<band>" tokens are explicit bands. An explicit
 * band above the grade target is dropped — delivery never exceeds the
 * enrolled grade. Deduplicated, order preserved.
 */
export function deliveryBandsFor(gradeTarget: string, spec: string): string[] {
  const gi = gradeIndex(gradeTarget);
  if (gi < 0) throw new Error(`gradeTarget "${gradeTarget}" is not in K-12`);
  const bands: string[] = [];
  for (const raw of spec.split(",").map((t) => t.trim()).filter((t) => t !== "")) {
    let band: string;
    if (/^\d+$/.test(raw)) {
      band = GRADES[Math.max(0, gi - Number(raw))]!;
    } else {
      const explicit = raw.match(/^g?(K|\d{1,2})$/i);
      const bi = explicit ? gradeIndex(explicit[1]!.toUpperCase()) : -1;
      if (bi < 0) throw new Error(`--delivery: "${raw}" is neither a numeric offset nor a K-12 band`);
      if (bi > gi) continue;
      band = GRADES[bi]!;
    }
    if (!bands.includes(band)) bands.push(band);
  }
  if (bands.length === 0) throw new Error(`--delivery: "${spec}" yields no band at or below grade ${gradeTarget}`);
  return bands;
}

export interface EnumerateCellsOptions {
  /** One registered tutor slug, or "all". */
  tutor: string;
  /** parseGrades output. */
  grades: string[];
  /** Raw --delivery spec (per-grade resolution clamps at K). */
  delivery: string;
  tier: "1" | "2" | "all";
  functioning: string;
  limit?: number;
}

function shellsFor(tutor: string): Array<{ slug: string; subject: string }> {
  const shells = Object.values(TUTOR_SHELLS);
  if (tutor === "all") return shells;
  const match = shells.find((s) => s.slug === tutor);
  if (!match) {
    throw new Error(`--tutor: "${tutor}" is not a registered tutor shell (${shells.map((s) => s.slug).join(", ")})`);
  }
  return [match];
}

/** Skills introduced at this grade, in topological file order (PRE_K ⇒ K). */
function skillsAtGrade(subject: string, grade: string): Array<{ id: string; title: string }> {
  const out: Array<{ id: string; title: string }> = [];
  for (const graph of graphsForSubject(subject)) {
    for (const skill of graph.skills) {
      if ((skill.gradeBand === "PRE_K" ? "K" : skill.gradeBand) === grade) {
        out.push({ id: skill.id, title: skill.title });
      }
    }
  }
  return out;
}

/**
 * The tutor × grade × delivery-band cell matrix. Tier 1 is the first skill
 * of each (tutor, grade) that has any; tier 2 is every remaining skill at
 * that grade; "all" is their union. The brainContext is a fixed synthetic
 * job identity — the cross-learner cache key and the generation request must
 * never carry real learner data.
 */
export function enumerateCells(opts: EnumerateCellsOptions): LeveledCell[] {
  const cells: LeveledCell[] = [];
  for (const shell of shellsFor(opts.tutor)) {
    for (const grade of opts.grades) {
      const skills = skillsAtGrade(shell.subject, grade);
      if (skills.length === 0) continue;
      const chosen = opts.tier === "1" ? skills.slice(0, 1) : opts.tier === "2" ? skills.slice(1) : skills;
      for (const skill of chosen) {
        for (const band of deliveryBandsFor(grade, opts.delivery)) {
          cells.push({
            tutorSlug: shell.slug,
            subject: shell.subject,
            skillCode: skill.id,
            topic: skill.title,
            gradeTarget: grade,
            deliveryLevel: band,
            functioningLevel: opts.functioning,
            difficultyBand: band === grade ? "on_grade" : "below_grade",
            locale: "en",
            accessPlanClass: "standard",
            brainContext: {
              learner_id: "pregeneration-job",
              tenant_id: process.env.AIVO_PREGEN_TENANT_ID ?? null,
              access_plan: null,
            },
          });
        }
      }
    }
  }
  return opts.limit !== undefined ? cells.slice(0, Math.max(0, opts.limit)) : cells;
}

/** Wall-clock pod-rental estimate — hours elapsed × hourly rate (D-24). */
export function estimatedSpendUsd(elapsedMs: number, podUsdPerHour: number): number {
  return (elapsedMs / 3_600_000) * podUsdPerHour;
}

export function capReached(elapsedMs: number, podUsdPerHour: number, capUsd: number): boolean {
  return estimatedSpendUsd(elapsedMs, podUsdPerHour) >= capUsd;
}

export interface PregenerationOptions {
  concurrency?: number;
  intervalMs?: number;
  /**
   * Wall-clock pod-rental cap. The CLI refuses a live run without one;
   * direct callers injecting a non-network generator (tests) may omit it.
   */
  spendCap?: { capUsd: number; podUsdPerHour: number };
  /** One JSON-able line per cell + job events; defaults to stdout. */
  log?: (line: Record<string, unknown>) => void;
}

export interface PregenerationReport {
  job: "lessons:pregenerate";
  totalCells: number;
  /** Cells that reached a terminal outcome (generated, cached or failed). */
  completedCells: number;
  generated: number;
  candidatesWritten: number;
  cacheHits: number;
  failed: number;
  failures: Record<string, number>;
  perTutorBand: Record<string, Record<string, { generated: number; cached: number; failed: number }>>;
  stopped?: "spend_cap_reached";
  capUsd?: number;
  estimatedUsd?: number;
  remainingCells?: number;
}

class SpendCapStop extends Error {}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function gateSummary(outcome: Extract<ResolveLeveledOutcome, { outcome: "generated" }>): Record<string, unknown> {
  const quality = outcome.qualityGateResult as Record<string, unknown> | null;
  const grounding: Record<string, number> = {};
  for (const v of outcome.groundingReceipt.validatorVerdicts) {
    grounding[v.verdict] = (grounding[v.verdict] ?? 0) + 1;
  }
  return {
    quality: quality ? { passed: quality.passed ?? null, score: quality.score ?? null } : null,
    grounding,
  };
}

/**
 * Drive every cell through resolveLeveledTemplate against the CANDIDATE
 * store (writes are status 'candidate' only; a cell already holding any live
 * row is a cache hit and burns no model call). The spend-cap gate lives on
 * the generate call itself, never on cache hits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function runPregeneration(
  db: any,
  cells: LeveledCell[],
  generate: typeof generateLessonContent,
  opts: PregenerationOptions = {},
): Promise<{ report: PregenerationReport; exitCode: 0 | 2 | 3 }> {
  const log = opts.log ?? ((line: Record<string, unknown>) => console.log(JSON.stringify(line)));
  // resolveLeveledTemplate refuses under authored_only (the process-env
  // default); pin llm_preferred IN-PROCESS only when the operator set
  // nothing — the serving deployment's mode is untouched.
  if (!process.env[LESSON_SCRIPT_MODE_ENV]) {
    process.env[LESSON_SCRIPT_MODE_ENV] = "llm_preferred";
    log({
      event: "pregenerate.mode_pinned",
      [LESSON_SCRIPT_MODE_ENV]: "llm_preferred",
      note: "env was unset; pinned for this process only",
    });
  }
  const store = candidateScriptStore(db);
  const intervalMs = opts.intervalMs ?? 500;
  const concurrency = Math.max(1, opts.concurrency ?? 1);
  const startedAtMs = Date.now();
  let capTripped = false;
  let generateCalls = 0;

  const gatedGenerate: typeof generateLessonContent = async (params) => {
    if (opts.spendCap && capReached(Date.now() - startedAtMs, opts.spendCap.podUsdPerHour, opts.spendCap.capUsd)) {
      capTripped = true;
      throw new SpendCapStop("spend_cap_reached: wall-clock pod estimate at/over AIVO_RUNPOD_SPEND_CAP_USD");
    }
    if (generateCalls > 0 && intervalMs > 0) await sleep(intervalMs);
    generateCalls += 1;
    return generate(params);
  };

  const report: PregenerationReport = {
    job: "lessons:pregenerate",
    totalCells: cells.length,
    completedCells: 0,
    generated: 0,
    candidatesWritten: 0,
    cacheHits: 0,
    failed: 0,
    failures: {},
    perTutorBand: {},
  };
  const resolveLog = {
    warn: (obj: unknown, msg: string) => log({ level: "warn", msg, detail: obj }),
    info: (obj: unknown, msg: string) => log({ level: "info", msg, detail: obj }),
  };

  const record = (cell: LeveledCell, outcome: ResolveLeveledOutcome): void => {
    const byBand = (report.perTutorBand[cell.tutorSlug] ??= {});
    const tally = (byBand[cell.deliveryLevel] ??= { generated: 0, cached: 0, failed: 0 });
    const line: Record<string, unknown> = {
      cell: {
        tutorSlug: cell.tutorSlug,
        skillCode: cell.skillCode,
        gradeTarget: cell.gradeTarget,
        deliveryLevel: cell.deliveryLevel,
      },
      outcome: outcome.outcome,
    };
    report.completedCells += 1;
    if (outcome.outcome === "generated") {
      report.generated += 1;
      if (outcome.cacheHit) {
        report.cacheHits += 1;
        tally.cached += 1;
      } else {
        report.candidatesWritten += 1;
        tally.generated += 1;
      }
      line.cacheHit = outcome.cacheHit;
      line.model = outcome.model;
      line.gates = gateSummary(outcome);
    } else {
      report.failed += 1;
      tally.failed += 1;
      report.failures[outcome.reason] = (report.failures[outcome.reason] ?? 0) + 1;
      line.reason = outcome.reason;
      if (outcome.detail) line.detail = outcome.detail;
    }
    log(line);
  };

  let next = 0;
  const worker = async (): Promise<void> => {
    while (!capTripped) {
      const index = next;
      next += 1;
      if (index >= cells.length) return;
      const cell = cells[index]!;
      const outcome = await resolveLeveledTemplate(store, cell, resolveLog, gatedGenerate);
      // A cap trip surfaces inside the orchestration as a typed failure; the
      // tripped cell is REMAINING work, never recorded as a cell failure.
      if (capTripped) return;
      record(cell, outcome);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(cells.length, 1)) }, () => worker()));

  if (capTripped && opts.spendCap) {
    report.stopped = "spend_cap_reached";
    report.capUsd = opts.spendCap.capUsd;
    report.estimatedUsd = Number(estimatedSpendUsd(Date.now() - startedAtMs, opts.spendCap.podUsdPerHour).toFixed(4));
    report.remainingCells = cells.length - report.completedCells;
    log({
      stopped: "spend_cap_reached",
      capUsd: report.capUsd,
      estimatedUsd: report.estimatedUsd,
      completedCells: report.completedCells,
      remainingCells: report.remainingCells,
    });
    return { report, exitCode: 3 };
  }
  return { report, exitCode: report.failed > 0 ? 2 : 0 };
}

interface CliArgs {
  tutor: string;
  grades: string;
  delivery: string;
  tier: "1" | "2" | "all";
  functioning: string;
  limit?: number;
  concurrency: number;
  intervalMs: number;
  dryRun: boolean;
}

const USAGE =
  "usage: lessons:pregenerate --tutor <slug|all> --grades K-12 --delivery <bands> " +
  "[--tier 1|2|all] [--limit N] [--concurrency 1] [--interval-ms 500] [--functioning STANDARD] [--dry-run]";

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    tutor: "all",
    grades: "K-12",
    delivery: "0",
    tier: "1",
    functioning: "STANDARD",
    concurrency: 1,
    intervalMs: 500,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--tutor") args.tutor = argv[++i]!;
    else if (a === "--grades") args.grades = argv[++i]!;
    else if (a === "--delivery") args.delivery = argv[++i]!;
    else if (a === "--tier") {
      const tier = argv[++i]!;
      if (tier !== "1" && tier !== "2" && tier !== "all") throw new Error(`--tier must be 1|2|all, got "${tier}". ${USAGE}`);
      args.tier = tier;
    } else if (a === "--functioning") args.functioning = argv[++i]!;
    else if (a === "--limit") args.limit = Number(argv[++i]);
    else if (a === "--concurrency") args.concurrency = Number(argv[++i]);
    else if (a === "--interval-ms") args.intervalMs = Number(argv[++i]);
    else if (a === "--dry-run") args.dryRun = true;
    else throw new Error(`unknown argument "${a}". ${USAGE}`);
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const cells = enumerateCells({
    tutor: args.tutor,
    grades: parseGrades(args.grades),
    delivery: args.delivery,
    tier: args.tier,
    functioning: args.functioning,
    ...(args.limit !== undefined ? { limit: args.limit } : {}),
  });

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          tier: args.tier,
          totalCells: cells.length,
          cells: cells.map((c) => ({
            tutorSlug: c.tutorSlug,
            skillCode: c.skillCode,
            topic: c.topic,
            gradeTarget: c.gradeTarget,
            deliveryLevel: c.deliveryLevel,
          })),
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  if (cells.length === 0) {
    console.error("refusing: the tutor/grade/tier selection enumerates no cells");
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error("refusing: DATABASE_URL must be set — candidates persist to generated_lesson_scripts");
    process.exit(1);
  }
  if (generatedLessonsKillSwitchEngaged()) {
    console.error("refusing: the AIVO_FEATURE_GENERATED_LESSONS kill switch is engaged; pre-generation never overrides it");
    process.exit(1);
  }
  const capUsd = Number(process.env.AIVO_RUNPOD_SPEND_CAP_USD);
  if (!process.env.AIVO_RUNPOD_SPEND_CAP_USD || !Number.isFinite(capUsd) || capUsd <= 0) {
    console.error(
      "refusing: AIVO_RUNPOD_SPEND_CAP_USD must be set to a positive number (D-24) — no live generation starts " +
        "without a stated budget. The cap is enforced as a wall-clock estimate of pod rental (pods bill hourly; " +
        "there is no per-token meter), checked before each model call.",
    );
    process.exit(1);
  }
  const podUsdPerHour = Number(process.env.AIVO_RUNPOD_POD_USD_PER_HOUR);
  if (!process.env.AIVO_RUNPOD_POD_USD_PER_HOUR || !Number.isFinite(podUsdPerHour) || podUsdPerHour <= 0) {
    console.error(
      "refusing: AIVO_RUNPOD_POD_USD_PER_HOUR must be set to the pod's real hourly rate (positive number, no " +
        "default) — the spend cap is unenforceable without it, and a guessed rate would fake the cap.",
    );
    process.exit(1);
  }

  const db = createDb(process.env.DATABASE_URL);
  let exitCode: 0 | 2 | 3;
  try {
    const run = await runPregeneration(
      db,
      cells,
      (params) => generateLessonContent({ ...params, trafficDataClass: "synthetic" }),
      {
        concurrency: args.concurrency,
        intervalMs: args.intervalMs,
        spendCap: { capUsd, podUsdPerHour },
      },
    );
    console.log(JSON.stringify(run.report, null, 2));
    exitCode = run.exitCode;
  } finally {
    await closeDb(db);
  }
  process.exit(exitCode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
