#!/usr/bin/env node
import process from "node:process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ACTIVE_STATUSES = new Set(["queued", "in_progress", "waiting", "pending", "requested"]);
// A lane Deploy — Staging dispatched for a release: the full-suite
// "exact-release lane", or a "post-deploy lane (<suite>)" when the deploy is
// set to dispatch a smaller suite. A newer deployment supersedes either.
export const RELEASE_LANE_TITLE = /^Mobile E2E — (?:exact-release lane|post-deploy lane \([a-z,-]+\)): ([0-9a-f]{7,40})$/;

export function selectSupersededRuns(runs, releaseSha) {
  if (typeof releaseSha !== "string" || !/^[0-9a-fA-F]{40}$/.test(releaseSha)) {
    throw new TypeError("releaseSha must be a 40-character hexadecimal SHA");
  }
  if (!Array.isArray(runs)) throw new TypeError("runs must be an array");

  const normalizedReleaseSha = releaseSha.toLowerCase();
  return runs
    .filter(({ event, displayTitle, status }) => {
      if (!ACTIVE_STATUSES.has(status)) return false;
      if (event === "schedule") return true;
      if (event !== "workflow_dispatch") return false;

      const match = typeof displayTitle === "string" ? RELEASE_LANE_TITLE.exec(displayTitle) : null;
      if (!match) return false;
      const runSha = match[1];
      return !runSha.startsWith(normalizedReleaseSha) && !normalizedReleaseSha.startsWith(runSha);
    })
    .map(({ databaseId }) => databaseId);
}

async function readStdin() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

async function main() {
  const [option, releaseSha, ...extra] = process.argv.slice(2);
  if (option !== "--release-sha" || !releaseSha || extra.length > 0) {
    throw new Error("Usage: node scripts/ci/select-superseded-mobile-e2e-runs.mjs --release-sha <sha>");
  }

  const runs = JSON.parse(await readStdin());
  for (const databaseId of selectSupersededRuns(runs, releaseSha)) {
    process.stdout.write(`${databaseId}\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`select-superseded-mobile-e2e-runs: ${error.message}`);
    process.exitCode = 1;
  });
}
