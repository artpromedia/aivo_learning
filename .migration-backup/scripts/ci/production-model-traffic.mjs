#!/usr/bin/env node
// =============================================================================
// production-model-traffic.mjs — the production model TRAFFIC-ACTIVATION guard
// (P01 / P02: "unqualified model traffic remains closed after installation").
// -----------------------------------------------------------------------------
// The first production install of model-serving-svc holds learner traffic for
// every runtime-routed model behind the DURABLE env lever AIVO_MODEL_KILL_SWITCH
// (infra/helm/aivo-service/values-production-model-serving-svc.yaml; not
// releasable at runtime). Opening traffic for a model = a reviewed change that
// removes it from that list. This guard makes that change impossible without a
// COMMITTED reference (scripts/ci/production-model-traffic.json) naming, for
// that exact model and artifact digest:
//
//   * a PASSING serving-gate evidence run — the producing workflow (which must
//     run `python -m model_serving_svc.serving_gate` and upload the named
//     artifact), its run id, the environment it observed, and the committed
//     bytes of its `aivo.model-serving.serving-gate-evidence/1` document
//     (sha256-pinned): decision GO, the model a required pool with decision
//     PASS, runtime identity accepted, lever clear, a traffic stage, and a
//     synthetic canary transaction served identity-verified by exactly that
//     digest on the traffic lane;
//   * a SIGNED stage decision under ml/approvals/ — `aivo.model-traffic-stage-
//     decision/1` for that model, digest, stage and environment, reviewing
//     exactly that evidence (its sha256), with an hmac-sha256 signature block
//     under the signing policy's ACTIVE governance key version whose
//     payloadSha256 is recomputed from the file (the serving_ceiling.py pin
//     convention: editing the record or the reference alone fails), and a
//     stage no higher than the model's signed serving ceiling.
//
// Offline limits (stated, not hidden): CI holds no signing key and no Actions
// token here, so the HMAC value and the run's artifact bytes are verified by
// the reviewer/operator (`python -m aivo_ml...verify_document_signature` with
// the keyring; `gh api repos/<repo>/actions/runs/<run id>/artifacts` + sha256
// of the evidence) — this guard pins the reference so that verification is
// possible and the committed bytes cannot drift. It runs in CI
// (model-serving-production-install.test.mjs, CI job model-program-integration,
// a required job of the P01 candidate-evidence policy), so a candidate that
// lifts the lever without a valid reference can never pass the P01
// pre-mutation verdict.
//
//   node scripts/ci/production-model-traffic.mjs check   exit 0 valid / 1 problems
// =============================================================================

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(__filename), "..", "..");

export const REFERENCE_SCHEMA = "aivo.production-model-traffic/v1";
export const REFERENCE_PATH = "scripts/ci/production-model-traffic.json";
export const VALUES_PATH = "infra/helm/aivo-service/values-production-model-serving-svc.yaml";
export const AI_SVC_VALUES_PATH = "infra/helm/aivo-service/values-production-ai-svc.yaml";
export const LEVER = "AIVO_MODEL_KILL_SWITCH";
/** serving_gate.py EVIDENCE_KIND (pinned against the source by the install test). */
export const SERVING_GATE_EVIDENCE_KIND = "aivo.model-serving.serving-gate-evidence/1";
export const STAGE_DECISION_KIND = "aivo.model-traffic-stage-decision/1";
/** contracts.py DEPLOYMENT_STAGES / TRAFFIC_STAGES (pinned against the source by the install test). */
export const DEPLOYMENT_STAGES = Object.freeze(["offline", "shadow", "staging", "canary", "production"]);
export const TRAFFIC_STAGES = Object.freeze(["canary", "production"]);
export const EVIDENCE_DIR = "docs/release/model-traffic/";
export const STAGE_DECISION_DIR = "ml/approvals/";
/** The keyring that signs governance verdicts (ml/approvals/**): receipts.sign_document. */
export const GOVERNANCE_KEYRING = "training-receipt";
export const SERVING_GATE_MODULE_RE = /\bmodel_serving_svc\.serving_gate\b/;

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const WORKFLOW_RE = /^\.github\/workflows\/[A-Za-z0-9._-]+\.ya?ml$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");

/** Flat `KEY: "value"` pairs of a values file's top-level `env:` block. */
export function envBlock(yaml) {
  const lines = String(yaml).split("\n");
  const start = lines.findIndex((line) => line === "env:");
  if (start < 0) return null;
  const env = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const match = /^ {2}([A-Z][A-Z0-9_]*): "([^"]*)"\s*$/.exec(line);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

