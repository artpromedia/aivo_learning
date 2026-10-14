#!/usr/bin/env node
// =============================================================================
// production-certificate.mjs — P11 production certificate (thin I/O over
// scripts/release/production-certificate-core.mjs).
// -----------------------------------------------------------------------------
// ONE generator for the production certificate of ONE frozen candidate. It
// reads what the canonical verifiers decided and binds it to the candidate;
// it decides nothing they own. Node builtins only.
//
//   evaluate   build + seal the certificate and its operator summary
//                --sha <40-hex>                 the candidate (required)
//                --out <certificate.json>       (required)
//                --summary-out <summary.md>     the operator summary, rendered
//                                               from the SAME certificate object
//                --run <deploy-production id>   read that run's PUBLISHED
//                                               pre-mutation and post-rollout
//                                               verdicts through the Actions API
//                                               (GITHUB_TOKEN, actions:read —
//                                               run-identity provenance)
//                --pre-mutation-verdict <f>     local copies (a decision other
//                --post-rollout-verdict <f>     than HOLD then needs the run or
//                                               CANDIDATE_EVIDENCE_HMAC_KEY)
//                --fetch-evidence               with --run: download the
//                                               artifacts of the runs the
//                                               post-rollout verdict ACCEPTED
//                                               (P07 attestation, staging journey
//                                               report, device certifications,
//                                               model audit) and this run's
//                                               restore-drill receipt + gate job
//                --manifest <release-manifest.json>  (default with --run: the
//                                               run's own release-manifest
//                                               artifact, digest-checked)
//                --candidate-root <dir>         a checkout of the candidate (the
//                                               matrix, truth, ledger, journals,
//                                               P07 manifest and public copy are
//                                               read from IT; default: this repo)
//                --db-attestation <f>  --model-audit <f>  --serving-gate <f>
//                --restore-receipt-dir <dir>    receipt.json + .sha256 [+ .hmac,
//                                               live-image-digest]
//                --journey-execution <f>        (repeatable) aivo.journey-execution/v1
//                --enrollment-route-run <id>    protected actual transactional
//                                               receipt/report API artifact
//                --device-certification <f>     (repeatable) e2e-certification-*.json
//                --ops-drill <f>                (repeatable) aivo.ops-drill-record/v1
//                --evidence-dir <dir>           operator evidence for the candidate:
//                                               serving-gate.json, ops-drill-*.json,
//                                               journey-execution-*.json. A record
//                                               counts only as the output of the
//                                               producer workflow the requirements
//                                               declare for it: the run it names is
//                                               read through the API (head SHA,
//                                               title/inputs, jobs, times) and,
//                                               where the producer publishes an
//                                               artifact, the record IS that
//                                               artifact's bytes (a report is
//                                               re-normalized from it)
//                --scope-file <f>               (default docs/release/production-certificate-scope.json)
//                --requirements <f>             (default: the committed requirements)
//                --now <iso>                    offline reproduction clock (never signed)
//              exit 0 = FULL_GO / PARTIAL_SCOPED, 1 = HOLD / BLOCKED_REAL_ENV,
//              2 = usage/configuration error.
//   journeys   normalize a real report into an aivo.journey-execution/v1 record
//                --report <f> --format playwright|vitest --source <id>
//                --sha <sha> [--run-id <id> --workflow-path <.github/workflows/x.yml>]
//                --out <f>   (without the producing workflow run the record is
//                            never more than UNVERIFIABLE evidence)
//   verify     --certificate <f> and/or --run <production-certificate.yml run id>
//              (--run: the certificate as that run PUBLISHED it, through the
//              Actions API — run identity; a --certificate file must equal it)
//              [--expect-sha <sha>] [--expect-outcome A,B] [--require-signature]
//              [--require-provenance] (a decision other than HOLD must be
//              proven — HMAC or --run — never hash-only)
//              [--max-age-hours <n>] [--requirements <f>]
//   summarize  --certificate <f>   (markdown; flags an invalid certificate)
//   resolve    --run <id>   print the candidate SHA a deploy-production run
//              certified (post-rollout verdict, else pre-mutation) and write
//              sha=<sha> to GITHUB_OUTPUT
//   validate   static check of the requirements, the launch coverage matrix
//              and the scope file (CI verify-static)
//
// Secrets (GITHUB_TOKEN, CANDIDATE_EVIDENCE_HMAC_KEY, RESTORE_RECEIPT_HMAC_KEY,
// PRODUCTION_CERTIFICATE_HMAC_KEY) are read from the environment and never
// printed. Only GET requests are made; artifact downloads never forward the
// token to the blob host (the P01 fetch layer).
// =============================================================================

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonicalEnrollmentDeployments } from "./protected-observation-core.mjs";
import { REQUIRED_ENROLLMENT_ROUTES } from "./protected-observation-core.mjs";
import { routeReportFile } from "./enrollment-route-receipts.mjs";
import { readCertificationGovernance, protectedCertificationSourceFile } from "./issue-enrollment-certification.mjs";
import { canonicalJson, checkVerdictRunProvenance, evaluateCandidate, resolveScope, sha256Hex } from "../ci/candidate-evidence-core.mjs";
import { collectSnapshot, createGitHubClient, fetchRunVerdict, normalizeArtifact, normalizeJob, normalizeRun, pickZipEntry, readZipEntries, sanitizeError } from "../ci/candidate-evidence-github.mjs";
import { journalPathOf, loadJournal, loadManifest as loadDbManifest } from "../ci/db-certification.mjs";
import { parseYamlLite } from "../ci/journey-manifest-lib.mjs";
import { validateLaunchMatrix } from "./launch-coverage-core.mjs";
import {
  CERTIFICATE_WORKFLOW,
  EXECUTION_SOURCES,
  OUTCOME,
  LAUNCH_LEDGER_SCHEMA,
  launchLedgerBinding,
  checkCertificateExpectations,
  checkCertificateRunProvenance,
  evaluateCertificate,
  normalizePlaywrightReport,
  normalizeVitestReport,
  renderCertificateMarkdown,
  resolveCertificateScope,
  sealCertificate,
  validateRequirements,
  verifyCertificateIntegrity,
} from "./production-certificate-core.mjs";

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(__filename), "..", "..");
export const DEFAULT_REQUIREMENTS = join(REPO_ROOT, "docs", "release", "production-certificate-requirements.json");
export const DEFAULT_SCOPE = join(REPO_ROOT, "docs", "release", "production-certificate-scope.json");
export const P01_POLICY = join(REPO_ROOT, "scripts", "ci", "candidate-evidence-policy.json");
const REPEATABLE = new Set(["journey-execution", "device-certification", "ops-drill"]);
const CERT_HMAC_ENV = "PRODUCTION_CERTIFICATE_HMAC_KEY";

class UsageError extends Error {}

export function parseArgs(argv) {
  const out = { _: [] };
  for (const k of REPEATABLE) out[k] = [];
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

const readBytes = (path) => readFileSync(path);
function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new UsageError(`cannot read ${label} at ${path}: ${String(err.message).split("\n")[0]}`);
  }
}
function readJsonOrNull(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
function writeFile(path, text) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, text);
}
const envKey = (env, name) => (typeof env[name] === "string" && env[name] !== "" ? env[name] : null);

/** A file read as the candidate's evidence: parsed doc + sha256 of the exact bytes. */
function evidenceFile(path, label) {
  if (!existsSync(path)) throw new UsageError(`${label} ${path} does not exist`);
  const bytes = readBytes(path);
  let doc;
  try {
    doc = JSON.parse(bytes.toString("utf8"));
  } catch (err) {
    throw new UsageError(`${label} ${path} is not JSON: ${String(err.message).split("\n")[0]}`);
  }
  return { doc, sha256: sha256Hex(bytes), source: path };
}

export function loadP01Policy(path = P01_POLICY) {
  const raw = readBytes(path);
  return { policy: JSON.parse(raw.toString("utf8")), sha256: sha256Hex(raw) };
}

/** Where this evaluation runs (recorded; only an online evaluation is ever HMAC-signed). */
export function evaluatorFromEnv(env, { offline }) {
  if (offline) return { mode: "offline-reproduction", repository: null, workflowRef: null, workflowSha: null, runId: null };
  const inActions = env.GITHUB_ACTIONS === "true" && /^[1-9]\d*$/.test(String(env.GITHUB_RUN_ID ?? ""));
  return {
    mode: inActions ? "online" : "online-local",
    repository: env.GITHUB_REPOSITORY ?? null,
    workflowRef: env.GITHUB_WORKFLOW_REF ?? null,
    workflowSha: env.GITHUB_WORKFLOW_SHA ?? null,
    runId: env.GITHUB_RUN_ID ?? null,
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
  };
}

