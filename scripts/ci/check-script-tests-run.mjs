#!/usr/bin/env node
// =============================================================================
// check-script-tests-run.mjs
// -----------------------------------------------------------------------------
// A script self-test that no CI job runs goes red without anyone seeing it. A
// full local run on 2026-12-02 found five that had (staging-journeys-expected,
// copy-selector-ratchet, model-product-route, route-intent-contract-audit,
// workflow-postgres-tcp-health), and a path search afterwards found dozens
// more files that no workflow invoked.
//
// This check lists every *.test.mjs under the script test directories
// (TEST_DIRS) and works out which workflow jobs run each one. A job runs a
// file when one of its `run:` steps (or a step of a local composite action it
// uses) reaches it:
//
//   - by literal path:        node --test scripts/ci/__tests__/x.test.mjs
//   - by a glob:              node --test scripts/release/__tests__/*.test.mjs
//   - through package.json:   pnpm backup:restore:test   (followed recursively)
//   - through a runner:       node scripts/run-all-audits.mjs launches
//                             `pnpm <key>` for every gate it exports
//
// Paths resolve against the step's working directory (step, then job
// defaults, then workflow defaults, then `cd` inside the block). Comments and
// heredoc bodies are not commands.
//
// It fails when
//   - a test file is run by no job and is not in EXEMPT,
//   - an EXEMPT entry has no reason, names a missing file, or names a file a
//     job does run (the entry is stale: remove it),
//   - a REAL_RUNS entry's job no longer runs the file with the variable set.
//
// What counts, and what does not:
//   - A step or job with `continue-on-error` does not count: a red test there
//     fails nothing.
//   - A workflow triggered only by workflow_call that nothing calls does not
//     count: its jobs never start.
//   - `if:` conditions are not evaluated. A step that runs only on some events
//     still counts; --list marks it "(conditional)".
//   - `pnpm --filter ...` and other workspace-scoped commands are not
//     followed, and a command inside a double-quoted "$(...)" is not read. A
//     script test reached only that way is reported as unrun; run it as a
//     plain command from the repository root instead.
//
// Node builtins + python3/PyYAML for parsing (the repo's existing workflow
// test convention, cf. check-reusable-workflow-permissions.mjs).
//
// Usage:
//   node scripts/ci/check-script-tests-run.mjs            check, exit 1 on a violation
//   node scripts/ci/check-script-tests-run.mjs --list     also print which jobs run each file
//   node scripts/ci/check-script-tests-run.mjs --root <dir>   another checkout, without this one's lists
// =============================================================================

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

/** Directories whose *.test.mjs files must each be run by some job. */
export const TEST_DIRS = Object.freeze([
  "scripts/__tests__",
  "scripts/ci/__tests__",
  "scripts/release/__tests__",
  "scripts/e2e/__tests__",
  "scripts/smoke/__tests__",
  "scripts/deploy/__tests__",
]);

/**
 * Test files that no job runs, each with the reason. Keep this empty unless a
 * file truly cannot run in any job: a file that is merely slow, or that needs
 * a tool, belongs in the job that has the tool (and in REAL_RUNS below).
 * An entry for a file that a job does run fails the check.
 */
export const EXEMPT = Object.freeze([]);

/**
 * Tests that skip their real assertions without a tool or a credential. A
 * skip is not a pass, so each entry names the job that supplies what the test
 * needs and the environment variable that job sets for it. The check fails if
 * that job stops running the file or stops setting the variable.
 */