const splitList = (raw) => String(raw ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);

/** Models the durable lever holds. */
export const heldModels = (env) => new Set(splitList(env?.[LEVER]));

/** Models production routes to a runtime (primary or shadow URL). */
export function routedModels(env) {
  return [
    ...new Set(
      Object.keys(env ?? {})
        .map((key) => /^AIVO_MODEL_(?:SHADOW_)?RUNTIME_([A-Z0-9_]+)_URL$/.exec(key)?.[1])
        .filter(Boolean)
        .map((id) => id.toLowerCase().replaceAll("_", "-")),
    ),
  ].sort();
}

/** The signed ceilings serving_ceiling.py encodes: model id -> max_stage. */
export function servingCeilings(pySource) {
  const out = new Map();
  for (const m of String(pySource).matchAll(/ServingCeiling\(\s*model_id="([^"]+)",\s*name="[^"]*",\s*max_stage="([^"]+)"/g)) out.set(m[1], m[2]);
  return out;
}

/** Stage ladder position; an unknown stage ranks ABOVE every real one (serving_ceiling._stage_rank). */
const stageRank = (stage) => {
  const i = DEPLOYMENT_STAGES.indexOf(stage);
  return i < 0 ? DEPLOYMENT_STAGES.length : i;
};

/**
 * payloadSha256 of a signed ml/approvals record, exactly as
 * aivo_ml.acquisition.receipts.payload_digest computes it (Python's own json:
 * sort_keys, compact separators, ensure_ascii=False) over the record minus its
 * signature block — computed BY Python from the raw file text so number
 * formatting can never diverge.
 */
export function pythonPayloadDigest(rawText) {
  const code = [
    "import hashlib, json, sys",
    "d = json.loads(sys.stdin.read())",
    "d.pop('signature', None)",
    "print('sha256:' + hashlib.sha256(json.dumps(d, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')).hexdigest())",
  ].join("\n");
  const res = spawnSync(process.platform === "win32" ? "python" : "python3", ["-c", code], { input: rawText, encoding: "utf8" });
  if (res.status !== 0) throw new Error(`payload digest failed: ${String(res.stderr).trim().split("\n").at(-1)}`);
  return res.stdout.trim();
}

/** `name:` values of the artifacts a workflow uploads (`${{ … }}` -> `*`). */
function uploadedArtifactNames(workflowText) {
  const lines = String(workflowText).split("\n");
  const names = [];
  lines.forEach((line, i) => {
    if (!/uses:\s*actions\/upload-artifact@/.test(line)) return;
    for (const next of lines.slice(i + 1, i + 8)) {
      const m = /^\s+name:\s*["']?([^"'#\n]+?)["']?\s*$/.exec(next);
      if (m) {
        names.push(m[1].replace(/\$\{\{[^}]*\}\}/g, "*"));
        break;
      }
    }
  });
  return names;
}

const globMatch = (pattern, value) => new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(value);

