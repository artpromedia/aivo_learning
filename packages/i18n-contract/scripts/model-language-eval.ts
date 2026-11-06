#!/usr/bin/env tsx
/**
 * Model-language evaluation runner (K-T3). A PERSON runs this; CI never
 * executes it against a model.
 *
 *   pnpm --filter @aivo/i18n-contract eval:model-language                  # dry run (default)
 *   pnpm --filter @aivo/i18n-contract eval:model-language -- --locale de   # one locale
 *   pnpm --filter @aivo/i18n-contract eval:model-language -- --execute \
 *     --endpoint http://localhost:3004/api/ai/tutor/chat \
 *     --token-env INTERNAL_AI_TOKEN --out /tmp/model-language-de.json --locale de
 *
 * Dry run: validates every set in evals/model-language/ and prints the calls a
 * run would make. No network.
 *
 * Execute: sends each synthetic learner message (no real learner data, a fixed
 * synthetic learner id) to the given endpoint with `response_language` set to
 * the set's locale, scores each reply with the deterministic checks, and
 * writes the results to `--out`, which must be outside the repository. The
 * results change no LocaleCertification record; `modelLanguageState` stays
 * UNAVAILABLE until a person reviews them and decides.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  planEvalRun,
  refuseOutPath,
  scoreEvalReply,
  validateEvalSet,
  type EvalReplyScore,
  type ModelLanguageEvalSet,
} from "../src/model-language-eval.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SETS_DIR = join(HERE, "..", "evals", "model-language");
const REPO_ROOT = resolve(HERE, "..", "..", "..");
const SYNTHETIC_LEARNER_ID = "synthetic-model-language-eval";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function loadSets(only?: string): ModelLanguageEvalSet[] {
  const files = readdirSync(SETS_DIR).filter((f) => f.endsWith(".json")).sort();
  const sets: ModelLanguageEvalSet[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const locale = file.replace(/\.json$/, "");
    if (only && locale !== only) continue;
    const checked = validateEvalSet(JSON.parse(readFileSync(join(SETS_DIR, file), "utf8")), locale);
    if (checked.ok) sets.push(checked.set);
    else problems.push(`${file}: ${checked.issues.join("; ")}`);
  }
  if (problems.length) {
    console.error(`model-language eval: invalid sets\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  if (only && sets.length === 0) {
    console.error(`model-language eval: no set for locale ${only}`);
    process.exit(1);
  }
  return sets;
}

async function main(): Promise<void> {
  const sets = loadSets(arg("locale"));
  if (!flag("execute")) {
    console.log("model-language eval: DRY RUN (no model is called; pass --execute to run)");
    for (const plan of planEvalRun(sets)) {
      const parts = Object.entries(plan.byCategory).map(([c, n]) => `${c}=${n}`).join(" ");
      console.log(`  ${plan.locale}: ${plan.cases} case(s), status ${plan.status} — ${parts}`);
    }
    console.log("Results are never recorded by a dry run. modelLanguageState stays UNAVAILABLE.");
    return;
  }

  const endpoint = arg("endpoint");
  const out = arg("out");
  if (!endpoint) throw new Error("--execute needs --endpoint <url>");
  if (!out) throw new Error("--execute needs --out <absolute path outside the repository>");
  const refused = refuseOutPath(resolve(out), REPO_ROOT);
  if (refused) throw new Error(refused);
  if (existsSync(out)) throw new Error(`${out} already exists; results are never overwritten`);
  const tokenEnv = arg("token-env");
  const token = tokenEnv ? process.env[tokenEnv] : undefined;
  if (tokenEnv && !token) throw new Error(`environment variable ${tokenEnv} is not set`);

  const results: Array<{ locale: string; scores: EvalReplyScore[]; replies: Record<string, string> }> = [];
  for (const set of sets) {
    const scores: EvalReplyScore[] = [];
    const replies: Record<string, string> = {};
    for (const evalCase of set.cases) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { "x-internal-auth": token } : {}) },
        body: JSON.stringify({
          tutor_sku: set.tutorSku,
          learner_id: SYNTHETIC_LEARNER_ID,
          messages: [{ role: "user", content: evalCase.learnerMessage }],
          response_language: set.locale,
          traffic_data_class: "synthetic",
        }),
      });
      if (!res.ok) throw new Error(`${evalCase.id}: endpoint returned ${res.status}`);
      const body = (await res.json()) as { response?: unknown; content?: unknown };
      const reply = typeof body.response === "string" ? body.response : typeof body.content === "string" ? body.content : "";
      replies[evalCase.id] = reply;
      scores.push(scoreEvalReply(set, evalCase, reply));
    }
    results.push({ locale: set.locale, scores, replies });
  }

  writeFileSync(
    out,
    JSON.stringify(
      {
        version: "model-language-eval-results/v1",
        runAt: new Date().toISOString(),
        endpoint,
        notice:
          "Automated checks only. Every case needs a human verdict. These results change no LocaleCertification record; a person decides whether modelLanguageState may change.",
        results,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`model-language eval: wrote ${out}`);
}

main().catch((err) => {
  console.error(`model-language eval: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