// ---------------------------------------------------------------------------
// the candidate's tree
// ---------------------------------------------------------------------------

function gitIn(root, args) {
  const r = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** HEAD of the candidate checkout, or null when unknown or when tracked files differ from it. */
export function candidateTreeSha(root) {
  const head = gitIn(root, ["rev-parse", "HEAD"]);
  if (!head || !/^[0-9a-f]{40}$/.test(head)) return null;
  const dirty = gitIn(root, ["status", "--porcelain", "--untracked-files=no"]);
  return dirty === "" ? head : null;
}

/** Everything the certificate reads from the candidate's own tree. */
export function loadCandidateTree(root, { requirements }) {
  const rel = (p) => join(root, p);
  const out = { root, sha: candidateTreeSha(root), digests: {} };
  out.enrollmentDeployments = canonicalEnrollmentDeployments(readJsonOrNull(rel("ci/components.json")));
  out.enrollmentPolicy = {};
  for (const [name, file] of [["policySha256", "scripts/release/launch-enrollment-guard.mjs"], ["readerSha256", "scripts/release/launch-enrollment-reader.mjs"]]) {
    out.enrollmentPolicy[name] = existsSync(rel(file)) ? sha256Hex(readBytes(rel(file))) : null;
  }
  out.authRequirementsSha256 = existsSync(rel("e2e/fixtures/auth-traceability.expected.json")) ? sha256Hex(readBytes(rel("e2e/fixtures/auth-traceability.expected.json"))) : null;
  const dig = (name, p) => {
    if (existsSync(rel(p))) out.digests[name] = sha256Hex(readBytes(rel(p)));
  };
  // P07 required-suite manifest + the migration journals it builds from.
  try {
    const { manifest, sha256 } = loadDbManifest(rel("scripts/ci/db-certification-manifest.json"));
    out.dbManifest = { manifest, sha256 };
    out.schemaJournals = {};
    for (const svc of manifest.services) {
      const jp = journalPathOf(svc);
      if (out.schemaJournals[jp]) continue;
      try {
        const j = loadJournal(root, jp);
        out.schemaJournals[jp] = { latestTag: j.latest?.tag ?? null, sha256: j.sha256 };
      } catch {
        /* a journal the candidate lacks is reported by the core as a schema mismatch */
      }
    }
  } catch {
    out.dbManifest = null;
    out.schemaJournals = null;
  }
  const truthPath = "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json";
  if (existsSync(rel(truthPath))) out.modelTruth = { ...evidenceFile(rel(truthPath), "model program truth"), source: truthPath };
  const matrixPath = "docs/release/launch-coverage-matrix.json";
  const servingPath = "ml/evals/coverage/supported-matrix.json";
  if (existsSync(rel(matrixPath))) {
    const m = evidenceFile(rel(matrixPath), "launch coverage matrix");
    out.coverage = { matrix: m.doc, sha256: m.sha256, servingMatrix: readJsonOrNull(rel(servingPath)), fileExists: (p) => existsSync(rel(p)), source: matrixPath };
    dig("launchCoverageMatrix", matrixPath);
    dig("servingMatrix", servingPath);
  }
  const ledgerPath = "docs/release/launch-evidence.json";
  if (existsSync(rel(ledgerPath))) {
    out.launchLedger = { doc: readJsonOrNull(rel(ledgerPath)), focusRequirements: readJsonOrNull(rel("docs/release/focus-external-requirements.json")), source: ledgerPath };
    dig("launchEvidenceLedger", ledgerPath);
  }
  out.preparedPackages = {};
  for (const c of requirements?.conditions ?? []) {
    for (const pk of c.preparedPackages ?? []) {
      out.preparedPackages[pk] = readJsonOrNull(rel(pk));
      dig(`prepared:${pk}`, pk);
    }
  }
  dig("modelProgramTruth", truthPath);
  dig("dbCertificationManifest", "scripts/ci/db-certification-manifest.json");
  return out;
}

/**
 * The EVALUATOR's public-claims gate run against the candidate's copy, in
 * RELEASE mode: an advertised claim resting on unqualified slices is a P1
 * finding there (the per-change gate only lists it), so a release's copy is
 * judged against what the launch coverage matrix actually qualifies.
 */
export function runPublicClaimsAudit(candidateRoot, { sha, now = null }) {
  const clock = Number.isFinite(now) ? ["--now", new Date(now).toISOString()] : [];
  const r = spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "check-public-claims.mjs"), "--root", candidateRoot, "--json", "--release", ...clock], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  let findings = null;
  try {
    findings = JSON.parse(r.stdout);
  } catch {
    findings = null;
  }
  // A report that did not run in release mode never counts as the release's audit.
  if (findings && findings.mode !== "release") findings = null;
  return { findings, sha, observedAt: new Date().toISOString(), source: `scripts/check-public-claims.mjs --root ${candidateRoot} --release` };
}

function loadRestoreDir(dir, env) {
  if (!existsSync(join(dir, "receipt.json"))) return null;
  const opt = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : null);
  return {
    receiptBytes: readBytes(join(dir, "receipt.json")),
    sha256Sidecar: opt("receipt.sha256"),
    hmacSidecar: opt("receipt.hmac"),
    liveImageDigest: (opt("live-image-digest") ?? "").trim() || null,
    hmacKey: envKey(env, "RESTORE_RECEIPT_HMAC_KEY"),
    source: join(dir, "receipt.json"),
  };
}

// ---------------------------------------------------------------------------
// Actions API (GET only)
// ---------------------------------------------------------------------------

/**
 * Download named files of one artifact of one run: the artifact must belong
 * to that run, be unexpired, unique by name, and its zip bytes must match the
 * API digest (the P01 fetch-layer rules).
 */
export async function fetchRunArtifactFiles({ client, repository, runId, artifactName, files }) {
  const list = await client.listAll(`/repos/${repository}/actions/runs/${runId}/artifacts`, "artifacts", { maxPages: 3 });
  const matches = list.items.filter((a) => a?.name === artifactName && a?.workflow_run?.id === Number(runId) && a?.expired !== true);
  if (matches.length === 0) throw new Error(`artifact ${artifactName} is not in run ${runId} (or expired)`);
  if (matches.length > 1) throw new Error(`artifact ${artifactName} is ambiguous in run ${runId}`);
  const a = matches[0];
  const zip = await client.downloadArtifactZip(repository, a.id);
  const digest = `sha256:${sha256Hex(zip)}`;
  if (a.digest && a.digest !== digest) throw new Error(`artifact ${artifactName}: downloaded archive digest does not match the API digest`);
  const entries = readZipEntries(zip);
  const out = {};
  for (const f of files) {
    try {
      out[f] = pickZipEntry(entries, f);
    } catch {
      out[f] = null;
    }
  }
  return { files: out, artifactId: a.id, archiveDigest: a.digest ?? null, createdAt: a.created_at ?? null, source: `run ${runId} artifact ${artifactName} (${a.id}, API)` };
}

async function jobsOf(client, repository, runId) {
  const r = await client.listAll(`/repos/${repository}/actions/runs/${runId}/jobs?filter=latest`, "jobs", { maxPages: 5 });
  return r.items.map(normalizeJob);
}

/** Read one phase's verdict as the deploy-production run published it (run identity). */
export async function loadRunVerdict({ client, policy, runId, phase, localVerdict = null }) {
  const name = policy.phases?.[phase]?.verdictArtifact?.name ?? phase;
  const source = `deploy-production run ${runId} artifact ${name} (API)`;
  try {
    const run = await fetchRunVerdict({ client, policy, runId, phase });
    const provenance = checkVerdictRunProvenance({ policy, phase, run, localVerdict });
    return { source, verdict: provenance.verdict ?? null, provenance, readError: provenance.verdict ? null : provenance.problems.join("; ") };
  } catch (err) {
    return { source, verdict: null, provenance: null, readError: sanitizeError(err) };
  }
}

