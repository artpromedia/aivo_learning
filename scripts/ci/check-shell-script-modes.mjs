#!/usr/bin/env node
/**
 * check-shell-script-modes.mjs — CI gate: shell scripts meant to be executed
 * are committed executable (T9).
 *
 * WHY: a `.sh` committed 100644 works only while every caller writes
 * `bash path/to/x.sh`. The first operator, runbook or workflow that runs
 * `./path/to/x.sh` gets "Permission denied" (scripts/deploy/configure-pagerduty.sh
 * and eight other scripts/ files were committed that way). The git index mode
 * is what a checkout gets, so the index mode is what this gate reads.
 *
 * SCOPE (TRACKED files only, `git ls-files -s`):
 *   - every `.sh` under scripts/ (the repository's executable-script tree);
 *   - every tracked `.sh` outside docs/ whose first line is `#!` (an
 *     interpreter line declares a script meant to be run: operator scripts
 *     such as infra/backup/set-hetzner-s3-secret.sh and pod start commands
 *     such as ml/distill/run_session1_serving.sh). docs/ holds archived
 *     evidence copies, which are records, not tools, and stay as committed;
 *   - every tracked `.sh` that a workflow (.github/workflows/*.yml|yaml) or a
 *     package script (the "scripts" block of any tracked package.json) names.
 *     Workflow paths resolve against the repository root (a
 *     `${GITHUB_WORKSPACE}/` or `./` prefix is dropped); package-script paths
 *     resolve against that package.json's directory.
 *
 * RULES
 *   SH-NOT-EXECUTABLE   an in-scope `.sh` whose index mode is not 100755   → P0
 *   SH-NO-SHEBANG       an in-scope `.sh` whose first line is not `#!`
 *                       (an executable without an interpreter line runs
 *                       under whatever shell happens to exec it)            → P0
 *
 * MODES
 *   (default)     run the self-test, then scan the repository; write
 *                 .sweep/findings-check-shell-script-modes.json (house findings
 *                 shape, read by scripts/run-all-audits.mjs); exit 1 on any
 *                 finding or on a broken detector (fails closed).
 *   --self-test   build throw-away git repos with planted violations and
 *                 controls; every rule must fire exactly where expected.
 *   --json        print findings as JSON.   --repo <dir>  scan another checkout.
 *
 * Fix a finding with `git update-index --chmod=+x <path>` (or chmod +x and
 * re-add), and give the file a `#!/usr/bin/env bash` line.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const SCRIPT_NAME = "check-shell-script-modes";
const FINDINGS_REL = path.join(".sweep", "findings-check-shell-script-modes.json");

/** Matches a `.sh` path token inside a command line. */
const SH_TOKEN_RE = /[A-Za-z0-9_${}./-]+\.sh\b/g;

/** Normalize a path token found in a workflow or package script. */
export function normalizeToken(token) {
  let t = token.replace(/^\$\{\{\s*github\.workspace\s*\}\}\//, "").replace(/^\$\{?GITHUB_WORKSPACE\}?\//, "");
  if (t.includes("$")) return null; // a path built from a variable cannot be resolved statically
  while (t.startsWith("./")) t = t.slice(2);
  return t;
}

/** Every `.sh` path token in a text, normalized (unresolvable tokens dropped). */
export function shTokens(text) {
  const out = new Set();
  for (const m of String(text).matchAll(SH_TOKEN_RE)) {
    const n = normalizeToken(m[0]);
    if (n) out.add(n);
  }
  return [...out];
}

/**
 * Pure core. `entries`: [{ path, mode, firstLine }] for every tracked `.sh`.
 * `referenced`: repo-relative paths named by workflows / package scripts.
 */
export function evaluate(entries, referenced = []) {
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const scope = new Set(
    entries
      .filter((e) => e.path.startsWith("scripts/") || (!e.path.startsWith("docs/") && String(e.firstLine ?? "").startsWith("#!")))
      .map((e) => e.path),
  );
  for (const r of referenced) if (byPath.has(r)) scope.add(r);
  const findings = [];
  for (const p of [...scope].sort()) {
    const e = byPath.get(p);
    if (e.mode !== "100755") {
      findings.push({ code: "SH-NOT-EXECUTABLE", severity: "P0", message: `${p} is committed ${e.mode}; a script that is run must be 100755 (git update-index --chmod=+x ${p})`, evidence: p });
    }
    if (!String(e.firstLine ?? "").startsWith("#!")) {
      findings.push({ code: "SH-NO-SHEBANG", severity: "P0", message: `${p} has no #! interpreter line`, evidence: p });
    }
  }
  return findings;
}

function git(repoRoot, args) {
  return execFileSync("git", ["-C", repoRoot, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

function firstLineOf(abs) {
  try {
    const fd = fs.openSync(abs, "r");
    const buf = Buffer.alloc(256);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    return buf.subarray(0, n).toString("utf8").split("\n")[0];
  } catch {
    return "";
  }
}

export function collectEntries(repoRoot) {
  const out = [];
  for (const line of git(repoRoot, ["ls-files", "-s", "-z", "--", "*.sh"]).split("\0")) {
    if (!line) continue;
    const [meta, rel] = line.split("\t");
    const mode = meta.split(" ")[0];
    if (mode === "120000") continue; // symlink: the target's mode is what matters
    out.push({ path: rel, mode, firstLine: firstLineOf(path.join(repoRoot, rel)) });
  }
  return out;
}

export function collectReferenced(repoRoot) {
  const refs = new Set();
  const tracked = git(repoRoot, ["ls-files", "-z"]).split("\0").filter(Boolean);
  for (const rel of tracked) {
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(rel)) {
      for (const t of shTokens(fs.readFileSync(path.join(repoRoot, rel), "utf8"))) refs.add(path.posix.normalize(t));
    } else if (rel === "package.json" || rel.endsWith("/package.json")) {
      let pkg;
      try {
        pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, rel), "utf8"));
      } catch {
        continue;
      }
      const dir = path.posix.dirname(rel);
      for (const cmd of Object.values(pkg?.scripts ?? {})) {
        for (const t of shTokens(cmd)) refs.add(path.posix.normalize(dir === "." ? t : path.posix.join(dir, t)));
      }
    }
  }
  return [...refs];
}

