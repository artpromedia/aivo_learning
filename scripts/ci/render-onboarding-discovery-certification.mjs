#!/usr/bin/env node
/**
 * Render the readable view of the onboarding and discovery certification
 * ledger.
 *
 *   node scripts/ci/render-onboarding-discovery-certification.mjs
 *       writes docs/e2e/onboarding-discovery-release-certification.md
 *   node scripts/ci/render-onboarding-discovery-certification.mjs --check
 *       exits 1 when the checked-in view is not what the ledger renders to
 *
 * The JSON ledger is the record. Every count, status, blocker and command in
 * the view is read from it; nothing is typed here. Edit the ledger, then
 * render.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LEDGER_PATH = path.join(ROOT, "docs", "release", "onboarding-discovery-certification.json");
export const VIEW_PATH = path.join(ROOT, "docs", "e2e", "onboarding-discovery-release-certification.md");

const PINNED = [
  ["baseline-readiness-e2e", "`e2e:baseline-readiness`"],
  ["discovery-ui-browser", "`e2e:discovery-ui`"],
  ["family-golden-journey-e2e", "family golden journey"],
  ["assessment-db-certification", "assessment DB certification"],
];

const counts = (lane) => {
  if (lane.status !== "passed") return lane.status === "not_run" ? "not run" : "failed";
  return `${lane.executed} / ${lane.passed} / ${lane.failed} / ${lane.skipped}`;
};
const cell = (s) => String(s).replaceAll("|", "\\|").replaceAll("\n", " ");
const ticked = (ids) => ids.map((x) => `\`${x}\``).join(", ");

export function renderCertificationView(ledger) {
  const c = ledger.candidate;
  const { lanes, paths } = ledger;
  const laneById = new Map(lanes.map((l) => [l.id, l]));
  const out = [];
  const w = (line = "") => out.push(line);

  w("# Onboarding and discovery release certification");
  w();
  w("This is the readable view of `docs/release/onboarding-discovery-certification.json`,");
  w("the role x entry x platform x policy x checkpoint ledger for briefs 02, 03 and 04.");
  w("The JSON file is the record. `pnpm onboarding-discovery:certification` checks it and");
  w("exits nonzero while any path is open; `pnpm onboarding-discovery:certification:structure`");
  w("checks only that the ledger is internally consistent.");
  w();
  w(
    `**Release verdict: ${ledger.release.verdict}.** ` +
      `${paths.filter((p) => p.status === "certified").length} of ${paths.length} paths are certified. ` +
      `${ledger.release.openPaths.length} are open, and each open path names its blocker, owner and recovery below.`,
  );
  w();
  w("## Candidate");
  w();
  w("| | |");
  w("| --- | --- |");
  w(`| Candidate commit (service source) | \`${c.evidenceSha}\` |`);
  const journal = c.serviceJournalEntries ? ` (${c.serviceJournalEntries} journal entries applied to a fresh database)` : "";
  w(`| Service schema | \`${c.serviceSchema}\`${journal} |`);
  w(`| Web BFF schema | \`${c.webSchema}\` |`);
  w(
    `| Pre-change baseline | \`${c.baseline.sha}\`, schema \`${c.baseline.serviceSchema}\`: ` +
      `assessment-svc certification ${c.baseline.assessmentCertification} |`,
  );
  w(`| Commits per lane | ${c.laterCommits} |`);
  w(`| Environment | ${c.environment} |`);
  w();
  w("All identities, learners, families and schools in every lane are synthetic and are");
  w("created by the lane in a disposable PostgreSQL cluster. No lane read or wrote a");
  w("real learner record, a pilot account or a staging account.");
  w();
  w("## Merged client branch");
  w();
  for (const line of c.clientBranch) w(line);
  w();
  w("## Proof classes");
  w();
  for (const [k, v] of Object.entries(ledger.proofClasses)) w(`- \`${k}\`: ${v}`);
  w();
  w("A path is certified only by lanes of the class its platform needs: `api` needs");
  w("`real_service_api`, `web` needs `browser`, `android` and `ios` need `device`,");
  w("`staging` needs `staging`. A lower class is listed as supporting evidence and");
  w("does not close the path.");
  w();
  w("## Lanes");
  w();
  w("Counts are executed / passed / failed / skipped.");
  w();
  w("| Lane | Proof class | Counts | Floor | Covers |");
  w("| --- | --- | --- | --- | --- |");
  for (const l of lanes) {
    const klass = `${l.proofClass}${l.role === "regression" ? " (regression only)" : ""}`;
    w(`| \`${l.id}\` | ${klass} | ${counts(l)} | ${l.floor ?? ""} | ${cell(l.covers)} |`);
  }
  w();
  w("Exact commands:");
  w();
  for (const l of lanes) {
    w(`- \`${l.id}\``);
    w();
    w("  ```bash");
    w(`  ${l.command}`);
    w("  ```");
    if (l.note) {
      w();
      w(`  ${l.note}`);
    }
    w();
  }
  w("Lanes that did not run:");
  w();
  for (const l of lanes) {
    if (l.status !== "passed") w(`- \`${l.id}\`. Blocker: ${l.blocker} Owner: ${l.owner}. Recovery: ${l.recovery}`);
  }
  w();
  w("## Pinned baselines");
  w();
  w("| Pinned lane | Floor | Result at the candidate |");
  w("| --- | --- | --- |");
  for (const [id, name] of PINNED) {
    const l = laneById.get(id);
    if (l) w(`| ${name} | ${l.floor} | ${counts(l)} |`);
  }
  w();
  for (const line of c.coverageChanges) w(line);
  w();
  w("## Paths");
  w();
  w("| Path | Role | Entry | Platform | Policy | Checkpoints | Lanes | Status |");
  w("| --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const p of paths) {
    let cited = ticked(p.lanes) || "none";
    if (p.supportingLanes?.length) cited += ` (supporting: ${ticked(p.supportingLanes)})`;
    w(`| ${p.id} | ${p.role} | ${p.entry} | ${p.platform} | ${p.policy} | ${p.checkpoints.join(", ")} | ${cited} | ${p.status} |`);
  }
  w();
  w("## Open paths");
  w();
  for (const p of paths) {
    if (p.status !== "open") continue;
    w(`### ${p.id}: ${p.role}, ${p.entry} (${p.platform})`);
    w();
    w(`- Blocker: ${p.blocker}`);
    w(`- Owner: ${p.owner}`);
    w(`- Recovery: ${p.recovery}`);
    if (p.pendingFixtureFlows?.length) w(`- Pending flow: \`${p.pendingFixtureFlows[0]}\``);
    w();
  }
  w("## Native FD-2 lanes");
  w();
  for (const line of c.nativeLanes) w(line);
  w();
  w("## Migration and rollback");
  w();
  for (const line of c.migrations) w(line);
  w();
  w("## Recovery");
  w();
  for (const line of c.recovery) w(line);
  w();
  w("## Findings recorded, not fixed here");
  w();
  for (const line of c.findings) w(`- ${line}`);
  w();
  return out.join("\n");
}

function main(argv) {
  const check = argv.includes("--check");
  const rendered = renderCertificationView(JSON.parse(readFileSync(LEDGER_PATH, "utf8")));
  const rel = path.relative(ROOT, VIEW_PATH);
  if (!check) {
    writeFileSync(VIEW_PATH, rendered);
    console.log(`written ${rel}`);
    return 0;
  }
  let current = null;
  try {
    current = readFileSync(VIEW_PATH, "utf8");
  } catch {
    // reported below
  }
  if (current === rendered) {
    console.log(`${rel} matches the ledger`);
    return 0;
  }
  console.error(`${rel} is not what the ledger renders to.`);
  console.error("Run: node scripts/ci/render-onboarding-discovery-certification.mjs");
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
