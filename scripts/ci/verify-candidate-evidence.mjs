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
//                --phase staging-certification|pre-mutation|post-rollout|
//                        production-migration|mobile-ota|rollback-target
//                --sha <40-hex>            the candidate (required)
//                --manifest <path>         promoted / re-pinned release-manifest.json
//                                          (required when the policy phase has
//                                          requiresManifest: pre-mutation,
//                                          post-rollout, rollback-target)
//                --image <repo@sha256:..>  promoted frontend image (repeatable)
//                --scope full|emergency-partial   (default: derived)
//                --scope-file <path>       committed production-release-scope.json
//                --not-applicable <component>=<justification>   (repeatable)
//                --waiver <gate>=<justification>                (repeatable)
//                --db-cert-manifest <path> the CANDIDATE's committed
//                                          db-certification-manifest.json
//                --db-cert-floor <path>    the evaluator-ref required-suite
//                                          manifest floor (default: this
//                                          verifier's own committed manifest;
//                                          the SAME bytes as the candidate's
//                                          when the candidate is main HEAD —
//                                          the policy's pinned requiredSuites
//                                          is the floor a candidate's tree
//                                          cannot lower)
//                --pre-mutation-verdict <path>   (post-rollout: this run's)
//                --out <path>              verdict file (required)
//                --snapshot-out <path>     also write the observed snapshot
//                --snapshot <path>         evaluate a stored snapshot offline
//                --now <iso>               only with --snapshot (reproduction)
//                --wait-pending-minutes <n> re-observe while the ONLY hold
//                                          reasons are pending work or a
//                                          GitHub read that failed for a
//                                          moment (5xx/429/no answer); bounded
//                --poll-seconds <n>        (default 90)
//                --policy <path>           (default: the committed policy)
//              exit 0 = PHASE_PASS / ROLLOUT_VERIFIED / ROLLOUT_VERIFIED_PARTIAL
//              (no P01 decision is a production GO — the P11 certificate
//              is the single GO authority),
//              exit 1 = HOLD, exit 2 = usage/configuration error.
//   verify     check a sealed verdict (tamper evidence + expectations +
//              PROVENANCE):
//                --verdict <path>          a local copy of the verdict, and/or
//                --run <run id>            read the verdict the phase's trusted
//                                          workflow run PUBLISHED, through the
//                                          Actions API (GITHUB_TOKEN; key-less
//                                          provenance; a --verdict copy must
//                                          equal it exactly)
//                [--expect-sha <sha>] [--expect-phase <p>]
//                [--expect-decision A,B] [--expect-environment <env>]
//                [--expect-manifest <release-manifest.json>]
//                [--expect-image <repo@sha256:..>]  (repeatable) every image
//                                          a consuming deploy is about to roll
//                                          out must be one the verdict
//                                          evaluated (candidate.promotedImages)
//                [--require-signature]     HMAC required (CANDIDATE_EVIDENCE_HMAC_KEY)
//                [--same-run]              inside the producing workflow run only:
//                                          the verdict came from THIS run's own
//                                          artifact (evaluator run == GITHUB_RUN_ID)
//                [--max-age-hours <n>]     the verdict may be at most n hours old
//                [--enforce-max-age]       ... the phase's policy maxVerdictAgeHours
//                                          (consumption right before a mutation,
//                                          after an Environment approval wait)
//                [--policy <path>]         the policy the verdict must have been
//                                          evaluated under (default: committed)
//              A HOLD verdict only needs integrity. Anything else is accepted
//              only from the phase's trusted ONLINE evaluator, under the
//              committed policy (policy.sha256), with established provenance
//              (--run / --same-run = run identity; a verified HMAC = a holder
//              of the key sealed it) — a sha256 seal alone proves
//              self-consistency, never who produced the verdict.
//   summarize  --verdict <path>: print the operator markdown.
//
// Offline reproductions (evaluate --snapshot) and local previews (evaluate
// outside GitHub Actions) are NEVER HMAC-signed and are never consumable as a
// decision: their evaluator.mode says so and every consumer refuses them.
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
  EVALUATOR_MODES,
  HMAC_PROVENANCE_LABEL,
  PHASES,
  PROVENANCE_HINT,
  REASON,
  checkVerdictExpectations,
  checkVerdictRunProvenance,
  evaluateCandidate,
  renderVerdictMarkdown,
  resolveScope,
  sealVerdict,
  sha256Hex,
  validatePolicy,
  verifyVerdictIntegrity,
} from "./candidate-evidence-core.mjs";
import { collectSnapshot, createGitHubClient, fetchRunVerdict, sanitizeError } from "./candidate-evidence-github.mjs";

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(__filename), "..", "..");
export const DEFAULT_POLICY = join(REPO_ROOT, "scripts", "ci", "candidate-evidence-policy.json");
/** The P07 manifest floor: THIS (evaluator-ref) tree's manifest — see also the policy's pinned requiredSuites. */
export const DEFAULT_DB_CERT_FLOOR = join(REPO_ROOT, "scripts", "ci", "db-certification-manifest.json");
const REPEATABLE = new Set(["image", "not-applicable", "waiver", "expect-image"]);
const HMAC_ENV = "CANDIDATE_EVIDENCE_HMAC_KEY";