export const REAL_RUNS = Object.freeze([
  // The canary scans need the gitleaks binary. verify-static runs this file
  // too, for the config-shape cases only; there the canaries skip.
  {
    file: "scripts/ci/__tests__/gitleaks-config.test.mjs",
    needs: "the digest-pinned gitleaks binary",
    workflow: "gitleaks.yml",
    job: "scan",
    env: "GITLEAKS_BIN",
  },
  // Plants divergence in a migrated Postgres and reconciles it. The file's
  // only case skips without a database URL.
  {
    file: "scripts/__tests__/reconcile-mastery-authority.test.mjs",
    needs: "a migrated Postgres",
    workflow: "ci.yml",
    job: "model-program-integration",
    env: "AIVO_CC08_RECONCILE_DATABASE_URL",
  },
  // The real restore drills need the PostgreSQL server binaries, and three of
  // the four need pgBackRest as well. release-gate installs both, and
  // AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 turns a missing prerequisite into a
  // failure instead of a skip.
  ...[
    "scripts/ci/__tests__/verify-restore-real-postgres.test.mjs",
    "scripts/ci/__tests__/verify-restore-pgbackrest-c08-probe.test.mjs",
    "scripts/ci/__tests__/verify-restore-c08-verify2-probe.test.mjs",
    "scripts/ci/__tests__/verify-restore-c08-verify3-probe.test.mjs",
  ].map((file) => ({
    file,
    needs: file.includes("real-postgres") ? "the PostgreSQL 15 server binaries" : "the PostgreSQL 15 server binaries and pgBackRest",
    workflow: "ci.yml",
    job: "release-gate",
    env: "AIVO_REQUIRE_RESTORE_DRILL_TESTS",
  })),
]);

const MIN_REASON_LENGTH = 20;
// Stands for the repository root inside a path, wherever a workflow writes
// ${{ github.workspace }} or $GITHUB_WORKSPACE.
const ROOT_MARK = "/@repo-root";

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

/** Drop heredoc bodies: their lines are input to a command, not commands. */
function stripHeredocs(text) {
  const out = [];
  let terminator = null;
  let stripTabs = false;
  for (const line of text.split("\n")) {
    if (terminator !== null) {
      if ((stripTabs ? line.replace(/^\t+/, "") : line) === terminator) terminator = null;
      continue;
    }
    out.push(line);
    const m = line.match(/<<(-?)\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\2/);
    if (m && !/<<</.test(line)) {
      stripTabs = m[1] === "-";
      terminator = m[3];
    }
  }
  return out.join("\n");
}

/**
 * Split shell text into simple commands. Returns a flat list of
 *   { argv: [word, ...] }   one simple command
 *   { open: true } / { close: true }   a subshell or command substitution
 * Quotes group a word, a `#` at the start of a word begins a comment, and
 * `&&`, `||`, `|`, `;` and newlines all end a command.
 */
export function shellCommands(text) {
  const src = stripHeredocs(
    String(text)
      .replace(/\$\{\{\s*github\.workspace\s*\}\}/g, ROOT_MARK)
      .replace(/\$\{GITHUB_WORKSPACE\}|\$GITHUB_WORKSPACE\b/g, ROOT_MARK)
      .replace(/\r\n/g, "\n"),
  ).replace(/\\\n/g, " ");
  const out = [];
  let argv = [];
  let word = null;
  const endWord = () => {
    if (word !== null) argv.push(word);
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (argv.length) out.push({ argv });
    argv = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      word = (word ?? "") + src.slice(i + 1, end < 0 ? src.length : end);
      i = end < 0 ? src.length : end;
    } else if (c === '"') {
      word ??= "";
      for (i++; i < src.length && src[i] !== '"'; i++) {
        if (src[i] === "\\" && i + 1 < src.length) i++;
        word += src[i];
      }
    } else if (c === "\\") {
      word = (word ?? "") + (src[++i] ?? "");
    } else if (c === "#" && word === null) {
      while (i + 1 < src.length && src[i + 1] !== "\n") i++;
    } else if (c === "\n" || c === ";" || c === "&" || c === "|") {
      endCommand();
    } else if (c === "(" || c === ")") {
      // `$(` leaves a bare `$` word behind; it is not part of any command.
      if (word === "$") word = null;
      endCommand();
      out.push(c === "(" ? { open: true } : { close: true });
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      word = (word ?? "") + c;
    }
  }
  endCommand();
  return out;
}

