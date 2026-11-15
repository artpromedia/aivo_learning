#!/usr/bin/env node
/**
 * `pnpm api:check`'s drift gate: after `api:generate`, the generated outputs
 * (the OpenAPI documents and the generated clients) must match what is
 * committed.
 *
 * `git diff --exit-code` alone (the gate's old form, kept here for tracked
 * files: working tree against the index) only sees TRACKED files, so a generated output
 * that was never committed (a newly onboarded service's openapi/<svc>.json or
 * src/<svc>.ts) passed the gate. This also fails on an untracked, unignored
 * file under the given paths.
 *
 * Usage: node scripts/check-generated.mjs <path>... (relative to the cwd)
 * Exit 0 when clean; 1 with the drifted and untracked paths listed.
 */
import { spawnSync } from "node:child_process";

function git(args) {
  const r = spawnSync("git", args, { encoding: "utf8" });
  if (r.error || (r.status !== 0 && r.status !== 1)) {
    throw new Error(`git ${args.join(" ")} failed: ${r.error?.message ?? r.stderr}`);
  }
  return r;
}

export function checkGenerated(paths) {
  if (paths.length === 0) throw new Error("check-generated: name at least one generated path");
  // --relative: paths in the output are relative to the cwd, like the input.
  const changed = git(["diff", "--name-only", "--relative", "--", ...paths])
    .stdout.split("\n")
    .filter(Boolean);
  const untracked = git(["ls-files", "--others", "--exclude-standard", "--", ...paths])
    .stdout.split("\n")
    .filter(Boolean);
  return { changed, untracked };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const { changed, untracked } = checkGenerated(process.argv.slice(2));
  if (changed.length === 0 && untracked.length === 0) {
    console.log("[api:check] generated outputs match the committed files");
    process.exit(0);
  }
  for (const p of changed) console.error(`[api:check] differs from the committed file: ${p}`);
  for (const p of untracked) console.error(`[api:check] generated but never committed: ${p}`);
  console.error("[api:check] run `pnpm --filter @aivo/api-client api:generate` and commit the result");
  process.exit(1);
}
