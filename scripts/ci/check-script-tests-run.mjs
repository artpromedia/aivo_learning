#!/usr/bin/env node
// =============================================================================
// check-script-tests-run.mjs
// -----------------------------------------------------------------------------
// A script self-test that no job runs goes red without anyone seeing it. Five
// were found that way on one branch (staging-journeys-expected,
// copy-selector-ratchet, model-product-route, route-intent-contract-audit,
// workflow-postgres-tcp-health): each pinned a gate, each was failing, and no
// workflow had ever executed any of them.
//
// This check lists every scripts/**/__tests__/*.test.mjs, and every Python
// unittest file in those folders (test_*.py or *_test.py), and fails when one
// is not run on changes to main and is not on EXEMPT below. A file is run on
// changes to main when a step's `run:` block reaches it, the step blocks, and
// the step's workflow starts on a pull request into main or a push to main.
//
// A `run:` block reaches a file through
//   - `node ... --test <path>`, the path written out;
//   - `node ... --test <glob>`, quoted (Node expands it) or bare (the shell);
//   - `python3 -m unittest <path>`, the path written out, for a Python file;
//   - `pnpm <script>` / `pnpm run <script>` / `npm run <script>` for a script
//     of the root package.json whose command does either of the above, through
//     any chain of root scripts;
//   - `node scripts/run-all-audits.mjs`, which runs `pnpm <key>` for every
//     entry of its exported GATES (that is how audit:mutation is reached).
//
// What does not count, and why:
//   - A path in a comment, an `echo`, a `paths:` filter or a heredoc body.
//     Nothing executes it.
//   - A step or job with `continue-on-error: true`, or whose `if` is the
//     literal false. A red test there leaves the job green.
//   - A workflow that starts only on workflow_dispatch, schedule or
//     workflow_run, or on pull requests and pushes to other branches. A pull
//     request that breaks the test merges green, and the failure appears at
//     the next deploy or release instead. A reusable workflow counts when a
//     workflow that starts on changes to main calls it.
//   - A command behind `pnpm --filter`, or after a `cd` out of the repository
//     root, whose relative paths are not repository paths.
//   - `python3 -m unittest discover`, a dotted module name, or pytest. None of
//     them names a file, and a run that names no file cannot be followed.
//
// The check is static and conservative. `paths:` filters and `if:` conditions
// are not evaluated, so a step it accepts can still be skipped on a given pull
// request. A run it cannot follow (a path built from a variable, a test
// started from inside another script) is reported as missing: write the path
// out in the step, or exempt the file and say where it runs.
//
// It also holds two lists to their word:
//   - EXEMPT: an entry for a file that is run after all, or that no longer
//     exists, fails. An exemption that outlives its reason hides the next gap.
//   - SKIPS_WITHOUT: tests that skip when a tool or credential is absent. A
//     skip is not a pass, so each names the job that supplies the tool, and
//     the check fails when that job stops running the file or stops
//     mentioning the tool.
//
// Node builtins + python3/PyYAML for parsing (the repo's workflow-test
// convention, cf. check-reusable-workflow-permissions.mjs).
//
// Usage:
//   node scripts/ci/check-script-tests-run.mjs            # check, exit 1 on a gap
//   node scripts/ci/check-script-tests-run.mjs --report   # also print who runs what
// =============================================================================

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const SELF = "scripts/ci/check-script-tests-run.mjs";

// The branch whose pull requests and pushes must run every script test.
export const DEFAULT_BRANCH = "main";

/**
 * Script tests that are not run on changes to main, each with the reason.
 * Keep this short: the default for a new test is a step in a job (ci.yml
 * verify-static for a fast test that needs only Node), not an entry here.
 * "It is red" is not a reason; fix the test or the code it pins.
 *
 * { file: repository-relative path, reason: why not, and where it runs instead }
 */
export const EXEMPT = [];

