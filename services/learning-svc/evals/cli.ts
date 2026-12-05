/**
 * lesson:eval — the generated-lesson certification harness CLI
 * (ADR 0014 Decision 6; docs/quality/content-certification.md).
 *
 *   pnpm --filter @aivo/learning-svc lesson:eval -- --out <path> [--fake]
 *        [--budget N] [--seed N]
 *
 * LIVE mode (default) drives the REAL generation path — ai-svc
 * POST /api/ai/generate (the B08 self-hosted-only path) with
 * `traffic_data_class: "synthetic"` on every request — and therefore
 * requires:
 *   AI_SVC_URL            base URL of a running ai-svc (self-hosted gateway)
 *   INTERNAL_AI_TOKEN     the shared X-Internal-Auth secret
 * Without BOTH, the CLI SKIPS: exit 0, a clear message, and NO scorecard —
 * a keyless environment must never fake a verdict in either direction.
 *
 * Self-hosted only (B24): a live run REFUSES to start when any hosted-model
 * configuration is present (vendor API keys, OPENAI_API_BASE_URL, or
 * AIVO_INFERENCE_MODE other than self_hosted_only), and FAILS after the run
 * if any observed model id is not an `aivo-*` self-hosted model. A
 * certification evidence run must never measure a vendor.
 *
 * Sealing a CERTIFIED scorecard additionally requires:
 *   SEAL=1                the explicit decision to seal this run
 *   LESSON_IMAGE_DIGEST   sha256:<64 hex> of the exact learning-svc image
 * Anything less emits status "uncertified-local", which every verifier
 * rejects BY DESIGN — this CLI prints the exact sealing steps instead of
 * ever sealing on its own.
 *
 * --fake (alias --dry-run) runs the whole pipeline against the built-in
 * deterministic fixture engine (no model, no network) to prove corpus→
 * gates→aggregate→seal→verify wiring; it ALWAYS emits "uncertified-local"
 * regardless of env.
 *
 * Exit codes: 0 = run complete (or clean keyless skip); 1 = hosted-model
 * configuration present, a non-self-hosted model observed, a SEAL=1 run
 * whose gates failed, or an infra failure (ai-svc unreachable mid-run).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildCorpus, DEFAULT_BUDGET, DEFAULT_SEED } from "./corpus.js";
import { makeFakeGenerator } from "./fake-generator.js";
import { evaluateGates } from "./gates.js";
import { EvalRunError, runCorpus, type CellRunResult, type GenerateFn } from "./runner.js";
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
    // --fake is the CI lane name (B24); --dry-run is the original spelling.
    if (a === "--fake" || a === "--dry-run") args.dryRun = true;
    else if (a === "--out" && argv[i + 1]) args.out = resolve(argv[(i += 1)]!);
    else if (a === "--budget" && argv[i + 1]) args.budget = Number(argv[(i += 1)]);
    else if (a === "--seed" && argv[i + 1]) args.seed = Number(argv[(i += 1)]);
  }
  return args;
}

/**
 * Hosted-model configuration that disqualifies a LIVE run before it starts
 * (B24: "no hosted model anywhere — fail if one is configured"). Mirrors
 * B08's ai-svc boot guard; names only the variable, never a value.
 */
export const HOSTED_MODEL_ENV_VARS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
  "OPENAI_API_BASE_URL",
] as const;

export function hostedModelConfigError(env: NodeJS.ProcessEnv = process.env): string | null {
  const present = HOSTED_MODEL_ENV_VARS.filter((name) => (env[name] ?? "").trim() !== "");
  if (present.length > 0) {
    return `hosted-model configuration present: ${present.join(", ")} — unset before a live eval`;
  }
  const mode = (env.AIVO_INFERENCE_MODE ?? "").trim();
  if (mode !== "" && mode !== "self_hosted_only") {
    return `AIVO_INFERENCE_MODE=${mode} — the live eval runs against self_hosted_only ai-svc`;
  }
  return null;
}