/** Evidence of the runs the (published) post-rollout verdict accepted. */
export async function fetchAcceptedEvidence({ client, policy, deployRunId, postVerdict, log = () => {} }) {
  const repo = policy.repository;
  const out = { journeyExecutions: [], deviceCertifications: [], errors: [] };
  const ev = (id) => (postVerdict?.evidence ?? []).find((e) => e?.id === id && e?.runId);
  // A failed read of an artifact the accepted verdict judged is recorded as
  // such (the core treats it as UNVERIFIABLE) — never silently dropped, so
  // the certificate cannot fall back to weaker evidence.
  const attempt = async (label, fn, onError = () => {}) => {
    try {
      await fn();
    } catch (err) {
      out.errors.push(`${label}: ${sanitizeError(err)}`);
      log(`[certificate] ${label}: ${sanitizeError(err)}`);
      onError(sanitizeError(err));
    }
  };
  const need = (bytes, what) => {
    if (!bytes) throw new Error(`${what} is not in the artifact`);
    return bytes;
  };
  const db = ev("db-certification");
  if (db) {
    await attempt(
      "db-certification-attestation",
      async () => {
        const r = await fetchRunArtifactFiles({ client, repository: repo, runId: db.runId, artifactName: "db-certification-attestation", files: ["db-certification-attestation.json"] });
        const bytes = need(r.files["db-certification-attestation.json"], "db-certification-attestation.json");
        out.dbAttestation = { doc: JSON.parse(bytes.toString("utf8")), sha256: sha256Hex(bytes), source: r.source };
      },
      (e) => (out.dbAttestation = { fetchError: e, source: `run ${db.runId} artifact db-certification-attestation` }),
    );
  }
  const staging = ev(EXECUTION_SOURCES["staging-journeys"].p01EvidenceId);
  if (staging) {
    await attempt(
      "staging-journey-report",
      async () => {
        const r = await fetchRunArtifactFiles({ client, repository: repo, runId: staging.runId, artifactName: "staging-journey-report", files: ["journey-results.core.json", "journey-results.json", "journey-evidence-summary.json"] });
        if (!Object.values(r.files).some(Boolean)) throw new Error("the staging-journey-report artifact carries no journey-results JSON");
        for (const [f, bytes] of Object.entries(r.files)) {
          if (!bytes) continue;
          if (f === "journey-evidence-summary.json") {
            out.authTraceability = { doc: JSON.parse(bytes.toString("utf8")), sha256: sha256Hex(bytes), source: `${r.source} ${f}`, provenance: { verified: true, via: "p01-accepted-run", runId: String(staging.runId) } };
            continue;
          }
          // The candidate this staging run deployed is what P01 bound it to (the
          // run's release-manifest bytes == the promoted manifest); its own head
          // SHA may be the build that triggered it.
          const doc = normalizePlaywrightReport(JSON.parse(bytes.toString("utf8")), { source: "staging-journeys", sha: postVerdict?.candidate?.sha ?? null, runId: staging.runId });
          out.journeyExecutions.push({ doc, sha256: sha256Hex(bytes), source: `${r.source} ${f}`, provenance: { verified: true, via: "p01-accepted-run", runId: String(staging.runId), detail: `read from run ${staging.runId}, the staging run the P01 verdict accepted (API)` } });
        }
      },
      (e) => out.journeyExecutions.push({ fetchError: e, fetchSource: "staging-journeys", source: `run ${staging.runId} artifact staging-journey-report` }),
    );
  }
  const mobile = ev("mobile-device-certification");
  if (mobile) {
    for (const platform of ["android", "ios"]) {
      await attempt(
        `e2e-certification-${platform}`,
        async () => {
          const r = await fetchRunArtifactFiles({ client, repository: repo, runId: mobile.runId, artifactName: `e2e-certification-${platform}`, files: [`e2e-certification-${platform}.json`] });
          const bytes = need(r.files[`e2e-certification-${platform}.json`], `e2e-certification-${platform}.json`);
          out.deviceCertifications.push({ doc: JSON.parse(bytes.toString("utf8")), sha256: sha256Hex(bytes), source: r.source });
        },
        (e) => out.deviceCertifications.push({ fetchError: e, platform, source: `run ${mobile.runId} artifact e2e-certification-${platform}` }),
      );
    }
  }
  const audit = ev("model-production-readiness");
  if (audit) {
    const name = (audit.artifacts ?? [])[0]?.name ?? `model-readiness-production-${audit.runId}`;
    await attempt(
      "model-readiness",
      async () => {
        const r = await fetchRunArtifactFiles({ client, repository: repo, runId: audit.runId, artifactName: name, files: ["model-readiness.json"] });
        const bytes = need(r.files["model-readiness.json"], "model-readiness.json");
        out.modelAudit = { doc: JSON.parse(bytes.toString("utf8")), sha256: sha256Hex(bytes), source: r.source };
      },
      (e) => (out.modelAudit = { fetchError: e, source: `run ${audit.runId} artifact ${name}` }),
    );
  }
  // This deploy run's restore-drill receipt (verified there by the C08 gate with the production key).
  await attempt("restore-drill-receipt", async () => {
    const r = await fetchRunArtifactFiles({ client, repository: repo, runId: deployRunId, artifactName: "restore-drill-receipt", files: ["receipt.json", "receipt.sha256", "receipt.hmac", "live-image-digest"] });
    if (!r.files["receipt.json"]) return;
    const jobs = await jobsOf(client, repo, deployRunId);
    const gate = jobs.find((j) => j.name === "verify-restore-drill");
    out.restore = {
      receiptBytes: r.files["receipt.json"],
      sha256Sidecar: r.files["receipt.sha256"]?.toString("utf8") ?? null,
      hmacSidecar: r.files["receipt.hmac"]?.toString("utf8") ?? null,
      liveImageDigest: r.files["live-image-digest"]?.toString("utf8").trim() || null,
      hmacKey: null,
      gateJob: gate ? { job: gate.name, conclusion: gate.conclusion, runId: String(deployRunId) } : null,
      source: r.source,
    };
  });
  return out;
}

/**
 * Read the facts of one workflow run through the Actions API (GET only): its
 * workflow path, repository, head SHA, title (a dispatch's inputs — e.g.
 * rollback.yml's run-name), status, conclusion, times and latest jobs. The
 * core decides whether they bind a record (runBindingParts); nothing here
 * accepts anything.
 */
export async function readRunFacts({ client, repository, runId }) {
  const r = await client.getJson(`/repos/${repository}/actions/runs/${runId}`);
  const jobs = await jobsOf(client, repository, runId);
  return {
    id: String(r?.id ?? runId),
    attempt: r?.run_attempt ?? null,
    workflowId: r?.workflow_id ?? null,
    path: r?.path ?? null,
    repository: r?.repository?.full_name ?? null,
    headRepository: r?.head_repository?.full_name ?? null,
    headSha: typeof r?.head_sha === "string" ? r.head_sha.toLowerCase() : null,
    headBranch: r?.head_branch ?? null,
    event: r?.event ?? null,
    displayTitle: r?.display_title ?? null,
    status: r?.status ?? null,
    conclusion: r?.conclusion ?? null,
    createdAt: r?.created_at ?? null,
    startedAt: r?.run_started_at ?? r?.created_at ?? null,
    completedAt: r?.status === "completed" ? r?.updated_at ?? null : null,
    jobs: jobs.map((j) => ({ name: j.name, conclusion: j.conclusion ?? null, startedAt: j.startedAt ?? j.started_at ?? null, completedAt: j.completedAt ?? j.completed_at ?? null })),
  };
}

/**
 * Provenance of an operator-named record: the facts of the run it names and,
 * when its producer publishes an artifact, that artifact's bytes. Without
 * API access, or without a declared producer, nothing is verified.
 */
export async function recordProvenance({ client, repository, doc, producer, reportFiles = [] }) {
  if (!producer) return { verified: false, detail: "no workflow produces this evidence (a declared producer gap)" };
  if (!client) return { verified: false, detail: "operator-supplied file; no --run/GITHUB_TOKEN to read its producing run" };
  const runId = doc?.workflowRun?.id;
  if (!/^[1-9]\d*$/.test(String(runId ?? ""))) return { verified: false, detail: "the record names no workflow run id" };
  let run;
  try {
    run = await readRunFacts({ client, repository, runId: String(runId) });
  } catch (err) {
    return { verified: false, detail: `run ${runId} could not be read: ${sanitizeError(err)}` };
  }
  const out = { verified: true, detail: `run ${run.id} ${run.path ?? "?"} read through the Actions API`, run, content: null };
  if (producer.artifact) {
    // The run was read; its artifact may not be (another workflow, expired,
    // never published). The core then refuses the record's bytes as not the
    // run's output — alongside whatever the run facts themselves contradict.
    try {
      const r = await fetchRunArtifactFiles({ client, repository, runId: String(runId), artifactName: producer.artifact.name, files: [producer.artifact.file, ...reportFiles] });
      const bytes = r.files[producer.artifact.file];
      if (!bytes) return { ...out, detail: `${out.detail}; ${producer.artifact.file} is not in its ${producer.artifact.name} artifact` };
      out.content = { artifact: producer.artifact.name, file: producer.artifact.file, sha256: sha256Hex(bytes), fromArtifact: true, source: r.source, archiveDigest: r.archiveDigest, createdAt: r.createdAt };
      out.bytes = bytes;
      if (reportFiles.length) out.reportFiles = Object.fromEntries(reportFiles.filter((file) => r.files[file]).map((file) => [file, { fromArtifact: true, sha256: sha256Hex(r.files[file]), doc: JSON.parse(r.files[file].toString("utf8")) }]));
    } catch (err) {
      return { ...out, detail: `${out.detail}; its ${producer.artifact.name} artifact could not be read: ${sanitizeError(err)}` };
    }
  }
  return out;
}

