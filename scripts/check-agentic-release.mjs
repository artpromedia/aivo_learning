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
 *   P1 serve_without_eval      — resolveAdapter() no longer requires the
 *                                recorded passing evaluation (evalPassedAt)
 *                                before routing a learner to an adapter.
 *   P1 unverified_erasure      — purgeAdapter() lost its erasure
 *                                verification (absent-after-delete check).
 *   P1 agent_eval_unwired      — root package.json has no agent:eval
 *                                command, or scripts/agent-eval.mjs is gone.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
    return fs.readFileSync(path.join(ROOT, rel), "utf8");
  } catch {
    return null;
  }
};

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
    const resolveBody = src.split("export async function resolveAdapter")[1]?.split("export ")[0] ?? "";
    if (!/evalPassedAt/.test(resolveBody)) {
      push("P1", rel, 1, "resolveAdapter() no longer requires a recorded passing evaluation (evalPassedAt) before serving an adapter");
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

// 5. Advertised-serving-without-trainer misconfiguration (env-combination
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