/** Observed model ids that are not self-hosted `aivo-*` models (fail the run). */
export function selfHostedViolations(results: CellRunResult[]): string[] {
  const offenders = new Set<string>();
  for (const result of results) {
    const model = result.captured?.model;
    if (model && !/^aivo[-_]/.test(model)) offenders.add(model);
  }
  return [...offenders].sort();
}

/** The sealing steps, printed — never performed — by this harness. */
export function sealingInstructions(outPath: string): string[] {
  return [
    "This scorecard is UNSEALED (status uncertified-local); every verifier rejects it by design.",
    "To produce the sealed scorecard that lets llm_preferred/llm_required boot:",
    "  1. Build and push the learning-svc image; record its exact digest (sha256:<64 hex>).",
    "  2. Operator re-runs this eval LIVE against the deployment running THAT image:",
    "     SEAL=1 LESSON_IMAGE_DIGEST=sha256:<digest> AI_SVC_URL=<self-hosted ai-svc> \\",
    `     INTERNAL_AI_TOKEN=<secret> pnpm lesson:eval -- --out ${outPath}`,
    "     (SEAL=1 is the explicit human decision to seal; it certifies only when every gate",
    "     passes live — a failing run exits 1 and seals nothing.)",
    "  3. Verify independently: pnpm lesson:eval:verify -- --scorecard <path> \\",
    "     --image-digest sha256:<digest>",
    "  4. Sign-off: the D-24 reviewers (security, legal, educational, release —",
    "     docs/launch-redteam-2026-10-27/05-human-decisions.md) approve the sealed artifact.",
    "  5. Deploy mounts the sealed scorecard at LESSON_SCORECARD_PATH and injects",
    "     LESSON_IMAGE_DIGEST; boot refuses any other image, prompt, policy or schema version",
    "     (services/learning-svc/src/certification/verify-lesson-scorecard.ts). Every",
    "     learning-svc release changes the digest and therefore needs a fresh sealed run.",
  ];
}

export interface RunLessonEvalResult {
  scorecard: LessonScorecard;
  outPath: string;
  results: CellRunResult[];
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
    // The B08 ai-svc path with traffic_data_class synthetic on every call.
    const mod = await import("./live-generator.js");
    generate = mod.makeLiveGenerator();
  }

  const corpus = buildCorpus(args.budget, args.seed);
  log(
    `lesson-eval: mode=${executionMode} cells=${corpus.cells.length} adversarial=${corpus.adversarial.length} ` +
      `curriculum=${corpus.curriculum.length} seed=${corpus.seed} budget=${corpus.budget}`,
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
    for (const line of sealingInstructions(args.out)) log(line);
  }
  return { scorecard, outPath: args.out, results };
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const args = parseArgs(argv);

  if (!args.dryRun && (!process.env.AI_SVC_URL || !process.env.INTERNAL_AI_TOKEN)) {
    process.stdout.write(
      "lesson-eval: SKIP — AI_SVC_URL and/or INTERNAL_AI_TOKEN are not set.\n" +
        "The live generated-lesson eval needs a running self-hosted ai-svc (B08 path) and the\n" +
        "shared internal auth token; refusing to fake a verdict without them. No scorecard was\n" +
        "written. Run with --fake to exercise the harness machinery without a model.\n",
    );
    return 0;
  }
  if (!args.dryRun) {
    const hostedError = hostedModelConfigError();
    if (hostedError) {
      process.stderr.write(
        `lesson-eval: REFUSED — ${hostedError}.\n` +
          "The generated-lesson eval measures the self-hosted serving path only; a hosted model\n" +
          "anywhere in the environment would make this run mislabelled evidence.\n",
      );
      return 1;
    }
  }

  try {
    const { scorecard, results } = await runLessonEval(args);
    if (!args.dryRun) {
      const offenders = selfHostedViolations(results);
      if (offenders.length > 0) {
        process.stderr.write(
          `lesson-eval: FAILED — non-self-hosted model(s) observed: ${offenders.join(", ")}.\n` +
            "Every generation must come from an aivo-* model through the gateway; this run is\n" +
            "not certification evidence.\n",
        );
        return 1;
      }
    }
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