class UsageError extends Error {}

export function parseArgs(argv) {
  const out = { _: [], image: [], "not-applicable": [], waiver: [], "expect-image": [] };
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

export function loadPolicy(path = DEFAULT_POLICY) {
  const raw = readFileSync(path);
  const policy = JSON.parse(raw.toString("utf8"));
  const problems = validatePolicy(policy);
  if (problems.length) throw new UsageError(`invalid policy ${path}: ${problems.join("; ")}`);
  return { policy, sha256: sha256Hex(raw) };
}

/**
 * Where this evaluation runs. Only an evaluation inside GitHub Actions (the
 * runner sets GITHUB_ACTIONS/GITHUB_RUN_ID/GITHUB_WORKFLOW_REF) is "online";
 * the core then also requires the phase's trusted workflow + ref. A stored
 * snapshot is an offline reproduction; anything else is a local preview.
 * Neither of the latter is ever signed or consumable as a decision.
 */
export function evaluatorFromEnv(env, { offline }) {
  if (offline) {
    return { mode: EVALUATOR_MODES.OFFLINE, repository: null, workflowRef: null, workflowSha: null, runId: null, runAttempt: null, job: null, reproducesRunId: env.GITHUB_RUN_ID ?? null };
  }
  const inActions = env.GITHUB_ACTIONS === "true" && /^[1-9]\d*$/.test(String(env.GITHUB_RUN_ID ?? ""));
  return {
    mode: inActions ? EVALUATOR_MODES.ONLINE : EVALUATOR_MODES.ONLINE_LOCAL,
    repository: env.GITHUB_REPOSITORY ?? null,
    workflowRef: env.GITHUB_WORKFLOW_REF ?? null,
    // The commit whose verifier + policy produced this verdict (lets an
    // operator verify an older verdict under the policy it was evaluated with).
    workflowSha: env.GITHUB_WORKFLOW_SHA ?? null,
    runId: env.GITHUB_RUN_ID ?? null,
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
    job: env.GITHUB_JOB ?? null,
  };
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

/**
 * A GitHub API 5xx or 429, or a request that never got an answer, says nothing
 * about the evidence: GitHub could not be read for a moment. Deploy — Staging
 * run 47967084602 lost its CI verdict to one 502 on a CI run's jobs list that
 * outlasted the client's three tries. The client's own messages
 * (candidate-evidence-github.mjs) are the only details matched; any other
 * unobservable evidence (a 404, a truncated history, a bad artifact) stays
 * final.
 */
const TRANSIENT_OBSERVATION_RE = /^(?:GitHub API (?:5\d\d|429) for |request failed after \d+ attempts: )/;

/**
 * Whether a HOLD may be observed again within --wait-pending-minutes: every
 * reason is pending work or a transient GitHub read. Bounded by the caller's
 * deadline, so a read that keeps failing still ends in the same HOLD.
 */
export function holdIsRetryable(verdict) {
  const reasons = Array.isArray(verdict?.reasons) ? verdict.reasons : [];
  return (
    verdict?.decision === DECISION.HOLD &&
    reasons.length > 0 &&
    reasons.every(
      (r) =>
        r?.code === REASON.EVIDENCE_PENDING ||
        (r?.code === REASON.EVIDENCE_UNOBSERVABLE && TRANSIENT_OBSERVATION_RE.test(String(r?.detail ?? ""))),
    )
  );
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
  const evaluator = evaluatorFromEnv(env, { offline: mode === "offline-snapshot" });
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
  const context = {
    dbCertification: loadDbCertification(args["db-cert-manifest"]),
    // The floor comes from the verifier's own (trusted) tree unless an
    // explicit path is given; missing/invalid => the core HOLDs.
    dbCertificationFloor: loadDbCertification(typeof args["db-cert-floor"] === "string" ? args["db-cert-floor"] : DEFAULT_DB_CERT_FLOOR),
    hmacKey,
  };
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
    if (!holdIsRetryable(result.verdict) || typeof args.snapshot === "string" || Date.now() + pollSeconds * 1000 > deadline) break;
    log(`[candidate-evidence] observation ${attempt}: only pending work or a transient GitHub read (${result.verdict.reasonCodes.join(", ")}); re-observing in ${pollSeconds}s`);
    await new Promise((r) => setTimeout(r, pollSeconds * 1000));
  }
  // Only the trusted online evaluation is ever signed: an offline
  // reproduction or a local preview carries a sha256 seal only (and its
  // evaluator.mode makes every consumer refuse it as a decision).
  const online = result.verdict.evaluator?.mode === EVALUATOR_MODES.ONLINE;
  const sealed = sealVerdict(result.verdict, { hmacKey: online ? hmacKey : null });
  writeJson(args.out, sealed);
  if (typeof args["snapshot-out"] === "string") writeJson(args["snapshot-out"], result.snapshot);
  if (!online) console.error(`::notice title=Candidate evidence verdict not signed::${result.verdict.evaluator?.mode} evaluation — a reproduction/preview, never HMAC-signed and never consumable as a decision.`);
  else if (!hmacKey) console.error(`::warning title=Candidate evidence verdict unsigned::${HMAC_ENV} is not configured — the verdict is sha256-sealed but not HMAC-signed (consumers need verify --run provenance).`);
  for (const r of sealed.reasons) console.error(`::error title=Candidate evidence HOLD (${r.evidenceId}:${r.code})::${escapeAnnotation(r.detail)}`);
  console.log(`[candidate-evidence] ${sealed.phase} ${sealed.candidate.sha}: ${sealed.decision} — ${sealed.summary.pass} pass, ${sealed.summary.hold} hold, ${sealed.summary.notApplicable} n/a; verdict sha256 ${sealed.integrity.sha256}`);
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, `decision=${sealed.decision}\nverdict_sha256=${sealed.integrity.sha256}\nscope=${sealed.scope.mode}\n`);
  }
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${renderVerdictMarkdown(sealed)}\n`);
  return sealed.decision === DECISION.HOLD ? 1 : 0;
}

/** The consumption age bound: --max-age-hours <n>, or --enforce-max-age (policy). */
function maxAgeFromArgs(args, policy) {
  if (args["max-age-hours"] !== undefined) {
    const n = Number(args["max-age-hours"]);
    if (!(Number.isFinite(n) && n > 0)) throw new UsageError("--max-age-hours must be a positive number of hours");
    return n;
  }
  if (args["enforce-max-age"] === true) {
    const phase = args["expect-phase"];
    const n = typeof phase === "string" ? policy.phases?.[phase]?.maxVerdictAgeHours : undefined;
    if (!(Number.isFinite(n) && n > 0)) throw new UsageError("--enforce-max-age needs --expect-phase <phase> whose policy sets maxVerdictAgeHours");
    return n;
  }
  return null;
}

async function cmdVerify(args, env) {
  const { policy, sha256: policySha256 } = loadPolicy(typeof args.policy === "string" ? args.policy : DEFAULT_POLICY);
  const maxAgeHours = maxAgeFromArgs(args, policy);
  const hmacKey = hmacKeyFromEnv(env);
  const local = typeof args.verdict === "string" ? readJsonFile(args.verdict, "verdict") : null;
  const runId = args.run === undefined ? null : String(args.run);
  if (!local && runId === null) throw new UsageError("verify needs --verdict <path> and/or --run <workflow run id>");
  let verdict = local;
  let prov = null;
  if (runId !== null) {
    const phase = typeof args["expect-phase"] === "string" ? args["expect-phase"] : local?.phase;
    if (!PHASES.includes(phase)) throw new UsageError("--run needs --expect-phase <phase> (or a --verdict naming its phase)");
    const client = createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
    try {
      const run = await fetchRunVerdict({ client, policy, runId, phase });
      prov = checkVerdictRunProvenance({ policy, phase, run, localVerdict: local });
      if (!verdict) verdict = prov.verdict;
    } catch (err) {
      prov = { ok: false, problems: [`run ${runId} could not be read: ${sanitizeError(err)}`] };
    }
  }
  const problems = [];
  if (prov && !prov.ok) for (const p of prov.problems) problems.push(`run provenance: ${p}`);
  if (!verdict) {
    for (const p of problems) console.error(`::error title=Candidate evidence verdict rejected::${escapeAnnotation(p)}`);
    return 1;
  }
  const integrity = verifyVerdictIntegrity(verdict, { hmacKey, requireSignature: args["require-signature"] === true });
  problems.push(
    ...integrity.errors,
    ...checkVerdictExpectations(verdict, {
      expectSha: typeof args["expect-sha"] === "string" ? args["expect-sha"] : null,
      expectPhase: typeof args["expect-phase"] === "string" ? args["expect-phase"] : null,
      expectEnvironment: typeof args["expect-environment"] === "string" ? args["expect-environment"] : null,
      expectDecisions: typeof args["expect-decision"] === "string" ? args["expect-decision"].split(",").map((s) => s.trim()).filter(Boolean) : null,
      expectImages: args["expect-image"].length ? args["expect-image"].map((s) => String(s).trim()).filter(Boolean) : null,
      policy,
      // A decision is only this policy's decision when it was evaluated
      // under exactly this (committed, or explicitly --policy) policy.
      policySha256,
      maxAgeHours,
    }),
  );
  if (typeof args["expect-manifest"] === "string") {
    if (!existsSync(args["expect-manifest"])) throw new UsageError(`--expect-manifest ${args["expect-manifest"]} does not exist`);
    const want = sha256Hex(readFileSync(args["expect-manifest"]));
    if (verdict.candidate?.manifest?.sha256 !== want) problems.push(`verdict binds release manifest ${verdict.candidate?.manifest?.sha256 ?? "none"}, not ${args["expect-manifest"]} (${want})`);
  }
  // Provenance: who produced this verdict? A HOLD can never authorize
  // anything, so integrity suffices; any other decision needs a verified
  // HMAC, the run's own published artifact (--run), or --same-run inside the
  // producing workflow run (its artifacts can only be written by its jobs).
  let established = null;
  if (verdict.decision !== DECISION.HOLD) {
    const sameRun =
      args["same-run"] === true &&
      env.GITHUB_ACTIONS === "true" &&
      /^[1-9]\d*$/.test(String(env.GITHUB_RUN_ID ?? "")) &&
      String(verdict.evaluator?.runId ?? "") === String(env.GITHUB_RUN_ID);
    if (args["same-run"] === true && !sameRun) problems.push(`--same-run: the verdict was produced by run ${verdict.evaluator?.runId ?? "?"}, not this workflow run`);
    // Run identity first (what the gates bind); a verified HMAC proves only
    // that a holder of the key sealed the verdict.
    if (prov?.ok) established = `published by run ${prov.runId} (artifact ${prov.artifactId}, API) — run identity`;
    else if (sameRun) established = `this workflow run's own artifact (run ${env.GITHUB_RUN_ID}) — run identity`;
    else if (integrity.signature === "verified") established = HMAC_PROVENANCE_LABEL;
    else problems.push(PROVENANCE_HINT);
  }
  for (const w of integrity.warnings) console.error(`::warning title=Candidate evidence verdict::${escapeAnnotation(w)}`);
  for (const p of problems) console.error(`::error title=Candidate evidence verdict rejected::${escapeAnnotation(p)}`);
  if (problems.length) return 1;
  console.log(
    `[candidate-evidence] ${args.verdict ?? `run ${runId}`}: ${verdict.decision} (${verdict.phase}) for ${verdict.candidate?.sha} — integrity verified${integrity.signature === "verified" ? " (HMAC)" : " (sha256 — self-consistency only)"}${established ? `; provenance: ${established}` : ""}${maxAgeHours !== null ? `; generated ${verdict.generatedAt} (within ${maxAgeHours}h)` : ""}`,
  );
  return 0;
}