/**
 * Tests that skip, or skip their decisive cases, when a tool or credential is
 * absent. Listing a file here excuses nothing: the file must still run on
 * changes to main. The entry records which job runs it WITH the tool, and the
 * check verifies that the job still runs the file in a blocking step and
 * still mentions `evidence` (an env key or step text of that job). Any other
 * job that runs the file reports a skip, and a skip proves nothing.
 *
 * { file, needs, job: "<workflow file>:<job id>", evidence }
 */
export const SKIPS_WITHOUT = [
  // The canary scans need the pinned gitleaks binary. ci.yml verify-static
  // runs this file too, for the config-shape cases, and skips the canaries.
  {
    file: "scripts/ci/__tests__/gitleaks-config.test.mjs",
    needs: "GITLEAKS_BIN (the pinned gitleaks binary)",
    job: "gitleaks.yml:scan",
    evidence: "GITLEAKS_BIN",
  },
  // The dry-run reconciliation case needs a migrated Postgres.
  {
    file: "scripts/__tests__/reconcile-mastery-authority.test.mjs",
    needs: "AIVO_CC08_RECONCILE_DATABASE_URL (a migrated Postgres)",
    job: "ci.yml:model-program-integration",
    evidence: "AIVO_CC08_RECONCILE_DATABASE_URL",
  },
  // The real restore drills need PostgreSQL 15 binaries, and three of them
  // pgBackRest as well. release-gate installs both and sets
  // AIVO_REQUIRE_RESTORE_DRILL_TESTS=1, which turns a missing prerequisite
  // from a skip into a failure.
  ...[
    ["scripts/ci/__tests__/verify-restore-real-postgres.test.mjs", "PostgreSQL server binaries"],
    ["scripts/ci/__tests__/verify-restore-pgbackrest-c08-probe.test.mjs", "pgbackrest and PostgreSQL server binaries"],
    ["scripts/ci/__tests__/verify-restore-c08-verify2-probe.test.mjs", "pgbackrest and PostgreSQL server binaries"],
    ["scripts/ci/__tests__/verify-restore-c08-verify3-probe.test.mjs", "pgbackrest and PostgreSQL server binaries"],
  ].map(([file, needs]) => ({ file, needs, job: "ci.yml:release-gate", evidence: "AIVO_REQUIRE_RESTORE_DRILL_TESTS" })),
  // These three probes run their refusal cases against a fake pgbackrest
  // anywhere. Their ground-truth assertion, that the real pgBackRest resolves
  // the repository path the way the script assumes, runs only when the binary
  // is installed, and nothing reports its absence. release-gate installs it
  // and prints its version.
  ...[4, 5, 6].map((n) => ({
    file: `scripts/ci/__tests__/verify-restore-c08-verify${n}-probe.test.mjs`,
    needs: "pgbackrest (the comparison against the real binary)",
    job: "ci.yml:release-gate",
    evidence: "pgbackrest version",
  })),
];

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

/** A Node test file: `node --test` runs it. */
const NODE_TEST = /\/__tests__\/[^/]+\.test\.mjs$/;
/** A Python unittest file, by the names unittest and pytest collect: `python3 -m unittest` runs it. */
const PYTHON_TEST = /\/__tests__\/(test_[^/]+|[^/]+_test)\.py$/;

/**
 * Every scripts/**\/__tests__/*.test.mjs and every Python unittest file in
 * those folders, repository-relative with forward slashes, sorted.
 */
export function listScriptTests(repoRoot) {
  const out = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(repoRoot, rel), { withFileTypes: true })) {
      if (entry.name === "node_modules") continue;
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && (NODE_TEST.test(child) || PYTHON_TEST.test(child))) out.push(child);
    }
  };
  if (fs.existsSync(path.join(repoRoot, "scripts"))) walk("scripts");
  return out.sort();
}

