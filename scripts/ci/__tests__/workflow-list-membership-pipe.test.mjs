// A step that asks "is this name in the list?" must not pipe the list into a
// quiet grep.
//
//   printf '%s\n' "${names}" | grep -Fxq 'release-manifest'
//
// bash's builtin printf and echo write a value that holds several lines one
// line per write(), whatever the format. `grep -q` exits at its first match.
// When the match is not the last line, grep can be gone before the rest is
// written; the writer then dies of SIGPIPE (status 141), and under
// `set -o pipefail` the pipeline is false although the name is in the list.
// Which process runs first decides it, so it shows up on a loaded runner.
//
// 2026-12-03: model-readiness-kubeconfig.test.mjs, which executes the
// "Resolve the candidate's release manifest" step, got `no-deployable-build`
// for a run that had both artifacts. With three names and 16 busy loops on 4
// cores the piped form was wrongly false 2 times in 14,103 runs; the
// here-string form below was wrongly false 0 times in 14,103. The same check
// decided which build Deploy — Staging and Deploy — Production take.
//
//   grep -Fxq 'release-manifest' <<< "${names}"
//
// A here-string has no writer process, so nothing can be cut short. It feeds
// grep the same bytes: the value followed by one newline.
//
// What this test flags: printf or echo piped straight into a quiet grep when
// the value is treated as lines, that is, echo, a printf format with a
// newline in it, or a grep that matches whole lines (-x).
//
// What it does not flag, and so does not prove safe:
//   - printf '%s' "${sha}" | grep -Eq '^[0-9a-f]{40}$', the form the
//     workflows use to validate one value. It is one write when the value is
//     one line;
//   - a writer that is not printf or echo (unzip -l, kubectl, another grep),
//     a stage between the writer and the grep (| sort |, | tee |), and a
//     reader other than grep that stops early (head -n1);
//   - a pipe inside the writer's own arguments ("$(a | b)").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/**
 * The files whose shell GitHub or an operator executes: every workflow, every
 * composite action, and every tracked shell script outside docs/ (the scripts
 * under docs/ are evidence of past runs, kept as they ran).
 */
function shellSources(root) {
  const out = [];
  const workflows = path.join(root, ".github", "workflows");
  for (const name of fs.readdirSync(workflows).sort()) {
    if (/\.ya?ml$/.test(name)) out.push(`.github/workflows/${name}`);
  }
  const actions = path.join(root, ".github", "actions");
  if (fs.existsSync(actions)) {
    for (const dir of fs.readdirSync(actions).sort()) {
      for (const name of ["action.yml", "action.yaml"]) {
        if (fs.existsSync(path.join(actions, dir, name))) out.push(`.github/actions/${dir}/${name}`);
      }
    }
  }
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "*.sh"], { cwd: root, encoding: "utf8" });
  for (const rel of tracked.split("\0").filter(Boolean).sort()) {
    if (!rel.startsWith("docs/") && fs.existsSync(path.join(root, rel))) out.push(rel);
  }
  return out;
}

/**
 * Physical lines joined into commands: a line that ends in a backslash or in
 * a single pipe continues on the next one. A YAML block header (`run: |`)
 * ends in a pipe too and is left alone. Each entry keeps its first line's
 * number.
 */
export function logicalLines(text) {
  const lines = text.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let joined = lines[i];
    while (
      i + 1 < lines.length &&
      !/^\s*#/.test(joined) &&
      !/^\s*(?:-\s+)?[\w-]+:\s*[|>][+-]?\d*\s*$/.test(joined) &&
      /(?:\\|(?<!\|)\|)\s*$/.test(joined)
    ) {
      joined = `${joined.replace(/\\\s*$/, "")} ${lines[++i].trim()}`;
    }
    out.push({ line, text: joined });
  }
  return out;
}

// printf or echo at the start of a command, its arguments up to the pipe (no
// other pipe and no command separator among them), then grep and its own
// arguments, quoted or bare.
const WRITER_INTO_GREP = new RegExp(
  String.raw`(?:^|[\s;&|(!{])(printf|echo)\s([^|;&]*)\|\s*grep\b((?:\s+(?:'[^']*'|"[^"]*"|[^\s|;&)]+))*)`,
  "g",
);

/** True when the command pipes printf or echo into a quiet grep and treats the value as lines. */
export function pipesListIntoQuietGrep(command) {
  for (const [, writer, writerArgs, grepArgs] of command.matchAll(WRITER_INTO_GREP)) {
    const flags = (grepArgs.match(/'[^']*'|"[^"]*"|\S+/g) ?? []).filter((token) => token.startsWith("-"));
    const quiet = flags.some((f) => /^-[A-Za-z]*q[A-Za-z]*$/.test(f) || f === "--quiet" || f === "--silent");
    if (!quiet) continue;
    const wholeLine = flags.some((f) => /^-[A-Za-z]*x[A-Za-z]*$/.test(f) || f === "--line-regexp");
    const newlineFormat = writer === "printf" && /^(?:--\s+)?(?:\$?'[^']*\\n|"[^"]*\\n)/.test(writerArgs.trimStart());
    if (writer === "echo" || newlineFormat || wholeLine) return true;
  }
  return false;
}