/**
 * The verdict an operator surface renders: read from its workflow run through
 * the API (CANDIDATE_EVIDENCE_RUN_ID + GITHUB_TOKEN — key-less provenance) or
 * from a local file (CANDIDATE_EVIDENCE_VERDICT — a decision then needs the
 * HMAC key). Returns the productionDecisionSection inputs; never throws.
 */
export async function loadVerdictForSurface(env = process.env) {
  let policy = null;
  let policySha256 = null;
  try {
    ({ policy, sha256: policySha256 } = loadPolicy(DEFAULT_POLICY));
  } catch {
    policy = null;
  }
  // Reading another phase's artifact is allowed (it is rendered), but only
  // the post-rollout production verdict is ever shown as the rollout
  // verification (never as a production GO).
  const phase = env.CANDIDATE_EVIDENCE_PHASE || "post-rollout";
  const base = { policy, policySha256, hmacKey: hmacKeyFromEnv(env) };
  const path = env.CANDIDATE_EVIDENCE_VERDICT || null;
  const runId = env.CANDIDATE_EVIDENCE_RUN_ID || null;
  let local = null;
  if (path) {
    try {
      local = JSON.parse(readFileSync(resolve(path), "utf8"));
    } catch (err) {
      return { ...base, source: path, readError: String(err.message).split("\n")[0] };
    }
  }
  if (runId) {
    const source = `workflow run ${runId} (${policy?.phases?.[phase]?.verdictArtifact?.name ?? phase})`;
    try {
      if (!policy) throw new Error("the committed candidate-evidence policy is unreadable");
      const client = createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
      const run = await fetchRunVerdict({ client, policy, runId, phase });
      const provenance = checkVerdictRunProvenance({ policy, phase, run, localVerdict: local });
      const verdict = provenance.verdict ?? local;
      return { ...base, source, verdict, provenance, readError: verdict ? null : provenance.problems.join("; ") };
    } catch (err) {
      return { ...base, source, readError: sanitizeError(err) };
    }
  }
  if (path) return { ...base, source: path, verdict: local };
  return { ...base, source: null };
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
    if (cmd === "verify") return await cmdVerify(args, env);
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