/** Repo-relative path for `spec` seen from `cwd`, or null when it cannot be known. */
function resolvePath(cwd, spec) {
  if (typeof spec !== "string" || spec === "") return null;
  let joined;
  if (spec === ROOT_MARK || spec.startsWith(`${ROOT_MARK}/`)) joined = spec.slice(ROOT_MARK.length + 1);
  else if (cwd === null || spec.startsWith("/") || spec.startsWith("~") || spec.includes("$")) return null;
  else joined = path.posix.join(cwd, spec);
  const norm = path.posix.normalize(joined || ".");
  if (norm === "..") return null;
  if (norm.startsWith("../")) return null;
  return norm === "." ? "" : norm.replace(/\/$/, "");
}

function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

/** The known test files `spec` names from `cwd`: a literal path or a glob. */
function matchTestFiles(cwd, spec, testFiles) {
  const resolved = resolvePath(cwd, spec);
  if (resolved === null) return [];
  if (!/[*?]/.test(resolved)) return testFiles.includes(resolved) ? [resolved] : [];
  const re = globToRegExp(resolved);
  return testFiles.filter((f) => re.test(f));
}

const PNPM_UNFOLLOWED = new Set(["--filter", "-F", "--dir", "-C", "--prefix", "-r", "--recursive"]);
const SHELL_KEYWORDS = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "{", "time", "exec", "command"]);

/**
 * Every test file a shell text runs, with the env variable names set inline
 * on the command that runs it: [{ file, env: [name, ...] }].
 *
 * ctx: { testFiles, readScripts(dir) -> { name: text } | null, runners: { scriptPath: [command, ...] } }
 */