/** Where each operator record kind finds its producer in the requirements. */
export function producerFor(requirements, kind, doc) {
  if (kind === "enrollment-certification-permit") return (requirements?.conditions ?? []).find((c) => c.observationKind === "enrollment-runtime" || c.id === "enrollment.runtime-enforcement")?.certificationProducer ?? null;
  if (kind === "enrollment-route-receipts") return (requirements?.conditions ?? []).find((c) => c.observationKind === "enrollment-runtime")?.routeProducer ?? null;
  if (kind === "protected-observation") return (requirements?.conditions ?? []).find((c) => c.kind === kind && c.observationKind === doc?.kind)?.producer ?? null;
  const ledger = (requirements?.conditions ?? []).find((c) => c.kind === "launch-evidence-ledger");
  if (kind === "launch-ledger") return ledger?.producer ?? null;
  if (kind.startsWith("launch-block:")) return ledger?.blockProducers?.[kind.slice("launch-block:".length)]?.producer ?? null;
  if (kind === "ops-drill") return (requirements?.conditions ?? []).find((c) => c.kind === "ops-drill" && c.drillKind === doc?.drillKind)?.producer ?? null;
  if (kind === "serving-gate") return (requirements?.conditions ?? []).find((c) => c.kind === "serving-gate")?.producer ?? null;
  if (kind === "journey-execution") {
    for (const j of requirements?.journeys ?? []) for (const c of j.checks ?? []) for (const it of c.evidence ?? []) if (it.kind === "execution-record" && it.source === doc?.source && it.producer) return { ...it.producer, source: it.source };
  }
  return null;
}

export async function loadProtectedObservationRun(runId, observationKind, { client, repository, requirements }) {
  if (!/^[1-9]\d*$/.test(String(runId))) throw new UsageError("protected observation producer requires a numeric run id");
  const pointer = { kind: observationKind, workflowRun: { id: String(runId) } };
  const producer = producerFor(requirements, "protected-observation", pointer);
  const provenance = await recordProvenance({ client, repository, doc: pointer, producer });
  const { bytes, ...facts } = provenance;
  return { doc: bytes ? JSON.parse(bytes.toString("utf8")) : pointer, sha256: bytes ? sha256Hex(bytes) : null, source: `run ${runId} ${observationKind} (Actions API)`, provenance: facts };
}

/**
 * An operator-named record, bound to its producing run. When the producer
 * publishes an artifact, the evidence IS the artifact: a drill record or a
 * serving-gate document is replaced by the artifact's bytes, and an
 * execution report is re-normalized from the artifact's raw report for the
 * run's own head SHA — the operator's JSON is only a pointer.
 */
export async function loadOperatorRecord(path, kind, { client, repository, requirements }) {
  const rec = evidenceFile(path, `${kind} record`);
  const producer = producerFor(requirements, kind, rec.doc);
  const pv = await recordProvenance({ client, repository, doc: rec.doc, producer });
  const { bytes, ...provenance } = pv;
  rec.provenance = provenance;
  if (bytes) {
    rec.sha256 = sha256Hex(bytes);
    rec.source = `${pv.content.source} ${pv.content.file} (named by ${path})`;
    const parsed = JSON.parse(bytes.toString("utf8"));
    if (kind === "journey-execution") {
      const meta = { source: producer.source, sha: pv.run.headSha, runId: pv.run.id, workflowRun: { id: pv.run.id, path: pv.run.path }, repoRoot: REPO_ROOT };
      rec.doc = producer.format === "playwright" ? normalizePlaywrightReport(parsed, meta) : producer.format === "vitest" ? normalizeVitestReport(parsed, meta) : parsed;
    } else rec.doc = parsed;
  }
  return rec;
}

export async function loadEnrollmentRouteRun(runId, { client, repository, requirements }) {
  if (!/^[1-9]\d*$/.test(String(runId))) throw new UsageError("transactional route producer requires a numeric run id");
  const pointer = { workflowRun: { id: String(runId) } };
  const provenance = await recordProvenance({ client, repository, doc: pointer, producer: producerFor(requirements, "enrollment-route-receipts", pointer), reportFiles: REQUIRED_ENROLLMENT_ROUTES.map(routeReportFile) });
  const { bytes, ...facts } = provenance;
  const record = { doc: bytes ? JSON.parse(bytes.toString("utf8")) : pointer, sha256: bytes ? sha256Hex(bytes) : null, source: `run ${runId} transactional enrollment receipts (Actions API)`, provenance: facts };
  if (record.doc.authorizationClass === "CERTIFICATION_ONLY") {
    record.certifications = {};
    for (const service of ["web", "billing"]) {
      const pointer = record.doc.certifications?.[service];
      record.certifications[service] = await loadEnrollmentCertificationRun(pointer?.workflowRun?.id, { client, repository, requirements, service });
    }
  }
  return record;
}

/** The permit, actual independent review, and BOTH referenced authority archives are re-read, not operator booleans. */
export async function loadEnrollmentCertificationRun(runId, { client, repository, requirements, policy: suppliedPolicy = null, service }) {
  const configuredProducer = producerFor(requirements, "enrollment-certification-permit", {});
  const record = { doc: {}, provenance: { verified: false }, source: `certification-only issuer run ${runId} (Actions API)` };
  try {
    if (!["web", "billing"].includes(service)) throw new Error("service-specific permit is required");
    if (!Number.isSafeInteger(configuredProducer?.workflowId) || configuredProducer.workflowId <= 0) throw new Error("registered numeric issuer workflow ID required");
    const producer = {
      ...configuredProducer,
      artifact: { ...configuredProducer?.artifact, file: `${service}-permit.json` },
    };
    const { bytes, ...facts } = await recordProvenance({ client, repository, producer, doc: { workflowRun: { id: String(runId) } } });
    if (!bytes || !facts.content?.archiveDigest?.match(/^sha256:[a-f0-9]{64}$/)) throw new Error("actual permit producer archive missing");
    record.doc = JSON.parse(bytes);
    record.sha256 = sha256Hex(bytes);
    record.provenance = facts;
    const permit = record.doc;
    if (permit.service !== service) throw new Error("issuer artifact permit service mismatch");
    const issueJobs = facts.run?.jobs?.filter((job) => job.name === "issue" && job.conclusion === "success") ?? [];
    const created = Date.parse(facts.content.createdAt), started = Date.parse(issueJobs[0]?.startedAt), completed = Date.parse(issueJobs[0]?.completedAt);
    if (issueJobs.length !== 1 || !Number.isFinite(created) || !Number.isFinite(started) || !Number.isFinite(completed) || created < started - 120_000 || created > completed + 120_000) throw new Error("current approved issuer job did not publish its artifact");
    const governance = await readCertificationGovernance(client, { repository, runId, workflowId: producer.workflowId, candidateSha: permit.candidateSha, approvedPlanSha256: permit.approvedPlanSha256, attempt: permit.issuer?.attempt });
    if (canonicalJson(governance) !== canonicalJson(Object.fromEntries(Object.entries(permit.issuer ?? {}).filter(([name]) => !["p01", "assessment"].includes(name))))) throw new Error("signed issuer claims differ from actual main/review/run facts");
    const { policy } = suppliedPolicy ? { policy: suppliedPolicy } : loadP01Policy();
    const p01Run = await fetchRunVerdict({ client, policy, runId: permit.issuer.p01?.runId, phase: "pre-mutation" });
    const p01 = checkVerdictRunProvenance({ policy, phase: "pre-mutation", run: p01Run });
    const p11Run = await fetchCertificateRun({ client, repository, runId: permit.issuer.assessment?.runId });
    const assessment = checkCertificateRunProvenance({ repository, run: p11Run });
    if (!p01.ok || !assessment.ok || p01Run.status !== "completed" || p01Run.conclusion !== "success" || p01Run.runAttempt !== permit.issuer.p01.attempt || p11Run.runAttempt !== permit.issuer.assessment.attempt || p01.verdict?.decision !== "PHASE_PASS" || String(p01.verdict?.evaluator?.runAttempt) !== String(p01Run.runAttempt) || String(assessment.certificate?.evaluator?.runAttempt) !== String(p11Run.runAttempt)) throw new Error("current genuine P01/P11 source attempts missing");
    const actualP01 = { ...await protectedCertificationSourceFile(client, repository, permit.issuer.p01.runId, policy.phases["pre-mutation"].verdictArtifact.name, policy.phases["pre-mutation"].verdictArtifact.file, p01.artifactId, p01.verdict), attempt: p01Run.runAttempt };
    const actualAssessment = { ...await protectedCertificationSourceFile(client, repository, permit.issuer.assessment.runId, assessment.artifactName, "certificate.json", assessment.artifactId, assessment.certificate), attempt: p11Run.runAttempt };
    if (canonicalJson(actualP01) !== canonicalJson(permit.issuer.p01) || canonicalJson(actualAssessment) !== canonicalJson(permit.issuer.assessment)) throw new Error("issuer's authority archive/digest differs from real current source");
    record.authorities = { p01Verdict: p01.verdict, assessment: assessment.certificate };
    record.governance = { verified: true, facts: governance };
  } catch (error) {
    record.provenance.verified = false;
    record.loadError = `actual certification-only issuer/governance/authority provenance unavailable: ${sanitizeError(error)}`;
  }
  return record;
}