export function evaluateRepo(repoRoot) {
  return evaluate(collectEntries(repoRoot), collectReferenced(repoRoot));
}

// ---------------------------------------------------------------- self-test

function tempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shmode-"));
  git(dir, ["init", "-q"]);
  return dir;
}

function track(dir, rel, content, mode) {
  const abs = path.join(dir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  git(dir, ["add", "--", rel]);
  git(dir, ["update-index", `--chmod=${mode === "100755" ? "+x" : "-x"}`, "--", rel]);
}

export function runSelfTest() {
  const failures = [];
  const dir = tempRepo();
  try {
    track(dir, "scripts/ok.sh", "#!/usr/bin/env bash\necho ok\n", "100755");
    track(dir, "scripts/deploy/plain.sh", "#!/bin/bash\necho x\n", "100644"); // under scripts/, not exec
    track(dir, "scripts/noshebang.sh", "echo x\n", "100755"); // exec, no #!
    track(dir, "infra/ref-by-workflow.sh", "#!/usr/bin/env bash\n", "100644"); // named by a workflow
    track(dir, "infra/ref-by-workspace.sh", "#!/usr/bin/env bash\n", "100644"); // ${GITHUB_WORKSPACE}/ form
    track(dir, "pkgs/a/tests/run.sh", "#!/usr/bin/env bash\n", "100644"); // named by a package script
    track(dir, "docs/evidence/unreferenced.sh", "echo x\n", "100644"); // control: out of scope
    track(dir, "docs/evidence/archived.sh", "#!/usr/bin/env bash\n", "100644"); // control: archived evidence under docs/
    track(dir, "ml/run_pod.sh", "#!/usr/bin/env bash\n", "100644"); // unreferenced, but its #! says it is run
    track(dir, "infra/lib.sh", "# sourced helper\n", "100644"); // control: no #!, unreferenced (a sourced library)
    track(dir, "infra/dynamic.sh", "# no interpreter line\n", "100644"); // control: named only through a variable
    track(dir, ".github/workflows/w.yml", 'jobs:\n  a:\n    steps:\n      - run: bash infra/ref-by-workflow.sh\n      - run: bash "${GITHUB_WORKSPACE}/infra/ref-by-workspace.sh"\n      - run: bash "$DIR/dynamic.sh"\n', "100644");
    track(dir, "pkgs/a/package.json", JSON.stringify({ scripts: { test: "bash tests/run.sh" } }), "100644");
    const got = evaluateRepo(dir).map((f) => `${f.code} ${f.evidence}`).sort();
    const want = [
      "SH-NO-SHEBANG scripts/noshebang.sh",
      "SH-NOT-EXECUTABLE infra/ref-by-workflow.sh",
      "SH-NOT-EXECUTABLE infra/ref-by-workspace.sh",
      "SH-NOT-EXECUTABLE ml/run_pod.sh",
      "SH-NOT-EXECUTABLE pkgs/a/tests/run.sh",
      "SH-NOT-EXECUTABLE scripts/deploy/plain.sh",
    ].sort();
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`planted repo: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return failures;
}

// --------------------------------------------------------------------- main

/** House findings evidence for scripts/run-all-audits.mjs (release gate). */
function writeFindings(repoRoot, findings) {
  const file = path.join(repoRoot, FINDINGS_REL);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const doc = { script: SCRIPT_NAME, ran_at: new Date().toISOString(), findings, summary: { total: findings.length } };
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n", "utf8");
}

function main(argv) {
  const json = argv.includes("--json");
  const repoIdx = argv.indexOf("--repo");
  const repoRoot = repoIdx >= 0 ? path.resolve(argv[repoIdx + 1]) : ROOT;
  const selfFailures = runSelfTest();
  if (argv.includes("--self-test")) {
    if (selfFailures.length) {
      for (const f of selfFailures) console.error(`[${SCRIPT_NAME}] SELF-TEST FAIL: ${f}`);
      return 1;
    }
    console.log(`[${SCRIPT_NAME}] self-test passed`);
    return 0;
  }
  const findings = selfFailures.map((f) => ({ code: "SELF-TEST", severity: "P0", message: `detector broken, gate fails closed: ${f}`, evidence: SCRIPT_NAME }));
  if (!findings.length) findings.push(...evaluateRepo(repoRoot));
  writeFindings(repoRoot, findings);
  if (json) console.log(JSON.stringify({ script: SCRIPT_NAME, findings }, null, 2));
  else {
    for (const f of findings) console.error(`[${SCRIPT_NAME}] ${f.severity} ${f.code}: ${f.message}`);
    console.log(`[${SCRIPT_NAME}] ${findings.length} finding(s)`);
  }
  return findings.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