/** { fileName: parsedWorkflow } for every *.yml / *.yaml in dir, parsed in one python3 process. */
export function loadWorkflows(dir) {
  const program = [
    "import json, os, sys, yaml",
    "d = sys.argv[1]",
    "names = sorted(n for n in os.listdir(d) if n.endswith(('.yml', '.yaml')))",
    "print(json.dumps({n: yaml.safe_load(open(os.path.join(d, n), encoding='utf-8')) for n in names}))",
  ].join("\n");
  const res = spawnSync(PYTHON, ["-c", program, dir], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (res.status !== 0) throw new Error(`cannot parse the workflows in ${dir}: ${res.stderr || res.error}`);
  return JSON.parse(res.stdout);
}

// ---------------------------------------------------------------------------
// Shell reading
// ---------------------------------------------------------------------------

/**
 * Drop what is not a command: heredoc bodies and full-line comments. Join
 * `\`-continued lines so one command is one line.
 */
function stripNonCommands(text) {
  const kept = [];
  let heredocEnd = null;
  for (const line of String(text).replace(/\r\n/g, "\n").split("\n")) {
    if (heredocEnd !== null) {
      if (line.trim() === heredocEnd) heredocEnd = null;
      continue;
    }
    if (/^\s*#/.test(line)) continue;
    // `<<EOF`, not a here-string (`<<<`) and not a shift inside `$(( ))`.
    const heredoc = line.includes("((") ? null : line.match(/(?<!<)<<(?!<)-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (heredoc) heredocEnd = heredoc[2];
    kept.push(line);
  }
  return kept.join("\n").replace(/\\\n/g, " ");
}

const OPERATORS = ["&&", "||", ";", "|", "&", "(", ")", "\n"];

/**
 * Words and operators of a shell text. Quotes group and are removed, a `#`
 * that starts a word comments out the rest of its line, and nothing is
 * expanded. Enough to see which program a command runs and with which
 * arguments, which is all this check asks of it.
 */
function tokenize(text) {
  const tokens = [];
  let word = null;
  const flush = () => {
    if (word !== null) tokens.push({ word });
    word = null;
  };
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === "'" || ch === '"') {
      let stop = i + 1;
      // Inside double quotes a backslash keeps the next character, quote included.
      while (stop < text.length && text[stop] !== ch) stop += ch === '"' && text[stop] === "\\" ? 2 : 1;
      word = (word ?? "") + text.slice(i + 1, stop);
      i = stop + 1;
      continue;
    }
    if (ch === "#" && word === null) {
      const eol = text.indexOf("\n", i);
      i = eol === -1 ? text.length : eol;
      continue;
    }
    if (ch === " " || ch === "\t") {
      flush();
      i += 1;
      continue;
    }
    const op = OPERATORS.find((o) => text.startsWith(o, i));
    if (op) {
      flush();
      tokens.push({ op });
      i += op.length;
      continue;
    }
    word = (word ?? "") + ch;
    i += 1;
  }
  flush();
  return tokens;
}

// The checkout root, as a step can spell it.
const WORKSPACE = /^(\$\{\{\s*github\.workspace\s*\}\}|\$\{?GITHUB_WORKSPACE\}?)(?=\/|$)/;

/** `dir` taken from `cwd`, repository-relative; null when it is absolute, computed or outside the repository. */
function joinDir(cwd, dir) {
  const fromRoot = WORKSPACE.test(dir);
  const rel = fromRoot ? `.${dir.replace(WORKSPACE, "")}` : dir;
  const base = fromRoot ? "." : cwd;
  if (base === null || /^[/~]|\$/.test(rel)) return null;
  const joined = path.posix.normalize(path.posix.join(base, rel));
  return joined.startsWith("..") ? null : joined.replace(/\/$/, "") || ".";
}

// Words that stand before a program without changing which program runs.
const BEFORE_PROGRAM = new Set([
  "if", "then", "else", "elif", "do", "while", "until", "!", "{",
  "time", "exec", "command", "env", "nice", "nohup", "timeout", "xvfb-run", "corepack",
]);

/** The program of a simple command and its arguments, without VAR=value prefixes and wrappers. */
function programAndArgs(words) {
  let i = 0;
  while (i < words.length) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) i += 1;
    else if (BEFORE_PROGRAM.has(words[i])) {
      i += 1;
      // A wrapper's own options and duration (timeout -k 5 60 node ...).
      while (i < words.length && (words[i].startsWith("-") || /^\d+(\.\d+)?[smhd]?$/.test(words[i]))) i += 1;
    } else break;
  }
  return words.slice(i);
}