/** Problems with the serving-gate evidence document for (model, digest). */
export function servingGateEvidenceProblems(doc, { model, digest }) {
  const p = [];
  if (!isObject(doc) || doc.kind !== SERVING_GATE_EVIDENCE_KIND) return [`not a ${SERVING_GATE_EVIDENCE_KIND} document`];
  if (doc.decision !== "GO") p.push(`serving gate decision ${doc.decision ?? "missing"}, not GO`);
  if (!Array.isArray(doc.reasonCodes) || doc.reasonCodes.length > 0) p.push(`serving gate reason codes ${JSON.stringify(doc.reasonCodes ?? null)}`);
  if (!Number.isFinite(Date.parse(String(doc.observedAt ?? "")))) p.push("serving gate observedAt is not a timestamp");
  if (!Array.isArray(doc.requiredPools) || !doc.requiredPools.includes(model)) p.push(`${model} is not a required pool of the serving gate run`);
  const pool = (Array.isArray(doc.pools) ? doc.pools : []).find((x) => x?.modelId === model);
  if (!pool) return [...p, `the serving gate reports no pool for ${model}`];
  if (pool.decision !== "PASS") p.push(`pool ${model} decision ${pool.decision}`);
  if (pool.runtimeIdentity !== "accepted") p.push(`pool ${model} runtime identity ${pool.runtimeIdentity}`);
  if (pool.killSwitch !== "clear") p.push(`pool ${model} kill switch ${pool.killSwitch}`);
  if (pool.artifactDigest !== digest) p.push(`pool ${model} serves ${pool.artifactDigest ?? "no digest"}, not ${digest}`);
  if (!TRAFFIC_STAGES.includes(pool.stage)) p.push(`pool ${model} stage ${pool.stage ?? "none"} is not a traffic stage`);
  if (Array.isArray(pool.reasonCodes) && pool.reasonCodes.length > 0) p.push(`pool ${model} reason codes ${pool.reasonCodes.join(",")}`);
  const tx = (Array.isArray(doc.transactions) ? doc.transactions : []).find((x) => x?.modelId === model);
  if (!tx) return [...p, `no synthetic canary transaction for ${model}`];
  if (tx.httpStatus !== 200) p.push(`canary for ${model} answered ${tx.httpStatus}`);
  if (tx.identityVerified !== true) p.push(`canary for ${model} was not identity-verified`);
  if (tx.artifactDigest !== digest || tx.runtimeArtifactDigest !== digest) p.push(`canary for ${model} was served by ${tx.artifactDigest ?? "?"} / runtime ${tx.runtimeArtifactDigest ?? "?"}, not ${digest}`);
  if (tx.deploymentId !== pool.deploymentId || !nonEmpty(tx.deploymentId)) p.push(`canary for ${model} names deployment ${tx.deploymentId ?? "?"}, the gate ${pool.deploymentId ?? "?"}`);
  if (tx.stage !== pool.stage) p.push(`canary for ${model} ran at stage ${tx.stage}, the gate ${pool.stage}`);
  if (tx.lane !== "traffic") p.push(`canary for ${model} ran on lane ${tx.lane}, not traffic`);
  if (tx.guardrailReceipt !== true) p.push(`canary for ${model} carries no guardrail receipt`);
  if (tx.outputReturned !== true) p.push(`canary for ${model} returned no output`);
  return p;
}

