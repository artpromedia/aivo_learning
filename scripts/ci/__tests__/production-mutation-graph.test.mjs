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
//       identity, and release-metadata (the deployment record / GO) needs it;
//     * the verdict jobs are least-privilege (actions:read, contents:read)
//       and never tolerate failure; no step enables model traffic.
//   every other production-reaching workflow is discovered from source and
//   must be classified in scripts/ci/production-mutation-inventory.json:
//     * emergency-rollback (rollback.yml): dispatch-only, Environment-bound,
//       shares the production deploy lock, re-pins only Build & Publish
//       manifests — the documented emergency path;
//     * operator-maintenance: dispatch-gated and Environment-bound;
//     * read-only audits/diagnostics: no mutating kubectl/helm.
//   and the candidate-evidence POLICY names only jobs that exist in the
//   trusted workflows (a typo would HOLD forever), and covers the branch-
//   protection required checks (policy) with per-SHA results.
//
// Run: node --test scripts/ci/__tests__/production-mutation-graph.test.mjs
// =============================================================================

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { globMatch, requiredEvidence } from "../candidate-evidence-core.mjs";
import { PROMOTE_WHEN_GREEN, REQUIRED_CHECKS } from "../check-branch-protection.mjs";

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

/** Why a job mutates production (empty = read-only). Fail-safe: unknown reusable / unclassified script => mutation. */
export function mutationReasons(job) {
  const reasons = [];
  if (job.uses) {
    if (MUTATING_REUSABLE.has(job.uses)) reasons.push(`calls ${job.uses}`);
    else if (job.uses === "./.github/workflows/reusable-db-migrate.yml") {
      if (!(job.with?.verify_only === true || job.with?.verify_pending === true)) reasons.push("applies migrations");
    } else if (!READ_ONLY_REUSABLE.has(job.uses)) reasons.push(`calls unclassified reusable ${job.uses}`);
    return reasons;
  }
  const text = runText(job);
  for (const re of MUTATING_SHELL) if (re.test(text)) reasons.push(`inline ${re.source}`);
  for (const script of invokedScripts(job)) if (!INVENTORY.readOnlyScripts.includes(script)) reasons.push(`runs unclassified script ${script}`);
  for (const perm of WRITE_PERMS(job)) reasons.push(`${perm}: write`);
  return reasons;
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
    assert.match(script, /\['FULL_PRODUCTION_GO', 'PARTIAL_SCOPED_GO'\]\.includes\(decision\)/);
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
    assert.match(runText(jobs["verify-candidate-ci"]), /--phase staging-certification/);
    assert.match(runText(jobs["verify-candidate-ci"]), /--wait-pending-minutes \d+/);
    assert.deepEqual(jobs["verify-candidate-ci"].permissions, { actions: "read", contents: "read" });
  });

  test("no deadlock: the CI check waits on nothing staging deploys, and CI never waits on staging", () => {
    assert.deepEqual(needsOf(jobs["verify-candidate-ci"]), ["resolve"]);
    const ci = loadWorkflow(".github/workflows/ci.yml");
    assert.deepEqual(Object.keys(ci.on).sort(), ["pull_request", "push"], "CI is push/PR triggered — never by a staging run");
    assert.doesNotMatch(JSON.stringify(ci.jobs), /deploy-staging|Deploy — Staging/);
    // Staging itself still deploys with red CI (diagnosable); only the marker waits.
    for (const id of ["deploy", "deploy-backend", "smoke-backend", "journey-evidence"]) {
      assert.ok(!ancestors(jobs, id).has("verify-candidate-ci"), `${id} must not wait on the CI check`);
    }
  });
});

// ── every other production path ──────────────────────────────────────────────

describe("every production-reaching workflow is classified and behind its barrier", () => {
  const PROD_RE = /PRODUCTION_[A-Z_]+|environment:\s*production\b|aivo-prod\b|mobile-production/;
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
  });

  test("rollback.yml is the documented EMERGENCY path: dispatch-only, Environment-bound, same deploy lock, Build & Publish manifests only", () => {
    assert.equal(INVENTORY.workflows[".github/workflows/rollback.yml"].class, "emergency-rollback");
    const wf = loadWorkflow(".github/workflows/rollback.yml");
    assert.deepEqual(Object.keys(wf.on), ["workflow_dispatch"]);
    for (const [id, job] of Object.entries(wf.jobs)) assert.equal(job.environment, "${{ inputs.environment }}", `rollback job ${id} must bind the target Environment`);
    assert.equal(wf.concurrency.group, "deploy-${{ inputs.environment }}");
    assert.equal(loadWorkflow(".github/workflows/deploy-production.yml").concurrency.group, "deploy-production", "rollback(production) shares the production deploy lock");
    const text = Object.values(wf.jobs).map(runText).join("\n");
    assert.match(text, /--workflow "Build & Publish Artifacts"/);
    assert.doesNotMatch(text, /\/internal\/deployments|traffic[-_ ]stage/i, "rollback never enables model traffic");
    assert.match(readFileSync(join(REPO_ROOT, "docs", "devops", "rollback-runbook.md"), "utf8"), /emergency/i);
  });

  test("operator-maintenance and store-release paths are dispatch-gated and Environment-bound", () => {
    for (const [file, entry] of Object.entries(INVENTORY.workflows)) {
      if (!["operator-maintenance", "store-release"].includes(entry.class)) continue;
      const wf = loadWorkflow(file);
      for (const [id, job] of Object.entries(wf.jobs)) {
        const touchesProd = PROD_RE.test(JSON.stringify(job)) || job.environment !== undefined || job.uses;
        if (!touchesProd) continue;
        if (job.uses) {
          // Reusable calls must pass an explicit environment and be dispatch-gated for production.
          if (job.uses === "./.github/workflows/reusable-db-migrate.yml" && job.with?.environment === "production") {
            assert.match(String(job.if), /workflow_dispatch/, `${file}:${id} production migration must be dispatch-only`);
          }
          continue;
        }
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
    assert.ok(INVENTORY.workflows[".github/workflows/email-rail-diagnose.yml"].followUp, "the missing Environment binding is recorded as a follow-up");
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
