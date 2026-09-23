#!/usr/bin/env node
// =============================================================================
// check-reusable-workflow-permissions.mjs
// -----------------------------------------------------------------------------
// GitHub rejects a WHOLE workflow file ("Invalid workflow file ... The nested
// job 'x' is requesting 'actions: read', but is only allowed 'actions: none'")
// when any job of a called reusable workflow asks for more GITHUB_TOKEN
// permission than its caller grants — statically, even for a job whose `if`
// can never match under workflow_call. actionlint does not model this, so the
// failure first surfaced as CI run #2789 (78f40f86) never starting: P01 added
// verify-migration-evidence (actions: read) to migrations.yml while ci.yml's
// migration-cycle called it under the workflow-level `contents: read`.
//
// This check walks every `uses: ./.github/workflows/<file>` edge, computes the
// token grant the called workflow receives (the calling job's `permissions`,
// else the calling workflow's top-level `permissions`, else the grant it
// itself received when it is reusable), and fails on any job — recursively,
// through nested reusable calls — that requests more than that grant.
//
// A grant that cannot be known statically (a top-level caller with no
// `permissions` at all inherits the repository default) is reported as
// UNKNOWN and fails too: the fix is to declare permissions explicitly.
//
// Node builtins + python3/PyYAML for parsing (the repo's existing workflow
// test convention, cf. production-mutation-graph.test.mjs).
//
// Usage: node scripts/ci/check-reusable-workflow-permissions.mjs [--dir <workflows dir>]
// =============================================================================

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

// Every scope GitHub's GITHUB_TOKEN recognises in a `permissions` block.
export const SCOPES = [
  "actions",
  "attestations",
  "checks",
  "contents",
  "deployments",
  "discussions",
  "id-token",
  "issues",
  "models",
  "packages",
  "pages",
  "pull-requests",
  "repository-projects",
  "security-events",
  "statuses",
];
const RANK = { none: 0, read: 1, write: 2 };

/**
 * Normalise a `permissions` value to { scope: level } over every scope, or
 * null when absent. `read-all` / `write-all` expand to every scope; `{}` is
 * none for every scope; an unlisted scope in a mapping is none.
 */
export function normalizePermissions(value) {
  if (value === undefined || value === null) return null;
  const out = Object.fromEntries(SCOPES.map((s) => [s, "none"]));
  if (typeof value === "string") {
    const level = value === "read-all" ? "read" : value === "write-all" ? "write" : null;
    if (!level) throw new Error(`unrecognised permissions shorthand ${JSON.stringify(value)}`);
    for (const s of SCOPES) out[s] = level;
    // id-token has no "read" level; read-all leaves it at none.
    if (level === "read") out["id-token"] = "none";
    return out;
  }
  if (typeof value !== "object") throw new Error(`unrecognised permissions value ${JSON.stringify(value)}`);
  for (const [scope, level] of Object.entries(value)) {
    if (!(level in RANK)) throw new Error(`unrecognised permission level ${scope}: ${JSON.stringify(level)}`);
    out[scope] = level;
  }
  return out;
}

/** Scopes where `requested` exceeds `granted`: [{ scope, requested, granted }]. */
export function excess(requested, granted) {
  const out = [];
  for (const [scope, level] of Object.entries(requested)) {
    const have = granted[scope] ?? "none";
    if (RANK[level] > RANK[have]) out.push({ scope, requested: level, granted: have });
  }
  return out;
}

function parseYaml(file) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", file],
    { encoding: "utf8" },
  );
  if (res.status !== 0) throw new Error(`cannot parse ${file}: ${res.stderr || res.error}`);
  return JSON.parse(res.stdout);
}

/** { fileName: parsedWorkflow } for every *.yml / *.yaml in dir. */
export function loadWorkflows(dir) {
  const out = {};
  for (const name of fs.readdirSync(dir).sort()) {
    if (!/\.ya?ml$/.test(name)) continue;
    out[name] = parseYaml(path.join(dir, name));
  }
  return out;
}

function triggers(wf) {
  // PyYAML turns the bare key `on` into the boolean true.
  const on = wf.on ?? wf.true ?? wf[true];
  if (!on) return [];
  if (typeof on === "string") return [on];
  if (Array.isArray(on)) return on;
  return Object.keys(on);
}

function localTarget(uses) {
  const m = typeof uses === "string" && uses.match(/^\.\/\.github\/workflows\/([^@/]+\.ya?ml)$/);
  return m ? m[1] : null;
}

/**
 * Walk every caller -> reusable edge. Returns violations:
 *   { kind: "escalation", path, job, scope, requested, granted }
 *   { kind: "unknown-grant", path } (grant not statically knowable)
 *   { kind: "missing-target", path }
 */
export function checkWorkflows(workflows) {
  const violations = [];
  const visit = (file, grant, chain) => {
    const wf = workflows[file];
    const top = normalizePermissions(wf.permissions);
    for (const [jobName, job] of Object.entries(wf.jobs ?? {})) {
      const own = normalizePermissions(job.permissions);
      const where = [...chain, `${file}:${jobName}`].join(" -> ");
      // What this job's token actually asks for inside `file`.
      const requested = own ?? top;
      if (grant && requested) {
        for (const e of excess(requested, grant)) violations.push({ kind: "escalation", path: where, job: jobName, ...e });
      }
      const target = localTarget(job.uses);
      if (!target) continue;
      if (!workflows[target]) {
        violations.push({ kind: "missing-target", path: `${where} -> ${target}` });
        continue;
      }
      // The grant the called workflow receives: this job's permissions, else
      // this workflow's top-level permissions, else (reusable) what this
      // workflow itself received. A root caller without either is unknown.
      const passed = own ?? top ?? grant;
      if (!passed) {
        violations.push({ kind: "unknown-grant", path: `${where} -> ${target}` });
        continue;
      }
      if (chain.length > 8) continue; // cycle guard; GitHub caps nesting well below this
      visit(target, passed, [...chain, `${file}:${jobName}`]);
    }
  };
  for (const [file, wf] of Object.entries(workflows)) {
    // Roots: every workflow that is not ONLY a reusable workflow.
    const t = triggers(wf);
    if (t.length === 1 && t[0] === "workflow_call") continue;
    visit(file, null, []);
  }
  return violations;
}

export function formatViolation(v) {
  if (v.kind === "escalation") {
    return `${v.path}: requests ${v.scope}: ${v.requested}, but the caller grants only ${v.scope}: ${v.granted}`;
  }
  if (v.kind === "unknown-grant") {
    return `${v.path}: the caller declares no permissions (inherits the repository default), so the called workflow's grant cannot be verified — declare permissions explicitly`;
  }
  return `${v.path}: called workflow file does not exist`;
}

function main(argv) {
  let dir = path.join(REPO_ROOT, ".github", "workflows");
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir") dir = path.resolve(argv[++i]);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  const violations = checkWorkflows(loadWorkflows(dir));
  for (const v of violations) {
    console.error(`::error title=reusable-workflow permission (${v.kind})::${formatViolation(v)}`);
  }
  if (violations.length) {
    console.error(`[reusable-workflow-permissions] ${violations.length} violation(s)`);
    return 1;
  }
  console.log("[reusable-workflow-permissions] every reusable-workflow call grants at least what its jobs request");
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (err) {
    console.error(`::error title=reusable-workflow permission check crashed::${err.message}`);
    process.exit(1);
  }
}
