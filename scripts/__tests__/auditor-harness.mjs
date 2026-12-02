/**
 * Shared harness for the auditor tests (not a test file itself).
 *
 * An auditor test never writes into the checkout. It builds a small root in a
 * scratch directory under os.tmpdir(), plants its files there and points the
 * auditor at that root with --repo. Other test files scan the checkout while
 * this one runs (node --test runs files concurrently), so a file planted in
 * the real tree, even for a moment, can fail an unrelated test, and a killed
 * run would leave it behind to be committed.
 *
 *   createScratch(prefix)        scratch directory, removed in an `after` hook
 *   plantRoot(scratch, files)    fresh audit root inside it
 *   plant(root, rel, contents)   one file inside a root
 *   plantCopy(root, rel)         a file or directory copied from the checkout
 *   installAuditor(root, script) copy an auditor so `root` is its default root
 *   runAuditor(script, opts)     run with --json, return { code, report, ... }
 *   testRepoOption(spec)         the --repo contract every auditor shares
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Is `target` the directory `dir` or a path inside it? */
function isInside(dir, target) {
  const rel = path.relative(dir, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

// ---------------------------------------------------------------------------
// Scratch directories.
// ---------------------------------------------------------------------------
const scratchDirs = new Set();

/**
 * Create a scratch directory with fs.mkdtemp under os.tmpdir(), removed in an
 * `after` hook whether the tests pass or fail. Call it at the top level of a
 * test file, where the hook covers every test in the file.
 *
 * An interrupt that kills the process skips the hook. What it leaves behind
 * is this directory in os.tmpdir(), never a file in the checkout. A signal
 * handler would not tidy that up: the tests block in spawnSync, so a handler
 * runs only once the file has finished, and until then it keeps Ctrl-C from
 * stopping the file.
 */
export function createScratch(prefix) {
  const tmp = os.tmpdir();
  assert.ok(
    !isInside(REPO_ROOT, tmp),
    `the scratch directory must be outside the checkout, but os.tmpdir() is ${tmp} (is TMPDIR set to a path inside the repository?)`,
  );
  const dir = fs.mkdtempSync(path.join(tmp, `${prefix}-`));
  scratchDirs.add(dir);
  after(() => {
    scratchDirs.delete(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

/** Write one file under an audit root. Refuses any path outside a scratch directory. */
export function plant(root, rel, contents) {
  const abs = path.resolve(root, rel);
  assert.ok(isInside(root, abs), `${rel} escapes the audit root ${root}`);
  assert.ok(
    [...scratchDirs].some((dir) => isInside(dir, abs)),
    `refusing to write ${abs}: auditor tests only write inside their scratch directory`,
  );
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, contents, "utf8");
  return abs;
}

/**
 * Copy a file or a directory of the checkout to the same relative path under
 * an audit root. Same refusal as plant(): the destination is inside a scratch
 * directory or nothing is written.
 */
export function plantCopy(root, rel) {
  const abs = path.resolve(root, rel);
  assert.ok(isInside(root, abs), `${rel} escapes the audit root ${root}`);
  assert.ok(
    [...scratchDirs].some((dir) => isInside(dir, abs)),
    `refusing to write ${abs}: auditor tests only write inside their scratch directory`,
  );
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, rel), abs, { recursive: true });
  return abs;
}

/** Create a fresh audit root inside `scratch`. `files` maps a relative path to its contents. */
export function plantRoot(scratch, files = {}) {
  const root = fs.mkdtempSync(path.join(scratch, "root-"));
  for (const [rel, contents] of Object.entries(files)) plant(root, rel, contents);
  return root;
}

/** What every auditor with a --repo option imports, relative to scripts/. */
const SHARED_IMPORTS = ["ci/audit-root.mjs"];

/**
 * Copy an auditor into `<root>/scripts/`, with the --repo helper and the
 * other modules it imports (`imports`, relative to scripts/). An auditor's
 * default root is the parent of its own directory, so the copy audits `root`
 * when run without --repo. Returns the path of the copy.
 */
export function installAuditor(root, script, imports = []) {
  for (const rel of [script, ...SHARED_IMPORTS, ...imports]) {
    plant(root, path.join("scripts", rel), fs.readFileSync(path.join(REPO_ROOT, "scripts", rel), "utf8"));
  }
  return path.join(root, "scripts", script);
}

// ---------------------------------------------------------------------------
// Runner.
// ---------------------------------------------------------------------------

/**
 * Run an auditor with --json and never throw on a non-zero exit.
 *
 *   script  auditor file name under scripts/, or an absolute path to a copy
 *   repo    passed as `--repo <repo>`; omitted, the auditor uses its default
 *   args    extra arguments, appended as given
 *   env     merged over process.env
 *
 * `report` is the parsed JSON document, or null when stdout is not one (a
 * crash or a usage error). An auditor that exits non-zero without a report
 * has not detected anything.
 */
export function runAuditor(script, { repo = null, args = [], cwd = REPO_ROOT, env = null } = {}) {
  const file = path.isAbsolute(script) ? script : path.join(REPO_ROOT, "scripts", script);
  const res = spawnSync(
    process.execPath,
    [file, "--json", ...(repo === null ? [] : ["--repo", repo]), ...args],
    { cwd, encoding: "utf8", env: env ? { ...process.env, ...env } : process.env, maxBuffer: 64 * 1024 * 1024 },
  );
  let report = null;
  try {
    report = JSON.parse(res.stdout);
  } catch {
    /* not a report */
  }
  const stdout = res.stdout ?? "";
  const stderr = res.stderr ?? "";
  return { code: res.status, signal: res.signal, report, stdout, stderr, output: `${stdout}${stderr}` };
}

/** The findings of `run` reported for `file` (a path relative to the audited root). */
export function findingsAt(run, file) {
  return (run.report?.findings ?? []).filter((f) => f.file === file);
}

/** The .sweep/findings-*.json documents an auditor wrote under `root`. */
function writtenReports(root) {
  const dir = path.join(root, ".sweep");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")));
}

// ---------------------------------------------------------------------------
// The --repo contract, the same for every auditor that takes the option.
// ---------------------------------------------------------------------------

/**
 * Register the tests of an auditor's --repo option.
 *
 *   script     auditor file name under scripts/
 *   imports    modules the auditor imports, relative to scripts/
 *   seed       files the auditor needs to pass on an otherwise empty root
 *   violation  { rel, contents, message }: one file the auditor must report,
 *              and a RegExp its finding message matches
 *
 * Each test runs a copy of the auditor installed in a scratch root, so both
 * the default root and the --repo root are planted trees.
 */
export function testRepoOption({ script, imports = [], seed = {}, violation }) {
  const name = path.basename(script, ".mjs");
  const scratch = createScratch(`${name}-repo-option`);
  const reported = (run) => findingsAt(run, violation.rel).filter((f) => violation.message.test(f.message));

  test(`${name}: without --repo it audits the tree the script sits in`, () => {
    const home = plantRoot(scratch, { ...seed, [violation.rel]: violation.contents });
    const auditor = installAuditor(home, script, imports);

    // The cwd is deliberately not the root: the default comes from the script's location.
    const run = runAuditor(auditor, { cwd: scratch });

    assert.equal(run.code, 1, run.output);
    assert.equal(reported(run).length, 1, run.output);
    assert.deepEqual(writtenReports(home), [run.report], "the report is written under the default root");
  });

  test(`${name}: --repo <dir> audits that tree and leaves the default one alone`, () => {
    const home = plantRoot(scratch, { ...seed, [violation.rel]: violation.contents });
    const auditor = installAuditor(home, script, imports);
    const other = plantRoot(scratch, seed);

    // The default root holds a violation; the --repo root is clean.
    const clean = runAuditor(auditor, { repo: other, cwd: scratch });
    assert.equal(clean.code, 0, clean.output);
    assert.deepEqual(clean.report?.findings, [], clean.output);
    assert.deepEqual(writtenReports(other), [clean.report], "the report is written under the --repo root");
    assert.equal(fs.existsSync(path.join(home, ".sweep")), false, "nothing is written under the default root");

    // A violation in the --repo root is reported, with a path relative to it.
    // The directory is given relative to the cwd here.
    plant(other, violation.rel, violation.contents);
    const dirty = runAuditor(auditor, { repo: path.relative(scratch, other), cwd: scratch });
    assert.equal(dirty.code, 1, dirty.output);
    assert.equal(reported(dirty).length, 1, dirty.output);
    assert.deepEqual(writtenReports(other), [dirty.report]);
    assert.equal(fs.existsSync(path.join(home, ".sweep")), false, "nothing is written under the default root");
  });

  test(`${name}: --repo without an existing directory is a usage error, not a pass`, () => {
    const home = plantRoot(scratch, seed);
    const auditor = installAuditor(home, script, imports);
    const notADirectory = plant(home, "a-file.txt", "not a directory\n");

    for (const args of [["--repo"], ["--repo", path.join(home, "missing")], ["--repo", notADirectory]]) {
      const run = runAuditor(auditor, { args, cwd: scratch });
      assert.equal(run.code, 2, `${args.join(" ")}: ${run.output}`);
      // The two messages of scripts/ci/audit-root.mjs: no value, or a value
      // that is not a directory.
      assert.match(run.stderr, /--repo (needs a directory|.+: not a directory)/);
      assert.equal(run.report, null, "no scan ran");
    }
    assert.equal(fs.existsSync(path.join(home, ".sweep")), false, "no report is written");
  });
}
