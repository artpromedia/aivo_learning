// No command's output may be piped straight into a quiet grep.
//
//   printf '%s\n' "${names}" | grep -Fxq 'release-manifest'
//   unzip -l "$APK" | grep -q 'AndroidManifest.xml'
//
// `grep -q` and `grep -vq` exit at the first line they select. A writer that
// still has output to write then dies of SIGPIPE (status 141), and under
// `set -o pipefail` the pipeline is false although grep found what it was
// looking for. When the output is a few writes long, which process runs
// first decides it, so it shows up on a loaded runner. When the output is
// larger than the pipe's 64 KiB buffer, the writer is blocked when grep
// exits, and the answer is wrong on every run.
//
// 2026-12-03: model-readiness-kubeconfig.test.mjs, which executes the
// "Resolve the candidate's release manifest" step, got `no-deployable-build`
// for a run that had both artifacts. With three names and 16 busy loops on 4
// cores the piped form was wrongly false 2 times in 14,103 runs; the
// here-string form was wrongly false 0 times in 14,103. The same check
// decided which build Deploy — Staging and Deploy — Production take.
//
// The rule then covered printf and echo only. Widening it to every writer
// found scripts/aivoos/fetch-release-apk.sh refusing a 6,001-entry APK whose
// first entry was AndroidManifest.xml (`unzip -l | grep -q`, 20 times out of
// 20), and the digest-pin step of reusable-helm-deploy.yml failing open:
// `grep -E ... | grep -vq "@sha256:"` could cut the first grep off at the
// first unpinned ref, the `if` was false, and the step passed.
//
// The fix is to read the output in full, then test it:
//
//   grep -Fxq 'release-manifest' <<< "${names}"
//   listing="$(unzip -l "$APK")"; grep -q 'AndroidManifest.xml' <<< "${listing}"
//   [ -n "$(printenv "$v")" ]        # in place of `printenv "$v" | grep -q .`
//
// A here-string has no writer process, so nothing can be cut short. It feeds
// grep the value followed by one newline, so an empty value is one empty
// line, which `grep -v` selects: test for an empty value first.
//
// What this test flags: any command piped straight into grep, egrep or fgrep
// with -q, --quiet or --silent, in every workflow, composite action and
// tracked shell script outside docs/. It flags the pipe whether or not
// pipefail is on there. GitHub's default shell for a step without
// `shell: bash` does not set it, but a step or a script can add it later.
//
// One form is allowed, the one-value validator:
//
//   printf '%s' "${sha}" | grep -Eq '^[0-9a-f]{40}$'
//
// that is, printf with no newline in its format, into a grep that does not
// match whole lines (-x) and whose pattern is anchored at both ends. It is one
// write when the value is one line. The test cannot see the value; the
// anchors mark a check of one whole value. An unanchored check such as
// `printf %s "${JWT_PEM}" | grep -q "BEGIN PUBLIC KEY"` reads a value of
// several lines, and bash's printf wrote that PEM in two writes.
//
// What it does not flag, and so does not prove safe:
//   - a reader other than a quiet grep that stops early (head -n1,
//     grep -m1, awk with exit);
//   - grep started through xargs, a function or an alias;
//   - shell outside the files above (Dockerfiles, Makefiles, package.json
//     scripts, Kubernetes manifests).
//
// What it flags although it never runs: a writer piped into a quiet grep
// that is only text, inside a quoted string (an echo, a message) or after
// `#` on a line that starts with a command. Reword such text.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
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
 * a single pipe continues on the next one. A YAML block header ends in a pipe
 * too and is left alone: a key (`run: |`, `check.sh: |`), a sequence item
 * (`- |`) or both (`- run: |`). Each entry keeps its first line's number.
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
      !/^\s*(?:-\s*(?:[\w./-]+:\s*)?|[\w./-]+:\s*)[|>][+-]?\d*\s*$/.test(joined) &&
      /(?:\\|(?<!\|)\|)\s*$/.test(joined)
    ) {
      joined = `${joined.replace(/\\\s*$/, "")} ${lines[++i].trim()}`;
    }
    out.push({ line, text: joined });
  }
  return out;
}

// A pipe (`|` or `|&`, never `||`) into grep, egrep or fgrep, which may come
// after variable assignments, sudo or `command`; then grep's own arguments,
// quoted or bare, up to the next pipe, separator or closing parenthesis.
const PIPE_INTO_GREP = new RegExp(
  String.raw`(?<!\|)\|&?\s*(?:[A-Za-z_]\w*=\S*\s+)*(?:(?:sudo|command)\s+)?[ef]?grep\b((?:\s+(?:'[^']*'|"[^"]*"|[^\s|;&)]+))*)`,
  "g",
);

