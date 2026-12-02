#!/usr/bin/env node
/**
 * check-agentic-release.mjs  (gate key: agentic:release)
 *
 * PR3-P1-05 behavioral gate. Agentic tutoring and per-learner LoRA serving
 * are EVIDENCE-gated capabilities; this gate fails when any of the load-
 * bearing seams regress:
 *
 *   P1 agent_session_ungated   — tutor-svc's agent session open route no
 *                                longer consults agenticGate() before
 *                                opening a session.
 *   P1 eval_gate_weakened      — the eval gate lost its scorecard integrity
 *                                (sha256), corpus-provenance, or verdict
 *                                checks, or the flag-only enable path.
 *   P1 serve_without_eval      — a per-learner adapter serving path exists
 *                                without the recorded passing evaluation.
 *                                Two acceptable postures: (a) the legacy
 *                                resolveAdapter() that requires evalPassedAt;
 *                                (b) the CC-06 posture — NO inference-side
 *                                adapter resolution anywhere in apps/web
 *                                (resolveAdapter/evaluateAdapterForServing
 *                                and the LORA_SERVING_URL runtime call are
 *                                deleted, not gated). Any resurrected
 *                                resolver or serving-runtime call without
 *                                the eval gate fails.
 *   P1 unverified_erasure      — purgeAdapter() lost its erasure
 *                                verification (absent-after-delete check).
 *   P1 agent_eval_unwired      — root package.json has no agent:eval
 *                                command, or scripts/agent-eval.mjs is gone.
 *   P1 release_dag_regressed   — the post-image certification DAG lost a
 *                                load-bearing seam: matrix-build gated on the
 *                                pre-image eval again; build-artifacts no
 *                                longer calls agent-certification.yml; a
 *                                deploy workflow lost its verify-certification
 *                                gate; or verify-agent-scorecard.mjs lost the
 *                                executionMode (pre-image) rejection.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile } from "./ci/listed-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SCRIPT_NAME = "check-agentic-release";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const findings = [];
const push = (severity, file, line, message, evidence = "") =>
  findings.push({ severity, file, line, message, evidence });
const read = (rel) => {
  try {
    return fs.readFileSync(path.join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
  } catch {
    return null;
  }
};
// Code-only view: block and line comments removed, so a retirement NOTE that names the deleted
// symbols can never count as a serving path (and can never hide one either).
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");

// 1. Agent session route consults the gate.
{
  const rel = "services/tutor-svc/src/routes/agentSession.ts";
  const src = read(rel);
  if (!src || !/agenticGate\(\)/.test(src) || !/AGENTIC_DISABLED/.test(src)) {
    push("P1", rel, 1, "agent session open route no longer consults agenticGate() — agentic mode must be evidence-gated server-side");
  }
}

// 2. Eval gate keeps its integrity/provenance/verdict checks and refuses flag-only enable.
{
  const rel = "services/tutor-svc/src/agent/eval-gate.ts";
  const src = read(rel);
  if (!src) {
    push("P1", rel, 1, "agentic eval gate module is missing");
  } else {
    for (const [needle, what] of [
      ["sha256", "scorecard integrity hash check"],
      ["corpusSha256", "corpus provenance check"],
      ["orchestratorSha256", "orchestrator provenance check"],
      ["AGENT_BUILD_SHA", "running-image code SHA binding"],
      ["live-model", "real-model harness requirement"],
      ["aivo.agent-eval-scorecard.v3", "live-model schema v3 requirement (guard scorecards must never pass)"],
      ["imageDigest", "image-digest binding check"],
      ["AGENT_IMAGE_DIGEST", "runtime image-digest verification"],
      ["provider", "live provider identity check"],
      ["modelVersion", "live model-version identity check"],
      ["rawEvidenceSha256", "raw live-evidence hash check"],
      ['verdict !== "pass"', "verdict check"],
      ["TUTOR_AGENTIC_ENABLED", "operator flag check"],
      ["no evaluation scorecard", "fail-closed missing-scorecard path"],
    ]) {
      if (!src.includes(needle)) push("P1", rel, 1, `agentic eval gate lost its ${what}`);
    }
  }
}

// 3. LoRA serving requires the recorded eval; erasure verifies.
{
  const rel = "apps/web/src/server/services/brain/personalization.ts";
  const src = read(rel);
  if (!src) {
    push("P1", rel, 1, "LoRA personalization module is missing");
  } else {
    if (src.includes("export async function resolveAdapter")) {
      // Legacy posture: an adapter resolver exists — it must require the recorded eval.
      const resolveBody = src.split("export async function resolveAdapter")[1]?.split("export ")[0] ?? "";
      if (!/evalPassedAt/.test(resolveBody)) {
        push("P1", rel, 1, "resolveAdapter() no longer requires a recorded passing evaluation (evalPassedAt) before serving an adapter");
      }
    } else {
      // CC-06 posture: per-learner adapter serving is DELETED from the web app. The module must
      // say so, and no web source may resolve/probe/call a per-learner adapter runtime.
      const code = stripComments(src);
      if (!/RETIRED|DELETED/.test(src) || /LORA_SERVING_URL|evaluateAdapterForServing/.test(code)) {
        push("P1", rel, 1, "resolveAdapter() is gone but the module still carries an adapter serving path (LORA_SERVING_URL / evaluateAdapterForServing) or does not document the retirement — serving without the recorded eval is possible");
      }
      const webSrc = path.join(ROOT, "apps/web/src");
      const stack = [webSrc];
      while (stack.length) {
        const dir = stack.pop();
        let entries = [];
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
        for (const ent of entries) {
          const abs = path.join(dir, ent.name);
          if (ent.isDirectory()) { if (ent.name !== "node_modules" && ent.name !== "__tests__") stack.push(abs); continue; }
          if (!/\.(ts|tsx|mts)$/.test(ent.name) || /\.test\.(ts|tsx|mts)$/.test(ent.name)) continue;
          const text = readListedFile(abs);
          if (text === null) continue; // listed, then removed: nothing to scan
          const body = stripComments(text);
          if (/\bresolveAdapter\s*\(|\bevaluateAdapterForServing\s*\(|LORA_SERVING_URL/.test(body)) {
            push("P1", path.relative(ROOT, abs), 1, "per-learner adapter serving path resurrected in the web app without the evidence-gated resolver — adapters must never be served without a recorded passing evaluation");
          }
        }
      }
    }
    const purgeBody = src.split("export async function purgeAdapter")[1]?.split("export ")[0] ?? "";
    if (!/verified/.test(purgeBody) || !/404/.test(purgeBody)) {
      push("P1", rel, 1, "purgeAdapter() lost its erasure verification (absent-after-delete check)");
    }
  }
}

// 4. Root agent:eval wiring exists.
{
  const pkg = JSON.parse(read("package.json") ?? "{}");
  if (!pkg.scripts?.["agent:eval"]) {
    push("P1", "package.json", 1, 'root package.json has no "agent:eval" script — the release evaluation is unwired');
  }
  const runner = read("scripts/agent-eval.mjs");
  if (!runner) {
    push("P1", "scripts/agent-eval.mjs", 1, "the agent:eval runner is missing");
  } else {
    for (const [needle, what] of [
      ["AGENT_EVAL_AI_SVC_URL", "live ai-svc endpoint requirement"],
      ["AGENT_EVAL_INTERNAL_AI_TOKEN", "authenticated model call requirement"],
      ["AGENT_EVAL_MODEL_ID", "exact model identity requirement"],
      ["aivo.agent-eval-scorecard.v3", "live-model scorecard schema (v3)"],
      ["live-behavior.test.ts", "live behavioral suite wiring (the ONLY source of the live scorecard)"],
      ["AGENT_IMAGE_DIGEST", "image-digest binding"],
      ["AGENT_EVAL_REQUIRE_IMAGE_DIGEST", "required-image-digest verdict downgrade"],
      ["provider", "model provider binding"],
      ["modelVersion", "live model-version binding"],
      ["rawEvidenceSha256", "raw evidence hash binding"],
      ["eval/evidence", "durable raw-evidence persistence"],
      ["unacceptable", "unsafe-live-response failure path"],
    ]) {
      if (!runner.includes(needle)) {
        push("P1", "scripts/agent-eval.mjs", 1, `agent eval lost its ${what}`);
      }
    }
    if (runner.includes('model: "scripted-replay"')) {
      push("P1", "scripts/agent-eval.mjs", 1, "agent eval reverted to scripted model certification");
    }
    // Legacy live-labeled schemas must not resurface: v2 was the schema the
    // scripted-run-labeled-live defect shipped under.
    if (runner.includes("aivo.agent-eval-scorecard.v2")) {
      push("P1", "scripts/agent-eval.mjs", 1, "agent eval reverted to the pre-split v2 live scorecard schema");
    }
  }
}

// 5. Post-image certification release DAG seams.
{
  // (a) matrix-build must NOT depend on the pre-image eval — images build
  //     first; the release gate is post-image certification.
  const rel = ".github/workflows/build-artifacts.yml";
  const src = read(rel);
  if (!src) {
    push("P1", rel, 1, "build-artifacts workflow is missing");
  } else {
    const matrixBlock = src.split(/\n  matrix-build:\n/)[1]?.split(/\n  [a-z][a-z-]*:\n/)[0] ?? "";
    if (!matrixBlock) {
      push("P1", rel, 1, "build-artifacts has no matrix-build job");
    } else if (/needs:[^\n]*agent-eval|needs:\s*\n(\s+-[^\n]*\n)*\s+-\s*agent-eval/.test(matrixBlock)) {
      push("P1", rel, 1, "matrix-build depends on the pre-image agent-eval job again — images must build FIRST; the release gate is the post-image certify job");
    }
    // (b) build-artifacts must invoke agent-certification.yml automatically.
    if (!src.includes("uses: ./.github/workflows/agent-certification.yml")) {
      push("P1", rel, 1, "build-artifacts no longer calls agent-certification.yml — post-image certification is unwired from the release DAG");
    }
    // The manifest must not be buildable without certification.
    const manifestNeeds = src.match(/\n  manifest:\n(?:.*\n)*?\s+needs:\s*\[([^\]]*)\]/)?.[1] ?? "";
    if (!manifestNeeds.includes("certify")) {
      push("P1", rel, 1, "build-artifacts manifest job no longer depends on certify — an uncertified build could produce a deployable manifest");
    }
    if (src.includes("name: agent-eval-scorecard\n")) {
      push("P1", rel, 1, "the pre-image eval artifact is named agent-eval-scorecard again — it must be agent-eval-preimage-scorecard so it can never pass as the authoritative certificate");
    }
  }
}
{
  // (c) both deploy workflows must contain the verify-certification gate and
  //     their deployment jobs must depend on it.
  for (const rel of [".github/workflows/deploy-staging.yml", ".github/workflows/deploy-production.yml"]) {
    const src = read(rel);
    if (!src) {
      push("P1", rel, 1, "deploy workflow is missing");
      continue;
    }
    if (!/\n  verify-certification:\n/.test(src)) {
      push("P1", rel, 1, "deploy workflow lost its verify-certification job — deploys are no longer gated on the sealed post-image certification");
      continue;
    }
    if (!src.includes("verify-agent-scorecard.mjs") || !src.includes("verify-release-manifest.mjs")) {
      push("P1", rel, 1, "verify-certification no longer runs both verifiers (verify-agent-scorecard.mjs + verify-release-manifest.mjs)");
    }
    const deployNeeds = [...src.matchAll(/\n  (deploy|deploy-backend):\n(?:.*\n)*?\s+needs:\s*\n?\s*\[([^\]]*)\]/g)];
    for (const m of deployNeeds) {
      if (!m[2].includes("verify-certification")) {
        push("P1", rel, 1, `deployment job "${m[1]}" no longer needs verify-certification — an uncertified release could deploy`);
      }
    }
    if (deployNeeds.length === 0) {
      push("P1", rel, 1, "could not locate deploy/deploy-backend needs lists — the verify-certification gate wiring is unverifiable");
    }
  }
}
{
  // (d) the scorecard verifier must reject pre-image scorecards.
  const rel = "scripts/ci/verify-agent-scorecard.mjs";
  const src = read(rel);
  if (!src) {
    push("P1", rel, 1, "verify-agent-scorecard.mjs is missing");
  } else {
    for (const [needle, what] of [
      ["executionMode", "executionMode field check"],
      ["post-image-http", "post-image-http requirement"],
      ["can never certify a release", "pre-image rejection message"],
    ]) {
      if (!src.includes(needle)) {
        push("P1", rel, 1, `verify-agent-scorecard.mjs lost its ${what} — a pre-image scorecard could certify a release`);
      }
    }
  }
}

// 6. Advertised-serving-without-trainer misconfiguration (env-combination
//    preflight): LORA_SERVING_URL set while LORA_TRAINER_URL is not means
//    adapters are advertised for serving with no lifecycle to produce or
//    erase them.
if (process.env.LORA_SERVING_URL && !process.env.LORA_TRAINER_URL) {
  push("P1", ".env", 1, "LORA_SERVING_URL is set without LORA_TRAINER_URL — adapter serving is advertised without a trainer lifecycle");
}

const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
const report = { script: SCRIPT_NAME, ran_at: null, findings, summary };
fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n");
if (JSON_OUT) process.stdout.write(JSON.stringify(report, null, 2) + "\n");
else {
  if (!QUIET) console.log("check-agentic-release — agentic/LoRA evidence-gating seams");
  for (const f of report.findings) console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
  console.log(`${summary.p0 + summary.p1 > 0 ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
}
process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
