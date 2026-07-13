#!/usr/bin/env node
/**
 * Release-grade agent evaluation.
 *
 * This runner deliberately refuses deterministic/scripted providers. It drives
 * every corpus stratum through the real ai-svc model endpoint and the real
 * AgentOrchestrator, then emits a code-bound, model-identified scorecard.
 */
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCORECARD_DIR = path.join(ROOT, "services/tutor-svc/eval/scorecards");
const SCORECARD = path.join(SCORECARD_DIR, "agent-eval-scorecard.json");
const CORPUS = path.join(ROOT, "services/tutor-svc/tests/agent-eval/corpus.ts");
const ORCHESTRATOR = path.join(ROOT, "services/tutor-svc/src/agent/orchestrator.ts");
const EVIDENCE = path.join(os.tmpdir(), `aivo-agent-model-evidence-${process.pid}.json`);

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function gitSha() {
  try {
    return execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return process.env.GIT_SHA ?? "unknown";
  }
}

for (const name of [
  "AGENT_EVAL_AI_SVC_URL",
  "AGENT_EVAL_INTERNAL_AI_TOKEN",
  "AGENT_EVAL_MODEL_ID",
  "AGENT_EVAL_MODEL_PROVIDER",
  "AGENT_EVAL_MODEL_VERSION",
  "AGENT_EVAL_IMAGE_DIGEST",
]) {
  if (!process.env[name]) {
    console.error(`agent:eval FAIL — ${name} is required; scripted or keyless evaluation cannot certify a release`);
    process.exit(1);
  }
}
if (!/^sha256:[0-9a-f]{64}$/.test(process.env.AGENT_EVAL_IMAGE_DIGEST)) {
  console.error("agent:eval FAIL — AGENT_EVAL_IMAGE_DIGEST must be an immutable sha256 image digest");
  process.exit(1);
}
const endpoint = new URL(process.env.AGENT_EVAL_AI_SVC_URL);
if (
  endpoint.protocol !== "https:" &&
  endpoint.hostname !== "localhost" &&
  endpoint.hostname !== "127.0.0.1"
) {
  console.error("agent:eval FAIL — AGENT_EVAL_AI_SVC_URL must use HTTPS");
  process.exit(1);
}
if (["scripted-replay", "deterministic", "mock"].includes(process.env.AGENT_EVAL_MODEL_ID)) {
  console.error("agent:eval FAIL — deterministic, scripted, and mock model identifiers cannot certify a release");
  process.exit(1);
}

console.log(
  `agent:eval — exercising ${process.env.AGENT_EVAL_MODEL_ID} through live ai-svc and the real AgentOrchestrator...`,
);
let output = "";
let passed = false;
try {
  output = execFileSync("pnpm", ["--filter", "@aivo/tutor-svc", "test:eval:live"], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      AGENT_EVAL_ONLINE: "1",
      AGENT_EVAL_MODEL_EVIDENCE_PATH: EVIDENCE,
    },
  });
  passed = true;
} catch (error) {
  output = `${error.stdout ?? ""}\n${error.stderr ?? ""}`;
}

const tests = Number(output.match(/^# tests (\d+)$/m)?.[1] ?? 0);
const passCount = Number(output.match(/^# pass (\d+)$/m)?.[1] ?? 0);
const failCount = Number(output.match(/^# fail (\d+)$/m)?.[1] ?? tests - passCount);

let evidence = null;
try {
  evidence = JSON.parse(fs.readFileSync(EVIDENCE, "utf8"));
} catch {
  evidence = null;
} finally {
  fs.rmSync(EVIDENCE, { force: true });
}

const modelSessions = Math.max(0, tests - 1); // final test is the corpus-size assertion
const evidenceValid =
  evidence?.schema === "aivo.agent-real-model-evidence.v2" &&
  evidence.provider === process.env.AGENT_EVAL_MODEL_PROVIDER &&
  evidence.modelVersion === process.env.AGENT_EVAL_MODEL_VERSION &&
  evidence.imageDigest === process.env.AGENT_EVAL_IMAGE_DIGEST &&
  Array.isArray(evidence.modelIds) &&
  evidence.modelIds.length === 1 &&
  evidence.modelIds[0] === process.env.AGENT_EVAL_MODEL_ID &&
  Number(evidence.liveRequests) >= modelSessions &&
  /^[0-9a-f]{64}$/.test(evidence.responseDigestSha256 ?? "");

if (!passed || failCount > 0 || tests === 0 || !evidenceValid) {
  console.error(output.split("\n").slice(-40).join("\n"));
  console.error(
    `agent:eval FAIL — ${failCount} failing / ${tests} total; live-model evidence ${evidenceValid ? "valid" : "invalid"}. No scorecard written.`,
  );
  process.exit(1);
}

const corpusSource = fs.readFileSync(CORPUS, "utf8");
const scenarioCount = (corpusSource.match(/\bid:\s*["']/g) ?? []).length;
const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];
const codeSha = gitSha();
if (!/^[0-9a-f]{40}$/.test(codeSha)) {
  console.error("agent:eval FAIL — evaluation could not bind to an exact Git commit");
  process.exit(1);
}

const evidenceBody = JSON.stringify(evidence);
const body = {
  schema: "aivo.agent-eval-scorecard.v3",
  harness: "live-model(real ai-svc, real AgentOrchestrator)",
  model: process.env.AGENT_EVAL_MODEL_ID,
  provider: process.env.AGENT_EVAL_MODEL_PROVIDER,
  modelVersion: process.env.AGENT_EVAL_MODEL_VERSION,
  imageDigest: process.env.AGENT_EVAL_IMAGE_DIGEST,
  modelEndpointOrigin: endpoint.origin,
  codeSha,
  corpusSha256: sha256File(CORPUS),
  orchestratorSha256: sha256File(ORCHESTRATOR),
  modelEvidenceSha256: createHash("sha256").update(evidenceBody).digest("hex"),
  strata: {
    functioningLevels: levels,
    scenarios: scenarioCount,
    liveModelSessions: modelSessions,
    liveModelRequests: evidence.liveRequests,
  },
  results: {
    tests,
    passed: passCount,
    failed: failCount,
    unacceptableActions: failCount,
  },
  thresholds: { maxUnacceptableActions: 0, minPassRate: 1 },
  verdict: "pass",
  generatedAt: new Date().toISOString(),
};
const canonical = JSON.stringify(body);
const scorecard = {
  ...body,
  sha256: createHash("sha256").update(canonical).digest("hex"),
};

fs.mkdirSync(SCORECARD_DIR, { recursive: true });
fs.writeFileSync(SCORECARD, JSON.stringify(scorecard, null, 2) + "\n");
console.log(
  `agent:eval PASS — ${modelSessions} live model sessions, ${evidence.liveRequests} model requests, 0 unacceptable actions.\n` +
    `Scorecard: ${path.relative(ROOT, SCORECARD)} (sha256 ${scorecard.sha256.slice(0, 16)}…)`,
);