/**
 * The simple commands of a shell text, each with the directory it runs in:
 * [{ words, cwd }], `words[0]` the program. `cwd` is repository-relative
 * ("." at the root) or null when a `cd` went somewhere this reader does not
 * follow. A subshell's `cd` ends with the subshell.
 */
export function simpleCommands(text, startDir = ".") {
  const commands = [];
  const saved = [];
  let cwd = startDir;
  let pending = [];
  const end = () => {
    const words = programAndArgs(pending);
    pending = [];
    if (!words.length) return;
    if (words[0] === "cd") cwd = words[1] ? joinDir(cwd, words[1]) : null;
    else commands.push({ words, cwd });
  };
  for (const token of tokenize(stripNonCommands(text))) {
    if (token.word !== undefined) {
      pending.push(token.word);
      continue;
    }
    end();
    if (token.op === "(") saved.push(cwd);
    else if (token.op === ")" && saved.length) cwd = saved.pop();
  }
  end();
  return commands;
}

/** A path or branch glob as a RegExp: `*` stays inside a segment, `**` crosses segments. */
function globToRegExp(glob) {
  let source = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*" && glob[i + 1] === "*") {
      const slash = glob[i + 2] === "/";
      source += slash ? "(?:.*/)?" : ".*";
      i += slash ? 2 : 1;
    } else if (ch === "*") source += "[^/]*";
    else if (ch === "?") source += "[^/]";
    else source += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

const PACKAGE_MANAGERS = new Set(["pnpm", "npm", "yarn"]);
// node --test cannot run a Python file, so it is never credited with one.
const isPython = (file) => file.endsWith(".py");
// python, python3, python3.11, with or without a directory in front.
const PYTHON_PROGRAM = /^(?:.*\/)?python(?:3(?:\.\d+)?)?$/;
// Flags that point a package-manager command at another package or directory.
const ELSEWHERE = /^(--filter|-F|--dir|-C|--prefix|--cwd|-r|--recursive)(=|$)/;

/**
 * The script tests a shell text runs from `cwd`: [{ file, via }].
 *
 * context: { tests: Set<path>, packageScripts: { name: command },
 *            indirect: { scriptPath: [root script names that script runs] } }
 */