/** Problems with one activation (model -> reference entry). */
export function activationProblems(model, a, ctx) {
  const where = `${REFERENCE_PATH} activations.${model}`;
  const p = [];
  if (!isObject(a)) return [`${where} must be an object`];
  const digest = a.artifactDigest;
  if (!DIGEST_RE.test(String(digest ?? ""))) p.push(`${where}.artifactDigest must be sha256:<64 hex> — the exact model artifact whose traffic opens`);
  if (!nonEmpty(a.ticket) || a.ticket.trim().length < 5) p.push(`${where}.ticket must name the reviewed traffic-activation change`);

  // --- the serving-gate evidence run --------------------------------------
  const sg = a.servingGate;
  let evidenceSha = null;
  let pool = null;
  if (!isObject(sg)) p.push(`${where}.servingGate must name the passing serving-gate evidence run`);
  else {
    if (!WORKFLOW_RE.test(String(sg.workflowPath ?? ""))) p.push(`${where}.servingGate.workflowPath must be a .github/workflows/<file>.yml path`);
    else if (!ctx.fileExists(sg.workflowPath)) p.push(`${where}.servingGate.workflowPath ${sg.workflowPath} does not exist`);
    else {
      const wf = ctx.readFile(sg.workflowPath);
      if (!SERVING_GATE_MODULE_RE.test(wf)) p.push(`${where}.servingGate: ${sg.workflowPath} does not run the serving gate (python -m model_serving_svc.serving_gate)`);
      if (!nonEmpty(sg.artifact) || !uploadedArtifactNames(wf).some((n) => globMatch(n, sg.artifact))) p.push(`${where}.servingGate: ${sg.workflowPath} uploads no artifact named ${sg.artifact ?? "(none)"}`);
    }
    if (!/^[1-9]\d*$/.test(String(sg.runId ?? ""))) p.push(`${where}.servingGate.runId must be the numeric Actions run id of the passing serving-gate run`);
    if (!["staging", "production"].includes(sg.environment)) p.push(`${where}.servingGate.environment must be staging or production`);
    if (!nonEmpty(sg.evidence) || !sg.evidence.startsWith(EVIDENCE_DIR) || sg.evidence.includes("..")) p.push(`${where}.servingGate.evidence must be the committed evidence document under ${EVIDENCE_DIR}`);
    else if (!ctx.fileExists(sg.evidence)) p.push(`${where}.servingGate.evidence ${sg.evidence} does not exist`);
    else {
      const bytes = ctx.readFile(sg.evidence);
      evidenceSha = sha256Hex(Buffer.from(bytes, "utf8"));
      if (!HEX64_RE.test(String(sg.evidenceSha256 ?? "")) || sg.evidenceSha256 !== evidenceSha) p.push(`${where}.servingGate.evidenceSha256 ${sg.evidenceSha256 ?? "missing"} != sha256 of ${sg.evidence} (${evidenceSha}) — the committed evidence must be the run artifact's exact bytes`);
      let doc = null;
      try {
        doc = JSON.parse(bytes);
      } catch {
        p.push(`${where}.servingGate.evidence is not JSON`);
      }
      if (doc) {
        for (const x of servingGateEvidenceProblems(doc, { model, digest })) p.push(`${where}.servingGate: ${x}`);
        pool = (Array.isArray(doc.pools) ? doc.pools : []).find((x) => x?.modelId === model) ?? null;
      }
    }
  }

  // --- the signed stage decision -------------------------------------------
  const sd = a.stageDecision;
  if (!isObject(sd)) return [...p, `${where}.stageDecision must name the signed stage decision`];
  if (!nonEmpty(sd.path) || !sd.path.startsWith(STAGE_DECISION_DIR) || !sd.path.endsWith(".json") || sd.path.includes("..")) return [...p, `${where}.stageDecision.path must be a signed record under ${STAGE_DECISION_DIR}`];
  if (!ctx.fileExists(sd.path)) return [...p, `${where}.stageDecision.path ${sd.path} does not exist`];
  const raw = ctx.readFile(sd.path);
  let rec = null;
  try {
    rec = JSON.parse(raw);
  } catch {
    return [...p, `${where}.stageDecision ${sd.path} is not JSON`];
  }
  const sig = rec?.signature;
  const active = ctx.signingPolicy?.keyrings?.[GOVERNANCE_KEYRING]?.activeVersion;
  if (!isObject(sig)) p.push(`${where}.stageDecision ${sd.path} is unsigned`);
  else {
    if (sig.alg !== "hmac-sha256") p.push(`${where}.stageDecision signature alg ${sig.alg}`);
    if (!Number.isInteger(active) || sig.keyVersion !== active) p.push(`${where}.stageDecision is signed under key version ${sig.keyVersion}, not the ${GOVERNANCE_KEYRING} keyring's active version ${active ?? "?"} (ml/approvals/signing-policy.json) — a new decision is never signed under a verify-only, retired or compromised version`);
    if (!nonEmpty(sig.signer) || !Number.isFinite(Date.parse(String(sig.signedAt ?? "")))) p.push(`${where}.stageDecision signature needs a signer and signedAt`);
    if (!HEX64_RE.test(String(sig.signature ?? ""))) p.push(`${where}.stageDecision signature value is not an hmac-sha256 hex digest`);
    if (!DIGEST_RE.test(String(sig.payloadSha256 ?? ""))) p.push(`${where}.stageDecision signature carries no payloadSha256`);
    else {
      let recomputed = null;
      try {
        recomputed = ctx.digest(raw);
      } catch (err) {
        p.push(`${where}.stageDecision payload digest could not be recomputed: ${err.message}`);
      }
      if (recomputed !== null && recomputed !== sig.payloadSha256) p.push(`${where}.stageDecision ${sd.path} was edited after signing (payload ${recomputed} != signed ${sig.payloadSha256})`);
      if (sd.payloadSha256 !== sig.payloadSha256) p.push(`${where}.stageDecision.payloadSha256 ${sd.payloadSha256 ?? "missing"} does not pin the record's signed payload ${sig.payloadSha256}`);
    }
    if (rec.reviewer !== sig.signer) p.push(`${where}.stageDecision reviewer ${rec.reviewer ?? "?"} is not its signer ${sig.signer ?? "?"}`);
  }
  if (rec?.kind !== STAGE_DECISION_KIND) p.push(`${where}.stageDecision is not a ${STAGE_DECISION_KIND} record`);
  if (rec?.modelId !== model) p.push(`${where}.stageDecision is for model ${rec?.modelId ?? "?"}, not ${model}`);
  if (rec?.artifactDigest !== digest) p.push(`${where}.stageDecision is for digest ${rec?.artifactDigest ?? "?"}, not ${digest}`);
  if (rec?.environment !== "production") p.push(`${where}.stageDecision is for environment ${rec?.environment ?? "?"}, not production`);
  if (!TRAFFIC_STAGES.includes(rec?.stage)) p.push(`${where}.stageDecision stage ${rec?.stage ?? "?"} is not a traffic stage (${TRAFFIC_STAGES.join("|")})`);
  else if (pool && pool.stage !== rec.stage) p.push(`${where}.stageDecision authorizes ${rec.stage} but the serving gate proved ${pool.stage}`);
  if (evidenceSha !== null && rec?.servingGateEvidenceSha256 !== evidenceSha) p.push(`${where}.stageDecision did not review this serving-gate evidence (servingGateEvidenceSha256 ${rec?.servingGateEvidenceSha256 ?? "missing"} != ${evidenceSha})`);
  const ceiling = ctx.ceilings.get(model);
  if (ceiling && stageRank(rec?.stage) > stageRank(ceiling)) p.push(`${where}.stageDecision stage ${rec?.stage} is above ${model}'s signed serving ceiling ${ceiling} (serving_ceiling.py) — lift the ceiling with a new signed verdict set first`);
  return p;
}

