#!/usr/bin/env node
/**
 * Declared-flag-change gate (Deploy — Staging #1282).
 *
 * AIVO_AUTH_ENTRY_V2 went from "false" to "true" in the base flag maps inside
 * a commit whose message described an unrelated change. Staging then ran a
 * different sign-in and invitation contract than its journeys asserted, and
 * the release could not certify.
 *
 * A pull request that changes the VALUE of a deployed flag (adds, removes or
 * edits an UPPER_SNAKE key in a flag ConfigMap or a staging/production Helm
 * values file) must name every such key in its description under the heading
 * "## Flag changes". The gate does not judge the change; it makes the change
 * visible to the reviewer and to whoever reads the next staging run.
 *
 * Usage (pull requests only):
 *   PR_BODY="$(…)" node scripts/ci/check-flag-change-declared.mjs [--base <rev>] [--head <rev>]
 * Defaults: --base HEAD^1 --head HEAD (the checkout of a PR merge commit).
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const FLAG_FILE_PATTERNS = [
  /^infra\/k8s\/.*feature-flags-configmap\.yaml$/,
  /^infra\/helm\/[^/]+\/values-(staging|production)(-[^/]+)?\.yaml$/,
];
export const HEADING = /^#{1,6}\s*flag changes\s*$/im;
const KEY_LINE = /^([+-])\s+([A-Z][A-Z0-9_]{2,}):\s*(.*)$/;

export function isFlagFile(file) {
  return FLAG_FILE_PATTERNS.some((pattern) => pattern.test(file));
}

/** Keys whose value differs between the two sides of one file's unified diff. */
export function changedKeys(diff) {
  const removed = new Map();
  const added = new Map();
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    const match = KEY_LINE.exec(line);
    if (!match) continue;
    const value = match[3].replace(/\s+#.*$/, "").trim();
    (match[1] === "+" ? added : removed).set(match[2], value);
  }
  const keys = new Set();
  for (const [key, value] of added) if (removed.get(key) !== value) keys.add(key);
  for (const key of removed.keys()) if (!added.has(key)) keys.add(key);
  return [...keys].sort();
}

/** The text under the "Flag changes" heading, up to the next heading. */
export function declaredSection(body) {
  const match = HEADING.exec(body ?? "");
  if (!match) return null;
  const rest = body.slice(match.index + match[0].length);
  const next = /^#{1,6}\s/m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

export function undeclared(changes, body) {
  const section = declaredSection(body);
  const missing = [];
  for (const { file, keys } of changes) {
    for (const key of keys) {
      if (!section || !new RegExp(`(^|[^A-Z0-9_])${key}([^A-Z0-9_]|$)`).test(section)) missing.push({ file, key });
    }
  }
  return missing;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function main(argv) {
  const arg = (name, fallback) => {
    const at = argv.indexOf(name);
    return at >= 0 && argv[at + 1] ? argv[at + 1] : fallback;
  };
  const base = arg("--base", "HEAD^1");
  const head = arg("--head", "HEAD");
  const files = git(["diff", "--name-only", base, head]).split("\n").filter(isFlagFile);
  const changes = files
    .map((file) => ({ file, keys: changedKeys(git(["diff", "--unified=0", base, head, "--", file])) }))
    .filter((change) => change.keys.length > 0);
  if (changes.length === 0) {
    console.log("OK: no deployed flag value changed.");
    return 0;
  }
  const missing = undeclared(changes, process.env.PR_BODY ?? "");
  if (missing.length === 0) {
    console.log(`OK: ${changes.reduce((n, c) => n + c.keys.length, 0)} changed flag value(s), all named under "## Flag changes".`);
    return 0;
  }
  console.error('FAIL: this pull request changes deployed flag values that its description does not name.');
  for (const { file, key } of missing) console.error(`  - ${key}  (${file})`);
  console.error('Add a "## Flag changes" section to the pull request description that names each key,');
  console.error("says what it changes for users, and lists the journeys or specs updated with it.");
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));
