#!/usr/bin/env node
// =============================================================================
// verify-candidate-evidence.mjs — P01 canonical candidate-evidence verifier.
// -----------------------------------------------------------------------------
// ONE verifier binds a production promotion to the exact candidate SHA and to
// every required piece of evidence (CI incl. the P07 real-Postgres family/IEP
// certification, Security, supply chain, API/UI E2E, real-infra E2E, the
// build's release manifest, the staging deployment of that same manifest,
// device + store evidence for mobile scope, model evidence for model scope,
// and — after the controlled installation — this run's rollout, smoke,
// served identity and deploy report). Policy: scripts/ci/candidate-evidence-
// policy.json (trusted workflows by PATH + numeric ID, never display name).
//
//   evaluate   collect evidence from the Actions REST API (GITHUB_TOKEN,
//              actions:read) — or read a stored --snapshot — judge it with
//              the pure core (candidate-evidence-core.mjs), seal the verdict
//              (sha256 over canonical JSON + HMAC-SHA256 when
//              CANDIDATE_EVIDENCE_HMAC_KEY is set) and write it.
//                --phase staging-certification|pre-mutation|post-rollout
//                --sha <40-hex>            the candidate (required)
//                --manifest <path>         promoted release-manifest.json
//                                          (required outside staging-certification)
//                --image <repo@sha256:..>  promoted frontend image (repeatable)
//                --scope full|emergency-partial   (default: derived)
//                --scope-file <path>       committed production-release-scope.json
//                --not-applicable <component>=<justification>   (repeatable)
//                --waiver <gate>=<justification>                (repeatable)
//                --db-cert-manifest <path> the CANDIDATE's committed
//                                          db-certification-manifest.json
//                --pre-mutation-verdict <path>   (post-rollout: this run's)
//                --out <path>              verdict file (required)
//                --snapshot-out <path>     also write the observed snapshot
//                --snapshot <path>         evaluate a stored snapshot offline
//                --now <iso>               only with --snapshot (reproduction)
//                --wait-pending-minutes <n> re-observe while the ONLY hold
//                                          reasons are pending work (bounded)
//                --poll-seconds <n>        (default 90)
//                --policy <path>           (default: the committed policy)
//              exit 0 = PHASE_PASS / FULL_PRODUCTION_GO / PARTIAL_SCOPED_GO,
//              exit 1 = HOLD, exit 2 = usage/configuration error.
//   verify     check a sealed verdict (tamper evidence + expectations):
//                --verdict <path> [--expect-sha <sha>] [--expect-phase <p>]
//                [--expect-decision A,B] [--expect-environment <env>]
//                [--require-signature]
//   summarize  --verdict <path>: print the operator markdown.
//
// Secrets: the token and the HMAC key are read from the environment and never
// printed; artifact downloads never forward the token to the blob host.
// =============================================================================

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadManifest as loadDbCertificationManifest } from "./db-certification.mjs";
import {
  DECISION,
  PHASES,
  REASON,
  checkVerdictExpectations,
  evaluateCandidate,
  renderVerdictMarkdown,
  resolveScope,
  sealVerdict,
  sha256Hex,
  validatePolicy,
  verifyVerdictIntegrity,
} from "./candidate-evidence-core.mjs";
import { collectSnapshot, createGitHubClient } from "./candidate-evidence-github.mjs";

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(__filename), "..", "..");
export const DEFAULT_POLICY = join(REPO_ROOT, "scripts", "ci", "candidate-evidence-policy.json");
const REPEATABLE = new Set(["image", "not-applicable", "waiver"]);
const HMAC_ENV = "CANDIDATE_EVIDENCE_HMAC_KEY";

class UsageError extends Error {}

export function parseArgs(argv) {
  const out = { _: [], image: [], "not-applicable": [], waiver: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const key = eq > 2 ? a.slice(2, eq) : a.slice(2);
    let value;
    if (eq > 2) value = a.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) value = argv[++i];
    else value = true;
    if (REPEATABLE.has(key)) {
      if (value === true) throw new UsageError(`--${key} needs a value`);
      out[key].push(value);
    } else out[key] = value;
  }
  return out;
}

/** "component=justification" -> {component, justification}. */
function splitPair(raw, flag) {
  const i = String(raw).indexOf("=");
  if (i <= 0) throw new UsageError(`--${flag} expects <name>=<justification>, got "${raw}"`);
  return [raw.slice(0, i).trim(), raw.slice(i + 1)];
}

function escapeAnnotation(s) {
  return String(s).replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function readJsonFile(path, label) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new UsageError(`cannot read ${label} at ${path}: ${err.message.split("\n")[0]}`);
  }
}

function hmacKeyFromEnv(env) {
  const v = env[HMAC_ENV];
  return typeof v === "string" && v !== "" ? v : null;
}

function writeJson(path, obj) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, `${JSON.stringify(obj, null, 2)}\n`);
}