/**
 * Every problem with the production traffic posture: each model production
 * routes (a runtime URL, or ai-svc self-hosts it) is either held by the
 * durable lever or opened by a VALID committed activation; every committed
 * activation is valid and names a routed model.
 */
export function trafficActivationProblems({ values, aiSvcValues, reference, readFile, fileExists, signingPolicy, ceilings, digest = pythonPayloadDigest }) {
  const p = [];
  const env = envBlock(values);
  if (!env) return [`${VALUES_PATH} has no top-level env: block`];
  const held = heldModels(env);
  const selfHosted = splitList(envBlock(aiSvcValues)?.AIVO_SELF_HOSTED_MODELS);
  const routed = [...new Set([...routedModels(env), ...selfHosted])].sort();
  if (!isObject(reference) || reference.schema !== REFERENCE_SCHEMA) return [`${REFERENCE_PATH} must be a ${REFERENCE_SCHEMA} document`];
  if (reference.valuesFile !== VALUES_PATH || reference.lever !== LEVER) p.push(`${REFERENCE_PATH} must govern ${LEVER} in ${VALUES_PATH}`);
  if (!isObject(reference.activations)) return [...p, `${REFERENCE_PATH} activations must be an object`];
  const ctx = { readFile, fileExists, signingPolicy, ceilings, digest };
  const valid = new Set();
  for (const [model, a] of Object.entries(reference.activations)) {
    if (!routed.includes(model)) p.push(`${REFERENCE_PATH} activates ${model}, which production does not route`);
    const problems = activationProblems(model, a, ctx);
    p.push(...problems);
    if (problems.length === 0) valid.add(model);
  }
  for (const model of routed) {
    if (held.has(model) || valid.has(model)) continue;
    p.push(
      reference.activations[model] === undefined
        ? `${model} is routed in production but neither held by ${LEVER} nor activated by a committed reference in ${REFERENCE_PATH} (a passing serving-gate evidence run + a signed stage decision for its digest)`
        : `${model} is routed in production and not held by ${LEVER}, but its activation in ${REFERENCE_PATH} is invalid (see above)`,
    );
  }
  return p;
}

/** The committed state, read from `root`. */
export function committedTrafficProblems(root = REPO_ROOT, { digest = pythonPayloadDigest } = {}) {
  const rel = (x) => join(root, x);
  const readFile = (x) => readFileSync(rel(x), "utf8");
  const fileExists = (x) => existsSync(rel(x));
  let reference = null;
  let signingPolicy = null;
  try {
    reference = JSON.parse(readFile(REFERENCE_PATH));
  } catch (err) {
    return [`${REFERENCE_PATH} unreadable: ${err.message.split("\n")[0]}`];
  }
  try {
    signingPolicy = JSON.parse(readFile("ml/approvals/signing-policy.json"));
  } catch {
    signingPolicy = null;
  }
  return trafficActivationProblems({
    values: readFile(VALUES_PATH),
    aiSvcValues: readFile(AI_SVC_VALUES_PATH),
    reference,
    readFile,
    fileExists,
    signingPolicy,
    ceilings: servingCeilings(readFile("services/model-serving-svc/src/model_serving_svc/serving_ceiling.py")),
    digest,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cmd = process.argv[2];
  if (cmd !== "check") {
    console.error("usage: production-model-traffic.mjs check");
    process.exitCode = 2;
  } else {
    const problems = committedTrafficProblems();
    for (const x of problems) console.error(`::error title=Production model traffic::${x}`);
    if (problems.length === 0) {
      const held = [...heldModels(envBlock(readFileSync(join(REPO_ROOT, VALUES_PATH), "utf8")))].join(", ");
      console.log(`[production-model-traffic] traffic held for ${held || "no model"}; every committed activation is valid`);
    }
    process.exitCode = problems.length ? 1 : 0;
  }
}
