import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../install-maestro-cli.sh", import.meta.url));

// A fake `curl` serves a fake upstream installer. The installer reproduces
// the real one's failure mode: a failed release download prints "corrupt" and
// still exits 0 (Mobile E2E #1145).
function runInstall(context, { failures = 0, fetchFailures = 0, installedVersion, version = "2.8.0" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "maestro-install-test-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "fakebin");
  mkdirSync(bin);
  writeFileSync(join(bin, "curl"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$STATE/curl-calls"
fetches=0
if [[ -f "$STATE/fetches" ]]; then fetches=$(< "$STATE/fetches"); fi
fetches=$((fetches + 1))
echo "$fetches" > "$STATE/fetches"
if [[ "$fetches" -le "$FETCH_FAILURES" ]]; then echo 'curl: (22) The requested URL returned error: 504' >&2; exit 22; fi
out=""
while [[ $# -gt 0 ]]; do
  if [[ "$1" == "-o" ]]; then out="$2"; shift; fi
  shift
done
cp "$STATE/installer.sh" "$out"
`, { mode: 0o755 });
  writeFileSync(join(root, "installer.sh"), `set -eu
runs=0
if [[ -f "$STATE/runs" ]]; then runs=$(< "$STATE/runs"); fi
runs=$((runs + 1))
echo "$runs" > "$STATE/runs"
echo "$MAESTRO_VERSION" >> "$STATE/requested-versions"
mkdir -p "$MAESTRO_DIR/tmp"
if [[ "$runs" -le "$FAILURES" ]]; then
  touch "$MAESTRO_DIR/tmp/maestro.zip"
  echo "Downloaded zip archive is corrupt. Are you connected to the internet?"
  exit
fi
mkdir -p "$MAESTRO_DIR/bin"
printf '#!/usr/bin/env bash\\necho %s\\n' "\${INSTALLED_VERSION:-$MAESTRO_VERSION}" > "$MAESTRO_DIR/bin/maestro"
chmod +x "$MAESTRO_DIR/bin/maestro"
`);
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    HOME: root,
    STATE: root,
    MAESTRO_DIR: join(root, ".maestro"),
    MAESTRO_VERSION: version,
    MAESTRO_INSTALL_RETRY_DELAY_SECONDS: "0",
    FAILURES: String(failures),
    FETCH_FAILURES: String(fetchFailures),
  };
  if (installedVersion) env.INSTALLED_VERSION = installedVersion;
  const result = spawnSync("bash", [script], { encoding: "utf8", env });
  const read = (name) => (existsSync(join(root, name)) ? readFileSync(join(root, name), "utf8").trim() : "");
  return { ...result, root, read };
}

test("installs the pinned version once when the download succeeds", (context) => {
  const result = runInstall(context);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.read("runs"), "1");
  assert.equal(result.read("requested-versions"), "2.8.0");
  assert.match(result.read("curl-calls"), /^-fsSL --retry 3 .* https:\/\/get\.maestro\.mobile\.dev$/);
  assert.match(result.stdout, /Maestro CLI 2\.8\.0 installed at .*\/\.maestro\/bin/);
});

test("retries when the installer reports a corrupt download but exits 0 (#1145)", (context) => {
  const result = runInstall(context, { failures: 2 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.read("runs"), "3");
  assert.equal((result.stdout.match(/::warning::Maestro installer exited 0/g) ?? []).length, 2);
  assert.equal(existsSync(join(result.root, ".maestro", "tmp")), true, "only the final, successful attempt leaves its tmp dir");
});

test("retries when the installer itself cannot be fetched", (context) => {
  const result = runInstall(context, { fetchFailures: 1 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.read("fetches"), "2");
  assert.equal(result.read("runs"), "1");
  assert.match(result.stdout, /::warning::Maestro installer failed/);
});

test("fails closed after four attempts when every download is corrupt", (context) => {
  const result = runInstall(context, { failures: 99 });
  assert.equal(result.status, 1);
  assert.equal(result.read("runs"), "4");
  assert.match(result.stdout, /::error::Maestro CLI 2\.8\.0 could not be installed after 4 attempts/);
});

test("never accepts a binary that reports a different version than the pin", (context) => {
  const result = runInstall(context, { installedVersion: "2.7.0" });
  assert.equal(result.status, 1);
  assert.equal(result.read("runs"), "4");
  assert.match(result.stdout, /reports '2\.7\.0', not 2\.8\.0/);
});

for (const version of ["", "latest", "2.8", "2.8.0; rm -rf /"]) {
  test(`refuses the unpinned version ${JSON.stringify(version)} before any download`, (context) => {
    const result = runInstall(context, { version });
    assert.equal(result.status, 1);
    assert.equal(result.read("curl-calls"), "");
    assert.match(result.stderr, /MAESTRO_VERSION must pin an x\.y\.z release/);
  });
}
