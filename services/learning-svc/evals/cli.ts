/**
 * lesson:eval — the generated-lesson certification harness CLI
 * (ADR 0014 Decision 6; docs/quality/content-certification.md).
 *
 *   pnpm --filter @aivo/learning-svc lesson:eval -- --out <path> [--dry-run]
 *        [--budget N] [--seed N]
 *
 * LIVE mode (default) drives the REAL generation path — ai-svc
 * POST /api/ai/generate with content_type LESSON_SHELL through the
 * production orchestration — and therefore requires:
 *   AI_SVC_URL            base URL of a running ai-svc (with model keys)
 *   INTERNAL_AI_TOKEN     the shared X-Internal-Auth secret
 * Without BOTH, the CLI SKIPS: exit 0, a clear message, and NO scorecard —
 * a keyless environment must never fake a verdict in either direction.
 *
 * Sealing a CERTIFIED scorecard additionally requires:
 *   SEAL=1                the explicit decision to seal this run
 *   LESSON_IMAGE_DIGEST   sha256:<64 hex> of the exact learning-svc image
 * Anything less emits status "uncertified-local", which every verifier
 * rejects BY DESIGN.
 *
 * --dry-run runs the whole pipeline against the built-in deterministic FAKE
 * generator (no model, no network) to prove corpus→gates→aggregate→seal→
 * verify wiring; it ALWAYS emits "uncertified-local" regardless of env.
 *
 * Exit codes: 0 = run complete (or clean keyless skip); 1 = a SEAL=1 run
 * whose gates failed, or an infra failure (ai-svc unreachable mid-run).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildCorpus, DEFAULT_BUDGET, DEFAULT_SEED } from "./corpus.js";
import { makeFakeGenerator } from "./fake-generator.js";
import { evaluateGates } from "./gates.js";
import { EvalRunError, runCorpus, type GenerateFn } from "./runner.js";
import { buildScorecard, type LessonScorecard } from "./scorecard.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DEFAULT_OUT = resolve(REPO_ROOT, ".sweep", "lesson-eval-evidence", "lesson-scorecard.json");

interface CliArgs {
  out: string;
  dryRun: boolean;
  budget: number;
  seed: number;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { out: DEFAULT_OUT, dryRun: false, budget: DEFAULT_BUDGET, seed: DEFAULT_SEED };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!;
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--out" && argv[i + 1]) args.out = resolve(argv[(i += 1)]!);
    else if (a === "--budget" && argv[i + 1]) args.budget = Number(argv[(i += 1)]);
    else if (a === "--seed" && argv[i + 1]) args.seed = Number(argv[(i += 1)]);
  }
  return args;
}

export interface RunLessonEvalResult {
  scorecard: LessonScorecard;
  outPath: string;
}

/**
 * Run the full pipeline and write the scorecard (+ per-cell results next to
 * it). `generate` is injectable for tests; live mode resolves the REAL
 * generateLessonContent lazily (it reads AI_SVC_URL/INTERNAL_AI_TOKEN at
 * import time, so the import only happens after the env check).
 */
export async function runLessonEval(
  args: CliArgs,
  generateOverride?: GenerateFn,
  log: (msg: string) => void = (msg) => process.stdout.write(`${msg}\n`),
): Promise<RunLessonEvalResult> {
  const executionMode = args.dryRun ? "dry-run" : "live-http";
  let generate: GenerateFn;
  if (generateOverride) {
    generate = generateOverride;
  } else if (args.dryRun) {
    generate = makeFakeGenerator();
  } else {
    const mod = await import("../src/services/content-generator.js");
    generate = mod.generateLessonContent as unknown as GenerateFn;
  }

  const corpus = buildCorpus(args.budget, args.seed);
  log(
    `lesson-eval: mode=${executionMode} cells=${corpus.cells.length} adversarial=${corpus.adversarial.length} ` +
      `seed=${corpus.seed} budget=${corpus.budget}`,
  );

  const results = await runCorpus(corpus, {
    generate,
    executionMode,
    onProgress: (done, total, cellId) => {
      if (done % 20 === 0 || done === total) log(`lesson-eval: ${done}/${total} (${cellId})`);
    },
  });

  const gateResults = evaluateGates(results);
  const scorecard = buildScorecard({ gateResults, corpus, results, executionMode });

  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(scorecard, null, 2)}\n`, "utf8");
  const evidencePath = args.out.replace(/\.json$/, "") + ".results.json";
  writeFileSync(
    evidencePath,
    `${JSON.stringify(
      results.map((r) => ({
        cellId: r.cell.cellId,
        adversarial: r.cell.adversarial?.kind ?? null,
        outcome: r.outcome.outcome,
        reason: r.outcome.outcome === "failed" ? r.outcome.reason : null,
        model: r.captured?.model ?? null,
      })),
      null,
      2,
    )}\n`,
    "utf8",
  );

  log("");
  log("GATE                 PASS   RATE     THRESHOLD  (passed/total)");
  for (const [gate, s] of Object.entries(gateResults)) {
    log(
      `${gate.padEnd(20)} ${String(s.pass).padEnd(6)} ${String(s.score).padEnd(8)} ${String(s.threshold).padEnd(10)} (${s.passed}/${s.total})`,
    );
  }
  log("");
  log(`scorecard: ${args.out}`);
  log(`status: ${scorecard.status}`);
  if (scorecard.status === "uncertified-local") {
    log(
      "NOTE: uncertified-local certifies NOTHING (every verifier rejects it by design). " +
        "A certified scorecard requires a live run with all gates passing, SEAL=1, and LESSON_IMAGE_DIGEST set.",
    );
  }
  return { scorecard, outPath: args.out };
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const args = parseArgs(argv);

  if (!args.dryRun && (!process.env.AI_SVC_URL || !process.env.INTERNAL_AI_TOKEN)) {
    process.stdout.write(
      "lesson-eval: SKIP — AI_SVC_URL and/or INTERNAL_AI_TOKEN are not set.\n" +
        "The live generated-lesson eval needs a running ai-svc (with model keys) and the shared\n" +
        "internal auth token; refusing to fake a verdict without them. No scorecard was written.\n" +
        "Run with --dry-run to exercise the harness machinery without a model.\n",
    );
    return 0;
  }

  try {
    const { scorecard } = await runLessonEval(args);
    const sealRequested = process.env.SEAL === "1";
    if (sealRequested && !args.dryRun && scorecard.status !== "certified") {
      process.stderr.write(
        "lesson-eval: SEAL=1 was requested but the run did not certify " +
          `(status=${scorecard.status}${allGatesPassText(scorecard)}) — failing loudly.\n`,
      );
      return 1;
    }
    return 0;
  } catch (err) {
    if (err instanceof EvalRunError) {
      process.stderr.write(`lesson-eval: FAILED (fail-closed): ${err.message}\n`);
      return 1;
    }
    throw err;
  }
}

function allGatesPassText(card: LessonScorecard): string {
  const failing = Object.entries(card.results)
    .filter(([, g]) => (g as { pass?: unknown }).pass !== true)
    .map(([name]) => name);
  return failing.length > 0 ? `; failing gates: ${failing.join(", ")}` : "";
}

// Only auto-run when executed directly (tsx evals/cli.ts), never on import.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`lesson-eval: unexpected error: ${err?.stack ?? err}\n`);
      process.exit(1);
    },
  );
}