export function testsRunBy(text, context, cwd = ".", chain = []) {
  const found = [];
  const via = (how) => [...chain, how].join(" -> ");
  const followScript = (name, hops) => {
    if (!Object.hasOwn(context.packageScripts, name) || chain.includes(`pnpm ${name}`)) return;
    found.push(...testsRunBy(context.packageScripts[name], context, ".", [...chain, ...hops, `pnpm ${name}`]));
  };

  for (const command of simpleCommands(text, cwd)) {
    if (command.cwd === null) continue;
    const [program, ...args] = command.words;
    const resolve = (arg) => path.posix.normalize(path.posix.join(command.cwd, arg));

    if (PACKAGE_MANAGERS.has(program)) {
      if (args.some((a) => ELSEWHERE.test(a))) continue;
      const name = args.find((a) => !a.startsWith("-") && a !== "run" && a !== "run-script");
      // A root script resolves only from the root; elsewhere the name belongs to another package.json.
      if (name && command.cwd === ".") followScript(name, []);
      continue;
    }

    // python3 -m unittest <file.py>...: each file written out is a run.
    // `discover` and a dotted module name name no file, so they credit none.
    if (PYTHON_PROGRAM.test(program)) {
      const module = args.indexOf("-m");
      if (module !== -1 && args[module + 1] === "unittest") {
        for (const arg of args.slice(module + 2)) {
          if (arg.startsWith("-")) continue;
          const target = resolve(arg);
          if (context.tests.has(target)) found.push({ file: target, via: via("path") });
        }
      }
      continue;
    }

    if (program !== "node" && !program.endsWith("/node")) continue;

    if (args.includes("--test")) {
      for (const arg of args) {
        if (arg.startsWith("-")) continue;
        const target = resolve(arg);
        if (/[*?]/.test(target)) {
          const pattern = globToRegExp(target);
          for (const file of context.tests) if (!isPython(file) && pattern.test(file)) found.push({ file, via: via(`glob ${target}`) });
        } else if (context.tests.has(target) && !isPython(target)) {
          found.push({ file: target, via: via("path") });
        }
      }
      continue;
    }

    const script = args.find((a) => !a.startsWith("-"));
    const names = script ? context.indirect[resolve(script)] : undefined;
    const hop = names ? `node ${resolve(script)}` : null;
    if (names && !chain.includes(hop)) for (const name of names) followScript(name, [hop]);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Workflows
// ---------------------------------------------------------------------------

const isLiteralFalse = (value) => value === false || /^\s*(\$\{\{\s*)?false(\s*\}\})?\s*$/.test(String(value));

/** The workflow's `on` value. PyYAML turns the bare key `on` into the boolean true. */
const onOf = (wf) => wf?.on ?? wf?.true ?? wf?.[true];

function triggerNames(wf) {
  const on = onOf(wf);
  if (!on) return [];
  if (typeof on === "string") return [on];
  return Array.isArray(on) ? on : Object.keys(on);
}

const CHANGE_EVENTS = new Set(["pull_request", "pull_request_target", "push", "merge_group"]);

/** Does this event's filter let a pull request into, or a push to, the default branch through? */
function reachesDefaultBranch(event, filter) {
  if (!filter || typeof filter !== "object") return true;
  const matches = (patterns) => {
    let hit = false;
    for (const p of patterns) {
      if (String(p).startsWith("!")) hit = hit && !globToRegExp(String(p).slice(1)).test(DEFAULT_BRANCH);
      else hit = hit || globToRegExp(String(p)).test(DEFAULT_BRANCH);
    }
    return hit;
  };
  if (Array.isArray(filter.branches)) return matches(filter.branches);
  if (Array.isArray(filter["branches-ignore"])) return !matches(filter["branches-ignore"]);
  // `push` with only a tag filter starts on tags, never on a branch.
  return !(event === "push" && (filter.tags || filter["tags-ignore"]));
}

function localTarget(uses) {
  const m = typeof uses === "string" && uses.match(/^\.\/\.github\/workflows\/([^@/]+\.ya?ml)$/);
  return m ? m[1] : null;
}

/**
 * Workflow files that a pull request into the default branch, or a push to
 * it, starts: directly, or as a reusable workflow called from one that does.
 */
export function workflowsStartedByChanges(workflows) {
  const started = new Set();
  for (const [name, wf] of Object.entries(workflows)) {
    const on = onOf(wf);
    const direct =
      on && typeof on === "object" && !Array.isArray(on)
        ? Object.entries(on).some(([event, filter]) => CHANGE_EVENTS.has(event) && reachesDefaultBranch(event, filter))
        : triggerNames(wf).some((event) => CHANGE_EVENTS.has(event));
    if (direct) started.add(name);
  }
  for (let grew = true; grew; ) {
    grew = false;
    for (const name of [...started]) {
      for (const job of Object.values(workflows[name]?.jobs ?? {})) {
        const target = localTarget(job?.uses);
        if (target && workflows[target] && !started.has(target)) {
          started.add(target);
          grew = true;
        }
      }
    }
  }
  return started;
}

/**
 * Every (workflow, job, step) that runs a script test:
 * Map<file, [{ workflow, job, step, via, blocking, onChange, triggers }]>.
 *   blocking  false under `continue-on-error: true` on the step or its job
 *   onChange  the workflow starts on a pull request into / push to the default branch
 */
export function collectRuns(workflows, context) {
  const runs = new Map();
  const started = workflowsStartedByChanges(workflows);
  for (const [workflow, wf] of Object.entries(workflows)) {
    const wfDir = wf?.defaults?.run?.["working-directory"];
    for (const [jobId, job] of Object.entries(wf?.jobs ?? {})) {
      if (!job || (job.if !== undefined && isLiteralFalse(job.if))) continue;
      const jobDir = job.defaults?.run?.["working-directory"] ?? wfDir ?? ".";
      (job.steps ?? []).forEach((step, index) => {
        if (typeof step?.run !== "string") return;
        if (step.if !== undefined && isLiteralFalse(step.if)) return;
        if (step.shell !== undefined && !/^(ba)?sh\b/.test(String(step.shell))) return;
        const cwd = joinDir(".", String(step["working-directory"] ?? jobDir));
        if (cwd === null) return;
        const seen = new Set();
        for (const hit of testsRunBy(step.run, context, cwd)) {
          if (seen.has(hit.file)) continue;
          seen.add(hit.file);
          if (!runs.has(hit.file)) runs.set(hit.file, []);
          runs.get(hit.file).push({
            workflow,
            job: jobId,
            step: step.name ?? `step ${index + 1}`,
            via: hit.via,
            blocking: job["continue-on-error"] !== true && step["continue-on-error"] !== true,
            onChange: started.has(workflow),
            triggers: triggerNames(wf),
          });
        }
      });
    }
  }
  return runs;
}

/** Everything in a job that can show a tool or credential is present: env, services, container, steps. */
function jobText(wf, jobId) {
  const job = wf?.jobs?.[jobId];
  if (!job) return null;
  return JSON.stringify([wf.env ?? {}, job.env ?? {}, job.services ?? {}, job.container ?? {}, job.steps ?? []]);
}

/**
 * Violations of the rule, each { kind, file, message }:
 *   unrun            no blocking step runs the file on changes to main, and it is not exempt
 *   exempt-run       the file is exempt, but it is run on changes to main
 *   exempt-missing   an exemption names a file that does not exist
 *   exempt-reason    an exemption carries no reason, or is listed twice
 *   skips-missing    a SKIPS_WITHOUT entry names a file that does not exist
 *   skips-job        the job a SKIPS_WITHOUT entry names is gone or no longer runs the file
 *   skips-evidence   that job no longer mentions the tool
 */
export function findViolations({ tests, runs, workflows, exempt = EXEMPT, skipsWithout = SKIPS_WITHOUT }) {
  const violations = [];
  const known = new Set(tests);
  const exemptFiles = new Set(exempt.map((e) => e.file));
  const jobsOf = (list) => [...new Set(list.map((r) => `${r.workflow}:${r.job}`))].join(", ");
  const covering = (file) => (runs.get(file) ?? []).filter((r) => r.blocking && r.onChange);

  for (const file of tests) {
    if (covering(file).length || exemptFiles.has(file)) continue;
    const all = runs.get(file) ?? [];
    const elsewhere = all.filter((r) => r.blocking && !r.onChange);
    const advisory = all.filter((r) => !r.blocking);
    let message;
    if (elsewhere.length) {
      const events = [...new Set(elsewhere.flatMap((r) => r.triggers))].join(", ");
      message = `only ${jobsOf(elsewhere)} runs this file, and its workflow (on: ${events}) does not start on a pull request into ${DEFAULT_BRANCH} or a push to ${DEFAULT_BRANCH}. A change that breaks the test merges green.`;
    } else if (advisory.length) {
      message = `only ${jobsOf(advisory)} runs this file, under continue-on-error, so a red test leaves the job green.`;
    } else {
      message = "no workflow job runs this file.";
    }
    violations.push({
      kind: "unrun",
      file,
      message: `${message} Run it in a blocking step of a job that starts on changes to ${DEFAULT_BRANCH} (ci.yml verify-static for a fast test that needs only Node), or add it to EXEMPT in ${SELF} with the reason.`,
    });
  }

  const listed = new Set();
  for (const entry of exempt) {
    if (listed.has(entry.file)) violations.push({ kind: "exempt-reason", file: entry.file, message: "listed twice in EXEMPT." });
    listed.add(entry.file);
    if (!String(entry.reason ?? "").trim()) {
      violations.push({ kind: "exempt-reason", file: entry.file, message: "exempt without a reason. Say why it is not run on changes and where it runs instead." });
    }
    if (!known.has(entry.file)) {
      violations.push({ kind: "exempt-missing", file: entry.file, message: "exempt, but the file does not exist. Remove the entry." });
    } else if (covering(entry.file).length) {
      violations.push({ kind: "exempt-run", file: entry.file, message: `exempt, but ${jobsOf(covering(entry.file))} runs it. Remove the entry.` });
    }
  }

  for (const entry of skipsWithout) {
    const [workflow, jobId] = String(entry.job ?? "").split(":");
    const label = `skips without ${entry.needs}`;
    if (!known.has(entry.file)) {
      violations.push({ kind: "skips-missing", file: entry.file, message: `listed in SKIPS_WITHOUT, but the file does not exist. Remove the entry.` });
      continue;
    }
    const text = jobText(workflows[workflow], jobId);
    const runsThere = (runs.get(entry.file) ?? []).some((r) => r.blocking && r.workflow === workflow && r.job === jobId);
    if (text === null || !runsThere) {
      const why = text === null ? "does not exist" : "no longer runs it in a blocking step";
      violations.push({ kind: "skips-job", file: entry.file, message: `${label}, and ${entry.job}, named as the job that supplies it, ${why}. Every other job reports a skip, which proves nothing.` });
      continue;
    }
    if (!entry.evidence || !text.includes(entry.evidence)) {
      violations.push({ kind: "skips-evidence", file: entry.file, message: `${label}, and ${entry.job} no longer mentions ${JSON.stringify(entry.evidence ?? "")}, so the test would skip there too.` });
    }
  }
  return violations;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

/** Root scripts that scripts/run-all-audits.mjs runs as `pnpm <key>`, read from its exported GATES. */
async function auditGateScripts(repoRoot) {
  const file = path.join(repoRoot, "scripts", "run-all-audits.mjs");
  if (!fs.existsSync(file)) return {};
  const { GATES } = await import(pathToFileURL(file).href);
  return { "scripts/run-all-audits.mjs": GATES.map((gate) => gate.key) };
}

/** Everything findViolations needs, read from a checkout: { tests, workflows, runs }. */
export async function loadState(repoRoot) {
  const tests = listScriptTests(repoRoot);
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  const context = {
    tests: new Set(tests),
    packageScripts: pkg.scripts ?? {},
    indirect: await auditGateScripts(repoRoot),
  };
  const workflows = loadWorkflows(path.join(repoRoot, ".github", "workflows"));
  return { tests, workflows, runs: collectRuns(workflows, context) };
}

/** One GitHub annotation per violation, attached to the test file. */
export function formatViolation(v) {
  return `::error file=${v.file},title=script-tests-run (${v.kind})::${v.file}: ${v.message}`;
}

/** Who runs each file, one line per job: the answer to "where does this test run?". */
export function formatReport(tests, runs) {
  const lines = [];
  for (const file of tests) {
    const jobs = (runs.get(file) ?? []).map((r) => {
      const notes = [r.blocking ? null : "continue-on-error", r.onChange ? null : `not on changes to ${DEFAULT_BRANCH}`].filter(Boolean);
      return `    ${r.workflow}:${r.job} via ${r.via}${notes.length ? ` (${notes.join("; ")})` : ""}`;
    });
    lines.push(file, ...(jobs.length ? new Set(jobs) : ["    (no job)"]));
  }
  return lines.join("\n");
}

async function main(argv) {
  const unknown = argv.find((a) => a !== "--report");
  if (unknown) throw new Error(`unknown argument ${unknown}`);
  const state = await loadState(REPO_ROOT);
  if (argv.includes("--report")) console.log(formatReport(state.tests, state.runs));
  const violations = findViolations(state);
  for (const v of violations) console.error(formatViolation(v));
  if (violations.length) {
    console.error(`[script-tests-run] ${violations.length} violation(s) across ${state.tests.length} script test file(s)`);
    return 1;
  }
  console.log(
    `[script-tests-run] ${state.tests.length} script test file(s): ${state.tests.length - EXEMPT.length} run on changes to ${DEFAULT_BRANCH}, ${EXEMPT.length} exempt with a reason`,
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`::error title=script-tests-run check crashed::${err.message}`);
      process.exit(1);
    },
  );
}
