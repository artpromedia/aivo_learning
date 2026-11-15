/**
 * check-shell-script-modes.test.mjs — T9: a shell script that a workflow or a
 * package script runs (and every .sh under scripts/) is committed 100755 with
 * a #! line, and the compose Postgres healthchecks probe TCP, not the socket.
 *
 * Run: node --test scripts/__tests__/check-shell-script-modes.test.mjs (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate, evaluateRepo, normalizeToken, runSelfTest, shTokens } from "../ci/check-shell-script-modes.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("path tokens: workspace and ./ prefixes drop, variable-built paths are unresolvable", () => {
  assert.equal(normalizeToken("${GITHUB_WORKSPACE}/scripts/ci/x.sh"), "scripts/ci/x.sh");
  assert.equal(normalizeToken("./scripts/x.sh"), "scripts/x.sh");
  assert.equal(normalizeToken("$DIR/x.sh"), null);
  assert.deepEqual(shTokens('bash "${GITHUB_WORKSPACE}/scripts/a.sh" && ./b/c.sh x.shx').sort(), ["b/c.sh", "scripts/a.sh"]);
});

test("rules: a 100644 script in scope fails, a referenced one outside scripts/ is in scope, an unreferenced one is not", () => {
  const entries = [
    { path: "scripts/deploy/configure-pagerduty.sh", mode: "100644", firstLine: "#!/bin/bash" },
    { path: "scripts/ok.sh", mode: "100755", firstLine: "#!/usr/bin/env bash" },
    { path: "scripts/bare.sh", mode: "100755", firstLine: "echo" },
    { path: "infra/x.sh", mode: "100644", firstLine: "#!/usr/bin/env bash" },
    { path: "docs/evidence/y.sh", mode: "100644", firstLine: "echo" },
  ];
  const got = evaluate(entries, ["infra/x.sh", "not/tracked.sh"]).map((f) => `${f.code} ${f.evidence}`);
  assert.deepEqual(got.sort(), ["SH-NOT-EXECUTABLE infra/x.sh", "SH-NOT-EXECUTABLE scripts/deploy/configure-pagerduty.sh", "SH-NO-SHEBANG scripts/bare.sh"].sort());
});

test("rules: a #! script outside scripts/ and docs/ is in scope even when nothing names it; docs/ evidence and #!-less helpers are not", () => {
  const entries = [
    { path: "infra/backup/set-hetzner-s3-secret.sh", mode: "100644", firstLine: "#!/usr/bin/env bash" },
    { path: "ml/distill/run_session1_serving.sh", mode: "100755", firstLine: "#!/usr/bin/env bash" },
    { path: "docs/aivo-model-program/evidence/cc-24/migration-cycle.sh", mode: "100644", firstLine: "#!/bin/bash" },
    { path: "infra/lib/common.sh", mode: "100644", firstLine: "# sourced by other scripts" },
  ];
  const got = evaluate(entries, []).map((f) => `${f.code} ${f.evidence}`);
  assert.deepEqual(got, ["SH-NOT-EXECUTABLE infra/backup/set-hetzner-s3-secret.sh"]);
});

test("self-test: every planted violation fires and every control stays quiet", () => {
  assert.deepEqual(runSelfTest(), []);
});

test("repository at HEAD: no in-scope shell script is non-executable or lacks #!", () => {
  const findings = evaluateRepo(REPO_ROOT);
  assert.deepEqual(findings, [], findings.map((f) => f.message).join("\n"));
});

test("CLI exits 0 on the repository and runs its self-test first", () => {
  const res = spawnSync(process.execPath, [path.join(REPO_ROOT, "scripts/ci/check-shell-script-modes.mjs")], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
});

// The postgres image's entrypoint runs a temporary socket-only server during
// init; a socket pg_isready reports it ready and the first client then sees
// "the database system is shutting down". Every compose healthcheck that
// calls pg_isready must name a TCP host (docker-compose.e2e.yml explains it).
test("compose: every pg_isready healthcheck probes TCP (-h <host>, not a socket directory)", () => {
  const files = execFileSync("git", ["-C", REPO_ROOT, "ls-files", "-z", "--", "*compose*.yml", "*compose*.yaml"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  let probes = 0;
  for (const rel of files) {
    const lines = readFileSync(path.join(REPO_ROOT, rel), "utf8").split("\n");
    lines.forEach((line, i) => {
      if (/^\s*#/.test(line) || !/\bpg_isready\b/.test(line) || !/\btest:/.test(line)) return;
      probes += 1;
      const host = line.match(/pg_isready\b[^"\]]*?(?:-h|--host)[ =](\S+?)["\s]/);
      assert.ok(host, `${rel}:${i + 1}: pg_isready without -h probes the Unix socket: ${line.trim()}`);
      assert.ok(!host[1].startsWith("/"), `${rel}:${i + 1}: -h ${host[1]} is a socket directory, not a TCP host`);
    });
  }
  assert.ok(probes >= 3, `expected the e2e, enterprise and iep compose probes, found ${probes}`);
});