/** Verify an ops drill record's producing run through the API (see loadOperatorRecord). */
export async function verifyOpsDrillRun({ client, repository, record, requirements }) {
  const pv = await recordProvenance({ client, repository, doc: record, producer: producerFor(requirements, "ops-drill", record) });
  const { bytes, ...provenance } = pv;
  return provenance;
}

/**
 * Operator evidence directory (e.g. docs/release/certificate-evidence/<sha>/
 * on the evaluator's branch): serving-gate.json, ops-drill-*.json and
 * journey-execution-*.json. Each is bound to its producer run (above).
 */
export async function loadLaunchLedgerRun(runId, context, kind = "launch-ledger") {
  const producer = producerFor(context.requirements, kind, {});
  const { bytes, ...provenance } = await recordProvenance({ ...context, doc: { workflowRun: { id: String(runId) } }, producer });
  const source = provenance.content?.source ?? `launch ledger run ${runId}`;
  if (!bytes) return { doc: {}, provenance, source, loadError: provenance.detail };
  try {
    const doc = JSON.parse(bytes.toString("utf8"));
    const record = { doc, sha256: sha256Hex(bytes), provenance, source };
    if (kind.startsWith("launch-block:")) {
      const block = kind.slice("launch-block:".length);
      const value = doc?.[block];
      if (!value || typeof value !== "object") record.loadError = `producer artifact has no ${block} block`;
      else {
        try {
          const [run, approvals] = await Promise.all([
            context.client.getJson(`/repos/${context.repository}/actions/runs/${runId}`),
            context.client.getJson(`/repos/${context.repository}/actions/runs/${runId}/approvals`),
          ]);
          const actor = run.triggering_actor?.login ?? run.actor?.login;
          const matching = Array.isArray(approvals) && approvals.filter((approval) =>
            approval.state === "approved" &&
            approval.user?.type === "User" &&
            approval.user.login === value.reviewer &&
            approval.user.login !== actor &&
            approval.environments?.some((environment) => environment.name === "launch-human-evidence") &&
            new Date(approval.submitted_at ?? approval.reviewed_at ?? approval.created_at ?? approval.updated_at).toISOString() === new Date(value.reviewedAt).toISOString()
          );
          if (!actor || !Array.isArray(approvals) || approvals.length >= 100 || !matching?.length ||
              approvals.some((approval) => approval.state === "rejected" && approval.environments?.some((environment) => environment.name === "launch-human-evidence"))) {
            record.loadError = `${block} reviewer/time does not match an independent actual launch-human-evidence Environment approval`;
          }
        } catch {
          record.loadError = `${block} reviewer/time could not be verified against the Actions Environment approval API`;
        }
      }
    }
    return record;
  } catch (e) { return { doc: {}, sha256: sha256Hex(bytes), provenance, source, loadError: sanitizeError(e) }; }
}

export async function loadLaunchLedger(path, context) {
  const rec = await loadOperatorRecord(path, "launch-ledger", context);
  rec.records = {};
  // Pointers select separately owned producers, not operator-authored positives.
  for (const [block, pointer] of Object.entries(rec.doc?.blockRecords ?? {})) {
    rec.records[block] = await loadLaunchLedgerRun(pointer?.workflowRun?.id, context, `launch-block:${block}`);
    if (String(pointer?.workflowRun?.attempt) !== String(rec.records[block].provenance?.run?.attempt)) rec.records[block].loadError = "block pointer does not name the latest producer attempt";
  }
  return rec;
}

/** Re-evaluate current canonical producers; an old deploy verdict is not fresh proof. */
export async function fetchAutomaticLaunchBlocks({ client, policy, candidate, now, log = () => {} }) {
  const records = {}, errors = [];
  try {
    const snapshot = await collectSnapshot({ client, policy, phase: "pre-mutation", candidateSha: candidate.sha, now, log });
    const verdict = evaluateCandidate({ policy, policySha256: sha256Hex(canonicalJson(policy)), phase: "pre-mutation", candidate, scope: resolveScope({ policy, now }), snapshot, now });
    for (const [id, block] of [["staging", "staging"], ["build", "postImageCertification"], ["mobile-store-release", "signedMobile"]]) {
      const e = verdict.evidence.find((x) => x.id === id);
      records[block] = { doc: {}, source: `current canonical ${id} producer`, loadError: "current producer did not verify this block" };
      if (e?.status !== "PASS") { errors.push({ block, reasons: e?.reasons ?? [{ detail: "current trusted producer unavailable" }] }); continue; }
      const run = snapshot.evidence[id]?.runs?.find((r) => r.id === e.runId);
      const a = run?.artifacts?.find((x) => x.name === (id === "mobile-store-release" ? "mobile-release-evidence" : "release-manifest"));
      if (!a?.content || !/^sha256:[0-9a-f]{64}$/.test(String(a.digest ?? ""))) continue;
      if (id !== "mobile-store-release" && a.contentSha256 !== candidate.manifest?.sha256) { errors.push({ block, reasons: [{ detail: "current producer certified different manifest bytes" }] }); continue; }
      const evidenceRef = `https://github.com/${policy.repository}/actions/runs/${e.runId}`;
      let b;
      if (id === "mobile-store-release") {
        const m = a.content, mr = candidate.manifest?.doc?.mobileRelease;
        const buildId = (p) => m.builds?.find((x) => x.platform === p)?.buildId;
        if (!mr || mr.evidenceSha256 !== a.contentSha256 || mr.iosBuildId !== buildId("ios") || mr.androidBuildId !== buildId("android") || m.usedLatestFlag === true || m.submitMode !== "exact-id" || !m.iosSubmissionId || !m.androidSubmissionId || mr.iosSubmissionId !== m.iosSubmissionId || mr.androidSubmissionId !== m.androidSubmissionId) { errors.push({ block, reasons: [{ detail: "mobile artifact differs from exact manifest build/submission IDs or bytes" }] }); continue; }
        b = { gitSha: candidate.sha, status: "pass", submitMode: m.submitMode, iosBuildId: buildId("ios"), androidBuildId: buildId("android"), evidenceRef };
      } else if (id === "build") b = { gitSha: candidate.sha, status: "certified", executionMode: a.content.agentCertification?.executionMode, evidenceRef };
      else b = { gitSha: candidate.sha, status: "certified", evidenceRef };
      const doc = { schema: LAUNCH_LEDGER_SCHEMA, release: launchLedgerBinding(candidate), observedAt: e.completedAt, [block]: b };
      records[block] = { doc, sha256: sha256Hex(canonicalJson(doc)), source: `${evidenceRef} / ${a.name} (${a.id})`, provenance: { via: "p01-current-source", verified: true, evidenceId: id, block, candidateSha: candidate.sha, manifestSha256: candidate.manifest?.sha256, blockSha256: sha256Hex(canonicalJson(b)), runId: e.runId, run: { id: String(e.runId), attempt: e.runAttempt }, artifactId: a.id, artifactSha256: a.contentSha256, archiveDigest: a.digest } };
    }
  } catch (e) {
    errors.push({ detail: sanitizeError(e) });
    for (const block of ["staging", "postImageCertification", "signedMobile"]) records[block] = { doc: {}, source: "current producer fetch failed", loadError: sanitizeError(e) };
  }
  return { records, errors };
}