export function testsRunByShell(text, cwd, ctx, seen = new Set()) {
  const found = [];
  const stack = [];
  let dir = cwd;
  for (const item of shellCommands(text)) {
    if (item.open) {
      stack.push(dir);
      continue;
    }
    if (item.close) {
      if (stack.length) dir = stack.pop();
      continue;
    }
    // Leading shell keywords and VAR=value assignments are not the command.
    const inline = [];
    const argv = [...item.argv];
    while (argv.length) {
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0])) inline.push(argv.shift().split("=")[0]);
      else if (SHELL_KEYWORDS.has(argv[0])) argv.shift();
      else break;
    }
    const [head, ...args] = argv;
    const add = (hits) => {
      for (const h of hits) found.push({ file: h.file, env: [...new Set([...inline, ...h.env])] });
    };
    if (head === "cd") {
      dir = args.length === 1 ? resolvePath(dir, args[0]) : null;
    } else if (head === "node") {
      const positional = args.filter((a) => !a.startsWith("-"));
      const isTestRun = args.includes("--test");
      // `node --test a b` runs every file named; plain `node a b` runs only a.
      for (const spec of isTestRun ? positional : positional.slice(0, 1)) {
        add(matchTestFiles(dir, spec, ctx.testFiles).map((file) => ({ file, env: [] })));
      }
      const entry = resolvePath(dir, positional[0]);
      const launched = !isTestRun && entry !== null ? ctx.runners?.[entry] : undefined;
      // A runner given its own gate list or command template launches
      // something this check cannot know.
      if (launched && !args.includes("--gates") && !args.includes("--runner")) {
        const key = `runner:${entry}`;
        if (!seen.has(key)) {
          for (const command of launched) add(testsRunByShell(command, "", ctx, new Set([...seen, key])));
        }
      }
    } else if (head === "pnpm" || head === "npm" || head === "yarn") {
      let rest = args;
      while (rest.length && rest[0].startsWith("-") && !PNPM_UNFOLLOWED.has(rest[0])) rest = rest.slice(1);
      if (!rest.length || PNPM_UNFOLLOWED.has(rest[0])) continue;
      if (rest[0] === "exec") {
        add(testsRunByShell(rest.slice(1).join(" "), dir, ctx, seen));
        continue;
      }
      if (rest[0] === "run" || rest[0] === "run-script") rest = rest.slice(1);
      const name = rest[0];
      const scripts = dir === null ? null : ctx.readScripts(dir);
      const body = scripts && Object.hasOwn(scripts, name) ? scripts[name] : null;
      const key = `script:${dir}:${name}`;
      if (typeof body === "string" && !seen.has(key)) {
        add(testsRunByShell(body, dir, ctx, new Set([...seen, key])));
      }
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Workflows
// ---------------------------------------------------------------------------

function triggers(wf) {
  // PyYAML turns the bare key `on` into the boolean true.
  const on = wf.on ?? wf.true ?? wf[true];
  if (!on) return [];
  if (typeof on === "string") return [on];
  if (Array.isArray(on)) return on;
  return Object.keys(on);
}

const tolerates = (node) => node?.["continue-on-error"] !== undefined && node["continue-on-error"] !== false;
const envNames = (node) => (node?.env && typeof node.env === "object" ? Object.keys(node.env) : []);
const localWorkflow = (uses) => (typeof uses === "string" ? uses.match(/^\.\/\.github\/workflows\/([^@/]+\.ya?ml)$/)?.[1] : undefined);
const localAction = (uses) => (typeof uses === "string" ? uses.match(/^\.\/\.github\/actions\/([^@/]+)\/?$/)?.[1] : undefined);

/**
 * Which jobs run which test files.
 *
 * input: {
 *   workflows: { "ci.yml": parsed },  actions: { "setup-x": parsed },
 *   testFiles: [repo-relative path],  readScripts, runners
 * }
 * Returns Map(file -> [{ workflow, job, step, conditional, env: [name] }]).
 */
export function collectRuns({ workflows, actions = {}, testFiles, readScripts = () => null, runners = {} }) {
  const ctx = { testFiles, readScripts, runners };
  const runs = new Map(testFiles.map((f) => [f, []]));
  const called = new Set();
  for (const wf of Object.values(workflows)) {
    for (const job of Object.values(wf?.jobs ?? {})) {
      const target = localWorkflow(job?.uses);
      if (target) called.add(target);
    }
  }
  // undefined: not set, so the next level decides. null: set to something
  // this check cannot know (an expression), so nothing under it resolves.
  const cwdOf = (value) => (value === undefined || value === null ? undefined : resolvePath("", String(value).replace(/\$\{\{\s*github\.workspace\s*\}\}/g, ROOT_MARK)));
  const firstSet = (...dirs) => dirs.find((d) => d !== undefined);
  for (const [file, wf] of Object.entries(workflows)) {
    const on = triggers(wf ?? {});
    // A workflow only other workflows can start, which none does, never runs.
    if (on.length === 1 && on[0] === "workflow_call" && !called.has(file)) continue;
    for (const [jobId, job] of Object.entries(wf?.jobs ?? {})) {
      if (tolerates(job)) continue;
      const defaultDir = firstSet(cwdOf(job.defaults?.run?.["working-directory"]), cwdOf(wf.defaults?.run?.["working-directory"]), "");
      const baseEnv = [...envNames(wf), ...envNames(job)];
      const record = (step, text, dir, extraEnv, conditional) => {
        for (const hit of testsRunByShell(text, dir, ctx)) {
          runs.get(hit.file).push({
            workflow: file,
            job: jobId,
            step: step.name ?? "(unnamed step)",
            conditional,
            env: [...new Set([...baseEnv, ...extraEnv, ...hit.env])],
          });
        }
      };
      for (const step of job.steps ?? []) {
        if (tolerates(step)) continue;
        const conditional = job.if !== undefined || step.if !== undefined;
        if (typeof step.run === "string") {
          record(step, step.run, firstSet(cwdOf(step["working-directory"]), defaultDir), envNames(step), conditional);
        }
        // A composite action's steps run in the calling job, from the
        // repository root unless the step says otherwise.
        const action = actions[localAction(step.uses)];
        for (const inner of action?.runs?.steps ?? []) {
          if (typeof inner.run !== "string" || tolerates(inner)) continue;
          record(step, inner.run, firstSet(cwdOf(inner["working-directory"]), ""), [...envNames(step), ...envNames(inner)], conditional || inner.if !== undefined);
        }
      }
    }
  }
  return runs;
}

/**
 * Violations for a set of runs:
 *   { kind: "unrun", file }
 *   { kind: "exempt-invalid" | "exempt-missing" | "exempt-run", file, ... }
 *   { kind: "real-run-invalid" | "real-run-missing", file, ... }
 */
export function evaluate({ testFiles, runs, exempt = EXEMPT, realRuns = REAL_RUNS }) {
  const violations = [];
  const exemptFiles = new Set();
  for (const entry of exempt) {
    const file = entry?.file;
    if (typeof file !== "string" || typeof entry.reason !== "string" || entry.reason.trim().length < MIN_REASON_LENGTH) {
      violations.push({ kind: "exempt-invalid", file: String(file), detail: `needs a file and a reason of at least ${MIN_REASON_LENGTH} characters` });
      continue;
    }
    if (exemptFiles.has(file)) {
      violations.push({ kind: "exempt-invalid", file, detail: "is listed twice" });
      continue;
    }
    exemptFiles.add(file);
    if (!testFiles.includes(file)) violations.push({ kind: "exempt-missing", file });
    else if (runs.get(file).length) violations.push({ kind: "exempt-run", file, by: runs.get(file)[0] });
  }
  for (const file of testFiles) {
    if (!runs.get(file).length && !exemptFiles.has(file)) violations.push({ kind: "unrun", file });
  }
  for (const entry of realRuns) {
    const { file, needs, workflow, job, env } = entry ?? {};
    if (![file, needs, workflow, job, env].every((v) => typeof v === "string" && v !== "")) {
      violations.push({ kind: "real-run-invalid", file: String(file), detail: "needs file, needs, workflow, job and env" });
      continue;
    }
    if (!testFiles.includes(file)) {
      violations.push({ kind: "real-run-invalid", file, detail: "names a test file that does not exist" });
      continue;
    }
    const real = runs.get(file).some((r) => r.workflow === workflow && r.job === job && r.env.includes(env));
    if (!real) violations.push({ kind: "real-run-missing", file, needs, workflow, job, env });
  }
  return violations;
}

export function formatViolation(v) {
  switch (v.kind) {
    case "unrun":
      return `${v.file}: no workflow job runs this test file. Add it to a step in the job that has what it needs (most pure-Node script tests run in ci.yml verify-static), or list it in EXEMPT in scripts/ci/check-script-tests-run.mjs with the reason.`;
    case "exempt-invalid":
      return `EXEMPT entry ${v.file}: ${v.detail}`;
    case "exempt-missing":
      return `EXEMPT entry ${v.file}: the file does not exist. Remove the entry.`;
    case "exempt-run":
      return `EXEMPT entry ${v.file}: ${v.by.workflow} job ${v.by.job} runs it ("${v.by.step}"). Remove the entry.`;
    case "real-run-invalid":
      return `REAL_RUNS entry ${v.file}: ${v.detail}`;
    default:
      return `${v.file}: needs ${v.needs}, and ${v.workflow} job ${v.job} is recorded as the job that supplies it, but no step of that job runs the file with ${v.env} set. Without it the test skips, and a skip is not a pass.`;
  }
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

/** Every *.test.mjs directly under a TEST_DIRS directory, repo-relative, sorted. */
export function listTestFiles(root, dirs = TEST_DIRS) {
  const out = [];
  for (const dir of dirs) {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs)) {
      if (name.endsWith(".test.mjs")) out.push(`${dir}/${name}`);
    }
  }
  return out.sort();
}

