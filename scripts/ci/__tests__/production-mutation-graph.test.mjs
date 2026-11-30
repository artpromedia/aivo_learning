// =============================================================================
// production-mutation-graph.test.mjs — P01 graph tests over the workflows that
// can reach production.
//
// Parses the workflow YAML (python3 + PyYAML, the repo's existing test
// toolchain) and proves structurally:
//   deploy-production.yml
//     * every production MUTATION job — publish-scorecard-secret, deploy,
//       deploy-backend, any job with write permissions, any job whose inline
//       steps run mutating kubectl/helm, any call of a mutating reusable
//       workflow — transitively needs promotion-ready AND the pre-mutation
//       candidate-evidence verdict (verify-candidate-evidence);
//     * promotion-ready keeps every pre-existing gate and adds the verdict;
//     * the pre-mutation verdict itself needs no mutation, no production
//       credentials and no Environment (no installation deadlock);
//     * the post-rollout verdict runs after every mutation + smoke + served
//       identity, and release-metadata (the record of a VERIFIED ROLLOUT — never a production GO, which only the P11 certificate issues) needs it;
//     * the verdict jobs are least-privilege (actions:read, contents:read)
//       and never tolerate failure; no step enables model traffic.
//     * verdict TOCTOU: every job that waits for its own production approval
//       — publish-scorecard-secret inline, and the deploy / deploy-backend
//       jobs inside reusable-deploy.yml / reusable-helm-deploy.yml — re-checks
//       this run's pre-mutation verdict after it, before any cluster access;
//       the reusable workflows refuse a non-staging call without the verdict
//       and every caller of them is classified (production callers pass it).
//     * no job on any barrier path carries an `if:` that overrides the
//       implicit success() (always(), !cancelled(), failure(), success() ||
//       …, in ANY letter case — GitHub function names are case-insensitive)
//       unless it re-requires EVERY need's success — a `needs` edge is only a
//       barrier under success() semantics (self-tested with mutants);
//   every barrier of every production-reaching gated workflow (deploy-
//   production mutations/record/post-rollout verdict, the staging-certified
//   marker, production migrations, the production OTA, the rollback re-pin):
//     * no job and no step on the barrier path — including every job/step of
//       the reusable workflows those jobs call — sets `continue-on-error`
//       (a tolerated HOLD exit would conclude the verdict job "success");
//       the single tolerated step is an artifact fetch followed by a
//       fail-closed check (closed allowlist, self-tested with mutants);
//     * every phase's verdict job is on its consumer's barrier path, runs its
//       verdict step unconditionally, and its consumer ALSO requires the
//       verdict job's decision output (defence in depth, as release-metadata);
//   every other production-reaching workflow — cluster credentials/namespace/
//   Environment AND off-cluster channels (EAS OTA/submit, store APIs) — is
//   discovered from source and must be classified in
//   scripts/ci/production-mutation-inventory.json:
//     * emergency-rollback (rollback.yml): dispatch-only, Environment-bound,
//       shares the production deploy lock, re-pins only a successful Build &
//       Publish run on main (path + id) and, in production, only a manifest
//       production released with a verified-rollout verdict (rollback-target phase);
//     * gated-migration (migrations.yml): changing production actions need
//       the exact-commit production-migration verdict;
//     * gated-ota (mobile.yml): the production OTA is dispatch-only, needs the
//       exact-commit mobile-ota verdict and the mobile-production Environment;
//     * operator-maintenance: dispatch-gated and Environment-bound;
//     * read-only audits/diagnostics: no mutating kubectl/helm;
//     * the post-rollout quiescence policy watches every production mutation
//       job of the mutator workflows.
//   and the candidate-evidence POLICY names only jobs that exist in the
//   trusted workflows (a typo would HOLD forever), and covers the branch-
//   protection required checks (policy) with per-SHA results.
//
// Run: node --test scripts/ci/__tests__/production-mutation-graph.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { globMatch, requiredEvidence } from "../candidate-evidence-core.mjs";
import { PROMOTE_WHEN_GREEN, REQUIRED_CHECKS } from "../check-branch-protection.mjs";
import { DRILLS } from "../ops-drill.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const WF_DIR = join(REPO_ROOT, ".github", "workflows");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const INVENTORY = JSON.parse(readFileSync(join(REPO_ROOT, "scripts", "ci", "production-mutation-inventory.json"), "utf8"));
const POLICY = JSON.parse(readFileSync(join(REPO_ROOT, "scripts", "ci", "candidate-evidence-policy.json"), "utf8"));