/** `file:line: text` for every command in the repository's shell that pipes a list into a quiet grep. */
export function findPipedListChecks(root) {
  const found = [];
  for (const rel of shellSources(root)) {
    for (const { line, text } of logicalLines(fs.readFileSync(path.join(root, rel), "utf8"))) {
      // A YAML or shell comment is not executed.
      if (/^\s*#/.test(text)) continue;
      if (pipesListIntoQuietGrep(text)) found.push(`${rel}:${line}: ${text.trim()}`);
    }
  }
  return found;
}

test("the pattern recognises the racy forms and leaves the others alone", () => {
  const racy = [
    `printf '%s\\n' "\${names}" | grep -Fxq 'release-manifest' &&`,
    `if printf '%s\\n' "\${candidate_names}" | grep -Fxq "\${artifact}"; then`,
    `if ! printf '%s\\n' "\${artifact_names}" | grep -Fxq "\${required}"; then`,
    `if printf '%s\\n' "$names" | grep -qx "e2e-certification-android" && true; then`,
    `elif printf '%s\\n' "$conf_types" | grep -qx 'posix\\|cifs'; then local_repo=1`,
    `printf "%s\\n" "$names" | grep -q foo`,
    `printf '%s\\n' "$names" |grep -Eiq '^a$'`,
    `printf '%s\\n' "$names" | grep foo -q`,
    `printf '%s\\n' "$names" | grep -e foo -q`,
    `printf '%s\\n' "$names" | grep --color=never -q foo`,
    // No newline in the format, but a whole-line match: the value is a list.
    `printf '%s' "\${names}" | grep -Fxq 'release-manifest'`,
    `echo "$names" | grep -q foo`,
    `echo "$names" | grep --quiet foo`,
    `echo "$names" | grep -F -x -q foo`,
    `ok=$(echo "$names" | grep -q foo && echo yes)`,
  ];
  for (const line of racy) assert.equal(pipesListIntoQuietGrep(line), true, line);
  const notFlagged = [
    `grep -Fxq 'release-manifest' <<< "\${names}" &&`,
    `if ! printf '%s' "\${sha}" | grep -Eq '^[0-9a-f]{40}$'; then`,
    `printf '%s\\n' "\${rendered}" | grep -E "image:"`,
    `unpinned="$(printf '%s\\n' "\${rendered}" | grep -E "^\\s*image:" | grep -v "@sha256:" || true)"`,
    `echo "$names" | grep -c foo`,
    `echo "$names" | grep -E "a -q b"`,
    `echo "$missing" | tr ' ' '\\n' | sort -u`,
    `echo "checking"; kubectl get pods | grep -q Running`,
    `kubectl logs deploy/echo-server | grep -q ready`,
  ];
  for (const line of notFlagged) assert.equal(pipesListIntoQuietGrep(line), false, line);
});

test("a pipe split over two lines is read as one command", () => {
  const text = ["run: |", "  set -euo pipefail", `  printf '%s\\n' "$names" |`, "    grep -Fxq wanted", `  echo "$names" \\`, "    | grep -q wanted", "  echo done"].join("\n");
  const flagged = logicalLines(text).filter(({ text: t }) => pipesListIntoQuietGrep(t));
  assert.deepEqual(
    flagged.map(({ line }) => line),
    [3, 5],
  );
  // The block header ends in a pipe and must not swallow the line after it.
  assert.deepEqual(
    logicalLines("run: |\n  echo one\n").map(({ line, text: t }) => [line, t]),
    [
      [1, "run: |"],
      [2, "  echo one"],
      [3, ""],
    ],
  );
});

test("no workflow, composite action or shell script pipes a list into a quiet grep", () => {
  const files = shellSources(ROOT);
  // Reading nothing would pass for the wrong reason.
  for (const rel of [
    ".github/workflows/deploy-staging.yml",
    ".github/workflows/deploy-production.yml",
    ".github/workflows/mobile-release.yml",
    ".github/workflows/model-production-readiness.yml",
    "infra/backup/verify-restore.sh",
  ]) {
    assert.ok(files.includes(rel), `${rel} is not among the ${files.length} files read`);
  }
  const found = findPipedListChecks(ROOT);
  assert.deepEqual(
    found,
    [],
    "These commands pipe a list into `grep -q`. Under `pipefail` the check can be false for a name that is in the list " +
      '(the writer is cut off after grep\'s first match). Use a here-string: grep -Fxq NAME <<< "${list}"\n' +
      found.join("\n"),
  );
});

test("the artifact checks that decide a deploy read their list from a here-string", () => {
  const expected = {
    ".github/workflows/deploy-staging.yml": [
      `grep -Fxq 'release-manifest' <<< "\${names}" &&`,
      `grep -Fxq 'agent-certification-scorecard' <<< "\${names}"`,
      `if ! grep -Fxq "\${required}" <<< "\${artifact_names}"; then`,
    ],
    ".github/workflows/deploy-production.yml": [
      `grep -Fxq 'release-manifest' <<< "\${names}" &&`,
      `grep -Fxq 'agent-certification-scorecard' <<< "\${names}"`,
      `if grep -Fxq "\${artifact}" <<< "\${candidate_names}"; then`,
      `if grep -Fxq "mobile-release-evidence" <<< "\${candidate_names}"; then`,
      `if grep -Fxq 'clerk-method-capabilities-production' <<< "\${names}"; then`,
    ],
    ".github/workflows/mobile-release.yml": [
      `if grep -qx "e2e-certification-android" <<< "$names" && grep -qx "e2e-certification-ios" <<< "$names"; then`,
    ],
    ".github/workflows/model-production-readiness.yml": [
      `grep -Fxq 'release-manifest' <<< "$1" &&`,
      `grep -Fxq 'agent-certification-scorecard' <<< "$1"`,
    ],
  };
  for (const [rel, lines] of Object.entries(expected)) {
    const have = fs
      .readFileSync(path.join(ROOT, rel), "utf8")
      .split("\n")
      .map((line) => line.trim());
    for (const line of lines) {
      assert.ok(have.includes(line), `${rel} should hold the line: ${line}`);
    }
  }
});