function parseYamlFiles(files) {
  if (!files.length) return [];
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps([yaml.safe_load(open(p,encoding='utf-8')) for p in sys.argv[1:]],default=str))", ...files],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`cannot parse workflow YAML: ${res.stderr || res.error}`);
  return JSON.parse(res.stdout);
}

/** { fileName: parsedWorkflow } for every *.yml / *.yaml in dir. */
export function loadWorkflows(dir) {
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  const docs = parseYamlFiles(names.map((n) => path.join(dir, n)));
  return Object.fromEntries(names.map((n, i) => [n, docs[i]]));
}

/** { actionName: parsedAction } for every local composite action under dir. */
export function loadActions(dir) {
  const found = [];
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const file = ["action.yml", "action.yaml"].map((f) => path.join(dir, name, f)).find((f) => fs.existsSync(f));
    if (file) found.push([name, file]);
  }
  const docs = parseYamlFiles(found.map(([, file]) => file));
  return Object.fromEntries(found.map(([name], i) => [name, docs[i]]));
}

/** readScripts(dir) over the package.json files of a checkout, cached. */
export function packageScriptReader(root) {
  const cache = new Map();
  return (dir) => {
    if (!cache.has(dir)) {
      let scripts = null;
      try {
        scripts = JSON.parse(fs.readFileSync(path.join(root, dir, "package.json"), "utf8")).scripts ?? null;
      } catch {
        scripts = null;
      }
      cache.set(dir, scripts);
    }
    return cache.get(dir);
  };
}