// printf as the stage just before the pipe, with its arguments.
const PRINTF_STAGE = /(?:^|[\s;&|(!{])printf\s+([^|;&]*)$/;

// One shell word: single-quoted (or $'...'), double-quoted, or bare.
const WORD = /\$?'[^']*'|"[^"]*"|\S+/g;

const unquote = (word) => word.replace(/^\$?'([^']*)'$|^"([^"]*)"$/, (_, single, double) => single ?? double);

/** grep's options and its pattern (the first -e value, else the first operand), unquoted. */
function grepArguments(text) {
  const words = text.match(WORD) ?? [];
  const options = [];
  let pattern = null;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === "-e" || word === "--regexp") pattern ??= words[++i] ?? null;
    else if (word.startsWith("--regexp=")) pattern ??= word.slice("--regexp=".length);
    else if (word.startsWith("-")) options.push(word);
    else pattern ??= word;
  }
  return { options, pattern: pattern === null ? null : unquote(pattern) };
}

const hasShortOption = (options, letter) =>
  options.some((option) => new RegExp(`^-[A-Za-z0-9]*${letter}[A-Za-z0-9]*$`).test(option));

const isQuiet = (options) => hasShortOption(options, "q") || options.includes("--quiet") || options.includes("--silent");

/**
 * printf of one value, with no newline in the format, into a grep that does
 * not match whole lines and whose pattern is anchored at both ends.
 */
function isOneValueValidator(before, options, pattern) {
  const printf = PRINTF_STAGE.exec(before);
  if (!printf) return false;
  const format = printf[1].trimStart().replace(/^--\s+/, "").match(WORD)?.[0] ?? "";
  if (format.includes("\\n")) return false;
  if (hasShortOption(options, "x") || options.includes("--line-regexp")) return false;
  return pattern !== null && pattern.length > 1 && pattern.startsWith("^") && pattern.endsWith("$");
}

/** True when the command pipes a writer straight into a quiet grep, a one-value validator excepted. */
export function pipesIntoQuietGrep(command) {
  for (const match of command.matchAll(PIPE_INTO_GREP)) {
    const { options, pattern } = grepArguments(match[1]);
    if (!isQuiet(options)) continue;
    if (isOneValueValidator(command.slice(0, match.index), options, pattern)) continue;
    return true;
  }
  return false;
}