export async function loadEvidenceDir(dir, { client, repository, requirements, log = () => {} }) {
  const out = { servingGate: null, opsDrills: [], journeyExecutions: [], launchLedger: null, protectedObservations: [] };
  if (!existsSync(dir)) {
    log(`[certificate] no operator evidence directory ${dir}`);
    return out;
  }
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  for (const f of files) {
    const path = join(dir, f);
    if (f === "launch-ledger.json") out.launchLedger = await loadLaunchLedger(path, { client, repository, requirements });
    else if (/^protected-observation-.+\.json$/.test(f)) out.protectedObservations.push(await loadOperatorRecord(path, "protected-observation", { client, repository, requirements }));
    else if (f === "serving-gate.json") out.servingGate = await loadOperatorRecord(path, "serving-gate", { client, repository, requirements });
    else if (/^ops-drill-.+\.json$/.test(f)) out.opsDrills.push(await loadOperatorRecord(path, "ops-drill", { client, repository, requirements }));
    else if (/^journey-execution-.+\.json$/.test(f)) out.journeyExecutions.push(await loadOperatorRecord(path, "journey-execution", { client, repository, requirements }));
    else log(`[certificate] ${path}: not a recognized evidence file (launch-ledger.json, serving-gate.json, ops-drill-*.json, journey-execution-*.json) — ignored`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// commands
// ---------------------------------------------------------------------------

function loadRequirements(args) {
  const path = typeof args.requirements === "string" ? args.requirements : DEFAULT_REQUIREMENTS;
  const raw = readBytes(path);
  return { requirements: JSON.parse(raw.toString("utf8")), sha256: sha256Hex(raw), path };
}

async function cmdEvaluate(args, env, log, { client: injectedClient = null } = {}) {
  const sha = typeof args.sha === "string" ? args.sha.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new UsageError("--sha <40-hex candidate commit> is required");
  if (typeof args.out !== "string") throw new UsageError("--out <certificate.json> is required");
  const offline = args.now !== undefined;
  const now = offline ? Date.parse(String(args.now)) : Date.now();
  if (!Number.isFinite(now)) throw new UsageError("--now must be an ISO timestamp");
  const { requirements, sha256: requirementsSha256 } = loadRequirements(args);
  const { policy, sha256: policySha256 } = loadP01Policy();
  const digests = { requirements: requirementsSha256, p01Policy: policySha256 };
  const scopePath = typeof args["scope-file"] === "string" ? args["scope-file"] : DEFAULT_SCOPE;
  const scope = existsSync(scopePath) ? readJson(scopePath, "scope file") : null;
  if (scope) digests.scope = sha256Hex(readBytes(scopePath));

  const candidateRoot = resolve(typeof args["candidate-root"] === "string" ? args["candidate-root"] : REPO_ROOT);
  const tree = loadCandidateTree(candidateRoot, { requirements });
  Object.assign(digests, tree.digests);

  let manifest = null;
  if (typeof args.manifest === "string") {
    const m = evidenceFile(args.manifest, "release manifest");
    manifest = { doc: m.doc, sha256: m.sha256, source: args.manifest };
    digests.releaseManifest = m.sha256;
  }

  // P01 verdicts: published by the run (run identity), and/or local copies.
  const localPre = typeof args["pre-mutation-verdict"] === "string" ? readJson(args["pre-mutation-verdict"], "pre-mutation verdict") : null;
  const localPost = typeof args["post-rollout-verdict"] === "string" ? readJson(args["post-rollout-verdict"], "post-rollout verdict") : null;
  const p01 = { policy, policySha256, hmacKey: envKey(env, "CANDIDATE_EVIDENCE_HMAC_KEY"), preMutation: { source: null }, postRollout: { source: null } };
  let client = injectedClient;
  const runId = args.run === undefined ? null : String(args.run);
  if (runId !== null) {
    if (!/^[1-9]\d*$/.test(runId)) throw new UsageError("--run must be a numeric workflow run id");
    client ??= createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
    p01.preMutation = await loadRunVerdict({ client, policy, runId, phase: "pre-mutation", localVerdict: localPre });
    p01.postRollout = await loadRunVerdict({ client, policy, runId, phase: "post-rollout", localVerdict: localPost });
  } else {
    if (localPre) p01.preMutation = { source: args["pre-mutation-verdict"], verdict: localPre, provenance: null };
    if (localPost) p01.postRollout = { source: args["post-rollout-verdict"], verdict: localPost, provenance: null };
  }
  for (const [k, v] of [["preMutationVerdict", p01.preMutation.verdict], ["postRolloutVerdict", p01.postRollout.verdict]]) if (v?.integrity?.sha256) digests[k] = v.integrity.sha256;
  // The manifest the deploy run promoted (its own release-manifest artifact,
  // digest-checked); the core binds it to the verdicts' manifest sha256.
  if (!manifest && client) {
    try {
      const r = await fetchRunArtifactFiles({ client, repository: policy.repository, runId, artifactName: "release-manifest", files: ["release-manifest.json"] });
      const bytes = r.files["release-manifest.json"];
      if (bytes) {
        manifest = { doc: JSON.parse(bytes.toString("utf8")), sha256: sha256Hex(bytes), source: r.source };
        digests.releaseManifest = manifest.sha256;
      }
    } catch (err) {
      log(`::warning title=Production certificate evidence::release-manifest of run ${runId}: ${sanitizeError(err)}`);
    }
  }

  const evidence = { journeyExecutions: [], deviceCertifications: [], opsDrills: [], protectedObservations: [], preparedPackages: tree.preparedPackages };
  if (typeof args["enrollment-route-run"] === "string") evidence.enrollmentRoutes = await loadEnrollmentRouteRun(args["enrollment-route-run"], { client, repository: policy.repository, requirements });
  if (args["fetch-evidence"] === true) {
    if (!client) throw new UsageError("--fetch-evidence needs --run <deploy-production run id> (and GITHUB_TOKEN)");
    const fetched = await fetchAcceptedEvidence({ client, policy, deployRunId: runId, postVerdict: p01.postRollout.verdict, log });
    Object.assign(evidence, { ...fetched, journeyExecutions: fetched.journeyExecutions, deviceCertifications: fetched.deviceCertifications });
    evidence.preparedPackages = tree.preparedPackages;
    evidence.opsDrills = [];
    for (const e of fetched.errors) log(`::warning title=Production certificate evidence::${e}`);
  }
  if (typeof args["db-attestation"] === "string") evidence.dbAttestation = evidenceFile(args["db-attestation"], "db attestation");
  if (typeof args["model-audit"] === "string") evidence.modelAudit = evidenceFile(args["model-audit"], "model audit");
  const ctxLoad = { client, repository: policy.repository, requirements };
  for (const [argument, kind] of [["enrollment-runtime-run", "enrollment-runtime"], ["focus-certification-run", "focus-certification"]]) {
    if (typeof args[argument] === "string") evidence.protectedObservations.push(await loadProtectedObservationRun(args[argument], kind, ctxLoad));
  }
  if (typeof args["launch-ledger"] === "string") evidence.launchLedger = await loadLaunchLedger(args["launch-ledger"], ctxLoad);
  if (typeof args["launch-ledger-run"] === "string") {
    if (evidence.launchLedger) throw new UsageError("use --launch-ledger OR --launch-ledger-run");
    evidence.launchLedger = await loadLaunchLedgerRun(args["launch-ledger-run"], ctxLoad);
  }
  if (typeof args["serving-gate"] === "string") evidence.servingGate = await loadOperatorRecord(args["serving-gate"], "serving-gate", ctxLoad);
  if (typeof args["restore-receipt-dir"] === "string") evidence.restore = loadRestoreDir(args["restore-receipt-dir"], env);
  for (const f of args["journey-execution"]) evidence.journeyExecutions.push(await loadOperatorRecord(f, "journey-execution", ctxLoad));
  for (const f of args["device-certification"]) evidence.deviceCertifications.push(evidenceFile(f, "device certification"));
  for (const f of args["ops-drill"]) evidence.opsDrills.push(await loadOperatorRecord(f, "ops-drill", ctxLoad));
  if (typeof args["evidence-dir"] === "string") {
    const dir = await loadEvidenceDir(args["evidence-dir"], { ...ctxLoad, log });
    if (dir.servingGate && !evidence.servingGate) evidence.servingGate = dir.servingGate;
    if (dir.launchLedger && !evidence.launchLedger) evidence.launchLedger = dir.launchLedger;
    evidence.protectedObservations.push(...dir.protectedObservations);
    evidence.opsDrills.push(...dir.opsDrills);
    evidence.journeyExecutions.push(...dir.journeyExecutions);
  }
  if (evidence.dbAttestation?.sha256) digests.dbAttestation = evidence.dbAttestation.sha256;
  if (evidence.modelAudit?.sha256) digests.modelAudit = evidence.modelAudit.sha256;
  if (evidence.servingGate?.sha256) digests.servingGate = evidence.servingGate.sha256;
  if (evidence.restore?.receiptBytes) digests.restoreReceipt = sha256Hex(evidence.restore.receiptBytes);
  evidence.launchLedger ??= tree.launchLedger ?? { doc: {}, source: "no external launch ledger" };
  if (client && args["fetch-evidence"] === true) {
    const automatic = await fetchAutomaticLaunchBlocks({ client, policy, candidate: { sha, manifest, schemaJournals: tree.schemaJournals }, now, log });
    evidence.launchLedger.records = { ...evidence.launchLedger.records, ...automatic.records };
    evidence.launchLedger.automaticErrors = automatic.errors;
  }
  if (evidence.launchLedger.sha256) digests.externalLaunchLedger = evidence.launchLedger.sha256;
  for (const [block, rec] of Object.entries(evidence.launchLedger.records ?? {})) if (rec.sha256) digests[`launchLedger:${block}`] = rec.sha256;
  evidence.coverage = tree.coverage ?? null;
  const claims = runPublicClaimsAudit(candidateRoot, { sha: tree.sha, now: offline ? now : null });
  evidence.publicClaims = claims.findings ? { findings: claims.findings, sha: tree.sha, observedAt: new Date(now).toISOString(), source: claims.source } : null;

  const cert = evaluateCertificate({
    requirements,
    requirementsSha256,
    certification: { keys: { web: envKey(env, "AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY"), billing: envKey(env, "AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY") }, p11Key: envKey(env, CERT_HMAC_ENV) },
    candidate: { sha, checkoutSha: tree.sha, manifest, dbManifest: tree.dbManifest, schemaJournals: tree.schemaJournals, modelTruth: tree.modelTruth ?? null, enrollmentDeployments: tree.enrollmentDeployments, enrollmentPolicy: tree.enrollmentPolicy, authRequirementsSha256: tree.authRequirementsSha256 },
    p01,
    evidence,
    scope,
    evaluator: evaluatorFromEnv(env, { offline }),
    inputDigests: digests,
    now,
  });
  const online = cert.evaluator.mode === "online";
  const sealed = sealCertificate(cert, { hmacKey: online ? envKey(env, CERT_HMAC_ENV) : null });
  writeFile(args.out, `${JSON.stringify(sealed, null, 2)}\n`);
  const markdown = renderCertificateMarkdown(sealed, { integrity: verifyCertificateIntegrity(sealed) });
  if (typeof args["summary-out"] === "string") writeFile(args["summary-out"], markdown);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `outcome=${sealed.outcome}\ncertificate_sha256=${sealed.integrity.sha256}\n`);
  log(`[production-certificate] ${sha}: ${sealed.outcome} — ${sealed.summary.satisfied}/${sealed.summary.conditions} satisfied, ${sealed.summary.hold} HOLD, ${sealed.summary.blockedRealEnv} BLOCKED_REAL_ENV; sha256 ${sealed.integrity.sha256}`);
  return [OUTCOME.FULL_GO, OUTCOME.PARTIAL_SCOPED].includes(sealed.outcome) ? 0 : 1;
}

function cmdJourneys(args) {
  for (const k of ["report", "format", "source", "sha", "out"]) if (typeof args[k] !== "string") throw new UsageError(`journeys needs --${k}`);
  if (!/^[0-9a-f]{40}$/.test(args.sha)) throw new UsageError("--sha must be a 40-hex commit");
  const report = readJson(args.report, "report");
  const meta = {
    source: args.source,
    sha: args.sha,
    runId: typeof args["run-id"] === "string" ? args["run-id"] : null,
    repoRoot: REPO_ROOT,
    // The workflow run that executed the suite: the evaluator verifies it through the API.
    workflowRun: typeof args["run-id"] === "string" && typeof args["workflow-path"] === "string" ? { id: args["run-id"], path: args["workflow-path"] } : null,
  };
  let doc;
  if (args.format === "playwright") doc = normalizePlaywrightReport(report, meta);
  else if (args.format === "vitest") doc = normalizeVitestReport(report, meta);
  else throw new UsageError("--format must be playwright or vitest");
  writeFile(args.out, `${JSON.stringify(doc, null, 2)}\n`);
  return 0;
}

async function cmdVerify(args, env, { client = null } = {}) {
  const runId = args.run === undefined ? null : String(args.run);
  if (typeof args.certificate !== "string" && runId === null) throw new UsageError("verify needs --certificate <file> and/or --run <production-certificate run id>");
  if (runId !== null && !/^[1-9]\d*$/.test(runId)) throw new UsageError("--run must be a numeric production-certificate.yml run id");
  const local = typeof args.certificate === "string" ? readJson(args.certificate, "certificate") : null;
  let cert = local;
  let provenance = null;
  if (runId !== null) {
    // Run identity: the certificate as that production-certificate.yml run published it.
    const { policy } = loadP01Policy();
    const c = client ?? createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
    provenance = checkCertificateRunProvenance({ repository: policy.repository, run: await fetchCertificateRun({ client: c, repository: policy.repository, runId }), localCertificate: local });
    cert = provenance.certificate ?? local;
    if (!cert) {
      for (const p of provenance.problems) console.error(`::error title=Production certificate rejected::provenance: ${p}`);
      return 1;
    }
  }
  const integrity = verifyCertificateIntegrity(cert, { hmacKey: envKey(env, CERT_HMAC_ENV), requireSignature: args["require-signature"] === true });
  const { sha256: requirementsSha256 } = loadRequirements(args);
  const proven = integrity.signature === "verified" ? "HMAC" : provenance?.ok ? `run identity (production-certificate.yml run ${provenance.runId})` : null;
  const problems = [
    ...integrity.errors,
    ...(provenance && !provenance.ok ? provenance.problems.map((p) => `provenance: ${p}`) : []),
    // --require-provenance: a decision other than HOLD must be proven (HMAC or run identity), never hash-only.
    ...(args["require-provenance"] === true && cert?.outcome !== OUTCOME.HOLD && !proven ? [`--require-provenance: the ${cert?.outcome} certificate is hash-only (sha256 proves self-consistency, not who produced it) — pass --run <production-certificate run id> or configure ${CERT_HMAC_ENV}`] : []),
    ...checkCertificateExpectations(cert, {
      expectSha: typeof args["expect-sha"] === "string" ? args["expect-sha"] : null,
      expectOutcomes: typeof args["expect-outcome"] === "string" ? args["expect-outcome"].split(",").map((s) => s.trim()).filter(Boolean) : null,
      requirementsSha256,
      maxAgeHours: args["max-age-hours"] !== undefined ? Number(args["max-age-hours"]) : null,
    }),
  ];
  for (const w of integrity.warnings) console.error(`::warning title=Production certificate::${w}`);
  for (const p of problems) console.error(`::error title=Production certificate rejected::${p}`);
  if (problems.length) return 1;
  console.log(`[production-certificate] ${runId !== null ? `run ${runId}` : args.certificate}: ${cert.outcome} for ${cert.candidate?.sha} — integrity verified; provenance: ${proven ?? "none (sha256: self-consistency only — not a proven decision)"}`);
  return 0;
}

function cmdSummarize(args, env) {
  if (typeof args.certificate !== "string") throw new UsageError("summarize needs --certificate <file>");
  const cert = readJson(args.certificate, "certificate");
  const integrity = verifyCertificateIntegrity(cert, { hmacKey: envKey(env, CERT_HMAC_ENV) });
  process.stdout.write(renderCertificateMarkdown(cert, { integrity }));
  return integrity.ok ? 0 : 1;
}

async function cmdResolve(args, env) {
  const runId = args.run === undefined ? "" : String(args.run);
  if (!/^[1-9]\d*$/.test(runId)) throw new UsageError("resolve needs --run <deploy-production run id>");
  const { policy } = loadP01Policy();
  const client = createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
  for (const phase of ["post-rollout", "pre-mutation"]) {
    const r = await loadRunVerdict({ client, policy, runId, phase });
    const sha = r.verdict?.candidate?.sha;
    if (r.provenance?.ok && /^[0-9a-f]{40}$/.test(String(sha ?? ""))) {
      if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `sha=${sha}\nphase=${phase}\n`);
      console.log(`[production-certificate] deploy-production run ${runId} certified ${sha} (${phase} verdict, run identity)`);
      return 0;
    }
  }
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, "sha=\n");
  console.error(`::warning title=Production certificate::deploy-production run ${runId} published no provenance-checked candidate-evidence verdict; there is no candidate to certify`);
  return 1;
}

