#!/usr/bin/env node
/**
 * Keep the external-monitor CronJob's embedded script in sync with its source.
 *
 * The alerts-proxy liveness monitor's real logic lives in
 * scripts/ops-alerts-external-monitor.mjs. It is embedded verbatim into the
 * `ops-alerts-monitor-script` ConfigMap in
 * infra/k8s/ops-alerts-external-monitor.yaml so the CronJob runs it. This guard
 * fails CI when the two drift (previously the ConfigMap shipped an empty stub,
 * so the monitor did nothing).
 *
 * Usage:
 *   node scripts/ci/check-ops-monitor-sync.mjs           # verify (exit 1 on drift)
 *   node scripts/ci/check-ops-monitor-sync.mjs --write    # regenerate the block
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = path.join(repoRoot, "scripts", "ops-alerts-external-monitor.mjs");
const MANIFEST = path.join(repoRoot, "infra", "k8s", "ops-alerts-external-monitor.yaml");
const WRITE = process.argv.includes("--write");

const BEGIN = "  monitor.mjs: |";
const INDENT = "    "; // 4 spaces: 2 for the `data:` map + 2 for the block scalar

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

const script = fs.readFileSync(SRC, "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "\n");
const rawManifest = fs.readFileSync(MANIFEST, "utf8");
// Preserve the manifest's line ending so --write doesn't reformat the whole file.
const eol = rawManifest.includes("\r\n") ? "\r\n" : "\n";
const manifest = rawManifest.replace(/\r\n/g, "\n");

const lines = manifest.split("\n");
const startIdx = lines.findIndex((l) => l === BEGIN);
if (startIdx === -1) fail(`could not find "${BEGIN.trim()}" block in ${path.relative(repoRoot, MANIFEST)}`);

// The block scalar runs until the next line that is not blank and not indented
// under the block (i.e. a new YAML key/doc separator at a shallower indent).
let endIdx = startIdx + 1;
while (endIdx < lines.length) {
  const l = lines[endIdx];
  if (l === "" || l.startsWith(INDENT)) endIdx++;
  else break;
}

const embedded = lines
  .slice(startIdx + 1, endIdx)
  .map((l) => (l.startsWith(INDENT) ? l.slice(INDENT.length) : l))
  .join("\n")
  .replace(/\n+$/, "\n");

const expectedBlock = script
  .split("\n")
  .map((l) => (l.length ? INDENT + l : l))
  .join("\n")
  .replace(/\n+$/, "\n");

if (WRITE) {
  const rebuilt = [
    ...lines.slice(0, startIdx + 1),
    ...expectedBlock.replace(/\n$/, "").split("\n"),
    ...lines.slice(endIdx),
  ].join(eol);
  fs.writeFileSync(MANIFEST, rebuilt);
  console.log(`Wrote embedded monitor script into ${path.relative(repoRoot, MANIFEST)}`);
  process.exit(0);
}

if (embedded.trim() !== script.trim()) {
  fail(
    `${path.relative(repoRoot, MANIFEST)} ConfigMap "monitor.mjs" is out of sync with ` +
      `${path.relative(repoRoot, SRC)}. Run: node scripts/ci/check-ops-monitor-sync.mjs --write`,
  );
}

console.log("PASS: external-monitor ConfigMap is in sync with its source script.");