/** `file:line: text` for every command in the repository's shell that pipes into a quiet grep. */
export function findPipesIntoQuietGrep(root) {
  const found = [];
  for (const rel of shellSources(root)) {
    for (const { line, text } of logicalLines(fs.readFileSync(path.join(root, rel), "utf8"))) {
      // A YAML or shell comment is not executed.
      if (/^\s*#/.test(text)) continue;
      if (pipesIntoQuietGrep(text)) found.push(`${rel}:${line}: ${text.trim()}`);
    }
  }
  return found;
}

test("the pattern recognises a writer piped into a quiet grep and leaves the other forms alone", () => {
  const flagged = [
    // A list in a variable, as the deploy workflows had it.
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
    // No newline in the format, but the pattern is not anchored at both ends.
    `printf %s "\${JWT_PEM}" | grep -q "BEGIN PUBLIC KEY" || {`,
    `if printf '%s' "$code" | grep -Eq '(androidboot\\.)?selinux=permissive'; then`,
    `printf '%s' "$value" | grep -Eq '^[0-9]+'`,
    `echo "$names" | grep -q foo`,
    `echo "$names" | grep --quiet foo`,
    `echo "$names" | grep -F -x -q foo`,
    `ok=$(echo "$names" | grep -q foo && echo yes)`,
    // Writers other than printf and echo.
    `unzip -l "$APK" | grep -q 'AndroidManifest.xml' || fail "no AndroidManifest.xml"`,
    `if unzip -p "$APK" AndroidManifest.xml | strings -e l | grep -qx "$PKG"; then`,
    `if grep -E "ghcr\\.io/artpromedia/[^\\"[:space:]]+:" "\${MANIFEST}" | grep -vq "@sha256:"; then`,
    `printenv "$v" | grep -q . || missing="\${missing} \${v}"`,
    `head -c 2 "$APK" | grep -q '^PK' || fail "bad magic"`,
    `if sudo pfctl -s rules 2>/dev/null | grep -q "udp from any to any port = 443"; then`,
    `echo "checking"; kubectl get pods | grep -q Running`,
    `kubectl logs deploy/echo-server | grep -q ready`,
    `for f in *.yml; do cat "$f"; done | grep -q needle`,
    `make 2>&1 |& grep -q error`,
    `cmd | LC_ALL=C grep -Fq needle`,
    `cmd | egrep -q 'a|b'`,
    `cmd | sudo grep -qs needle`,
  ];
  for (const line of flagged) assert.equal(pipesIntoQuietGrep(line), true, line);
  const notFlagged = [
    `grep -Fxq 'release-manifest' <<< "\${names}" &&`,
    `if ! printf '%s' "\${sha}" | grep -Eq '^[0-9a-f]{40}$'; then`,
    `is_sha() { printf '%s' "$1" | grep -Eq '^[0-9a-f]{40}$'; }`,
    `if ! printf '%s' "$PD_ROUTING_KEY" | grep -qE '^[A-Za-z0-9]{20,64}$'; then`,
    `apple)  printf '%s' "$2" | grep -Eiq "^https://\${APPLE_HOST_RE}/id[0-9]{6,}/?$" ;;`,
    `printf '%s' "$value" | grep -E -q -e '^[a-z]+$'`,
    `printf '%s\\n' "\${rendered}" | grep -E "image:"`,
    `unpinned="$(printf '%s\\n' "\${rendered}" | grep -E "^\\s*image:" | grep -v "@sha256:" || true)"`,
    `echo "$names" | grep -c foo`,
    `echo "$names" | grep -E "a -q b"`,
    `echo "$missing" | tr ' ' '\\n' | sort -u`,
    `test -f a || grep -q needle file.txt`,
    `grep -q 'AndroidManifest.xml' <<< "$apk_listing" || fail "no AndroidManifest.xml"`,
    `if grep -qx "$PKG" <<< "$(unzip -p "$APK" AndroidManifest.xml | strings -e l)"; then`,
    `if [ -n "\${refs}" ] && grep -vq "@sha256:" <<< "\${refs}"; then`,
    `[ -n "$(printenv "$v")" ] || missing="\${missing} \${v}"`,
    `if grep -rqsE 'overlays/hetzner' .github/workflows/; then`,
  ];
  for (const line of notFlagged) assert.equal(pipesIntoQuietGrep(line), false, line);
});

test("a pipe split over two lines is read as one command", () => {
  const text = [
    "run: |",
    "  set -euo pipefail",
    `  printf '%s\\n' "$names" |`,
    "    grep -Fxq wanted",
    `  echo "$names" \\`,
    "    | grep -q wanted",
    `  if kubectl get deployment web \\`,
    `       -o "jsonpath={.spec}" 2>/dev/null \\`,
    "       | grep -q .; then",
    "  echo done",
  ].join("\n");
  const flagged = logicalLines(text).filter(({ text: t }) => pipesIntoQuietGrep(t));
  assert.deepEqual(
    flagged.map(({ line }) => line),
    [3, 5, 7],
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
  // Nor must a bare sequence item or a dotted key: joined to the next line,
  // the header's own pipe read as a pipe into that line's grep, and a comment
  // after it was scanned as code.
  for (const header of ["- |", "  - |", "- >-", "check.sh: |", "  - run: |"]) {
    for (const next of ["  # not: psql ... | grep -q 1", "  grep -qs . /etc/hostname || exit 1"]) {
      const lines = logicalLines(`${header}\n${next}\n`);
      assert.equal(lines[0].text, header, `${JSON.stringify(header)} stays on its own line`);
      const found = lines.filter(({ text: t }) => !/^\s*#/.test(t) && pipesIntoQuietGrep(t));
      assert.deepEqual(found, [], `${JSON.stringify(header)} then ${JSON.stringify(next)}`);
    }
  }
});

test("no workflow, composite action or shell script pipes a writer into a quiet grep", () => {
  const files = shellSources(ROOT);
  // Reading nothing would pass for the wrong reason.
  for (const rel of [
    ".github/workflows/deploy-staging.yml",
    ".github/workflows/deploy-production.yml",
    ".github/workflows/mobile-release.yml",
    ".github/workflows/model-production-readiness.yml",
    ".github/workflows/reusable-helm-deploy.yml",
    ".github/workflows/mobile-e2e.yml",
    ".github/actions/setup-node-pnpm/action.yml",
    "infra/backup/verify-restore.sh",
    "scripts/aivoos/fetch-release-apk.sh",
    "scripts/deploy/deploy-from-manifest.sh",
    "os/aivoos/test/smoke.sh",
  ]) {
    assert.ok(files.includes(rel), `${rel} is not among the ${files.length} files read`);
  }
  const found = findPipesIntoQuietGrep(ROOT);
  assert.deepEqual(
    found,
    [],
    "These commands pipe output into a quiet grep. Under `pipefail` the check can be false although grep " +
      "found its match (the writer is cut off after grep's first hit). Read the output first, then test it: " +
      'grep -q PATTERN <<< "${output}", or grep -Fxq NAME <<< "${list}" for a list.\n' +
      found.join("\n"),
  );
});

/** The `run: |` block of the named step, with its indentation removed. */
function stepScript(rel, name) {
  const lines = fs.readFileSync(path.join(ROOT, rel), "utf8").split("\n");
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`);
  assert.ok(start >= 0, `${rel} has no step named "${name}"`);
  const indentOf = (line) => line.search(/\S/);
  const stepIndent = indentOf(lines[start]);
  for (let i = start + 1; i < lines.length && (lines[i].trim() === "" || indentOf(lines[i]) > stepIndent); i++) {
    const header = /^(\s*)run: \|\s*$/.exec(lines[i]);
    if (!header) continue;
    const body = [];
    for (let j = i + 1; j < lines.length && (lines[j].trim() === "" || indentOf(lines[j]) > header[1].length); j++) {
      body.push(lines[j]);
    }
    const indent = Math.min(...body.filter((line) => line.trim() !== "").map(indentOf));
    return body.map((line) => line.slice(indent)).join("\n");
  }
  assert.fail(`step "${name}" in ${rel} has no run: | block`);
}

test("the Helm deploy's digest-pin step refuses an unpinned ref however many refs follow it", () => {
  const script = stepScript(".github/workflows/reusable-helm-deploy.yml", "Refuse mutable (non-@sha256) refs in manifest");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "digest-pin-step-"));
  // GitHub runs a step that names no shell as `bash -e {0}`; the step sets
  // pipefail itself.
  const runStep = (manifest) =>
    spawnSync("bash", ["-e", "-c", script], {
      env: { PATH: process.env.PATH, MANIFEST: manifest },
      encoding: "utf8",
      timeout: 60000,
    });
  const withRefs = (lines) => {
    const manifest = path.join(dir, "manifest.json");
    fs.writeFileSync(manifest, `{\n${lines.join("\n")}\n}\n`);
    return runStep(manifest);
  };
  try {
    const digest = "0123456789abcdef".repeat(4);
    // 2,000 refs come to about 240 KB, more than a pipe holds, so a piped
    // check would be cut off on every run rather than on a loaded runner.
    const pinned = Array.from(
      { length: 2000 },
      (_, i) => `  "service-${String(i).padStart(4, "0")}": "ghcr.io/artpromedia/service-${i}@sha256:${digest}",`,
    );
    const unpinned = `  "mutable": "ghcr.io/artpromedia/mutable-service:latest",`;

    const first = withRefs([unpinned, ...pinned]);
    assert.equal(first.status, 1, `${first.stdout}${first.stderr}`);
    assert.match(first.stdout, /Mutable image rejected/);
    assert.match(first.stdout, /mutable-service:latest/);

    const last = withRefs([...pinned, unpinned]);
    assert.equal(last.status, 1, `${last.stdout}${last.stderr}`);

    const allPinned = withRefs(pinned);
    assert.equal(allPinned.status, 0, `${allPinned.stdout}${allPinned.stderr}`);
    assert.match(allPinned.stdout, /digest-pinned/);

    const noRefs = withRefs([`  "name": "a manifest that names no image"`]);
    assert.equal(noRefs.status, 0, `${noRefs.stdout}${noRefs.stderr}`);
    assert.match(noRefs.stdout, /digest-pinned \(or none present\)/);

    // A manifest that cannot be read is an error, not "none present".
    const unreadable = runStep(path.join(dir, "absent.json"));
    assert.notEqual(unreadable.status, 0, `${unreadable.stdout}${unreadable.stderr}`);
    assert.doesNotMatch(unreadable.stdout, /digest-pinned/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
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