/** Static validation: requirements (every reference resolves), matrix, scope. */
/**
 * Read one production-certificate.yml run as it PUBLISHED its certificate
 * (GET only): the run, its latest-attempt jobs WITH their steps, its
 * artifacts, and the certificate.json inside each production-certificate-<sha>
 * artifact of that run (zip bytes checked against the API digest — the P01
 * fetch-layer rules). Judged by checkCertificateRunProvenance.
 */
export async function fetchCertificateRun({ client, repository, runId }) {
  if (!/^[1-9]\d*$/.test(String(runId))) throw new Error("the production-certificate run id must be numeric");
  const run = normalizeRun(await client.getJson(`/repos/${repository}/actions/runs/${runId}`));
  const jobs = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/jobs?filter=latest`, "jobs", { maxPages: 5 });
  run.jobs = jobs.items.map((j) => ({ ...normalizeJob(j), steps: Array.isArray(j.steps) ? j.steps.map((s) => ({ name: s?.name ?? null, status: s?.status ?? null, conclusion: s?.conclusion ?? null })) : null }));
  run.jobsComplete = jobs.complete;
  const artifacts = await client.listAll(`/repos/${repository}/actions/runs/${run.id}/artifacts`, "artifacts", { maxPages: 3 });
  run.artifacts = artifacts.items.map(normalizeArtifact);
  for (const a of run.artifacts) {
    if (!CERTIFICATE_WORKFLOW.artifactPattern.test(String(a.name)) || a.expired || a.workflowRunId !== run.id) continue;
    try {
      if (!/^sha256:[a-f0-9]{64}$/.test(a.digest ?? "")) throw new Error(`artifact ${a.name}: Actions API SHA-256 digest missing`);
      const zip = await client.downloadArtifactZip(repository, a.id);
      if (a.digest !== `sha256:${sha256Hex(zip)}`) throw new Error(`artifact ${a.name}: downloaded archive digest does not match the API digest`);
      a.content = JSON.parse(pickZipEntry(readZipEntries(zip), CERTIFICATE_WORKFLOW.file).toString("utf8"));
    } catch (err) {
      a.content = null;
      a.contentError = sanitizeError(err);
    }
  }
  return run;
}

/**
 * The certificate an operator surface renders as the production GO decision
 * (single GO authority), judged against the COMMITTED requirements:
 *   PRODUCTION_CERTIFICATE_RUN_ID=<production-certificate.yml run id> (+ a
 *     GITHUB_TOKEN with actions:read) — the certificate as that run published
 *     it, read through the Actions API: run-identity provenance. With
 *     PRODUCTION_CERTIFICATE also set, that file must equal it exactly.
 *   PRODUCTION_CERTIFICATE=<certificate.json> alone — the downloaded artifact;
 *     shown as anything but HOLD only when its HMAC verifies with
 *     PRODUCTION_CERTIFICATE_HMAC_KEY (a sha256 seal is hash-only).
 * Returns the productionGoSection inputs; never throws.
 */
export async function loadCertificateForSurface(env = process.env, { client = null } = {}) {
  let requirementsSha256 = null;
  try {
    requirementsSha256 = sha256Hex(readBytes(DEFAULT_REQUIREMENTS));
  } catch {
    requirementsSha256 = null;
  }
  const base = { requirementsSha256, hmacKey: envKey(env, CERT_HMAC_ENV) };
  const path = env.PRODUCTION_CERTIFICATE || null;
  const runId = env.PRODUCTION_CERTIFICATE_RUN_ID || null;
  let local = null;
  if (path) {
    try {
      local = JSON.parse(readFileSync(resolve(path), "utf8"));
    } catch (err) {
      return { ...base, source: path, readError: String(err.message).split("\n")[0] };
    }
  }
  if (runId) {
    const source = `production-certificate run ${runId} (API)`;
    try {
      const { policy } = loadP01Policy();
      const c = client ?? createGitHubClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, apiUrl: env.GITHUB_API_URL || "https://api.github.com" });
      const run = await fetchCertificateRun({ client: c, repository: policy.repository, runId });
      const provenance = checkCertificateRunProvenance({ repository: policy.repository, run, localCertificate: local });
      return {
        ...base,
        source: provenance.artifactName ? `production-certificate run ${runId} artifact ${provenance.artifactName} (API)` : source,
        certificate: provenance.certificate ?? null,
        provenance,
        readError: provenance.certificate ? null : provenance.problems.join("; ") || "no certificate was published",
      };
    } catch (err) {
      return { ...base, source, readError: sanitizeError(err) };
    }
  }
  if (!path) return { ...base, source: null };
  return { ...base, source: path, certificate: local };
}

export function validateCommitted(root = REPO_ROOT) {
  const problems = [];
  const rel = (p) => join(root, p);
  const read = (p) => (existsSync(rel(p)) ? readFileSync(rel(p), "utf8") : null);
  const req = JSON.parse(read("docs/release/production-certificate-requirements.json") ?? "null");
  const policy = JSON.parse(read("scripts/ci/candidate-evidence-policy.json") ?? "null");
  let dbManifest = null;
  try {
    dbManifest = loadDbManifest(rel("scripts/ci/db-certification-manifest.json")).manifest;
  } catch (err) {
    problems.push(`P07 manifest unreadable: ${err.message}`);
  }
  const jm = parseYamlLite(read("e2e/journeys/journey-manifest.yaml") ?? "");
  problems.push(
    ...validateRequirements(req, {
      fileExists: (p) => existsSync(rel(p)),
      readFile: read,
      p01EvidenceIds: new Set((policy?.evidence ?? []).map((e) => e.id)),
      dbManifest,
      journeyManifestIds: new Set((jm?.journeys ?? []).map((j) => j.id)),
      maestroFlows: new Set(existsSync(rel("apps/mobile/.maestro/flows")) ? readdirSync(rel("apps/mobile/.maestro/flows")) : []),
    }).map((p) => `requirements: ${p}`),
  );
  const matrix = JSON.parse(read("docs/release/launch-coverage-matrix.json") ?? "null");
  const serving = JSON.parse(read("ml/evals/coverage/supported-matrix.json") ?? "null");
  problems.push(...validateLaunchMatrix(matrix, { servingMatrix: serving, fileExists: (p) => existsSync(rel(p)), journeyIds: new Set((req?.journeys ?? []).map((j) => j.id)) }).problems.map((p) => `launch coverage matrix: ${p}`));
  const scopeText = read("docs/release/production-certificate-scope.json");
  if (scopeText === null) problems.push("docs/release/production-certificate-scope.json is missing");
  else problems.push(...resolveCertificateScope(JSON.parse(scopeText), { requirements: req }).problems.map((p) => `scope: ${p}`));
  return problems;
}

function cmdValidate() {
  const problems = validateCommitted();
  for (const p of problems) console.error(`::error title=Production certificate inputs::${p}`);
  if (problems.length) return 1;
  console.log("[production-certificate] requirements, launch coverage matrix and scope are valid");
  return 0;
}

export async function main(argv = process.argv.slice(2), env = process.env, log = (m) => console.log(m), { client = null } = {}) {
  try {
    const args = parseArgs(argv);
    const cmd = args._[0];
    if (cmd === "evaluate") return await cmdEvaluate(args, env, log, { client });
    if (cmd === "journeys") return cmdJourneys(args);
    if (cmd === "verify") return await cmdVerify(args, env, { client });
    if (cmd === "summarize") return cmdSummarize(args, env);
    if (cmd === "resolve") return await cmdResolve(args, env);
    if (cmd === "validate") return cmdValidate();
    throw new UsageError("usage: production-certificate.mjs <evaluate|journeys|verify|summarize|resolve|validate> [options] (see header)");
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`::error title=production-certificate::${err.message}`);
      return 2;
    }
    console.error(`::error title=production-certificate::${String(err?.message ?? err).split("\n")[0]}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