function loadPolicy(path) {
  const raw = readFileSync(path);
  const policy = JSON.parse(raw.toString("utf8"));
  const problems = validatePolicy(policy);
  if (problems.length) throw new UsageError(`invalid policy ${path}: ${problems.join("; ")}`);
  return { policy, sha256: sha256Hex(raw) };
}

function loadCandidate(args) {
  const sha = typeof args.sha === "string" ? args.sha.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new UsageError("--sha <40-hex candidate commit> is required");
  let manifest = null;
  if (typeof args.manifest === "string") {
    if (!existsSync(args.manifest)) throw new UsageError(`--manifest ${args.manifest} does not exist`);
    const bytes = readFileSync(args.manifest);
    let doc = null;
    try {
      doc = JSON.parse(bytes.toString("utf8"));
    } catch {
      doc = null;
    }
    manifest = { sha256: sha256Hex(bytes), doc, path: args.manifest };
  }
  const images = args.image.map((s) => String(s).trim()).filter(Boolean);
  return { sha, manifest, images };
}

function loadDbCertification(path) {
  if (typeof path !== "string" || !existsSync(path)) return null;
  try {
    const { manifest, sha256 } = loadDbCertificationManifest(path);
    return { manifest, sha256 };
  } catch {
    return null;
  }
}

/** Evaluation clock: real time, or --now for an offline (--snapshot) reproduction only. */
function evaluationNow(args) {
  if (args.now === undefined) return Date.now();
  if (typeof args.snapshot !== "string") throw new UsageError("--now is only valid with --snapshot (offline reproduction)");
  const t = Date.parse(String(args.now));
  if (!Number.isFinite(t)) throw new UsageError("--now must be an ISO timestamp");
  return t;
}

async function evaluateOnce({ args, env, policy, policySha256, phase, candidate, scope, context, currentRun, client, cache, log }) {
  let snapshot;
  const now = evaluationNow(args);
  let mode = "online";
  if (typeof args.snapshot === "string") {
    snapshot = readJsonFile(args.snapshot, "snapshot");
    mode = "offline-snapshot";
  } else {
    snapshot = await collectSnapshot({
      client,
      policy,
      phase,
      candidateSha: candidate.sha,
      currentRun,
      skipComponents: new Set(scope.notApplicable.map((n) => n.component)),
      now,
      cache,
      log,
    });
  }
  const evaluator = {
    mode,
    repository: env.GITHUB_REPOSITORY ?? null,
    workflowRef: env.GITHUB_WORKFLOW_REF ?? null,
    runId: env.GITHUB_RUN_ID ?? null,
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
    job: env.GITHUB_JOB ?? null,
  };
  const verdict = evaluateCandidate({ policy, policySha256, phase, candidate, scope, snapshot, context, currentRun, evaluator, now });
  return { verdict, snapshot };
}