/**
 * Scripts that launch package.json scripts themselves. run-all-audits.mjs
 * runs `pnpm <key>` for every gate in the GATES it exports (a gate may carry
 * its own command), which is how `pnpm release:gate` reaches audit:mutation.
 */
export async function loadRunners(root) {
  const rel = "scripts/run-all-audits.mjs";
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return {};
  const { GATES } = await import(pathToFileURL(abs).href);
  if (!Array.isArray(GATES)) throw new Error(`${rel} no longer exports a GATES array; update loadRunners`);
  return { [rel]: GATES.map((gate) => gate.command ?? `pnpm ${gate.key}`) };
}

export async function inspect(root = REPO_ROOT, { exempt = EXEMPT, realRuns = REAL_RUNS } = {}) {
  const testFiles = listTestFiles(root);
  const runs = collectRuns({
    workflows: loadWorkflows(path.join(root, ".github", "workflows")),
    actions: loadActions(path.join(root, ".github", "actions")),
    testFiles,
    readScripts: packageScriptReader(root),
    runners: await loadRunners(root),
  });
  return { testFiles, runs, violations: evaluate({ testFiles, runs, exempt, realRuns }) };
}

function printList({ testFiles, runs }, exempt) {
  const reasons = new Map(exempt.map((e) => [e.file, e.reason]));
  for (const file of testFiles) {
    const seen = new Set();
    const where = [];
    for (const r of runs.get(file)) {
      const label = `${r.workflow} ${r.job}${r.conditional ? " (conditional)" : ""}`;
      if (!seen.has(label)) where.push(label);
      seen.add(label);
    }
    const line = where.length ? where.join(", ") : reasons.has(file) ? `EXEMPT: ${reasons.get(file)}` : "NOT RUN";
    console.log(`${file}\n    ${line}`);
  }
}

async function main(argv) {
  let root = REPO_ROOT;
  let list = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") root = path.resolve(argv[++i]);
    else if (argv[i] === "--list") list = true;
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  // The committed lists describe this repository. Another checkout (the
  // fixtures in this check's own test) is judged without them.
  const lists = root === REPO_ROOT ? { exempt: EXEMPT, realRuns: REAL_RUNS } : { exempt: [], realRuns: [] };
  const result = await inspect(root, lists);
  if (list) printList(result, lists.exempt);
  for (const v of result.violations) {
    console.error(`::error title=script test not run (${v.kind})::${formatViolation(v)}`);
  }
  if (result.violations.length) {
    console.error(`[script-tests-run] ${result.violations.length} violation(s)`);
    return 1;
  }
  const exempted = lists.exempt.length ? `, ${lists.exempt.length} exempted with a reason` : "";
  console.log(`[script-tests-run] ${result.testFiles.length - lists.exempt.length} script test files are each run by a workflow job${exempted}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`::error title=script test coverage check crashed::${err.message}`);
      process.exit(1);
    },
  );
}