const cache = new Map();
function loadWorkflow(rel) {
  if (cache.has(rel)) return cache.get(rel);
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(REPO_ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${rel} is not valid YAML: ${res.stderr}`);
  const doc = JSON.parse(res.stdout);
  // PyYAML reads the bare `on:` key as boolean true.
  doc.on = doc.on ?? doc.true;
  cache.set(rel, doc);
  return doc;
}

const needsOf = (job) => (job?.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]);

/** Transitive `needs` closure of one job. */
export function ancestors(jobs, id) {
  const seen = new Set();
  const stack = [...needsOf(jobs[id])];
  while (stack.length) {
    const n = stack.pop();
    if (seen.has(n)) continue;
    assert.ok(jobs[n], `job ${id} needs unknown job ${n}`);
    seen.add(n);
    stack.push(...needsOf(jobs[n]));
  }
  return seen;
}

const MUTATING_SHELL = [
  /\bkubectl\b[^\n]*\s(apply|create|delete|patch|replace|scale|annotate|label|edit|drain|cordon|taint|set)\b/,
  /\bkubectl\b[^\n]*\srollout\s+(undo|restart|resume|pause)\b/,
  /\bhelm\s+(upgrade|install|uninstall|rollback|delete)\b/,
  /\bimagetools\s+create\b/,
  /\bterraform\s+(apply|destroy|import)\b/,
  /\bgh\s+api\b[^\n]*(-X|--method)\s+(POST|PUT|PATCH|DELETE)/,
];
const MUTATING_REUSABLE = new Set(["./.github/workflows/reusable-deploy.yml", "./.github/workflows/reusable-helm-deploy.yml"]);
const READ_ONLY_REUSABLE = new Set(["./.github/workflows/reusable-smoke.yml", "./.github/workflows/secret-preflight.yml"]);
/**
 * g2: verification reusables change no production state — the post-rollout
 * serving gate reads and sends synthetic canary transactions with read +
 * invoke identities only (its class rules are graph-checked below).
 */
const VERIFICATION_REUSABLE = new Set(["./.github/workflows/reusable-model-serving-gate.yml"]);

/** Inline run text without comment lines. */
function runText(job) {
  return (job.steps ?? [])
    .map((s) => String(s.run ?? ""))
    .join("\n")
    .split("\n")
    .filter((l) => !/^\s*#/.test(l))
    .join("\n");
}

/** Repo scripts a job's steps invoke (bash/sh <path>). */
function invokedScripts(job) {
  return [...runText(job).matchAll(/\b(?:bash|sh)\s+(scripts\/[\w./-]+\.sh)\b/g)].map((m) => m[1]);
}

const WRITE_PERMS = (job) => Object.entries(job.permissions && typeof job.permissions === "object" ? job.permissions : {}).filter(([, v]) => v === "write").map(([k]) => k);

/** The ONLY migration `action` expression treated as read-only: it can evaluate to nothing but status | validate | dry-run. */
export const READ_ONLY_MIGRATION_ACTION = "${{ contains(fromJSON('[\"status\",\"validate\",\"dry-run\"]'), inputs.action) && inputs.action || 'status' }}";

/** Why a job mutates production (empty = read-only). Fail-safe: unknown reusable / unclassified script => mutation. */
export function mutationReasons(job) {
  const reasons = [];
  if (job.uses) {
    if (MUTATING_REUSABLE.has(job.uses)) reasons.push(`calls ${job.uses}`);
    else if (job.uses === "./.github/workflows/reusable-db-migrate.yml") {
      const readOnly = job.with?.verify_only === true || job.with?.verify_pending === true || job.with?.action === READ_ONLY_MIGRATION_ACTION;
      if (!readOnly) reasons.push("applies migrations");
    } else if (!READ_ONLY_REUSABLE.has(job.uses) && !VERIFICATION_REUSABLE.has(job.uses)) reasons.push(`calls unclassified reusable ${job.uses}`);
    return reasons;
  }
  const text = runText(job);
  for (const re of MUTATING_SHELL) if (re.test(text)) reasons.push(`inline ${re.source}`);
  for (const script of invokedScripts(job)) if (!INVENTORY.readOnlyScripts.includes(script)) reasons.push(`runs unclassified script ${script}`);
  for (const perm of WRITE_PERMS(job)) reasons.push(`${perm}: write`);
  if (OFF_CLUSTER_RE.test(text)) reasons.push("publishes to a production store/OTA channel");
  return reasons;
}

/** Off-cluster production channels: EAS OTA/submit/channel edits and store APIs. */
const OFF_CLUSTER_RE = /\beas\s+(update|submit|channel:edit)\b|\bfastlane\b|\baltool\b|appstoreconnect|androidpublisher/;

// ── `if:` guards: a `needs` edge is a barrier ONLY under success() semantics ──
// GitHub adds an implicit success() to a job `if` that calls no status
// function: the job is skipped when any need failed or was skipped. A status
// function (always(), failure(), cancelled(), !cancelled(), success() || …)
// replaces that implicit check, so the job can run although a barrier it
// "needs" failed. Accepted: no status function; a pure conjunction whose
// status function is success(); or a pure conjunction (no ||) that
// explicitly re-requires `needs.<id>.result == 'success'` for EVERY need.
// GitHub expression function names are case-insensitive (`Always()` and
// `ALWAYS()` are always()), and so are its string comparisons — every match
// here is case-insensitive.
const STATUS_FN_RE = /\b(always|failure|cancelled|success)\s*\(\s*\)/i;
export function ifGuardProblems(job, id) {
  if (job?.if === undefined || job.if === null) return [];
  const raw = String(job.if).trim();
  const expr = raw.replace(/^\$\{\{/, "").replace(/\}\}$/, "").trim();
  if (!STATUS_FN_RE.test(expr)) return [];
  if (/\|\|/.test(expr)) return [`${id}: if "${raw}" combines a status function with || — it can run when a barrier it needs failed or was skipped`];
  const balanced = (x) => {
    let depth = 0;
    for (const ch of x) {
      depth += ch === "(" ? 1 : ch === ")" ? -1 : 0;
      if (depth < 0) return false;
    }
    return depth === 0;
  };
  const unwrap = (c) => {
    let x = c.trim();
    while (x.startsWith("(") && x.endsWith(")") && balanced(x.slice(1, -1))) x = x.slice(1, -1).trim();
    return x;
  };
  const conj = expr.split("&&").map(unwrap);
  // Fail closed on anything the conjunction split cannot attribute (a status
  // function inside a parenthesised sub-expression spanning several terms).
  if (!conj.every(balanced)) return [`${id}: if "${raw}" uses a status function in an expression this check cannot analyze — keep barrier-path conditions a flat conjunction`];
  const statusConj = conj.filter((c) => STATUS_FN_RE.test(c));
  if (statusConj.length > 0 && statusConj.every((c) => /^success\s*\(\s*\)$/i.test(c))) return [];
  const required = new Set(conj.map((c) => /^needs\.([\w-]+)\.result\s*==\s*'success'$/i.exec(c)?.[1]?.toLowerCase()).filter(Boolean));
  const missing = needsOf(job).filter((n) => !required.has(n.toLowerCase()));
  return missing.length ? [`${id}: if "${raw}" overrides the implicit success() and does not re-require success of ${missing.join(", ")}`] : [];
}

/** Every `if:` guard problem on `ids` and all of their `needs` ancestors. */
export function barrierPathProblems(jobs, ids) {
  const seen = new Set();
  const problems = [];
  for (const id of ids) {
    for (const j of [id, ...ancestors(jobs, id)]) {
      if (seen.has(j)) continue;
      seen.add(j);
      problems.push(...ifGuardProblems(jobs[j], j));
    }
  }
  return problems;
}

// ── continue-on-error: a tolerated failure turns a barrier into a no-op ──────
// `continue-on-error` on a step makes a failed step (e.g. the verifier's HOLD
// exit 1) count as success for the job; on a job it makes a failed job count
// as success for every job that `needs` it. Either lets the mutation behind
// the verdict run on a HOLD. Nothing on a barrier path — no job, no step, and
// no job/step of a reusable workflow a barrier-path job calls (the caller's
// result is the called jobs' result) — may set it, whatever its value
// (`true` or an expression). The ONLY tolerated entry is listed here: an
// artifact fetch whose miss the very next steps handle fail-closed (the test
// below proves that shape, and that the list is exactly what the workflows
// contain, so a stale or widened entry fails).
export const TOLERATED_STEP_FAILURES = [
  {
    workflow: ".github/workflows/deploy-production.yml",
    job: "verify-manifest",
    step: "Download the release manifest built for this commit",
    why: "Re-uses this run's already-verified manifest on a re-run; a miss falls through to the fail-closed fetch from the build run, then verify-release-manifest.mjs + the commit binding",
  },
];

const tolerates = (v) => v !== undefined && v !== null && v !== false && String(v).trim().toLowerCase() !== "false";

/**
 * Every `continue-on-error` on the barrier path of `ids` in workflow `file`
 * (jobs, their steps, and — recursively — every job/step of the local
 * reusable workflows they call). `load` is injectable for mutant self-tests.
 */
export function failureToleranceProblems(file, ids, { jobs = loadWorkflow(file).jobs, load = loadWorkflow, tolerated = TOLERATED_STEP_FAILURES } = {}) {
  const problems = [];
  const seenFiles = new Set();
  const isTolerated = (wf, jobId, step) => tolerated.some((t) => t.workflow === wf && t.job === jobId && t.step === step.name);
  const checkJob = (wf, jobId, job) => {
    if (tolerates(job["continue-on-error"])) problems.push(`${wf}:${jobId}: job sets continue-on-error: ${job["continue-on-error"]}`);
    for (const [i, step] of (job.steps ?? []).entries()) {
      if (tolerates(step["continue-on-error"]) && !isTolerated(wf, jobId, step)) {
        problems.push(`${wf}:${jobId}: step "${step.name ?? step.uses ?? `#${i}`}" sets continue-on-error: ${step["continue-on-error"]}`);
      }
    }
    if (typeof job.uses === "string" && job.uses.startsWith("./")) {
      const called = job.uses.slice(2);
      if (seenFiles.has(called)) return;
      seenFiles.add(called);
      for (const [cid, cjob] of Object.entries(load(called).jobs)) checkJob(called, cid, cjob);
    }
  };
  const seen = new Set();
  for (const id of ids) {
    for (const j of [id, ...ancestors(jobs, id)]) {
      if (seen.has(j)) continue;
      seen.add(j);
      checkJob(file, j, jobs[j]);
    }
  }
  return problems;
}

/** Top-level conjuncts of a flat `a && b && c` job condition (null when it has `||`). */
export function flatConjuncts(cond) {
  if (cond === undefined || cond === null) return [];
  const expr = String(cond).trim().replace(/^\$\{\{/, "").replace(/\}\}$/, "").trim();
  if (/\|\|/.test(expr)) return null;
  return expr.split("&&").map((c) => c.trim());
}

const DEPLOY_PRODUCTION = ".github/workflows/deploy-production.yml";

/**
 * Every barrier of every gated production path: the jobs whose `needs`
 * closure must hold under success() AND fail closed. The phase verdict jobs
 * are named explicitly so each is covered even if a graph edit drops it from
 * a consumer's closure (a separate test asserts it is in that closure).
 */
export function gatedBarriers(load = loadWorkflow) {
  const prod = load(DEPLOY_PRODUCTION).jobs;
  const prodMutations = Object.keys(prod).filter((id) => mutationReasons(prod[id]).length > 0);
  const mig = load(".github/workflows/migrations.yml").jobs;
  const migMutations = Object.keys(mig).filter((id) => mig[id].uses === "./.github/workflows/reusable-db-migrate.yml" && mig[id].with?.environment === "production" && mutationReasons(mig[id]).length > 0);
  const mutating = (file) => {
    const jobs = load(file).jobs;
    return Object.keys(jobs).filter((id) => mutationReasons(jobs[id]).length > 0);
  };
  const verdictJobs = (file) => Object.values(POLICY.phases).filter((p) => p.evaluatorWorkflow.path === file).map((p) => p.verdictArtifact.producerJob);
  const barriers = [
    { file: DEPLOY_PRODUCTION, ids: [...prodMutations, "release-metadata", "verify-post-rollout-evidence"] },
    { file: ".github/workflows/deploy-staging.yml", ids: ["certify"] },
    { file: ".github/workflows/migrations.yml", ids: migMutations },
    { file: ".github/workflows/mobile.yml", ids: mutating(".github/workflows/mobile.yml") },
    { file: ".github/workflows/rollback.yml", ids: mutating(".github/workflows/rollback.yml") },
  ];
  for (const b of barriers) b.ids = [...new Set([...b.ids, ...verdictJobs(b.file)])];
  return barriers;
}

/**
 * How each phase's consumer re-requires the verdict job's decision output
 * (defence in depth: the job concluding success is not enough).
 */
export const DECISION_CONSUMERS = {
  "staging-certification": { consumer: "certify", kind: "if-conjunct" },
  "pre-mutation": { consumer: "promotion-ready", kind: "failing-step" },
  "post-rollout": { consumer: "release-metadata", kind: "script" },
  "production-migration": { consumer: "migrate-production", kind: "if-conjunct" },
  "mobile-ota": { consumer: "publish-update", kind: "if-conjunct" },
  "rollback-target": {
    consumer: "rollback",
    kind: "if-exact",
    if: "${{ !(inputs.environment == 'production' && needs.resolve-target.outputs.have_manifest == '1') || needs.verify-rollback-target.outputs.decision == 'PHASE_PASS' }}",
  },
};

/** Problems with how `phase`'s consumer re-requires the verdict decision. */
export function decisionConsumerProblems(phase, jobs) {
  const cfg = POLICY.phases[phase];
  const producer = cfg.verdictArtifact.producerJob;
  const spec = DECISION_CONSUMERS[phase];
  if (!spec) return [`${phase}: no decision consumer declared`];
  const job = jobs[spec.consumer];
  if (!job) return [`${phase}: consumer ${spec.consumer} missing`];
  const want = `needs.${producer}.outputs.decision`;
  const problems = [];
  if (!needsOf(job).includes(producer)) problems.push(`${spec.consumer} does not directly need ${producer}`);
  if (spec.kind === "if-conjunct") {
    const conj = flatConjuncts(job.if);
    if (conj === null) problems.push(`${spec.consumer}: if "${job.if}" is not a flat conjunction`);
    else if (!conj.some((c) => c === `${want} == 'PHASE_PASS'`)) problems.push(`${spec.consumer}: if "${job.if ?? ""}" does not require ${want} == 'PHASE_PASS'`);
  } else if (spec.kind === "if-exact") {
    if (job.if !== spec.if) problems.push(`${spec.consumer}: if "${job.if ?? ""}" is not the reviewed decision guard`);
  } else if (spec.kind === "failing-step") {
    const step = (job.steps ?? []).find((s) => s.env?.DECISION === `\${{ ${want} }}`);
    if (!step) problems.push(`${spec.consumer}: no step reads ${want}`);
    else {
      if (step.if !== undefined) problems.push(`${spec.consumer}: the decision step is conditional`);
      if (!/if \[ "\$\{DECISION\}" != "PHASE_PASS" \]; then[\s\S]*?exit 1/.test(String(step.run ?? ""))) problems.push(`${spec.consumer}: the decision step does not fail on a non-PHASE_PASS decision`);
    }
  } else if (spec.kind === "script") {
    const step = (job.steps ?? []).find((s) => s.env?.DECISION === `\${{ ${want} }}`);
    if (!step || !/\['ROLLOUT_VERIFIED', 'ROLLOUT_VERIFIED_PARTIAL'\]\.includes\(decision\)/.test(String(step.with?.script ?? ""))) problems.push(`${spec.consumer}: does not re-check ${want}`);
  }
  if (job["continue-on-error"] !== undefined) problems.push(`${spec.consumer}: continue-on-error`);
  return problems;
}

/**
 * Post-approval re-check (verdict TOCTOU): a verdict is evaluated BEFORE the
 * Environment approval wait, which can take days while evidence goes stale or
 * red. The consuming mutation job binds `environment` (its steps run only
 * after approval) and, unconditionally and BEFORE any mutating step, verifies
 * THIS run's `phase` verdict artifact with the workflow ref's verifier (a
 * checkout without `ref`): same run, the expected SHA, PHASE_PASS and the
 * policy's maxVerdictAgeHours.
 */
export const POST_APPROVAL_RECHECKS = [
  { file: ".github/workflows/deploy-production.yml", job: "publish-scorecard-secret", phase: "pre-mutation", environment: "production", shaEnv: "SHA", shaFrom: "${{ needs.verify-promotion.outputs.sha }}" },
  { file: ".github/workflows/mobile.yml", job: "publish-update", phase: "mobile-ota", environment: "mobile-production", shaEnv: "OTA_SHA", shaFrom: "${{ inputs.ota_sha }}" },
];

export function postApprovalRecheckProblems(jobs, { job: jobId, phase, environment, shaEnv, shaFrom }) {
  const job = jobs[jobId];
  if (!job) return [`${jobId} missing`];
  const problems = [];
  const va = POLICY.phases[phase].verdictArtifact;
  if (job.environment !== environment) problems.push(`${jobId} must bind the ${environment} Environment so the re-check runs AFTER approval`);
  if (!(Number(POLICY.phases[phase].maxVerdictAgeHours) > 0)) problems.push(`policy phase ${phase} sets no maxVerdictAgeHours`);
  const steps = job.steps ?? [];
  const m = (s) => /node ([\w./-]*?)scripts\/ci\/verify-candidate-evidence\.mjs verify\b/.exec(String(s.run ?? ""));
  const i = steps.findIndex((s) => m(s) && String(s.run).includes(`--expect-phase ${phase}`));
  if (i < 0) return [...problems, `${jobId}: no step re-checks the ${phase} verdict`];
  const step = steps[i];
  const run = String(step.run);
  // Whole arguments only ("--expect-decision PHASE_PASS,HOLD" is not PHASE_PASS).
  const hasArg = (flag) => new RegExp(`(^|\\s)${flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(run);
  for (const flag of ["--expect-decision PHASE_PASS", "--same-run", "--enforce-max-age", `--expect-sha "\${${shaEnv}}"`]) if (!hasArg(flag)) problems.push(`${jobId}: the re-check lacks ${flag}`);
  if (step.env?.[shaEnv] !== shaFrom) problems.push(`${jobId}: ${shaEnv} must be ${shaFrom}`);
  if (step.if !== undefined) problems.push(`${jobId}: the re-check is conditional`);
  if (step["continue-on-error"] !== undefined || job["continue-on-error"] !== undefined) problems.push(`${jobId}: the re-check tolerates failure`);
  const before = steps.slice(0, i);
  for (const s of before) {
    const text = String(s.run ?? "");
    if (s.if !== undefined) problems.push(`${jobId}: step "${s.name ?? s.uses}" before the re-check is conditional`);
    if (MUTATING_SHELL.some((re) => re.test(text)) || OFF_CLUSTER_RE.test(text) || /\b(bash|sh)\s+scripts\//.test(text)) problems.push(`${jobId}: step "${s.name ?? s.uses}" runs before the re-check`);
  }
  // This run's own verdict artifact...
  const dl = before.find((s) => String(s.uses ?? "").startsWith("actions/download-artifact") && s.with?.name === va.name);
  if (!dl) problems.push(`${jobId}: the re-check does not read this run's ${va.name} artifact`);
  else if (!run.includes(`--verdict ${dl.with.path}/${va.file}`)) problems.push(`${jobId}: the re-check does not verify ${dl.with.path}/${va.file}`);
  // ...judged by the workflow ref's verifier (never the candidate's tree).
  const prefix = m(step)[1].replace(/\/$/, "");
  const co = before.find((s) => String(s.uses ?? "").startsWith("actions/checkout") && (s.with?.path ?? "") === prefix);
  if (!co) problems.push(`${jobId}: the verifier at "${prefix || "."}" is not a checkout made before the re-check`);
  else if (co.with?.ref !== undefined) problems.push(`${jobId}: the verifier checkout pins ref ${co.with.ref} — it must be the workflow's own ref`);
  return problems;
}

/**
 * The mutating reusable workflows carry their OWN Environment approval
 * (`environment: ${{ inputs.environment }}`), so a production caller's
 * pre-mutation verdict can be days old by the time their steps run. Each one
 * takes the verdict artifact + SHA as inputs, refuses (unconditionally, first)
 * to run outside staging / for aivo-prod without them, and re-verifies the
 * verdict after the approval and before any kubectl/helm/kubeconfig.
 */
export const REUSABLE_POST_APPROVAL_RECHECKS = [
  {
    file: ".github/workflows/reusable-deploy.yml",
    job: "deploy",
    artifactInput: "verdict_artifact",
    shaInput: "verdict_sha",
    // Every image the job rolls out must be one the verdict evaluated.
    binds: 'images+=(--expect-image "${ref}")',
    bindEnv: {
      WEB: "${{ inputs.web_learner_image }}",
      HELP: "${{ inputs.help_center_image }}",
      SHOP: "${{ inputs.shop_image }}",
      ADMIN: "${{ inputs.platform_admin_image }}",
    },
  },
  {
    file: ".github/workflows/reusable-helm-deploy.yml",
    job: "deploy",
    artifactInput: "verdict-artifact",
    shaInput: "verdict-sha",
    // The verdict must bind the exact manifest bytes the job deploys.
    binds: '--expect-manifest "${MANIFEST}"',
    bindEnv: { MANIFEST: "${{ steps.manifest.outputs.path }}" },
  },
];

/** Cluster access of any kind (install, credentials, reads, mutations) — nothing of it may precede the re-check. */
const CLUSTER_ACCESS_RE = /\bkubectl\b|\bkustomize\b|\bhelm\b|write-kubeconfig|\b(?:bash|sh)\s+scripts\//;

/** Problems with a mutating reusable workflow's post-approval re-check. */
export function reusableRecheckProblems(wf, { job: jobId, artifactInput, shaInput, binds, bindEnv }) {
  const problems = [];
  const job = wf.jobs?.[jobId];
  if (!job) return [`${jobId} missing`];
  const inputs = wf.on?.workflow_call?.inputs ?? {};
  for (const name of [artifactInput, shaInput]) {
    if (inputs[name]?.type !== "string") problems.push(`input ${name} must be a declared string input`);
  }
  if (wf.on?.workflow_call?.secrets?.CANDIDATE_EVIDENCE_HMAC_KEY?.required !== false) problems.push("the optional CANDIDATE_EVIDENCE_HMAC_KEY secret must be declared (required: false)");
  if (job.environment !== "${{ inputs.environment }}") problems.push(`${jobId} must bind the caller's Environment so its steps run AFTER approval`);
  if (job["continue-on-error"] !== undefined) problems.push(`${jobId} tolerates failure`);
  const steps = job.steps ?? [];
  const cond = `\${{ inputs.${artifactInput} != '' }}`;
  const guardIdx = steps.findIndex((s) => s.env?.VERDICT_ARTIFACT === `\${{ inputs.${artifactInput} }}` && s.env?.VERDICT_SHA === `\${{ inputs.${shaInput} }}` && s.run);
  const verifyIdx = steps.findIndex((s) => /node scripts\/ci\/verify-candidate-evidence\.mjs verify\b/.test(String(s.run ?? "")));
  if (guardIdx < 0) problems.push(`${jobId}: no step refuses a production deploy without ${artifactInput}/${shaInput}`);
  else {
    const guard = steps[guardIdx];
    if (guard.if !== undefined) problems.push(`${jobId}: the verdict-required guard is conditional`);
    if (guard.env?.ENVIRONMENT !== "${{ inputs.environment }}" || guard.env?.NS !== "${{ inputs.namespace }}") problems.push(`${jobId}: the guard must judge inputs.environment and inputs.namespace`);
    if (guard["continue-on-error"] !== undefined) problems.push(`${jobId}: the guard tolerates failure`);
  }
  if (verifyIdx < 0) return [...problems, `${jobId}: no step re-checks the pre-mutation verdict`];
  if (guardIdx > verifyIdx) problems.push(`${jobId}: the guard runs after the re-check`);
  const step = steps[verifyIdx];
  const run = String(step.run);
  const va = POLICY.phases["pre-mutation"].verdictArtifact;
  for (const flag of ["--expect-phase pre-mutation", "--expect-decision PHASE_PASS", "--same-run", "--enforce-max-age", '--expect-sha "${VERDICT_SHA}"', '--expect-environment "${ENVIRONMENT}"']) {
    // Whole arguments only ("--expect-decision PHASE_PASS,HOLD" is not PHASE_PASS).
    if (!new RegExp(`(^|\\s)${flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(run)) problems.push(`${jobId}: the re-check lacks ${flag}`);
  }
  if (!run.includes(binds)) problems.push(`${jobId}: the re-check does not bind what the job rolls out (${binds})`);
  for (const [k, v] of Object.entries(bindEnv ?? {})) if (step.env?.[k] !== v) problems.push(`${jobId}: the re-check's ${k} must be ${v}`);
  if (step.env?.VERDICT_SHA !== `\${{ inputs.${shaInput} }}`) problems.push(`${jobId}: VERDICT_SHA must be inputs.${shaInput}`);
  if (step.env?.ENVIRONMENT !== "${{ inputs.environment }}") problems.push(`${jobId}: ENVIRONMENT must be inputs.environment`);
  if (step.if !== cond) problems.push(`${jobId}: the re-check must run exactly when ${artifactInput} is set (${cond}) — the guard makes that every non-staging deploy`);
  if (step["continue-on-error"] !== undefined) problems.push(`${jobId}: the re-check tolerates failure`);
  const before = steps.slice(0, verifyIdx);
  for (const s of before) {
    if (CLUSTER_ACCESS_RE.test(String(s.run ?? "")) || MUTATING_SHELL.some((re) => re.test(String(s.run ?? "")))) problems.push(`${jobId}: step "${s.name ?? s.uses}" touches the cluster before the re-check`);
    if (s["continue-on-error"] !== undefined) problems.push(`${jobId}: step "${s.name ?? s.uses}" before the re-check tolerates failure`);
  }
  const dl = before.find((s) => String(s.uses ?? "").startsWith("actions/download-artifact") && s.with?.name === `\${{ inputs.${artifactInput} }}`);
  if (!dl) problems.push(`${jobId}: the re-check does not read the caller's ${artifactInput} artifact`);
  else {
    if (dl.if !== cond) problems.push(`${jobId}: the verdict download must run exactly when ${artifactInput} is set`);
    if (!run.includes(`--verdict ${dl.with.path}/${va.file}`)) problems.push(`${jobId}: the re-check does not verify ${dl.with?.path}/${va.file}`);
  }
  const co = before.find((s) => String(s.uses ?? "").startsWith("actions/checkout") && s.with?.path === undefined);
  if (!co) problems.push(`${jobId}: the verifier is not a workspace checkout made before the re-check`);
  else if (co.with?.ref !== undefined) problems.push(`${jobId}: the verifier checkout pins ref ${co.with.ref} — it must be the workflow's own ref`);
  return problems;
}

/**
 * Every caller of a mutating reusable workflow: a call that can reach
 * production (environment other than staging, the aivo-prod namespace or a
 * PRODUCTION_* secret) passes THIS run's pre-mutation verdict artifact, the
 * SHA that verdict evaluated, the optional HMAC key, and transitively needs
 * the verdict job; a staging call touches nothing of production.
 */
export function reusableCallerProblems(file, jobs) {
  const problems = [];
  const va = POLICY.phases["pre-mutation"].verdictArtifact;
  for (const [id, job] of Object.entries(jobs)) {
    const spec = REUSABLE_POST_APPROVAL_RECHECKS.find((r) => `./${r.file}` === job.uses);
    if (!spec) continue;
    const prodReach = job.with?.environment !== "staging" || job.with?.namespace === "aivo-prod" || /PRODUCTION_[A-Z_]+/.test(JSON.stringify(job.secrets ?? {}));
    if (!prodReach) {
      if (job.with?.[spec.artifactInput] !== undefined && job.with[spec.artifactInput] !== "") problems.push(`${file}:${id}: a staging call passes a pre-mutation verdict`);
      continue;
    }
    if (job.with?.[spec.artifactInput] !== va.name) problems.push(`${file}:${id}: must pass ${spec.artifactInput}: ${va.name}`);
    const producer = va.producerJob;
    if (!ancestors(jobs, id).has(producer)) problems.push(`${file}:${id}: does not (transitively) need ${producer}, which uploads ${va.name}`);
    const sha = job.with?.[spec.shaInput];
    const verdictSha = (jobs[producer]?.steps ?? []).find((s) => s.id === "verdict")?.env?.SHA;
    if (!sha || sha !== verdictSha) problems.push(`${file}:${id}: ${spec.shaInput} (${sha}) must be the SHA the pre-mutation verdict evaluated (${verdictSha})`);
    const m = /^\$\{\{ needs\.([\w-]+)\.outputs\.[\w-]+ \}\}$/.exec(String(sha ?? ""));
    if (m && !needsOf(job).includes(m[1])) problems.push(`${file}:${id}: ${spec.shaInput} reads needs.${m[1]} without needing it`);
    if (job.secrets?.CANDIDATE_EVIDENCE_HMAC_KEY !== "${{ secrets.CANDIDATE_EVIDENCE_HMAC_KEY }}") problems.push(`${file}:${id}: must forward CANDIDATE_EVIDENCE_HMAC_KEY`);
  }
  return problems;
}

// ── deploy-production.yml ────────────────────────────────────────────────────

describe("deploy-production.yml: every mutation sits behind promotion-ready + the pre-mutation verdict", () => {
  const wf = loadWorkflow(".github/workflows/deploy-production.yml");
  const jobs = wf.jobs;
  const PRE = "verify-candidate-evidence";
  const POST = "verify-post-rollout-evidence";
  const mutations = Object.keys(jobs).filter((id) => mutationReasons(jobs[id]).length > 0);

  test("mutation detection finds the known production mutations (it can fail)", () => {
    for (const id of ["publish-scorecard-secret", "deploy", "deploy-backend", "release-metadata"]) {
      assert.ok(mutations.includes(id), `${id} must be detected as a production mutation; detected: ${mutations.join(", ")}`);
    }
    // Read-only gates stay read-only (no self-dependency paradox).
    for (const id of ["verify-identity-schema", "verify-migrations-current", "verify-restore-drill", "smoke-backend", "preflight", PRE, POST]) {
      assert.deepEqual(mutationReasons(jobs[id]), [], `${id} must be read-only`);
    }
  });

  test("every mutation transitively needs promotion-ready AND verify-candidate-evidence", () => {
    for (const id of mutations) {
      const up = ancestors(jobs, id);
      assert.ok(up.has("promotion-ready"), `${id} (${mutationReasons(jobs[id]).join("; ")}) bypasses promotion-ready`);
      assert.ok(up.has(PRE), `${id} (${mutationReasons(jobs[id]).join("; ")}) bypasses the pre-mutation candidate-evidence verdict`);
    }
  });

  test("no job on a barrier path can run when a barrier failed or was skipped (no if: always()/!cancelled()/failure())", () => {
    // Every mutation + everything it needs (incl. promotion-ready and the
    // gates promotion-ready needs), and the deployment record + its path to
    // the post-rollout verdict: success() semantics must hold on every edge.
    assert.deepEqual(barrierPathProblems(jobs, [...mutations, "release-metadata", POST]), []);
  });

  test("self-test: the if-guard check catches every status-override mutant (it can fail)", () => {
    const mutants = [
      ["deploy-backend", "${{ always() }}"],
      ["publish-scorecard-secret", "${{ !cancelled() }}"],
      ["deploy", "${{ failure() || success() }}"],
      ["promotion-ready", "${{ always() }}"], // the barrier itself ignoring a failed gate
      [PRE, "${{ always() && needs.verify-promotion.result == 'success' }}"], // re-requires only one need
      ["release-metadata", "${{ success() || github.event_name == 'workflow_dispatch' }}"],
      [POST, "${{ !cancelled() }}"],
      // GitHub function names are case-insensitive: actionlint accepts these
      // and GitHub evaluates them as the status functions they spell.
      ["deploy-backend", "${{ Always() }}"],
      [POST, "${{ ALWAYS() }}"],
      ["deploy", "${{ !Cancelled() }}"],
      ["publish-scorecard-secret", "${{ Failure() || Success() }}"],
      [PRE, "${{ SUCCESS() || true }}"],
      ["promotion-ready", "${{ aLwAyS ( ) && needs.preflight.result == 'success' }}"],
    ];
    for (const [id, cond] of mutants) {
      const mutated = structuredClone(jobs);
      mutated[id].if = cond;
      const found = barrierPathProblems(mutated, [...mutations, "release-metadata", POST]);
      assert.ok(found.some((p) => p.startsWith(`${id}:`)), `mutant ${id} if=${cond} must be caught; got ${JSON.stringify(found)}`);
    }
    // Accepted shapes: no status function; plain success(); an explicit
    // re-requirement of EVERY need's success.
    const ok = structuredClone(jobs);
    ok["deploy-backend"].if = "${{ inputs.require_mobile || true }}";
    ok.deploy.if = "${{ Success() && inputs.require_mobile }}";
    ok["publish-scorecard-secret"].if = `\${{ !cancelled() && ${needsOf(ok["publish-scorecard-secret"]).map((n) => `needs.${n}.result == 'success'`).join(" && ")} }}`;
    assert.deepEqual(barrierPathProblems(ok, [...mutations, "release-metadata", POST]), []);
  });

  test("promotion-ready keeps every pre-existing gate and adds the candidate-evidence verdict", () => {
    const needs = needsOf(jobs["promotion-ready"]);
    for (const gate of ["preflight", "verify-branch-governance", "verify-promotion", "verify-certification", "verify-mobile-evidence", "clerk-capability-gate", "verify-identity-schema", "verify-migrations-current", "verify-manifest", "verify-restore-drill", PRE]) {
      assert.ok(needs.includes(gate), `promotion-ready must need ${gate}`);
    }
    assert.deepEqual(mutationReasons(jobs["promotion-ready"]), []);
  });

  test("the pre-mutation verdict cannot deadlock: no mutation upstream, no Environment, no production credentials", () => {
    const up = ancestors(jobs, PRE);
    for (const m of mutations) assert.ok(!up.has(m), `${PRE} must not wait on mutation ${m}`);
    assert.equal(jobs[PRE].environment, undefined, `${PRE} must not bind an Environment`);
    assert.doesNotMatch(JSON.stringify(jobs[PRE]), /PRODUCTION_[A-Z_]+|KUBE_CONFIG/, `${PRE} must not touch production credentials`);
    assert.ok(up.has("verify-promotion") && up.has("verify-manifest"), `${PRE} binds the resolved SHA and the verified manifest`);
    assert.match(runText(jobs[PRE]), /--phase pre-mutation/);
  });

  test("the post-rollout verdict follows every mutation, the smoke and the served identity; release-metadata needs it", () => {
    const up = ancestors(jobs, POST);
    for (const m of mutations.filter((x) => x !== "release-metadata")) assert.ok(up.has(m), `${POST} must run after mutation ${m}`);
    for (const id of ["smoke-backend", "verify-release-identity", PRE, "promotion-ready"]) assert.ok(up.has(id), `${POST} must need ${id}`);
    assert.match(runText(jobs[POST]), /--phase post-rollout/);
    assert.match(runText(jobs[POST]), /--pre-mutation-verdict pre-mutation\/pre-mutation-verdict\.json/);
    // Every job that records the deployment (deployments: write) needs the post-rollout verdict.
    const recorders = Object.keys(jobs).filter((id) => WRITE_PERMS(jobs[id]).includes("deployments"));
    assert.deepEqual(recorders, ["release-metadata"]);
    for (const id of recorders) assert.ok(ancestors(jobs, id).has(POST), `${id} records deployment success without the post-rollout verdict`);
    const script = jobs["release-metadata"].steps.map((s) => String(s.with?.script ?? "")).join("\n");
    assert.match(script, /\['ROLLOUT_VERIFIED', 'ROLLOUT_VERIFIED_PARTIAL'\]\.includes\(decision\)/);
  });

  // Single GO authority: the deployment record this workflow writes is a
  // VERIFIED ROLLOUT; it names the P11 certificate as the GO authority and
  // never claims a production GO itself (nor any retired GO decision name).
  test("single GO authority: release-metadata records a verified rollout and defers the GO to the P11 certificate", () => {
    const script = jobs["release-metadata"].steps.map((s) => String(s.with?.script ?? "")).join("\n");
    assert.match(script, /decidedBy: 'P11 production certificate'/);
    assert.match(script, /workflow: '\.github\/workflows\/production-certificate\.yml'/);
    assert.match(script, /decidedHere: false/);
    assert.match(script, /payload: \{ candidateEvidence: \{ decision, scope: process\.env\.SCOPE, verdictSha256: verdict \}, productionGo \}/);
    assert.match(script, /description: `\$\{decision\}: [^`]*production GO = P11 certificate`/);
    // Execute the recording script against a fake API: a verified rollout is
    // recorded with the GO deferred; HOLD or a retired GO name records nothing.
    const run = async (decision) => {
      const calls = [];
      const core = { failed: null, setFailed: (m) => (core.failed = m), summary: { addHeading: () => core.summary, addList: (l) => ((core.list = l), core.summary), write: () => undefined } };
      const github = { rest: { repos: { createDeployment: async (a) => (calls.push(["deployment", a]), { data: { id: 7 } }), createDeploymentStatus: async (a) => calls.push(["status", a]) } } };
      const env = { SHA: "a".repeat(40), DECISION: decision, VERDICT_SHA256: "b".repeat(64), SCOPE: "full", WEB: "w", HELP: "h" };
      const fn = new Function("github", "context", "core", "process", `return (async () => {\n${script}\n})();`);
      await fn(github, { repo: { owner: "o", repo: "r" } }, core, { env });
      return { calls, core };
    };
    return (async () => {
      const ok = await run("ROLLOUT_VERIFIED");
      assert.equal(ok.core.failed, null);
      const [, dep] = ok.calls.find(([k]) => k === "deployment");
      assert.equal(dep.payload.productionGo.decidedHere, false);
      assert.equal(dep.payload.candidateEvidence.decision, "ROLLOUT_VERIFIED");
      assert.ok(dep.description.length <= 140, "GitHub caps a deployment description at 140 characters");
      assert.doesNotMatch(JSON.stringify(ok.calls), /FULL_PRODUCTION_GO|PARTIAL_SCOPED_GO|FULL_GO:/);
      assert.ok(ok.core.list.some((l) => /production GO decision: NOT issued by this run/.test(l)));
      for (const d of ["HOLD", "", "FULL_PRODUCTION_GO", "PARTIAL_SCOPED_GO", "FULL_GO", "rollout_verified"]) {
        const r = await run(d);
        assert.ok(r.core.failed, `decision '${d}' must not be recorded`);
        assert.deepEqual(r.calls, []);
      }
    })();
  });

  test("verdict jobs are least-privilege, fail closed and upload their verdicts", () => {
    for (const id of [PRE, POST]) {
      const j = jobs[id];
      assert.deepEqual(j.permissions, { actions: "read", contents: "read" }, `${id} permissions`);
      assert.equal(j["continue-on-error"], undefined);
      for (const s of j.steps) assert.equal(s["continue-on-error"], undefined, `${id}: step "${s.name}" must not tolerate failure`);
      const upload = j.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"));
      assert.ok(upload, `${id} uploads its verdict`);
      assert.equal(upload.with["if-no-files-found"], "error");
      const run = runText(j);
      assert.match(run, /node scripts\/ci\/verify-candidate-evidence\.mjs "\$\{args\[@\]\}"/);
      assert.match(run, /--manifest release\/release-manifest\.json/);
      assert.match(run, /--db-cert-manifest candidate\/scripts\/ci\/db-certification-manifest\.json/);
      const candidateCheckout = j.steps.find((s) => s.with?.path === "candidate");
      assert.equal(candidateCheckout.with["sparse-checkout-cone-mode"], false, "only the candidate's manifest file is read");
      assert.match(candidateCheckout.with["sparse-checkout"], /^scripts\/ci\/db-certification-manifest\.json\s*$/);
    }
    // Both phases derive the SAME scope from the same inputs.
    const scopeLines = (id) => runText(jobs[id]).split("\n").filter((l) => /--not-applicable|--waiver/.test(l)).map((l) => l.trim());
    assert.deepEqual(scopeLines(PRE), scopeLines(POST));
    assert.ok(scopeLines(PRE).length >= 4, "mobile N/A + restore/governance/clerk waivers are all mapped");
  });

  test("no step enables model traffic (installation keeps traffic closed)", () => {
    const all = Object.values(jobs).map((j) => `${runText(j)}\n${(j.steps ?? []).map((s) => String(s.with?.script ?? "")).join("\n")}`).join("\n");
    assert.doesNotMatch(all, /\/internal\/deployments|\/internal\/kill-switch|traffic[-_ ]stage|traffic[-_ ]binding/i);
    assert.doesNotMatch(all, /curl[^\n]*(-X|--request)\s+(POST|PUT|PATCH)/);
  });

  test("the model-serving HELD path is honoured: the deploy report is produced by the backend rollout", () => {
    const helm = loadWorkflow(".github/workflows/reusable-helm-deploy.yml").jobs.deploy;
    const deployStep = helm.steps.find((s) => /deploy-from-manifest\.sh/.test(String(s.run ?? "")));
    assert.match(String(deployStep.env?.DEPLOY_REPORT), /deploy-report\/deploy-report\.json$/);
    const upload = helm.steps.find((s) => String(s.with?.name ?? "").startsWith("deploy-report-"));
    assert.equal(upload.with.name, "deploy-report-${{ inputs.environment }}");
    assert.equal(upload.if, "${{ !cancelled() }}");
  });
});

// ── deploy-staging.yml ───────────────────────────────────────────────────────

describe("deploy-staging.yml: the staging-certified marker requires green CI for the exact SHA", () => {
  const jobs = loadWorkflow(".github/workflows/deploy-staging.yml").jobs;

  test("certify (which mints the marker production trusts) needs verify-candidate-ci", () => {
    assert.ok(needsOf(jobs.certify).includes("verify-candidate-ci"));
    assert.deepEqual(barrierPathProblems(jobs, ["certify"]), [], "certify cannot run past a failed/skipped CI verdict");
    const mutated = structuredClone(jobs);
    mutated.certify.if = "${{ !cancelled() && needs.deploy.result == 'success' }}";
    assert.ok(barrierPathProblems(mutated, ["certify"]).some((p) => p.startsWith("certify:")), "self-test: a certify that ignores verify-candidate-ci is caught");
    assert.match(runText(jobs["verify-candidate-ci"]), /--phase staging-certification/);
    assert.match(runText(jobs["verify-candidate-ci"]), /--wait-pending-minutes \d+/);
    assert.deepEqual(jobs["verify-candidate-ci"].permissions, { actions: "read", contents: "read" });
  });

  test("no deadlock: the CI check waits on nothing staging deploys, and CI never waits on staging", () => {
    assert.deepEqual(needsOf(jobs["verify-candidate-ci"]), ["resolve"]);
    const ci = loadWorkflow(".github/workflows/ci.yml");
    // push (main) + PR + an operator's workflow_dispatch for a branch. Never a
    // workflow_run / workflow_call: CI must not be startable by a staging run.
    assert.deepEqual(Object.keys(ci.on).sort(), ["pull_request", "push", "workflow_dispatch"], "CI is push/PR/dispatch triggered — never by a staging run");
    assert.ok(!("workflow_run" in ci.on) && !("workflow_call" in ci.on), "CI is never triggered by another workflow");
    assert.deepEqual(ci.on.push.branches, ["main"], "working-branch pushes do not start CI (a PR or a dispatch does)");
    assert.doesNotMatch(JSON.stringify(ci.jobs), /deploy-staging|Deploy — Staging/);
    // Staging itself still deploys with red CI (diagnosable); only the marker waits.
    for (const id of ["deploy", "deploy-backend", "smoke-backend", "journey-evidence"]) {
      assert.ok(!ancestors(jobs, id).has("verify-candidate-ci"), `${id} must not wait on the CI check`);
    }
  });
});

// ── every other production path ──────────────────────────────────────────────

describe("every production-reaching workflow is classified and behind its barrier", () => {
  // Cluster credentials/namespace/Environment AND off-cluster production
  // channels (EAS OTA to the production branch, store submission, store APIs).
  const PROD_RE = new RegExp(`PRODUCTION_[A-Z_]+|environment:\\s*production\\b|aivo-prod\\b|mobile-production|${OFF_CLUSTER_RE.source}|--branch\\s+production\\b`);
  const files = readdirSync(WF_DIR).filter((f) => /\.ya?ml$/.test(f)).map((f) => `.github/workflows/${f}`);
  // Comment lines do not reach production; code (keys, expressions, scripts) does.
  const code = (f) => readFileSync(join(REPO_ROOT, f), "utf8").split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
  const reaching = files.filter((f) => PROD_RE.test(code(f)));

  test("discovery: every production-reaching workflow is in the inventory (and every entry exists)", () => {
    for (const f of reaching) assert.ok(INVENTORY.workflows[f], `${f} reaches production but is not classified in production-mutation-inventory.json`);
    for (const f of Object.keys(INVENTORY.workflows)) assert.ok(existsSync(join(REPO_ROOT, f)), `inventory names missing workflow ${f}`);
    for (const s of INVENTORY.readOnlyScripts) {
      const text = readFileSync(join(REPO_ROOT, s), "utf8").split("\n").filter((l) => !/^\s*#/.test(l) && !/echo|::error|::warning/.test(l)).join("\n");
      for (const re of MUTATING_SHELL) assert.doesNotMatch(text, re, `${s} is listed read-only but mutates`);
    }
    // The discovery must see off-cluster channels (the push-triggered OTA it once missed).
    assert.ok(reaching.includes(".github/workflows/mobile.yml"), "mobile.yml (EAS OTA to the production branch) is discovered");
    assert.ok(reaching.includes(".github/workflows/mobile-release.yml"), "mobile-release.yml (store submission) is discovered");
  });

  test("the hosted-vendor reminder can only write repository issues", () => {
    const file = ".github/workflows/hosted-vendor-window-reminder.yml";
    assert.equal(INVENTORY.workflows[file].class, "repository-notification");
    const wf = loadWorkflow(file);
    assert.deepEqual(Object.keys(wf.on).sort(), ["schedule", "workflow_dispatch"]);
    assert.deepEqual(wf.permissions, { contents: "read" });
    assert.deepEqual(Object.keys(wf.jobs), ["remind"]);
    const job = wf.jobs.remind;
    assert.equal(job.environment, undefined);
    assert.deepEqual(job.permissions, { contents: "read", issues: "write" });
    assert.doesNotMatch(JSON.stringify(wf), /\bsecrets\s*[.\[]/);
    assert.doesNotMatch(runText(job), /\b(?:kubectl|helm|terraform)\b/);
    assert.deepEqual(mutationReasons(job), ["issues: write"]);
    const issueStep = job.steps.find((step) => /\bgh issue create\b/.test(step.run ?? ""));
    assert.equal(issueStep?.if, "steps.window.outputs.closing == 'true'");
    assert.deepEqual(issueStep.env, { GH_TOKEN: "${{ github.token }}", GH_REPO: "${{ github.repository }}" });
  });

  test("rollback.yml is the documented EMERGENCY path — and cannot promote a build production has not released", () => {
    assert.equal(INVENTORY.workflows[".github/workflows/rollback.yml"].class, "emergency-rollback");
    const wf = loadWorkflow(".github/workflows/rollback.yml");
    const jobs = wf.jobs;
    assert.deepEqual(Object.keys(wf.on), ["workflow_dispatch"]);
    assert.equal(wf.concurrency.group, "deploy-${{ inputs.environment }}");
    assert.equal(loadWorkflow(".github/workflows/deploy-production.yml").concurrency.group, "deploy-production", "rollback(production) shares the production deploy lock");
    // Only the rollback job mutates, binds the target Environment, and sits
    // behind the resolved target + the rollback-target gate (success() only).
    const mutating = Object.keys(jobs).filter((id) => mutationReasons(jobs[id]).length > 0);
    assert.deepEqual(mutating, ["rollback"]);
    assert.equal(jobs.rollback.environment, "${{ inputs.environment }}");
    for (const id of ["resolve-target", "verify-rollback-target"]) {
      assert.ok(ancestors(jobs, "rollback").has(id), `rollback needs ${id}`);
      assert.equal(jobs[id].environment, undefined, `${id} is read-only and binds no Environment`);
      assert.doesNotMatch(JSON.stringify(jobs[id]), /PRODUCTION_[A-Z_]+|KUBE_CONFIG/, `${id} touches no production credentials`);
    }
    assert.deepEqual(barrierPathProblems(jobs, ["rollback"]), []);
    assert.deepEqual(jobs["verify-rollback-target"].permissions, { actions: "read", contents: "read" });
    // The target is a successful Build & Publish Artifacts run on main, pinned by path AND id.
    const resolve = runText(jobs["resolve-target"]);
    assert.equal(wf.env.BUILD_WORKFLOW_PATH, ".github/workflows/build-artifacts.yml");
    assert.equal(wf.env.BUILD_WORKFLOW_ID, String(POLICY.evidence.find((e) => e.id === "build").workflowId));
    for (const check of [".path == $p", ".workflow_id == $id", '.conclusion == "success"', '.head_branch == "main"', ".repo == $r", ".head_repo == $r", '"${manifest_run}" != "${run_id}"', '"${commit}" != "${TO_COMMIT}"']) {
      assert.ok(resolve.includes(check), `resolve-target checks ${check}`);
    }
    // A production re-pin needs the rollback-target verdict (verified production release of these manifest bytes).
    const verify = jobs["verify-rollback-target"].steps.find((s) => /--phase rollback-target/.test(String(s.run ?? "")));
    assert.ok(verify, "verify-rollback-target evaluates the rollback-target phase");
    assert.match(String(verify.run), /--sha "\$\{COMMIT\}"/);
    assert.match(String(verify.run), /--manifest target\/release-manifest\.json/);
    assert.equal(verify.if, "${{ inputs.environment == 'production' && needs.resolve-target.outputs.have_manifest == '1' }}");
    for (const s of jobs["verify-rollback-target"].steps) assert.equal(s["continue-on-error"], undefined);
    assert.deepEqual(requiredEvidence(POLICY, "rollback-target").map((e) => e.id), ["production-release"]);
    // ...and the rollback job re-verifies it (same run) before re-pinning — see
    // scripts/rollback/__tests__/rollback-from-manifest.test.mjs for the seam.
    const text = Object.values(jobs).map(runText).join("\n");
    assert.doesNotMatch(text, /\/internal\/deployments|traffic[-_ ]stage/i, "rollback never enables model traffic");
    const doc = readFileSync(join(REPO_ROOT, "docs", "devops", "rollback-runbook.md"), "utf8");
    assert.match(doc, /emergency/i);
    assert.match(doc, /rollback-target/);
    assert.doesNotMatch(INVENTORY.workflows[".github/workflows/rollback.yml"].barrier, /never promotes a new candidate/, "the claim is enforced, not asserted");
  });

  test("production migrations are a gated mutation: changing actions need the exact-commit production-migration verdict", () => {
    const entry = INVENTORY.workflows[".github/workflows/migrations.yml"];
    assert.equal(entry.class, "gated-migration");
    const wf = loadWorkflow(".github/workflows/migrations.yml");
    const jobs = wf.jobs;
    const prodMigrations = Object.keys(jobs).filter((id) => jobs[id].uses === "./.github/workflows/reusable-db-migrate.yml" && jobs[id].with?.environment === "production");
    assert.deepEqual(prodMigrations.sort(), ["inspect-production", "migrate-production"]);
    // Read-only inspection: structurally read-only action, no verdict needed.
    assert.equal(jobs["inspect-production"].with.action, READ_ONLY_MIGRATION_ACTION);
    assert.deepEqual(mutationReasons(jobs["inspect-production"]), []);
    // Everything else that reaches the production database mutates and is gated.
    for (const id of prodMigrations.filter((x) => mutationReasons(jobs[x]).length > 0)) {
      assert.ok(ancestors(jobs, id).has("verify-migration-evidence"), `${id} bypasses the production-migration verdict`);
      assert.match(String(jobs[id].if), /workflow_dispatch/, `${id} is dispatch-only`);
    }
    assert.deepEqual(barrierPathProblems(jobs, prodMigrations), []);
    const verifyJob = jobs["verify-migration-evidence"];
    assert.equal(
      jobs["migrate-production"].if,
      String(verifyJob.if).replace(/\s*\}\}$/, " && needs.verify-migration-evidence.outputs.decision == 'PHASE_PASS' }}"),
      "the verdict runs for exactly the changing actions, and migrate-production also requires its PHASE_PASS decision",
    );
    assert.match(String(verifyJob.if), /contains\(fromJSON\('\["migrate","backfill-journal","backfill-journal-heal"\]'\), inputs\.action\)/);
    assert.deepEqual(verifyJob.permissions, { actions: "read", contents: "read" });
    assert.equal(verifyJob.environment, undefined);
    const step = verifyJob.steps.find((s) => /--phase production-migration/.test(String(s.run ?? "")));
    assert.ok(step);
    assert.equal(step.env.MIGRATED_SHA, "${{ github.sha }}", "the verdict binds the commit whose migrations are applied");
    assert.match(String(step.run), /--sha "\$\{MIGRATED_SHA\}"/);
    // The reusable workflow checks out inputs.candidate_sha (bound to github.sha
    // by migrate-production, matching verify-migration-evidence) and fails
    // closed if a production mutation ever passes a candidate_sha != github.sha.
    assert.equal(jobs["migrate-production"].with.candidate_sha, "${{ github.sha }}", "migrate-production binds candidate_sha to github.sha");
    const reusable = loadWorkflow(".github/workflows/reusable-db-migrate.yml").jobs.migrate;
    for (const s of reusable.steps.filter((x) => String(x.uses ?? "").startsWith("actions/checkout"))) {
      assert.equal(s.with?.ref, "${{ inputs.candidate_sha }}", "reusable-db-migrate checks out inputs.candidate_sha");
    }
    const shaVerify = reusable.steps.find((s) => /Verify checked-out candidate SHA/.test(String(s.name ?? "")));
    assert.ok(shaVerify, "reusable-db-migrate must verify checked-out candidate SHA");
    assert.match(String(shaVerify.run), /"\$\{CANDIDATE_SHA\}" != "\$\{GITHUB_SHA\}"/, "reusable-db-migrate refuses production mutation when candidate_sha != github.sha");
    // Self-test: an ungated production migration is caught.
    const mutated = structuredClone(jobs);
    mutated["migrate-production"].needs = "plan";
    assert.ok(!ancestors(mutated, "migrate-production").has("verify-migration-evidence"));
    mutated["inspect-production"].with.action = "${{ inputs.action }}";
    assert.ok(mutationReasons(mutated["inspect-production"]).length > 0, "an inspect job with a free-form action is a mutation");
  });

  test("the production OTA is a gated mutation: never on push, exact-commit mobile-ota verdict + mobile-production approval", () => {
    const entry = INVENTORY.workflows[".github/workflows/mobile.yml"];
    assert.equal(entry.class, "gated-ota");
    const wf = loadWorkflow(".github/workflows/mobile.yml");
    const jobs = wf.jobs;
    const ota = Object.keys(jobs).filter((id) => OFF_CLUSTER_RE.test(runText(jobs[id])));
    assert.deepEqual(ota, ["publish-update"], "only publish-update publishes over the air");
    const pub = jobs["publish-update"];
    assert.equal(pub.environment, "mobile-production");
    assert.ok(ancestors(jobs, "publish-update").has("verify-ota-evidence"));
    assert.deepEqual(barrierPathProblems(jobs, ["publish-update"]), []);
    // Never triggered by a push: the job (and its verdict) run only on an operator dispatch.
    assert.equal(jobs["verify-ota-evidence"].if, "${{ github.event_name == 'workflow_dispatch' && inputs.publish_ota }}", "verify-ota-evidence runs only on an explicit OTA dispatch");
    assert.equal(
      pub.if,
      "${{ github.event_name == 'workflow_dispatch' && inputs.publish_ota && needs.verify-ota-evidence.outputs.decision == 'PHASE_PASS' }}",
      "publish-update runs only on an explicit OTA dispatch whose verdict decision is PHASE_PASS",
    );
    // The published commit IS the verified commit: the workspace checkout (no
    // `path`; the p01-trusted verifier checkout before it is replaced by it).
    const checkout = pub.steps.find((s) => String(s.uses ?? "").startsWith("actions/checkout") && s.with?.path === undefined);
    assert.equal(checkout.with.ref, "${{ inputs.ota_sha }}");
    const eas = pub.steps.findIndex((s) => OFF_CLUSTER_RE.test(String(s.run ?? "")));
    assert.ok(pub.steps.indexOf(checkout) < eas, "the OTA commit is checked out before the publish");
    for (const s of pub.steps.slice(pub.steps.indexOf(checkout) + 1)) {
      assert.ok(!(String(s.uses ?? "").startsWith("actions/checkout")), "nothing replaces the OTA checkout before the publish");
    }
    assert.ok(pub.steps.some((s) => /git rev-parse HEAD/.test(String(s.run ?? "")) && s.env?.OTA_SHA === "${{ inputs.ota_sha }}"), "the checkout is bound to the verified commit");
    const verify = jobs["verify-ota-evidence"];
    assert.deepEqual(verify.permissions, { actions: "read", contents: "read" });
    const evalStep = verify.steps.find((s) => /--phase mobile-ota/.test(String(s.run ?? "")));
    assert.ok(evalStep);
    assert.equal(evalStep.env.OTA_SHA, "${{ inputs.ota_sha }}");
    assert.match(String(evalStep.run), /--sha "\$\{OTA_SHA\}"/);
    for (const id of ["mobile-device-certification", "production-release", "ci", "db-certification", "security"]) {
      assert.ok(requiredEvidence(POLICY, "mobile-ota").some((e) => e.id === id), `mobile-ota requires ${id}`);
    }
    // A later push must never cancel a production OTA mid-publish.
    assert.match(String(wf.concurrency.group), /inputs\.publish_ota && 'mobile-ota-production'/);
    assert.equal(wf.concurrency["cancel-in-progress"], "${{ !inputs.publish_ota }}");
    // Self-test: the push-triggered shape this replaced is caught.
    const mutated = structuredClone(jobs);
    mutated["publish-update"].if = "github.event_name == 'push' && github.ref == 'refs/heads/main'";
    mutated["publish-update"].needs = "validate";
    assert.ok(!ancestors(mutated, "publish-update").has("verify-ota-evidence"));
  });

  test("operator-maintenance and store-release paths are dispatch-gated and Environment-bound", () => {
    for (const [file, entry] of Object.entries(INVENTORY.workflows)) {
      if (!["operator-maintenance", "store-release"].includes(entry.class)) continue;
      const wf = loadWorkflow(file);
      for (const [id, job] of Object.entries(wf.jobs)) {
        const touchesProd = PROD_RE.test(JSON.stringify(job)) || job.environment !== undefined || job.uses;
        if (!touchesProd) continue;
        if (job.uses) continue;
        if (/PRODUCTION_[A-Z_]+|mobile-production/.test(JSON.stringify(job))) {
          assert.ok(job.environment !== undefined, `${file}:${id} uses production credentials without a GitHub Environment`);
        }
      }
      const on = Object.keys(wf.on);
      assert.ok(on.includes("workflow_dispatch") || on.includes("workflow_call"), `${file} must be operator-dispatched`);
    }
    const release = loadWorkflow(".github/workflows/mobile-release.yml").jobs.release;
    assert.ok(needsOf(release).includes("certification-gate"));
    assert.match(release.environment, /mobile-production/);
  });

  test("read-only audits/diagnostics never mutate; the one diagnostic side effect is input-gated", () => {
    for (const [file, entry] of Object.entries(INVENTORY.workflows)) {
      if (!["read-only-audit", "read-only-diagnostic", "operator-diagnostic"].includes(entry.class)) continue;
      const wf = loadWorkflow(file);
      assert.deepEqual(Object.keys(wf.on), ["workflow_dispatch"], `${file} must be dispatch-only`);
      for (const job of Object.values(wf.jobs)) for (const re of MUTATING_SHELL) assert.doesNotMatch(runText(job), re, `${file} mutates`);
    }
    const email = loadWorkflow(".github/workflows/email-rail-diagnose.yml").jobs.diagnose;
    const live = email.steps.filter((s) => /LIVE_SEND_EMAIL/.test(String(s.run ?? "")));
    assert.equal(live.length, 1);
    assert.equal(live[0].if, "${{ inputs.test_email != '' }}");
    // Review #16/#23c (verifier r3): it runs kubectl exec in production pods with the
    // production kubeconfig, so it binds the selected Environment (production reviewer).
    assert.equal(email.environment, "${{ inputs.environment }}");
  });

  test("certification issuance and route execution retain protected operator boundaries", () => {
    for (const [file, jobId, environment] of [
      [".github/workflows/enrollment-certification-permit.yml", "issue", "enrollment-certification-production"],
      [".github/workflows/enrollment-route-certification.yml", "execute", "enrollment-routes-${{ inputs.environment }}"],
    ]) {
      assert.equal(INVENTORY.workflows[file].class, "operator-maintenance");
      const wf = loadWorkflow(file), job = wf.jobs[jobId];
      assert.deepEqual(Object.keys(wf.on), ["workflow_dispatch"]);
      assert.equal(job.environment, environment);
      assert.equal(job.if, "github.ref == 'refs/heads/main'");
      assert.deepEqual(wf.permissions, { contents: "read", actions: "read", deployments: "read" });
      assert.equal(wf.concurrency["cancel-in-progress"], false);
      assert.ok(wf.concurrency.group.includes("certification"));
      assert.ok(!JSON.stringify(job).includes("continue-on-error"));
      assert.match(runText(job), /git merge-base --is-ancestor/);
      assert.match(runText(job), /git checkout --detach "\$CANDIDATE_SHA"/);
    }
    const issuer = loadWorkflow(".github/workflows/enrollment-certification-permit.yml");
    assert.match(runText(issuer.jobs.issue), /test "\$GITHUB_RUN_ATTEMPT" = 1/);
    assert.deepEqual(Object.keys(issuer.on.workflow_dispatch.inputs), ["candidate_sha"]);
    assert.deepEqual(Object.keys(issuer.jobs), ["issue"]);
    const permitArtifact = issuer.jobs.issue.steps.find((step) => step.name === "Upload both certification-only permits");
    assert.ok(permitArtifact);
    assert.equal(permitArtifact.with.name, "enrollment-certification-permit");
    assert.equal(permitArtifact.with.path, "certification-artifact/*.json");
  });

  test("P11 signing authority is Environment-approved, read-only and never a deployment", () => {
    const file = ".github/workflows/production-certificate.yml", wf = loadWorkflow(file);
    assert.equal(INVENTORY.workflows[file].class, "certificate-authority");
    assert.deepEqual(Object.keys(wf.on).sort(), ["workflow_dispatch", "workflow_run"]);
    assert.deepEqual(wf.on.workflow_run, { workflows: ["Deploy — Production"], types: ["completed"] });
    const job = wf.jobs.certificate;
    assert.equal(job.environment, "production-certificate");
    assert.deepEqual(job.permissions, { contents: "read", actions: "read" });
    assert.match(job.if, /github\.event\.workflow_run\.event == 'workflow_dispatch'/);
    assert.match(job.if, /github\.event\.workflow_run\.repository\.full_name == github\.repository/);
    for (const re of MUTATING_SHELL) assert.doesNotMatch(runText(job), re);
    assert.deepEqual(mutationReasons(job), []);
    assert.ok(!JSON.stringify(job).includes("continue-on-error"));
  });

  test("migration-cycle billing consumer uses real mandatory Postgres and health-checked Redis", () => {
    const job = loadWorkflow(".github/workflows/migrations.yml").jobs["migration-cycle"];
    assert.equal(job.services.redis.image, "redis:7-alpine");
    assert.deepEqual(job.services.redis.ports, ["6379:6379"]);
    assert.match(job.services.redis.options, /--health-cmd "redis-cli ping"/);
    const step = job.steps.find((s) => /pnpm --filter @aivo\/billing-svc test/.test(s.run ?? ""));
    assert.equal(step.env.DATABASE_URL, "${{ env.CYCLE_DB_URL }}");
    assert.equal(step.env.AIVO_REQUIRE_REAL_DB, "1");
    assert.equal(step.env.AIVO_CERTIFICATION_TEST_REDIS_URL, "redis://127.0.0.1:6379");
    assert.equal(step["continue-on-error"], undefined);
  });

  // ── g2: the serving-gate verification reusable and the P11 ops drills ──────
  const TRAFFIC_SCOPE_RE = /model-serving:(promote|kill-switch|binding\.register|program\.govern|campaign\.run|internal-eval)\b/;
  // g2 round 2: these jobs can hold id-token: write, a kubeconfig or a paging
  // token, so none of them resolves a package. The round-1 serving gate ran
  // `pip install -r services/model-serving-svc/requirements.txt` (open ranges,
  // no hashes) next to the production kubeconfig. Binaries are
  // checksum-verified (kubectl, k6); the gate CLI runs on the standard library.
  const PACKAGE_RESOLUTION_RE = [
    /(^|[\s;&|(`'"])(pip3?|pipx|uv|poetry|pdm|conda|mamba|micromamba|easy_install|npm|npx|pnpm|yarn|bun|bunx|gem)\s/m,
    /\b(go|cargo)\s+(install|get|run)\b/,
    /\bpython3?(\s+-\S+)*\s+-m\s+(pip|ensurepip|venv|uv)\b/,
  ];
  function packageResolutionProblems(file, id, job) {
    const problems = [];
    for (const re of PACKAGE_RESOLUTION_RE) if (re.test(runText(job))) problems.push(`${file}:${id} resolves a package (${re.source})`);
    for (const s of job.steps ?? []) {
      if (/^actions\/setup-[\w-]+@/.test(String(s.uses ?? "")) && Object.keys(s.with ?? {}).some((k) => /cache|install/.test(k))) problems.push(`${file}:${id} restores a cache or installs a package through ${s.uses}`);
    }
    return problems;
  }
  function verificationReusableProblems(file, wf) {
    const problems = [];
    if (Object.keys(wf.on ?? {}).join(",") !== "workflow_call") problems.push(`${file} must be workflow_call only`);
    for (const [id, job] of Object.entries(wf.jobs ?? {})) {
      problems.push(...packageResolutionProblems(file, id, job));
      if (job.environment !== "${{ inputs.environment }}") problems.push(`${file}:${id} must bind the caller's target Environment`);
      for (const re of MUTATING_SHELL) if (re.test(runText(job))) problems.push(`${file}:${id} mutates (${re.source})`);
      if (TRAFFIC_SCOPE_RE.test(runText(job)) || /model-serving:rollback\b/.test(runText(job))) problems.push(`${file}:${id} requests a traffic-opening or rollback scope`);
      if (WRITE_PERMS(job).some((p) => p !== "id-token")) problems.push(`${file}:${id} holds a write permission`);
      if (JSON.stringify(job).includes("continue-on-error")) problems.push(`${file}:${id} tolerates failure`);
    }
    return problems;
  }
  /** A drill's jobs: dispatch-only, from the candidate, Environment-gated where they act, and a published record. */
  function opsDrillProblems(file, wf) {
    const problems = [];
    const kind = file.replace(/^\.github\/workflows\/ops-drill-/, "").replace(/\.ya?ml$/, "");
    const jobs = wf.jobs ?? {};
    if (Object.keys(wf.on ?? {}).join(",") !== "workflow_dispatch") problems.push(`${file} must be workflow_dispatch only`);
    const text = readFileSync(join(REPO_ROOT, file), "utf8");
    if (!/^run-name: "Ops drill [a-z-]+ \$\{\{ inputs\.environment \}\} — \$\{\{ inputs\.candidate_sha \}\}/m.test(text)) problems.push(`${file}: the run title must pin the drill's environment and candidate (the certificate reads its inputs from it)`);
    if (!wf.concurrency?.group) problems.push(`${file}: drills of one Environment must not overlap (concurrency)`);
    if (!new RegExp(`ops-drill\\.mjs preflight --kind ${kind}\\b`).test(runText(jobs.preflight ?? {}))) problems.push(`${file}: preflight must prove the run is the ${kind} drill for the candidate`);
    if (jobs.preflight?.environment !== undefined) problems.push(`${file}: preflight needs no Environment (no credential)`);
    for (const [id, job] of Object.entries(jobs)) {
      if (JSON.stringify(job).includes("continue-on-error")) problems.push(`${file}:${id} tolerates failure`);
      problems.push(...packageResolutionProblems(file, id, job));
      if (id === "preflight" || id === "record") continue;
      if (!ancestors(jobs, id).has("preflight")) problems.push(`${file}:${id} must need preflight`);
      if (job.uses) {
        if (!VERIFICATION_REUSABLE.has(job.uses)) problems.push(`${file}:${id} calls ${job.uses}, not a verification reusable`);
        continue;
      }
      const acts = /secrets\./.test(JSON.stringify(job)) || /\bkubectl\b|\bk6\b/.test(runText(job)) || WRITE_PERMS(job).length > 0;
      if (acts && job.environment !== "${{ inputs.environment }}") problems.push(`${file}:${id} acts on a real system without binding the selected Environment`);
      if (WRITE_PERMS(job).some((p) => p !== "id-token")) problems.push(`${file}:${id} holds a write permission`);
      if (TRAFFIC_SCOPE_RE.test(runText(job))) problems.push(`${file}:${id} requests a traffic-opening scope`);
      for (const re of MUTATING_SHELL) if (re.test(runText(job))) problems.push(`${file}:${id} mutates the cluster (${re.source})`);
    }
    const record = jobs.record;
    if (!record) problems.push(`${file}: no record job`);
    else {
      if (!needsOf(record).includes("preflight") || needsOf(record).length < 2) problems.push(`${file}: the record job must need preflight and the drill jobs`);
      if (!/needs\.preflight\.result == 'success'/.test(String(record.if ?? ""))) problems.push(`${file}: the record job must run only for a drill that passed preflight`);
      if (record.environment !== undefined || WRITE_PERMS(record).length > 0 || /secrets\./.test(JSON.stringify(record))) problems.push(`${file}: the record job holds no credential`);
      if (!new RegExp(`ops-drill\\.mjs record --kind ${kind}\\b`).test(runText(record))) problems.push(`${file}: the record is built by ops-drill.mjs record --kind ${kind}`);
      const upload = (record.steps ?? []).find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact@"));
      if (upload?.with?.name !== `ops-drill-${kind}` || !String(upload?.with?.path ?? "").endsWith("/ops-drill-record.json")) problems.push(`${file}: the record artifact must be ops-drill-${kind}/ops-drill-record.json`);
    }
    for (const job of Object.values(jobs)) for (const s of job.steps ?? []) if (s.uses && !/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(s.uses)) problems.push(`${file}: ${s.uses} is not SHA-pinned`);
    return problems;
  }

  test("g2: the serving-gate reusable is verification only — caller's Environment, read + invoke, never a mutation", () => {
    const classified = Object.entries(INVENTORY.workflows).filter(([, e]) => e.class === "reusable-verification").map(([f]) => f);
    assert.deepEqual(classified, [...VERIFICATION_REUSABLE].map((u) => u.slice(2)), "every verification reusable is classified, and only those");
    for (const file of classified) assert.deepEqual(verificationReusableProblems(file, loadWorkflow(file)), []);
    const audit = loadWorkflow(".github/workflows/model-production-readiness.yml").jobs;
    assert.ok(needsOf(audit["serving-gate"]).includes("audit"), "the gate runs after this run's audit");
    assert.deepEqual(ifGuardProblems(audit["serving-gate"], "serving-gate"), [], "and only after it succeeded");
    assert.deepEqual(mutationReasons(audit["serving-gate"]), []);
    // Self-tests: the rules fail without their guards.
    const gate = ".github/workflows/reusable-model-serving-gate.yml";
    const mutants = [
      (w) => { w.on.workflow_dispatch = {}; },
      (w) => { delete w.jobs.gate.environment; },
      (w) => { w.jobs.gate.steps.push({ run: "node x.mjs --audience model-serving:promote=p.jwt" }); },
      (w) => { w.jobs.gate.steps.push({ run: "kubectl -n aivo-prod scale deploy/model-serving-svc --replicas=0" }); },
      (w) => { w.jobs.gate.permissions.contents = "write"; },
      // g2 round 2: the round-1 unpinned install, and a cached one.
      (w) => { w.jobs.gate.steps.splice(4, 0, { run: "python -m pip install --disable-pip-version-check --no-input -r services/model-serving-svc/requirements.txt" }); },
      (w) => { w.jobs.gate.steps.find((s) => String(s.uses ?? "").startsWith("actions/setup-python@")).with.cache = "pip"; },
    ];
    for (const m of mutants) {
      const w = structuredClone(loadWorkflow(gate));
      m(w);
      assert.ok(verificationReusableProblems(gate, w).length > 0, m.toString());
    }
    const unknown = { uses: "./.github/workflows/some-new-reusable.yml" };
    assert.deepEqual(mutationReasons(unknown), ["calls unclassified reusable ./.github/workflows/some-new-reusable.yml"], "an unclassified reusable is still a mutation");
    const skipsAudit = structuredClone(audit["serving-gate"]);
    skipsAudit.if = "${{ always() && inputs.run_serving_gate }}";
    assert.ok(ifGuardProblems(skipsAudit, "serving-gate").length > 0, "self-test: a gate that runs after a failed audit is caught");
  });

  test("g2: every ops drill is dispatch-only, bound to the candidate, Environment-gated where it acts, and publishes its record", () => {
    const drills = Object.entries(INVENTORY.workflows).filter(([, e]) => e.class === "ops-drill").map(([f]) => f).sort();
    assert.deepEqual(drills, [".github/workflows/ops-drill-alert-routing.yml", ".github/workflows/ops-drill-capacity-cost.yml", ".github/workflows/ops-drill-incident-exercise.yml", ".github/workflows/ops-drill-model-rollback.yml"]);
    for (const file of drills) assert.deepEqual(opsDrillProblems(file, loadWorkflow(file)), [], file);
    // The one drill that mutates production (a binding rollback) is behind preflight AND the Environment.
    const rb = loadWorkflow(".github/workflows/ops-drill-model-rollback.yml").jobs;
    assert.equal(rb.rollback.environment, "${{ inputs.environment }}");
    assert.ok(needsOf(rb["serving-gate-after-rollback"]).includes("rollback"), "the serving gate proves the rolled-back pool serves");
    assert.match(runText(rb.rollback), /--audience model-serving:rollback=rollback\.jwt/);
    assert.match(runText(rb.rollback), /--workflow-path \.github\/workflows\/ops-drill-model-rollback\.yml/);
    // The game day's gates are Environment approvals that read WHO approved them
    // (this run's review history, read-only) — the record fails without a person.
    const gd = loadWorkflow(".github/workflows/ops-drill-incident-exercise.yml").jobs;
    for (const gate of ["start", "mitigated"]) {
      const requiredEnvironment = gate === "start" ? "${{ inputs.environment }}" : "${{ format('{0}-incident-mitigation', inputs.environment) }}";
      assert.equal(gd[gate].environment, requiredEnvironment, `${gate} is a distinct Environment gate`);
      assert.deepEqual(gd[gate].permissions, { actions: "read" }, `${gate} holds only a read-only actions token`);
      assert.match(runText(gd[gate]), /gh api "repos\/\$\{GITHUB_REPOSITORY\}\/actions\/runs\/\$\{GITHUB_RUN_ID\}\/approvals"/, `${gate} reads this run's review history`);
      assert.match(String(gd[gate].outputs?.approvals ?? ""), /^\$\{\{ steps\.[\w-]+\.outputs\.approvals \}\}$/, `${gate} passes the history to the record`);
    }
    // Self-tests.
    const file = ".github/workflows/ops-drill-model-rollback.yml";
    const mutants = [
      [(w) => { w.on.push = {}; }, /workflow_dispatch only/],
      [(w) => { delete w.jobs.rollback.environment; }, /without binding the selected Environment/],
      [(w) => { w.jobs.rollback.needs = []; }, /must need preflight/],
      [(w) => { w.jobs.preflight.steps = w.jobs.preflight.steps.filter((s) => !/preflight --kind/.test(String(s.run ?? ""))); }, /preflight must prove/],
      [(w) => { w.jobs.rollback.steps.push({ run: "node x.mjs --audience model-serving:promote=p.jwt" }); }, /traffic-opening scope/],
      [(w) => { w.jobs.rollback["continue-on-error"] = true; }, /tolerates failure/],
      [(w) => { w.jobs.record.if = "${{ always() }}"; }, /passed preflight/],
      [(w) => { w.jobs.record.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact@")).with.name = "record"; }, /ops-drill-model-rollback\/ops-drill-record\.json/],
      [(w) => { w.jobs.record.environment = "production"; }, /holds no credential/],
      [(w) => { w.jobs["serving-gate-after-rollback"].uses = "./.github/workflows/reusable-deploy.yml"; }, /not a verification reusable/],
      [(w) => { w.jobs.rollback.steps.splice(2, 0, { run: "npm install --no-save some-cli" }); }, /rollback resolves a package/],
      [(w) => { w.jobs.record.steps.push({ run: "pip3 install requests" }); }, /record resolves a package/],
      [(w) => { w.jobs.rollback.steps.find((s) => String(s.uses ?? "").startsWith("actions/setup-node@")).with.cache = "pnpm"; }, /restores a cache/],
    ];
    for (const [m, expected] of mutants) {
      const w = structuredClone(loadWorkflow(file));
      m(w);
      assert.match(opsDrillProblems(file, w).join("\n"), expected, m.toString());
    }
  });

  // A drill that changes what an environment SERVES (a model binding
  // rollback) is, in production, a mutation the P01 post-rollout verdict must
  // see. Until postRolloutQuiescence watches its workflow, it may not target
  // production in ANY layer: the code (credentials / Environment / namespace),
  // the dispatch choice, ops-drill.mjs preflight, or the certificate
  // producer's run title.
  const TRAFFIC_MUTATING_DRILLS = { ".github/workflows/ops-drill-model-rollback.yml": { kind: "model-rollback", condition: "ops.model-rollback" } };
  const CERT_REQ = JSON.parse(readFileSync(join(REPO_ROOT, "docs", "release", "production-certificate-requirements.json"), "utf8"));
  function unwatchedProductionDrillProblems(file, { wf, text, environments, producer, policy = POLICY }) {
    if ((policy.postRolloutQuiescence?.workflows ?? []).some((w) => w.workflowPath === file)) return [];
    const problems = [];
    if (PROD_RE.test(text)) problems.push(`${file} reaches production (credential, Environment or namespace) but postRolloutQuiescence does not watch it`);
    const options = wf.on?.workflow_dispatch?.inputs?.environment?.options ?? [];
    if (options.length === 0 || options.some((o) => o !== "staging")) problems.push(`${file} offers ${options.join("/") || "any"} environment — staging only while unwatched`);
    if (environments.length === 0 || environments.some((e) => e !== "staging")) problems.push(`ops-drill.mjs preflight allows ${environments.join("/") || "no"} environment(s) — staging only while unwatched`);
    for (const env of ["production", "prod"]) {
      if (new RegExp(producer?.displayTitle ?? "").test(`Ops drill ${TRAFFIC_MUTATING_DRILLS[file].kind} ${env} — ${"a".repeat(40)}: aivo-tutor`)) problems.push(`the certificate producer accepts a ${env} run title`);
    }
    return problems;
  }

  test("g2: the model-rollback drill cannot reach production until the P01 post-rollout quiescence watches it", () => {
    for (const [file, { kind, condition }] of Object.entries(TRAFFIC_MUTATING_DRILLS)) {
      const facts = () => ({ wf: structuredClone(loadWorkflow(file)), text: code(file), environments: [...DRILLS[kind].environments], producer: structuredClone(CERT_REQ.conditions.find((c) => c.id === condition).producer) });
      assert.deepEqual(unwatchedProductionDrillProblems(file, facts()), [], file);
      assert.ok(!reaching.includes(file), `${file} is not discovered as production-reaching`);
      // Self-tests: each layer that would open production is caught on its own.
      const mutants = [
        [(f) => f.wf.on.workflow_dispatch.inputs.environment.options.push("production"), /offers staging\/production/],
        [(f) => (f.text += "\n          PRODUCTION_KUBE_CONFIG: ${{ secrets.PRODUCTION_KUBE_CONFIG }}"), /reaches production/],
        [(f) => (f.text += "\n    environment: production"), /reaches production/],
        [(f) => f.environments.push("production"), /preflight allows staging\/production/],
        [(f) => (f.producer.displayTitle = "^Ops drill model-rollback (staging|production) — [0-9a-f]{40}: aivo-[a-z]+$"), /accepts a production run title/],
      ];
      for (const [m, expected] of mutants) {
        const f = facts();
        m(f);
        assert.match(unwatchedProductionDrillProblems(file, f).join("\n"), expected, m.toString());
      }
      // The lift condition: once the watch names the workflow, production may be offered.
      const f = facts();
      f.wf.on.workflow_dispatch.inputs.environment.options.push("production");
      const watched = structuredClone(POLICY);
      watched.postRolloutQuiescence.workflows.push({ workflowPath: file, workflowId: 1, mutationJobs: ["rollback"], nonProductionTitle: "^Ops drill model-rollback staging " });
      assert.deepEqual(unwatchedProductionDrillProblems(file, { ...f, policy: watched }), []);
    }
  });

  // The g2 producers' guards (a person acknowledges the page, human
  // Environment approvals of a game day, the serving identity's audience
  // allowlist) live in their own suites: a guard nobody runs protects nothing.
  const P01_CI_STEP = "Candidate-evidence verifier + production mutation graph (P01)";
  const G2_SUITES = ["scripts/ci/__tests__/ops-drill.test.mjs", "scripts/ci/__tests__/model-serving-gate-workflow.test.mjs"];
  function suitesRunBy(ci) {
    const step = Object.values(ci.jobs ?? {}).flatMap((j) => j.steps ?? []).find((s) => s.name === P01_CI_STEP);
    const lines = String(step?.run ?? "").split("\n").map((l) => l.trim());
    // A plain argument line of the step's `node --test` command (not a comment, not an echo).
    return new Set(lines.filter((l) => /^[\w./-]+\.test\.mjs( \\)?$/.test(l)).map((l) => l.replace(/ \\$/, "")));
  }

  test("g2: the producers' guard suites run in CI, in the P01 step (never only by hand)", () => {
    const ci = loadWorkflow(".github/workflows/ci.yml");
    const run = suitesRunBy(ci);
    assert.ok(run.has("scripts/ci/__tests__/production-mutation-graph.test.mjs"), `the ${P01_CI_STEP} step is found`);
    for (const suite of G2_SUITES) {
      assert.ok(existsSync(join(REPO_ROOT, suite)), `${suite} exists`);
      assert.ok(run.has(suite), `${suite} is run by ci.yml "${P01_CI_STEP}"`);
    }
    // Self-test: dropping a suite from the step (or commenting it out) is caught.
    const mutant = structuredClone(ci);
    const step = Object.values(mutant.jobs).flatMap((j) => j.steps ?? []).find((s) => s.name === P01_CI_STEP);
    step.run = step.run.replace(/^(\s*)scripts\/ci\/__tests__\/ops-drill\.test\.mjs/m, "$1# scripts/ci/__tests__/ops-drill.test.mjs");
    assert.ok(!suitesRunBy(mutant).has(G2_SUITES[0]), "self-test: a commented-out suite does not count");
  });

  // A job holding a PRODUCTION_* secret binds a GitHub Environment (its
  // required reviewer gates the use). The ONLY exception: a job of a
  // read-only audit/diagnostic class proven to read (kubectl get/logs) —
  // no in-pod execution, no mutating command, no unclassified script. No
  // inventory entry can carry a "followUp" exemption instead.
  const PROD_SECRET_RE = /secrets\.PRODUCTION_[A-Z_]+/;
  const IN_POD_RE = /\bkubectl\b[^\n]*\s(exec|cp|attach|debug|run|port-forward)\b/;
  function environmentBindingProblems(file, jobs, entry) {
    const problems = [];
    for (const [id, job] of Object.entries(jobs)) {
      if (job.uses || !PROD_SECRET_RE.test(JSON.stringify(job)) || job.environment !== undefined) continue;
      const why = [];
      if (!["read-only-audit", "read-only-diagnostic"].includes(entry?.class)) why.push(`class ${entry?.class ?? "unclassified"} is not read-only`);
      if (IN_POD_RE.test(runText(job))) why.push("executes inside production pods (kubectl exec/cp/attach/debug/run/port-forward)");
      why.push(...mutationReasons(job));
      if (why.length) problems.push(`${file}:${id} holds a production secret without a GitHub Environment (${why.join("; ")})`);
    }
    return problems;
  }

  test("every job holding a production secret binds its GitHub Environment (no follow-up exemptions)", () => {
    for (const [file, entry] of Object.entries(INVENTORY.workflows)) {
      assert.equal(entry.followUp, undefined, `${file}: a missing barrier is a defect to fix, not a recorded follow-up`);
      assert.deepEqual(environmentBindingProblems(file, loadWorkflow(file).jobs, entry), []);
    }
    // Self-test: the shape this replaced (email-rail-diagnose with no Environment) is caught...
    const file = ".github/workflows/email-rail-diagnose.yml";
    const jobs = structuredClone(loadWorkflow(file).jobs);
    delete jobs.diagnose.environment;
    assert.match(environmentBindingProblems(file, jobs, INVENTORY.workflows[file]).join("\n"), /email-rail-diagnose\.yml:diagnose holds a production secret without a GitHub Environment \(class operator-diagnostic is not read-only; executes inside production pods/);
    // ...even if it were reclassified as a read-only diagnostic.
    assert.match(environmentBindingProblems(file, jobs, { class: "read-only-diagnostic" }).join("\n"), /executes inside production pods/);
    // Identity diagnostics now exec into pods and must bind the target Environment.
    const reader = ".github/workflows/identity-auth-diagnose.yml";
    const rjobs = structuredClone(loadWorkflow(reader).jobs);
    assert.equal(rjobs.diagnose.environment, "${{ inputs.environment }}");
    assert.deepEqual(environmentBindingProblems(reader, rjobs, INVENTORY.workflows[reader]), []);
    delete rjobs.diagnose.environment;
    assert.match(environmentBindingProblems(reader, rjobs, INVENTORY.workflows[reader]).join("\n"), /executes inside production pods/);
    // A get/logs-only reader remains the allowed unbound shape.
    rjobs.diagnose.steps = [{ run: 'kubectl -n "${NAMESPACE}" logs deploy/identity-svc', env: { KUBE_CONFIG: "${{ secrets.PRODUCTION_KUBE_CONFIG }}" } }];
    assert.deepEqual(environmentBindingProblems(reader, rjobs, INVENTORY.workflows[reader]), []);
    rjobs.diagnose.steps.push({ run: 'kubectl -n "${NAMESPACE}" rollout restart deploy/identity-svc' });
    assert.match(environmentBindingProblems(reader, rjobs, INVENTORY.workflows[reader]).join("\n"), /identity-auth-diagnose\.yml:diagnose holds a production secret without a GitHub Environment/);
  });

  test("post-rollout quiescence watches every production mutation job of the mutator workflows (names exist)", () => {
    const q = POLICY.postRolloutQuiescence;
    for (const w of q.workflows) {
      const { exact } = checkRunNames(w.workflowPath);
      for (const name of w.mutationJobs) assert.ok(exact.has(name), `${w.workflowPath} has no job "${name}" (has: ${[...exact].join(", ")})`);
      const jobs = loadWorkflow(w.workflowPath).jobs;
      for (const [id, job] of Object.entries(jobs)) {
        if (mutationReasons(job).length === 0) continue;
        if (id === "release-metadata") continue; // records the deployment; changes no production state
        if (job.uses === "./.github/workflows/reusable-db-migrate.yml" && job.with?.environment !== "production") continue;
        const names = job.uses?.startsWith("./") ? Object.keys(loadWorkflow(job.uses.slice(2)).jobs).map((c) => `${id} / ${c}`) : [id];
        assert.ok(names.some((n) => w.mutationJobs.includes(n)), `${w.workflowPath}:${id} mutates production but is not watched by postRolloutQuiescence`);
      }
    }
    // rollback.yml's run title carries the environment the quiescence check reads.
    const rb = readFileSync(join(REPO_ROOT, ".github", "workflows", "rollback.yml"), "utf8");
    assert.match(rb, /^run-name: "Rollback \$\{\{ inputs\.environment \}\}/m);
    assert.ok(new RegExp(q.workflows.find((w) => w.workflowPath.endsWith("rollback.yml")).nonProductionTitle).test("Rollback staging — web both, backend all"));
    assert.ok(!new RegExp(q.workflows.find((w) => w.workflowPath.endsWith("rollback.yml")).nonProductionTitle).test("Rollback production — web both, backend all"));
    // migrations.yml's run title names its target (a staging dispatch or the
    // nightly migration cycle cannot run migrate-production — dispatch-only,
    // environment == 'production'); untitled/legacy runs stay watched.
    const mg = readFileSync(join(REPO_ROOT, ".github", "workflows", "migrations.yml"), "utf8");
    assert.match(mg, /^run-name: "Database Migrations \$\{\{ github\.event_name == 'workflow_dispatch' && format\('\{0\} — \{1\}', inputs\.environment, inputs\.action\) \|\| format\('\{0\} — migration cycle', github\.event_name\) \}\}"$/m);
    const migTitle = new RegExp(q.workflows.find((w) => w.workflowPath.endsWith("migrations.yml")).nonProductionTitle);
    for (const t of ["Database Migrations staging — migrate", "Database Migrations staging — status", "Database Migrations schedule — migration cycle"]) assert.ok(migTitle.test(t), t);
    for (const t of ["Database Migrations production — migrate", "Database Migrations production — status", "Database Migrations", "Database Migrations workflow_dispatch — migration cycle"]) assert.ok(!migTitle.test(t), t);
    const migJobs = loadWorkflow(".github/workflows/migrations.yml").jobs;
    assert.match(String(migJobs["migrate-production"].if), /github\.event_name == 'workflow_dispatch' && inputs\.environment == 'production'/, "only a production dispatch can run migrate-production — what the title exclusion relies on");
  });

  test("mobile-ota release currency watches every promotion and production-rollback mutation (names exist)", () => {
    const rc = POLICY.releaseCurrency;
    assert.deepEqual(rc.phases, ["mobile-ota"]);
    assert.equal(rc.anchor.evidence, "production-release");
    assert.ok(requiredEvidence(POLICY, "mobile-ota").find((e) => e.id === "production-release").requiredJobs.includes(rc.anchor.job));
    const q = POLICY.postRolloutQuiescence;
    for (const path of [".github/workflows/deploy-production.yml", ".github/workflows/rollback.yml"]) {
      const w = rc.workflows.find((x) => x.workflowPath === path);
      assert.ok(w, `release currency watches ${path}`);
      assert.deepEqual(w, q.workflows.find((x) => x.workflowPath === path), `${path}: the same mutation jobs as post-rollout quiescence`);
    }
  });
});

// ── every gated barrier fails closed (no tolerated failure, decision re-checked) ─

describe("every gated production barrier fails closed: no continue-on-error, verdict decision re-required", () => {
  const barriers = gatedBarriers();

  test("the barriers cover every phase's verdict job and every gated mutation", () => {
    const byFile = new Map(barriers.map((b) => [b.file, b.ids]));
    assert.ok(byFile.get(DEPLOY_PRODUCTION).includes("deploy-backend") && byFile.get(DEPLOY_PRODUCTION).includes("publish-scorecard-secret"));
    assert.deepEqual(byFile.get(".github/workflows/migrations.yml").sort(), ["migrate-production", "verify-migration-evidence"]);
    assert.deepEqual(byFile.get(".github/workflows/mobile.yml").sort(), ["publish-update", "verify-ota-evidence"]);
    assert.deepEqual(byFile.get(".github/workflows/rollback.yml").sort(), ["rollback", "verify-rollback-target"]);
    assert.deepEqual(byFile.get(".github/workflows/deploy-staging.yml").sort(), ["certify", "verify-candidate-ci"]);
    for (const [phase, cfg] of Object.entries(POLICY.phases)) {
      const { path } = cfg.evaluatorWorkflow;
      const b = barriers.find((x) => x.file === path);
      assert.ok(b, `${phase}: evaluator ${path} has no gated barrier`);
      const jobs = loadWorkflow(path).jobs;
      const consumer = DECISION_CONSUMERS[phase].consumer;
      assert.ok(b.ids.includes(consumer) || b.ids.some((id) => ancestors(jobs, id).has(consumer)), `${phase}: consumer ${consumer} is not on a barrier path`);
      assert.ok(ancestors(jobs, consumer).has(cfg.verdictArtifact.producerJob), `${phase}: ${consumer} does not need ${cfg.verdictArtifact.producerJob}`);
    }
  });

  test("no job or step on any barrier path (incl. called reusable workflows) sets continue-on-error", () => {
    for (const { file, ids } of barriers) {
      assert.deepEqual(failureToleranceProblems(file, ids), [], `${file}: a tolerated failure on a barrier path lets its mutation run on a HOLD`);
      assert.deepEqual(barrierPathProblems(loadWorkflow(file).jobs, ids), [], `${file}: if-guard on a barrier path`);
    }
  });

  test("self-test: every continue-on-error mutant on a barrier path is caught (it can fail)", () => {
    const mutantsCaught = (file, ids, mutate, { load = loadWorkflow } = {}) => {
      const jobs = structuredClone(loadWorkflow(file).jobs);
      mutate(jobs);
      return failureToleranceProblems(file, ids, { jobs, load });
    };
    const verdictStepIndex = (job) => job.steps.findIndex((s) => s.id === "verdict");
    for (const { file, ids } of barriers) {
      for (const [phase, cfg] of Object.entries(POLICY.phases)) {
        if (cfg.evaluatorWorkflow.path !== file) continue;
        const v = cfg.verdictArtifact.producerJob;
        const cases = [
          [`${phase}: verdict job continue-on-error: true`, (j) => (j[v]["continue-on-error"] = true)],
          [`${phase}: verdict job continue-on-error expression`, (j) => (j[v]["continue-on-error"] = "${{ inputs.anything }}")],
          [`${phase}: verdict step continue-on-error: true`, (j) => (j[v].steps[verdictStepIndex(j[v])]["continue-on-error"] = true)],
          [`${phase}: verdict step continue-on-error: "true"`, (j) => (j[v].steps[verdictStepIndex(j[v])]["continue-on-error"] = "true")],
          [`${phase}: every step of the verdict job`, (j) => j[v].steps.forEach((s) => (s["continue-on-error"] = true))],
        ];
        for (const [name, mutate] of cases) {
          const found = mutantsCaught(file, ids, mutate);
          assert.ok(found.some((p) => p.startsWith(`${file}:${v}:`)), `mutant "${name}" must be caught; got ${JSON.stringify(found)}`);
        }
      }
      // Any other job/step on the path — the mutations themselves and their
      // upstream gates — is caught too.
      const jobs = loadWorkflow(file).jobs;
      for (const id of new Set(ids.flatMap((i) => [i, ...ancestors(jobs, i)]))) {
        const job = jobs[id];
        let found = mutantsCaught(file, ids, (j) => (j[id]["continue-on-error"] = true));
        assert.ok(found.some((p) => p.startsWith(`${file}:${id}: job`)), `job-level continue-on-error on ${file}:${id} must be caught`);
        if (job.steps?.length) {
          const last = job.steps.length - 1;
          found = mutantsCaught(file, ids, (j) => (j[id].steps[last]["continue-on-error"] = true));
          assert.ok(found.some((p) => p.startsWith(`${file}:${id}: step`)), `step-level continue-on-error on ${file}:${id} must be caught`);
        }
      }
    }
    // A step inside a reusable workflow a mutation calls is part of the path.
    const load = (rel) => {
      const wf = structuredClone(loadWorkflow(rel));
      if (rel === ".github/workflows/reusable-helm-deploy.yml") wf.jobs.deploy.steps.at(-1)["continue-on-error"] = true;
      if (rel === ".github/workflows/reusable-db-migrate.yml") wf.jobs.migrate["continue-on-error"] = true;
      return wf;
    };
    const prod = barriers.find((b) => b.file === DEPLOY_PRODUCTION);
    assert.ok(failureToleranceProblems(prod.file, prod.ids, { load }).some((p) => p.startsWith(".github/workflows/reusable-helm-deploy.yml:deploy: step")), "a tolerated step in the called helm deploy is caught");
    const mig = barriers.find((b) => b.file === ".github/workflows/migrations.yml");
    assert.ok(failureToleranceProblems(mig.file, mig.ids, { load }).some((p) => p.startsWith(".github/workflows/reusable-db-migrate.yml:migrate: job")), "a tolerated job in the called migration is caught");
    // `continue-on-error: false` is the default and is accepted.
    const explicitFalse = structuredClone(loadWorkflow(DEPLOY_PRODUCTION).jobs);
    explicitFalse["verify-candidate-evidence"]["continue-on-error"] = false;
    assert.deepEqual(failureToleranceProblems(DEPLOY_PRODUCTION, prod.ids, { jobs: explicitFalse }), []);
  });

  test("the only tolerated step failure is a fetch that the next steps handle fail-closed (closed allowlist)", () => {
    // Without the allowlist, exactly the listed steps are reported — the list
    // is neither stale nor wider than what the workflows contain.
    const found = barriers.flatMap(({ file, ids }) => failureToleranceProblems(file, ids, { tolerated: [] }));
    assert.deepEqual(
      found.sort(),
      TOLERATED_STEP_FAILURES.map((t) => `${t.workflow}:${t.job}: step "${t.step}" sets continue-on-error: true`).sort(),
    );
    for (const t of TOLERATED_STEP_FAILURES) {
      const job = loadWorkflow(t.workflow).jobs[t.job];
      const i = job.steps.findIndex((s) => s.name === t.step);
      const step = job.steps[i];
      assert.match(String(step.uses), /^actions\/download-artifact@/, `${t.job}: a tolerated step may only FETCH (never a gate or a mutation)`);
      assert.equal(step.run, undefined);
      assert.equal(step.id, undefined, "no later step may branch on the tolerated step's outcome");
      assert.equal(step.with.path, "release");
      const rest = job.steps.slice(i + 1).map((s) => String(s.run ?? "")).join("\n");
      assert.match(rest, /test -f release\/release-manifest\.json/, "a miss is re-fetched and must then exist");
      assert.match(rest, /node scripts\/ci\/verify-release-manifest\.mjs --manifest release\/release-manifest\.json/, "whatever was fetched is verified");
      assert.match(rest, /if \[ "\$\{mcommit\}" != "\$\{SHA\}" \]; then[\s\S]*?exit 1/, "and bound to the promoted commit");
      for (const s of job.steps.slice(i + 1)) assert.equal(s.if, undefined, "the fail-closed steps after the fetch are unconditional");
    }
  });

  test("every phase's verdict step runs unconditionally and its consumer re-requires the decision output", () => {
    for (const [phase, cfg] of Object.entries(POLICY.phases)) {
      const jobs = loadWorkflow(cfg.evaluatorWorkflow.path).jobs;
      const vjob = jobs[cfg.verdictArtifact.producerJob];
      assert.equal(vjob.outputs?.decision, "${{ steps.verdict.outputs.decision }}", `${phase}: decision output`);
      const step = vjob.steps.find((s) => s.id === "verdict");
      assert.ok(step && String(step.run).includes(`--phase ${phase}`), `${phase}: the verdict step evaluates the phase`);
      // A skipped verdict step leaves a green verdict job with no decision;
      // only rollback's production-only evaluation is conditional (and its
      // consumer requires the decision exactly when the condition holds).
      if (phase === "rollback-target") assert.equal(step.if, "${{ inputs.environment == 'production' && needs.resolve-target.outputs.have_manifest == '1' }}");
      else assert.equal(step.if, undefined, `${phase}: the verdict step must be unconditional`);
      assert.deepEqual(decisionConsumerProblems(phase, jobs), [], `${phase}: decision defence in depth`);
    }
  });

  test("self-test: dropping or weakening a consumer's decision check is caught (it can fail)", () => {
    const mutants = [
      ["staging-certification", (j) => delete j.certify.if],
      ["staging-certification", (j) => (j.certify.if = "${{ needs.verify-candidate-ci.outputs.decision != 'HOLD' }}")],
      ["staging-certification", (j) => (j.certify.if = "${{ needs.verify-candidate-ci.outputs.decision == 'PHASE_PASS' || true }}")],
      ["production-migration", (j) => (j["migrate-production"].if = "${{ github.event_name == 'workflow_dispatch' && inputs.environment == 'production' }}")],
      ["mobile-ota", (j) => (j["publish-update"].if = "${{ github.event_name == 'workflow_dispatch' && inputs.publish_ota }}")],
      ["mobile-ota", (j) => (j["publish-update"].if = "${{ inputs.publish_ota || needs.verify-ota-evidence.outputs.decision == 'PHASE_PASS' }}")],
      ["rollback-target", (j) => delete j.rollback.if],
      ["rollback-target", (j) => (j.rollback.if = "${{ inputs.environment != 'production' || needs.verify-rollback-target.outputs.decision == 'PHASE_PASS' }}")],
      ["pre-mutation", (j) => (j["promotion-ready"].steps[0].env.DECISION = "PHASE_PASS")],
      ["pre-mutation", (j) => (j["promotion-ready"].steps[0].run = 'echo "${DECISION}"')],
      ["pre-mutation", (j) => (j["promotion-ready"].steps[0].if = "${{ inputs.require_mobile }}")],
      ["post-rollout", (j) => (j["release-metadata"].steps[0].with.script = "core.info('ok')")],
    ];
    for (const [phase, mutate] of mutants) {
      const jobs = structuredClone(loadWorkflow(POLICY.phases[phase].evaluatorWorkflow.path).jobs);
      mutate(jobs);
      assert.ok(decisionConsumerProblems(phase, jobs).length > 0, `mutant on ${phase} (${mutate}) must be caught`);
    }
  });

  test("promotion-ready's decision step executes fail-closed (HOLD, empty, lowercase => exit 1; PHASE_PASS => 0)", () => {
    const step = loadWorkflow(DEPLOY_PRODUCTION).jobs["promotion-ready"].steps.find((s) => s.env?.DECISION);
    const dir = mkdtempSync(join(tmpdir(), "p01-promotion-ready-"));
    const summary = join(dir, "summary.md");
    const exec = (decision) =>
      spawnSync("bash", ["-c", String(step.run)], { encoding: "utf8", env: { PATH: process.env.PATH, DECISION: decision, GITHUB_STEP_SUMMARY: summary } });
    for (const d of ["HOLD", "", "phase_pass", "FULL_PRODUCTION_GO", "ROLLOUT_VERIFIED", "PHASE_PASS "]) {
      const r = exec(d);
      assert.equal(r.status, 1, `decision '${d}' must fail the barrier`);
      assert.match(r.stdout, /Pre-mutation verdict not PHASE_PASS/);
    }
    const ok = exec("PHASE_PASS");
    assert.equal(ok.status, 0, ok.stderr);
    rmSync(dir, { recursive: true, force: true });
  });

  test("carry-forward store-reproof step reads its evidence from the working directory", () => {
    const step = loadWorkflow(DEPLOY_PRODUCTION).jobs["verify-mobile-evidence"].steps.find(
      (s) => s.name === "Re-prove a carry-forward store release against its store build (fail closed)",
    );
    assert.ok(step, "carry-forward store-reproof step must exist");

    const dir = mkdtempSync(join(tmpdir(), "carry-forward-evidence-"));
    const evidenceDir = join(dir, "mobile-evidence");
    const evidencePath = join(evidenceDir, "mobile-release-evidence.json");
    mkdirSync(evidenceDir);
    const execute = (evidence) => {
      writeFileSync(evidencePath, `${JSON.stringify(evidence)}\n`);
      return spawnSync("bash", ["-c", String(step.run)], { cwd: dir, encoding: "utf8" });
    };

    try {
      const build = execute({ releaseMode: "build" });
      assert.equal(build.status, 0, `${build.stderr}\n${build.stdout}`);
      assert.match(build.stdout, /Store release mode: build/);

      const carryForward = execute({ releaseMode: "carry-forward", nativeBaseline: { runId: "abc" } });
      assert.equal(carryForward.status, 1, `${carryForward.stderr}\n${carryForward.stdout}`);
      assert.match(`${carryForward.stdout}\n${carryForward.stderr}`, /Carry-forward unverifiable::nativeBaseline\.runId 'abc'/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ── verdict TOCTOU: re-check after the Environment approval ─────────────────

describe("a verdict evaluated before an approval wait is re-checked after it, before any mutation", () => {
  test("each consuming mutation job re-checks its verdict (age + decision + SHA + same run) after approval", () => {
    for (const r of POST_APPROVAL_RECHECKS) assert.deepEqual(postApprovalRecheckProblems(loadWorkflow(r.file).jobs, r), [], `${r.file}:${r.job}`);
  });

  test("every other production mutation of deploy-production waits for that re-check", () => {
    const jobs = loadWorkflow(DEPLOY_PRODUCTION).jobs;
    const recheck = POST_APPROVAL_RECHECKS.find((r) => r.file === DEPLOY_PRODUCTION).job;
    for (const id of Object.keys(jobs).filter((x) => x !== recheck && mutationReasons(jobs[x]).length > 0)) {
      assert.ok(ancestors(jobs, id).has(recheck), `${id} (${mutationReasons(jobs[id]).join("; ")}) can mutate production before the post-approval re-check in ${recheck}`);
    }
  });

  test("self-test: dropping, weakening or reordering the re-check is caught (it can fail)", () => {
    const prodRecheck = POST_APPROVAL_RECHECKS.find((r) => r.file === DEPLOY_PRODUCTION);
    const mobileRecheck = POST_APPROVAL_RECHECKS.find((r) => r.file === ".github/workflows/mobile.yml");
    const stepIdx = (job) => job.steps.findIndex((s) => /verify-candidate-evidence\.mjs verify/.test(String(s.run ?? "")));
    const mutants = [
      [prodRecheck, "no Environment (runs before approval)", (j) => delete j[prodRecheck.job].environment],
      [prodRecheck, "no age bound", (j) => (j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].run = String(j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].run).replace("--enforce-max-age", ""))],
      [prodRecheck, "any decision", (j) => (j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].run = String(j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].run).replace("--expect-decision PHASE_PASS", "--expect-decision PHASE_PASS,HOLD"))],
      [prodRecheck, "conditional", (j) => (j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].if = "${{ inputs.require_mobile }}")],
      [prodRecheck, "tolerated", (j) => (j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])]["continue-on-error"] = true)],
      [prodRecheck, "after the kubectl apply", (j) => { const s = j[prodRecheck.job].steps; const [r] = s.splice(stepIdx(j[prodRecheck.job]), 1); s.push(r); }],
      [prodRecheck, "removed", (j) => j[prodRecheck.job].steps.splice(stepIdx(j[prodRecheck.job]), 1)],
      [prodRecheck, "another SHA", (j) => (j[prodRecheck.job].steps[stepIdx(j[prodRecheck.job])].env.SHA = "${{ inputs.git_sha }}")],
      [mobileRecheck, "verifier from the OTA commit's tree", (j) => (j[mobileRecheck.job].steps.find((s) => s.with?.path === "p01-trusted").with.ref = "${{ inputs.ota_sha }}")],
      [mobileRecheck, "after the publish", (j) => { const s = j[mobileRecheck.job].steps; const [r] = s.splice(stepIdx(j[mobileRecheck.job]), 1); s.push(r); }],
    ];
    for (const [r, name, mutate] of mutants) {
      const jobs = structuredClone(loadWorkflow(r.file).jobs);
      mutate(jobs);
      assert.ok(postApprovalRecheckProblems(jobs, r).length > 0, `mutant "${name}" on ${r.file}:${r.job} must be caught`);
    }
    // A frontend rollout that no longer waits for the re-check is caught.
    const jobs = structuredClone(loadWorkflow(DEPLOY_PRODUCTION).jobs);
    jobs.deploy.needs = needsOf(jobs.deploy).filter((n) => n !== prodRecheck.job);
    assert.ok(!ancestors(jobs, "deploy").has(prodRecheck.job), "self-test: deploy without the re-check is detectable");
  });

  // The frontend (deploy) and backend (deploy-backend) rollouts run inside
  // reusable workflows that bind the production Environment THEMSELVES: each
  // waits for its own approval, which can come days after the verdict and
  // after publish-scorecard-secret's re-check. They re-check again.
  test("the mutating reusable workflows re-check the caller's verdict after their own approval, before any cluster access", () => {
    for (const r of REUSABLE_POST_APPROVAL_RECHECKS) {
      assert.ok(MUTATING_REUSABLE.has(`./${r.file}`), `${r.file} is a mutating reusable workflow`);
      assert.deepEqual(reusableRecheckProblems(loadWorkflow(r.file), r), [], r.file);
    }
    // ...and every mutating reusable workflow has such a re-check.
    assert.deepEqual([...MUTATING_REUSABLE].sort(), REUSABLE_POST_APPROVAL_RECHECKS.map((r) => `./${r.file}`).sort());
  });

  test("every caller: production calls pass THIS run's pre-mutation verdict + its SHA; staging calls still work without one", () => {
    const callers = [];
    for (const f of readdirSync(WF_DIR).filter((x) => /\.ya?ml$/.test(x))) {
      const file = `.github/workflows/${f}`;
      const jobs = loadWorkflow(file).jobs ?? {};
      assert.deepEqual(reusableCallerProblems(file, jobs), [], file);
      for (const [id, job] of Object.entries(jobs)) if (MUTATING_REUSABLE.has(job.uses)) callers.push(`${file}:${id}:${job.with?.environment}`);
    }
    assert.deepEqual(callers.sort(), [
      ".github/workflows/deploy-production.yml:deploy-backend:production",
      ".github/workflows/deploy-production.yml:deploy:production",
      ".github/workflows/deploy-staging.yml:deploy-backend:staging",
      ".github/workflows/deploy-staging.yml:deploy:staging",
    ], "every caller of a mutating reusable workflow is classified here (rollback.yml re-pins through its own script, not these workflows)");
    const prod = loadWorkflow(DEPLOY_PRODUCTION).jobs;
    assert.equal(prod.deploy.with.verdict_sha, "${{ needs.verify-promotion.outputs.sha }}");
    assert.equal(prod["deploy-backend"].with["verdict-sha"], "${{ needs.verify-promotion.outputs.sha }}");
    const staging = loadWorkflow(".github/workflows/deploy-staging.yml").jobs;
    for (const id of ["deploy", "deploy-backend"]) {
      assert.equal(staging[id].with.environment, "staging");
      assert.equal(staging[id].with.namespace, "aivo-staging");
      assert.doesNotMatch(JSON.stringify(staging[id].secrets ?? {}), /PRODUCTION_/);
    }
  });

  test("the verdict-required guard executes fail closed (production without a verdict never reaches the cluster)", () => {
    const SHA = "a".repeat(40);
    for (const r of REUSABLE_POST_APPROVAL_RECHECKS) {
      const guard = loadWorkflow(r.file).jobs[r.job].steps.find((s) => s.env?.VERDICT_ARTIFACT);
      const exec = (env) => spawnSync("bash", ["-c", String(guard.run)], { encoding: "utf8", env: { PATH: process.env.PATH, VERDICT_ARTIFACT: "", VERDICT_SHA: "", ...env } });
      const refused = [
        [{ ENVIRONMENT: "production", NS: "aivo-prod" }, "production without a verdict"],
        [{ ENVIRONMENT: "Production", NS: "aivo-prod" }, "another spelling of production"],
        [{ ENVIRONMENT: "prod", NS: "aivo-staging" }, "any non-staging environment"],
        [{ ENVIRONMENT: "staging", NS: "aivo-prod" }, "the production namespace under a staging label"],
        [{ ENVIRONMENT: "production", NS: "aivo-prod", VERDICT_ARTIFACT: "candidate-evidence-pre-mutation" }, "an artifact without a SHA"],
        [{ ENVIRONMENT: "production", NS: "aivo-prod", VERDICT_SHA: SHA }, "a SHA without an artifact"],
        [{ ENVIRONMENT: "production", NS: "aivo-prod", VERDICT_ARTIFACT: "candidate-evidence-pre-mutation", VERDICT_SHA: SHA.slice(0, 12) }, "a short SHA"],
        [{ ENVIRONMENT: "production", NS: "aivo-prod", VERDICT_ARTIFACT: "candidate-evidence-pre-mutation", VERDICT_SHA: "A".repeat(40) }, "an upper-case SHA"],
        [{ ENVIRONMENT: "staging", NS: "aivo-staging", VERDICT_ARTIFACT: "x", VERDICT_SHA: `${SHA}\nextra` }, "a SHA with trailing content"],
      ];
      for (const [env, why] of refused) {
        const res = exec(env);
        assert.equal(res.status, 1, `${r.file}: ${why} must be refused (${res.stdout}${res.stderr})`);
      }
      assert.equal(exec({ ENVIRONMENT: "staging", NS: "aivo-staging" }).status, 0, `${r.file}: a staging deploy needs no verdict`);
      assert.equal(exec({ ENVIRONMENT: "production", NS: "aivo-prod", VERDICT_ARTIFACT: "candidate-evidence-pre-mutation", VERDICT_SHA: SHA }).status, 0, `${r.file}: a complete binding proceeds to the re-check`);
    }
  });

  test("self-test: dropping, weakening or reordering a reusable re-check, or a production caller without it, is caught (it can fail)", () => {
    const idx = (job, re) => job.steps.findIndex((s) => re.test(`${s.name ?? ""}\n${s.run ?? ""}`));
    const VERIFY = /verify-candidate-evidence\.mjs verify/;
    const GUARD = /Require the pre-mutation verdict/;
    for (const r of REUSABLE_POST_APPROVAL_RECHECKS) {
      const mutants = [
        ["guard removed", (j) => j.steps.splice(idx(j, GUARD), 1)],
        ["guard conditional", (j) => (j.steps[idx(j, GUARD)].if = "${{ inputs.environment == 'staging' }}")],
        ["re-check removed", (j) => j.steps.splice(idx(j, VERIFY), 1)],
        ["re-check only for one environment name", (j) => (j.steps[idx(j, VERIFY)].if = "${{ inputs.environment == 'production' }}")],
        ["no age bound", (j) => (j.steps[idx(j, VERIFY)].run = String(j.steps[idx(j, VERIFY)].run).replace("--enforce-max-age", ""))],
        ["another run's verdict", (j) => (j.steps[idx(j, VERIFY)].run = String(j.steps[idx(j, VERIFY)].run).replace("--same-run", ""))],
        ["any decision", (j) => (j.steps[idx(j, VERIFY)].run = String(j.steps[idx(j, VERIFY)].run).replace("--expect-decision PHASE_PASS", "--expect-decision PHASE_PASS,HOLD"))],
        ["unbound rollout", (j) => (j.steps[idx(j, VERIFY)].run = String(j.steps[idx(j, VERIFY)].run).replace(r.binds, ""))],
        ["another SHA", (j) => (j.steps[idx(j, VERIFY)].env.VERDICT_SHA = "${{ github.sha }}")],
        ["tolerated", (j) => (j.steps[idx(j, VERIFY)]["continue-on-error"] = true)],
        ["after the kubeconfig", (j) => { const [s] = j.steps.splice(idx(j, VERIFY), 1); j.steps.splice(idx(j, /write-kubeconfig/) + 1, 0, s); }],
        ["verifier from the candidate", (j) => (j.steps.find((s) => String(s.uses ?? "").startsWith("actions/checkout")).with.ref = `\${{ inputs.${r.shaInput} }}`)],
        ["no Environment", (j) => delete j.environment],
      ];
      for (const [name, mutate] of mutants) {
        const wf = structuredClone(loadWorkflow(r.file));
        mutate(wf.jobs[r.job]);
        assert.ok(reusableRecheckProblems(wf, r).length > 0, `mutant "${name}" on ${r.file} must be caught`);
      }
    }
    const callerMutants = [
      [DEPLOY_PRODUCTION, "frontend without a verdict", (j) => delete j.deploy.with.verdict_artifact],
      [DEPLOY_PRODUCTION, "backend bound to the dispatch input", (j) => (j["deploy-backend"].with["verdict-sha"] = "${{ inputs.git_sha }}")],
      [DEPLOY_PRODUCTION, "backend without the SHA's job", (j) => (j["deploy-backend"].needs = needsOf(j["deploy-backend"]).filter((n) => n !== "verify-promotion"))],
      [DEPLOY_PRODUCTION, "no HMAC forwarding", (j) => delete j.deploy.secrets.CANDIDATE_EVIDENCE_HMAC_KEY],
      [".github/workflows/deploy-staging.yml", "a 'staging' call with production credentials", (j) => (j["deploy-backend"].secrets.KUBE_CONFIG = "${{ secrets.PRODUCTION_KUBE_CONFIG }}")],
      [".github/workflows/deploy-staging.yml", "a call relabelled production", (j) => (j.deploy.with.environment = "production")],
    ];
    for (const [file, name, mutate] of callerMutants) {
      const jobs = structuredClone(loadWorkflow(file).jobs);
      mutate(jobs);
      assert.ok(reusableCallerProblems(file, jobs).length > 0, `caller mutant "${name}" in ${file} must be caught`);
    }
  });
});

// ── release-DAG liveness: candidate-bound qualification lane ───────────────

describe("model-runtime-qualification.yml: a candidate_sha dispatch qualifies exactly that SHA and attests it (release-DAG liveness)", () => {
  const FILE = ".github/workflows/model-runtime-qualification.yml";
  const wf = loadWorkflow(FILE);
  const def = POLICY.evidence.find((e) => e.id === "model-runtime-qualification");
  const attestSpec = def.artifacts.find((a) => a.content === "candidate-attestation");
  const idByName = (name) => Object.keys(wf.jobs).find((id) => (wf.jobs[id].name ?? id) === name);
  const RESOLVE = idByName("Resolve candidate");
  const ATTEST = idByName(attestSpec.producerJob);
  const qualification = def.requiredJobs.filter((n) => n !== "Resolve candidate" && n !== attestSpec.producerJob).map(idByName);

  test("the policy binds the run through the attestation; the run title is the negative-evidence title", () => {
    assert.equal(def.shaBinding, "head_sha_or_artifact");
    assert.equal(def.shaArtifact.name, attestSpec.name);
    assert.ok(RESOLVE && ATTEST && qualification.every(Boolean) && qualification.length === 3, "every policy job exists by name");
    assert.equal(wf["run-name"], "model-runtime-qualification — candidate: ${{ inputs.candidate_sha || github.sha }}");
    assert.ok(new RegExp(def.negativeEvidenceTitle.replaceAll("{sha}", "a".repeat(40))).test(`model-runtime-qualification — candidate: ${"a".repeat(40)}`));
    const input = wf.on.workflow_dispatch.inputs.candidate_sha;
    assert.equal(input.type, "string");
    assert.equal(input.required, false);
  });

  test("every qualification job checks out and verifies the resolved SHA — and only that", () => {
    for (const id of qualification) {
      const job = wf.jobs[id];
      assert.ok(needsOf(job).includes(RESOLVE), `${id} needs ${RESOLVE}`);
      const checkouts = job.steps.filter((s) => String(s.uses ?? "").startsWith("actions/checkout"));
      assert.equal(checkouts.length, 1, `${id}: exactly one checkout`);
      assert.equal(checkouts[0].with.ref, `\${{ needs.${RESOLVE}.outputs.sha }}`, `${id} tests the candidate`);
      const verify = job.steps[job.steps.indexOf(checkouts[0]) + 1];
      assert.match(String(verify.run), /test "\$\(git rev-parse HEAD\)" = "\$\{SHA\}"/, `${id} verifies the checkout right after it`);
      assert.equal(verify.env.SHA, `\${{ needs.${RESOLVE}.outputs.sha }}`);
      assert.equal(verify.if, undefined);
      assert.equal(job.if, undefined, `${id} runs whenever the candidate resolves`);
    }
  });

  test("the attestation runs only after every qualification job succeeded and names the resolved SHA", () => {
    const job = wf.jobs[ATTEST];
    assert.deepEqual(needsOf(job).sort(), [RESOLVE, ...qualification].sort());
    assert.equal(job.if, undefined, "implicit success(): no attestation after a failed or skipped job");
    for (const s of job.steps) assert.equal(s["continue-on-error"], undefined);
    const upload = job.steps.find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact"));
    assert.equal(upload.with.name, attestSpec.name);
    assert.equal(upload.with["if-no-files-found"], "error");
    assert.ok(String(upload.with.path).endsWith(`/${attestSpec.file}`));
    // Execute the attestation step: the document the verifier's content rule accepts.
    const step = job.steps.find((s) => s.env?.SHA);
    assert.equal(step.env.SHA, `\${{ needs.${RESOLVE}.outputs.sha }}`);
    const dir = mkdtempSync(join(tmpdir(), "mrq-attest-"));
    const r = spawnSync("bash", ["-c", String(step.run)], { encoding: "utf8", env: { PATH: process.env.PATH, RUNNER_TEMP: dir, SHA: "a".repeat(40), HEAD_SHA: "b".repeat(40), EVENT: "workflow_dispatch", RUN_ID: "123", RUN_ATTEMPT: "2" } });
    assert.equal(r.status, 0, r.stderr);
    const doc = JSON.parse(readFileSync(join(dir, "attestation", attestSpec.file), "utf8"));
    assert.deepEqual({ ...doc, generatedAt: "x" }, {
      schema: "aivo.candidate-attestation/v1",
      workflowPath: FILE,
      sha: "a".repeat(40),
      headSha: "b".repeat(40),
      event: "workflow_dispatch",
      runId: 123,
      runAttempt: 2,
      jobs: def.requiredJobs.filter((n) => n !== attestSpec.producerJob),
      generatedAt: "x",
    });
    rmSync(dir, { recursive: true, force: true });
  });

  test("the GPU preflight is opt-in and never runs candidate code with provider secrets", () => {
    const pre = wf.jobs["runpod-gpu-qualification-preflight"];
    assert.equal(pre.if, "github.event_name == 'workflow_dispatch' && inputs.gpu_preflight");
    assert.equal(wf.on.workflow_dispatch.inputs.gpu_preflight.default, false);
    for (const s of pre.steps.filter((x) => String(x.uses ?? "").startsWith("actions/checkout"))) assert.equal(s.with?.ref, undefined);
    assert.ok(!def.requiredJobs.includes(pre.name), "the preflight is not candidate evidence");
  });

  test("candidate_sha resolution executes fail closed: malformed or off-history SHAs never qualify", () => {
    const step = wf.jobs[RESOLVE].steps.find((s) => s.id === "resolve");
    const dir = mkdtempSync(join(tmpdir(), "mrq-resolve-"));
    writeFileSync(join(dir, "gh"), '#!/bin/sh\nprintf "%s\\n" "${FAKE_COMPARE_STATUS}"\n', { mode: 0o755 });
    const HEAD = "b".repeat(40);
    const exec = (input, status) => {
      const out = join(dir, `out-${Math.random()}`);
      writeFileSync(out, "");
      const r = spawnSync("bash", ["-c", String(step.run)], { encoding: "utf8", env: { PATH: `${dir}:${process.env.PATH}`, INPUT_SHA: input, HEAD_SHA: HEAD, REPO: "o/r", FAKE_COMPARE_STATUS: status, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(dir, "summary") } });
      return { status: r.status, output: readFileSync(out, "utf8") };
    };
    assert.deepEqual(exec("", "diverged"), { status: 0, output: `sha=${HEAD}\n` });
    assert.deepEqual(exec("a".repeat(40), "ahead"), { status: 0, output: `sha=${"a".repeat(40)}\n` });
    // Refused, never normalized: the run title carries the RAW input and the
    // policy binds a run that fails before attesting to the SHA its title names.
    for (const [input, status, why] of [["A".repeat(40), "ahead", "upper case (the title would name A…, the run a…)"], [`${"c".repeat(40)} `, "ahead", "padded"], ["c".repeat(39), "ahead", "short"],["c".repeat(40), "behind", "newer than the head"], ["c".repeat(40), "diverged", "off the branch"], ["c".repeat(40), "", "compare unreadable"]]) {
      assert.equal(exec(input, status).status, 1, why);
    }
    rmSync(dir, { recursive: true, force: true });
  });
});

// ── the candidate-evidence policy vs the real workflows ──────────────────────

/** Check-run names a workflow produces: exact names + templates for dynamic ones. */
function checkRunNames(rel) {
  const wf = loadWorkflow(rel);
  const exact = new Set();
  const templates = [];
  const dyn = (s) => String(s).replace(/\$\{\{[^}]*\}\}/g, "*");
  for (const [id, job] of Object.entries(wf.jobs)) {
    const matrix = Boolean(job.strategy?.matrix);
    let base = job.name !== undefined ? dyn(job.name) : id;
    if (matrix && job.name === undefined) base = `${id} (*)`;
    if (job.uses?.startsWith("./")) {
      const called = loadWorkflow(job.uses.slice(2));
      for (const [cid, cjob] of Object.entries(called.jobs)) {
        const n = `${base} / ${cjob.name !== undefined ? dyn(cjob.name) : cid}`;
        if (n.includes("*")) templates.push(n);
        else exact.add(n);
      }
      continue;
    }
    if (base.includes("*")) templates.push(base);
    else exact.add(base);
  }
  return { exact, templates, on: Object.keys(wf.on ?? {}) };
}

describe("candidate-evidence policy names real jobs of the trusted workflows", () => {
  test("every required job exists (a typo would HOLD every promotion) and every pattern can match", () => {
    for (const e of POLICY.evidence) {
      const { exact, templates, on } = checkRunNames(e.workflowPath);
      for (const name of e.requiredJobs) assert.ok(exact.has(name), `${e.id}: ${e.workflowPath} has no job "${name}" (has: ${[...exact].join(", ")})`);
      for (const jp of e.jobPatterns ?? []) {
        assert.ok(templates.some((t) => globMatch(jp.pattern, t.replaceAll("*", "x"))), `${e.id}: pattern "${jp.pattern}" matches no dynamic job of ${e.workflowPath} (${templates.join(", ")})`);
      }
      for (const ev of e.events) assert.ok(on.includes(ev), `${e.id}: ${e.workflowPath} is not triggered by ${ev}`);
      for (const a of e.artifacts ?? []) assert.ok(exact.has(a.producerJob), `${e.id}: producer job ${a.producerJob} missing`);
    }
  });

  test("artifact names are uploaded by their workflows (or the reusable workflows they call)", () => {
    const uploads = (rel, seen = new Set()) => {
      if (seen.has(rel)) return [];
      seen.add(rel);
      const out = [];
      for (const job of Object.values(loadWorkflow(rel).jobs)) {
        if (job.uses?.startsWith("./")) out.push(...uploads(job.uses.slice(2), seen));
        for (const step of job.steps ?? []) {
          if (String(step.uses ?? "").startsWith("actions/upload-artifact") && step.with?.name) out.push(String(step.with.name).replace(/\$\{\{[^}]*\}\}/g, "*"));
        }
      }
      return out;
    };
    for (const e of POLICY.evidence) {
      const names = uploads(e.workflowPath);
      for (const a of e.artifacts ?? []) {
        const concrete = a.name.replaceAll("{runId}", "123456789");
        assert.ok(names.some((n) => globMatch(n, concrete)), `${e.id}: ${e.workflowPath} never uploads an artifact named like ${a.name} (uploads: ${names.join(", ")})`);
      }
    }
    // Every phase's trusted evaluator: its verdict job exists, evaluates THAT
    // phase, uploads the named verdict artifact containing the named file, and
    // its numeric id agrees with every other pin of the same workflow file.
    const idsByPath = new Map();
    for (const e of POLICY.evidence) idsByPath.set(e.workflowPath, e.workflowId);
    for (const w of POLICY.postRolloutQuiescence.workflows) idsByPath.set(w.workflowPath, w.workflowId);
    for (const [phase, cfg] of Object.entries(POLICY.phases)) {
      const { path, id } = cfg.evaluatorWorkflow;
      const { producerJob, name, file } = cfg.verdictArtifact;
      if (idsByPath.has(path)) assert.equal(id, idsByPath.get(path), `${phase}: ${path} pinned to two different workflow ids`);
      const job = loadWorkflow(path).jobs[producerJob];
      assert.ok(job, `${phase}: ${path} has no verdict job ${producerJob}`);
      const run = runText(job);
      assert.ok(run.includes(`--phase ${phase}`), `${phase}: ${path}:${producerJob} does not evaluate --phase ${phase}`);
      assert.ok(run.includes(`candidate-evidence/${file}`), `${phase}: ${producerJob} does not write ${file}`);
      const upload = (job.steps ?? []).find((s) => String(s.uses ?? "").startsWith("actions/upload-artifact") && s.with?.name === name);
      assert.ok(upload, `${phase}: ${producerJob} does not upload ${name}`);
      assert.equal(upload.with.path, "candidate-evidence/");
    }
  });

  test("branch protection describes POLICY; the verdict demands the same checks as per-SHA RESULTS", () => {
    const pre = requiredEvidence(POLICY, "pre-mutation");
    const covered = (workflow, context) =>
      pre.some((e) => (e.workflowPath === workflow || (workflow === ".github/workflows/migrations.yml" && e.workflowPath === ".github/workflows/ci.yml")) && e.requiredJobs.includes(context));
    // mobile.yml `validate` is path-filtered; CI's cross-platform-status (required) asserts it per SHA.
    const transitive = new Map([["validate", "cross-platform-status"]]);
    for (const { context, workflow } of REQUIRED_CHECKS) {
      if (transitive.has(context)) {
        assert.ok(covered(".github/workflows/ci.yml", transitive.get(context)), `${context} must be enforced via ${transitive.get(context)}`);
        continue;
      }
      assert.ok(covered(workflow, context), `required check ${context} (${workflow}) is not demanded as candidate evidence`);
    }
    for (const { context, workflow } of PROMOTE_WHEN_GREEN) assert.ok(covered(workflow, context), `device check ${context} must be candidate evidence for mobile scope`);
    // ...and the P07 certification legs.
    for (const leg of ["db-certification-family", "db-certification-iep", "db-certification"]) assert.ok(covered(".github/workflows/ci.yml", leg), `P07 ${leg}`);
  });
});

test("the required unit gate demands all four full-web shards and every workspace suite shard", () => {
  const jobs = loadWorkflow(".github/workflows/ci.yml").jobs;
  const web = jobs["verify-web-test"];
  const shards = jobs["verify-test-shard"];
  const unit = jobs["verify-test"];
  assert.deepEqual(web.strategy.matrix.shard, [1, 2, 3, 4]);
  assert.equal(web.strategy["fail-fast"], false);
  assert.equal(web.if, undefined);
  assert.equal(web["continue-on-error"], undefined);
  assert.ok(web.steps.every((step) => !step["continue-on-error"]));
  assert.ok(runText(web).includes("pnpm turbo test --filter=@aivo/web --log-order=stream -- --shard=${{ matrix.shard }}/4"));
  // The non-web suites run in parallel shards (scripts/ci/test-shards.json;
  // coverage of the map is scripts/ci/__tests__/workspace-shards.test.mjs).
  assert.equal(shards.strategy["fail-fast"], false);
  assert.equal(shards.if, undefined);
  assert.equal(shards["continue-on-error"], undefined);
  assert.ok(shards.steps.every((step) => !step["continue-on-error"]));
  assert.ok(runText(shards).includes("pnpm turbo test --continue=dependencies-successful"));
  // verify-test is the fail-closed fan-in: it runs even when a shard fails
  // and succeeds only when every web and workspace shard succeeded.
  assert.deepEqual([...unit.needs].sort(), ["verify-test-shard", "verify-web-test"]);
  assert.equal(unit.if, "${{ always() }}");
  assert.equal(unit["continue-on-error"], undefined);
  assert.ok(unit.steps.every((step) => !step["continue-on-error"]));
  assert.ok(runText(unit).includes("pnpm coverage:gate"));
  assert.ok(runText(unit).includes("pnpm --filter @aivo/web i18n:check"));
  const enforce = unit.steps.find((step) => step.name === "Enforce every test shard (fail closed)");
  assert.equal(enforce.if, "${{ always() }}");
  assert.equal(enforce.env.RESULTS, "${{ toJson(needs) }}");
  assert.ok(enforce.run.includes('if [ "${result}" = "success" ]'));
  assert.ok(jobs.verify.needs.includes("verify-test"));
});