async function cmdEvaluate(args, env, log) {
  const phase = args.phase;
  if (!PHASES.includes(phase)) throw new UsageError(`--phase must be one of ${PHASES.join(", ")}`);
  if (typeof args.out !== "string") throw new UsageError("--out <verdict.json> is required");
  const { policy, sha256: policySha256 } = loadPolicy(typeof args.policy === "string" ? args.policy : DEFAULT_POLICY);
  if (env.GITHUB_REPOSITORY && env.GITHUB_REPOSITORY !== policy.repository) {
    throw new UsageError(`this policy trusts ${policy.repository}; refusing to evaluate from ${env.GITHUB_REPOSITORY}`);
  }
  const candidate = loadCandidate(args);
  const scope = resolveScope({
    policy,
    now: evaluationNow(args),
    requestedMode: typeof args.scope === "string" ? args.scope : null,
    scopeFile: typeof args["scope-file"] === "string" ? readJsonFile(args["scope-file"], "scope file") : null,
    notApplicable: args["not-applicable"].map((raw) => {
      const [component, justification] = splitPair(raw, "not-applicable");
      return { component, justification, source: "dispatch" };
    }),
    waivers: args.waiver.map((raw) => {
      const [gate, justification] = splitPair(raw, "waiver");
      return { gate, justification };
    }),
  });
  const hmacKey = hmacKeyFromEnv(env);
  const context = { dbCertification: loadDbCertification(args["db-cert-manifest"]) };
  const currentRun = env.GITHUB_RUN_ID ? { id: Number(env.GITHUB_RUN_ID), attempt: Number(env.GITHUB_RUN_ATTEMPT ?? "1") } : null;
  if (phase === "post-rollout") {
    const path = args["pre-mutation-verdict"];
    if (typeof path === "string" && existsSync(path)) {
      const verdict = readJsonFile(path, "pre-mutation verdict");
      context.preMutation = { verdict, integrity: verifyVerdictIntegrity(verdict, { hmacKey, requireSignature: Boolean(hmacKey) }) };
    }
  }
  const client = typeof args.snapshot === "string" ? null : createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
  const cache = new Map();
  const waitMinutes = args["wait-pending-minutes"] !== undefined ? Number(args["wait-pending-minutes"]) : 0;
  const pollSeconds = args["poll-seconds"] !== undefined ? Number(args["poll-seconds"]) : 90;
  if (!(waitMinutes >= 0) || !(pollSeconds >= 5)) throw new UsageError("--wait-pending-minutes >= 0 and --poll-seconds >= 5");
  const deadline = Date.now() + waitMinutes * 60_000;
  let result;
  for (let attempt = 1; ; attempt++) {
    result = await evaluateOnce({ args, env, policy, policySha256, phase, candidate, scope, context, currentRun, client, cache, log });
    const onlyPending = result.verdict.decision === DECISION.HOLD && result.verdict.reasons.length > 0 && result.verdict.reasons.every((r) => r.code === REASON.EVIDENCE_PENDING);
    if (!onlyPending || typeof args.snapshot === "string" || Date.now() + pollSeconds * 1000 > deadline) break;
    log(`[candidate-evidence] observation ${attempt}: only pending work (${result.verdict.reasonCodes.join(", ")}); re-observing in ${pollSeconds}s`);
    await new Promise((r) => setTimeout(r, pollSeconds * 1000));
  }
  const sealed = sealVerdict(result.verdict, { hmacKey });
  writeJson(args.out, sealed);
  if (typeof args["snapshot-out"] === "string") writeJson(args["snapshot-out"], result.snapshot);
  if (!hmacKey) console.error(`::warning title=Candidate evidence verdict unsigned::${HMAC_ENV} is not configured — the verdict is sha256-sealed but not HMAC-signed.`);
  for (const r of sealed.reasons) console.error(`::error title=Candidate evidence HOLD (${r.evidenceId}:${r.code})::${escapeAnnotation(r.detail)}`);
  console.log(`[candidate-evidence] ${sealed.phase} ${sealed.candidate.sha}: ${sealed.decision} — ${sealed.summary.pass} pass, ${sealed.summary.hold} hold, ${sealed.summary.notApplicable} n/a; verdict sha256 ${sealed.integrity.sha256}`);
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, `decision=${sealed.decision}\nverdict_sha256=${sealed.integrity.sha256}\nscope=${sealed.scope.mode}\n`);
  }
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${renderVerdictMarkdown(sealed)}\n`);
  return sealed.decision === DECISION.HOLD ? 1 : 0;
}

function cmdVerify(args, env) {
  if (typeof args.verdict !== "string") throw new UsageError("verify needs --verdict <path>");
  const verdict = readJsonFile(args.verdict, "verdict");
  const hmacKey = hmacKeyFromEnv(env);
  const integrity = verifyVerdictIntegrity(verdict, { hmacKey, requireSignature: args["require-signature"] === true });
  const problems = [
    ...integrity.errors,
    ...checkVerdictExpectations(verdict, {
      expectSha: typeof args["expect-sha"] === "string" ? args["expect-sha"] : null,
      expectPhase: typeof args["expect-phase"] === "string" ? args["expect-phase"] : null,
      expectEnvironment: typeof args["expect-environment"] === "string" ? args["expect-environment"] : null,
      expectDecisions: typeof args["expect-decision"] === "string" ? args["expect-decision"].split(",").map((s) => s.trim()).filter(Boolean) : null,
    }),
  ];
  for (const w of integrity.warnings) console.error(`::warning title=Candidate evidence verdict::${escapeAnnotation(w)}`);
  for (const p of problems) console.error(`::error title=Candidate evidence verdict rejected::${escapeAnnotation(p)}`);
  if (problems.length) return 1;
  console.log(`[candidate-evidence] ${args.verdict}: ${verdict.decision} (${verdict.phase}) for ${verdict.candidate?.sha} — integrity verified${hmacKey ? " (HMAC)" : " (sha256 only)"}`);
  return 0;
}

function cmdSummarize(args, env) {
  if (typeof args.verdict !== "string") throw new UsageError("summarize needs --verdict <path>");
  const verdict = readJsonFile(args.verdict, "verdict");
  const integrity = verifyVerdictIntegrity(verdict, { hmacKey: hmacKeyFromEnv(env) });
  process.stdout.write(renderVerdictMarkdown(verdict, { integrity }));
  return integrity.ok ? 0 : 1;
}

export async function main(argv = process.argv.slice(2), env = process.env, log = (m) => console.log(m)) {
  try {
    const args = parseArgs(argv);
    const cmd = args._[0];
    if (cmd === "evaluate") return await cmdEvaluate(args, env, log);
    if (cmd === "verify") return cmdVerify(args, env);
    if (cmd === "summarize") return cmdSummarize(args, env);
    throw new UsageError("usage: verify-candidate-evidence.mjs <evaluate|verify|summarize> [options] (see header)");
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`::error title=verify-candidate-evidence::${escapeAnnotation(err.message)}`);
      return 2;
    }
    console.error(`::error title=verify-candidate-evidence::${escapeAnnotation(String(err?.message ?? err).split("\n")[0])}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
