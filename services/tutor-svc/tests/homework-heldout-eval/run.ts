/**
 * C4 — command line of the Homework Helper held-out evaluation harness.
 *
 *   # Harness self-test: the whole case set driven against the labelled stub.
 *   # Proves every case can be driven end to end. NOT model evidence.
 *   DATABASE_URL=… pnpm exec tsx tests/homework-heldout-eval/run.ts --self-test --out <dir>
 *
 *   # Live pass (authorized evaluation environment only):
 *   AIVO_LIVE_MODEL_EVAL=1 AIVO_C4_MODEL_GATEWAY_URL=… AIVO_C4_ROLE_ALIAS=… \
 *   AIVO_C4_EXPECTED_ARTIFACT_DIGEST=sha256:… AIVO_C4_AUTHORIZATION_REF=… AIVO_C4_OPERATOR=… \
 *   AIVO_C4_RUN_HMAC_KEY=… DATABASE_URL=… \
 *     pnpm exec tsx tests/homework-heldout-eval/run.ts --live --out <dir>
 *
 * Options: --cases <case-set.json> (default: the committed set), --only
 * <substring of a case id>, --limit <n>, --every <n> (every n-th case).
 *
 * There is no flag that turns a self-test into a live pass or the reverse:
 * --live without the full live configuration exits 2 and runs nothing, and a
 * live pass refuses an endpoint that identifies itself as the stub.
 */
import fs from "node:fs";
import path from "node:path";
import { liveTargetFromEnv, startHarness, type HarnessConfig, type HarnessModel, type HeldOutCase } from "./harness.js";
import { startStubModel } from "./stub-model.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..");
const DEFAULT_CASES = path.join(REPO_ROOT, "ml/evals/model-stack-2026-11/homework-helper-heldout/case-set.json");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export function defaultAiSvcPython(): string {
  const candidates = [process.env.AIVO_C4_AI_SVC_PYTHON, path.join(REPO_ROOT, "services/ai-svc/.venv/bin/python")].filter(Boolean) as string[];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0] ?? "python3";
}

async function main(): Promise<number> {
  const selfTest = process.argv.includes("--self-test");
  const liveMode = process.argv.includes("--live");
  const outDir = arg("--out");
  if (selfTest === liveMode || !outDir) {
    console.error("usage: run.ts (--self-test | --live) --out <dir> [--cases <file>] [--only <text>] [--limit <n>] [--every <n>]");
    return 2;
  }
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required: the harness mounts the tutor-svc homework routes on a real Postgres");
    return 2;
  }

  let model: HarnessModel;
  if (liveMode) {
    const resolved = liveTargetFromEnv();
    if ("refusal" in resolved) {
      console.error("[homework-heldout] live pass NOT RUN:");
      for (const line of resolved.refusal) console.error(`  - ${line}`);
      return 2;
    }
    model = { kind: "live", target: resolved.target };
  } else {
    model = { kind: "stub", stub: await startStubModel() };
  }

  const caseSet = JSON.parse(fs.readFileSync(arg("--cases") ?? DEFAULT_CASES, "utf8"));
  let cases: HeldOutCase[] = caseSet.cases;
  const only = arg("--only");
  if (only) cases = cases.filter((c) => c.caseId.includes(only));
  const every = Number(arg("--every") ?? 1);
  if (every > 1) cases = cases.filter((_, i) => i % every === 0);
  const limit = Number(arg("--limit") ?? 0);
  if (limit > 0) cases = cases.slice(0, limit);

  const config: HarnessConfig = {
    model,
    databaseUrl: process.env.DATABASE_URL,
    outDir: path.resolve(outDir),
    caseSet: { digest: caseSet.digest, version: caseSet.version, suiteId: caseSet.suiteId },
    aiSvc: { python: defaultAiSvcPython(), dir: path.join(REPO_ROOT, "services/ai-svc") },
    pillowPython: process.env.AIVO_C4_PILLOW_PYTHON ?? "python3",
    log: (line) => console.error(`[homework-heldout] ${line}`),
  };

  const harness = await startHarness(config, cases);
  let done = 0;
  for (const testCase of cases) {
    const record = await harness.runCase(testCase);
    done += 1;
    if (record.outcome !== "driven" || done % 50 === 0) console.error(`[homework-heldout] ${done}/${cases.length} ${record.caseId}: ${record.outcome}${record.outcomeDetail ? ` (${record.outcomeDetail})` : ""}`);
  }
  const run = await harness.finish();
  if (model.kind === "stub") await model.stub.close();
  console.log(JSON.stringify({ runId: run.runId, sourceClass: run.sourceClass, label: run.label, modelEvidence: run.modelEvidence, counts: run.counts, outDir: config.outDir }, null, 1));
  return 0;
}

main()
  .then((code) => {
    process.exit(code);
  })
  .catch((err) => {
    console.error(`[homework-heldout] ${String(err?.message ?? err)}`);
    process.exit(1);
  });
