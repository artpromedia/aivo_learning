#!/usr/bin/env node
// scripts/ci/generate-readiness-report.mjs
//
// Regenerates docs/platform-completion/release-readiness-report.md,
// p2-p3-backlog.md/.json and feature-gap-matrix.json FROM the current
// .sweep evidence (the files release:gate just wrote). Readiness reporting
// is therefore reproducible from code — never hand-maintained numbers, no
// historical or branch-specific claims.
//
// Run AFTER `pnpm release:gate`:  node scripts/ci/generate-readiness-report.mjs

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const REPORT = join(ROOT, ".sweep", "release-gate-report.json");

if (!existsSync(REPORT)) {
  console.error("run `pnpm release:gate` first — .sweep/release-gate-report.json is missing");
  process.exit(1);
}

const gateReport = JSON.parse(readFileSync(REPORT, "utf8"));
const gitSha = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim();
const generatedAt = gateReport.generated_at ?? new Date().toISOString();

const rows = gateReport.gates.map((g) => {
  const c = g.counts;
  const status = g.passed ? "PASS" : "FAIL";
  return `| ${g.key} | ${status} | ${c.P0} | ${c.P1} | ${c.P2} | ${c.P3} |`;
});

const totalFindings = gateReport.gates.reduce((acc, g) => acc + g.total_findings, 0);
const failing = gateReport.gates.filter((g) => !g.passed);

const md = `# AIVO Platform — Release Readiness Report

_Generated ${generatedAt} · Git SHA \`${gitSha}\` · by \`scripts/ci/generate-readiness-report.mjs\` from \`.sweep/release-gate-report.json\`_

## How to read this report

Reproduce locally with:

\`\`\`bash
pnpm release:gate    # meta-tests first, then every auditor
node scripts/ci/generate-readiness-report.mjs
\`\`\`

The gate is **zero-tolerance**: every configured auditor must exit 0, write
fresh schema-valid findings evidence during the run, and report **zero
findings at every severity — P0, P1, P2 and P3 all block**. There is no
allowlist, baseline or waiver layer at the gate, and no severity is
advisory. The engine's failure semantics (nonzero child exit, missing
evidence, stale evidence, malformed JSON, invalid schema, every severity)
are pinned by meta-tests in \`scripts/release-gate/__tests__/\` which run
before the auditors on every invocation.

## Headline state

| Metric | Value |
|---|---|
| Gates run | **${gateReport.total}** |
| Gates passing | **${gateReport.passed}** |
| Findings (any severity) | **${totalFindings}** |
| Execution errors | ${gateReport.execution_errors} |

${failing.length === 0
  ? "**Every gate passes with zero findings.** There is no recorded backlog: `p2-p3-backlog.json` is empty by construction, and any new finding at any severity turns the gate red."
  : `**${failing.length} gate(s) failing:**\n${failing
      .map((g) => `- \`${g.key}\`: ${g.blockers.join("; ")}`)
      .join("\n")}`}

## Gate-by-gate result

| Gate | Status | P0 | P1 | P2 | P3 |
|---|---|---|---|---|---|
${rows.join("\n")}

## Provenance

- This file is generated — do not hand-edit. Historical audit narratives
  live in the sweep-dated documents under \`docs/\` and are marked as
  superseded records; where they disagree with the live gate, the gate wins.
- Findings evidence for every gate is in \`.sweep/findings-*.json\`
  (regenerated on every run; staleness itself is a blocking condition).
`;

writeFileSync(join(ROOT, "docs/platform-completion/release-readiness-report.md"), md, "utf8");

// p2-p3 backlog: derived, honest — with a zero-finding gate it is empty.
const backlogFindings = [];
for (const g of gateReport.gates) {
  // exit-code-only gates (e.g. audit:mutation) carry no findings file.
  if (!g.findings_path) continue;
  const abs = join(ROOT, g.findings_path);
  if (!existsSync(abs)) continue;
  try {
    const parsed = JSON.parse(readFileSync(abs, "utf8"));
    for (const f of parsed.findings ?? []) {
      if (["P2", "P3"].includes(String(f.severity).toUpperCase())) {
        backlogFindings.push({ gate: g.key, ...f });
      }
    }
  } catch {
    /* malformed evidence already blocks the gate itself */
  }
}
writeFileSync(
  join(ROOT, "docs/platform-completion/p2-p3-backlog.json"),
  JSON.stringify(
    {
      generated: "by scripts/ci/generate-readiness-report.mjs from .sweep evidence",
      generated_at: generatedAt,
      git_sha: gitSha,
      note: "The release gate blocks on P2/P3 too — a non-empty list here means the gate is RED, not that a backlog is tolerated.",
      total: backlogFindings.length,
      findings: backlogFindings,
    },
    null,
    2
  ) + "\n",
  "utf8"
);
writeFileSync(
  join(ROOT, "docs/platform-completion/p2-p3-backlog.md"),
  `# P2/P3 backlog\n\n_Generated ${generatedAt} · Git SHA \`${gitSha}\`_\n\n` +
    (backlogFindings.length === 0
      ? "**Empty.** The zero-tolerance release gate blocks on every severity, so no P2/P3 backlog can exist while the gate is green. Any entry appearing in `p2-p3-backlog.json` means the gate is currently red.\n"
      : backlogFindings
          .map((f) => `- **${f.severity}** \`${f.gate}\` ${f.file ?? ""}:${f.line ?? ""} — ${f.message ?? ""}`)
          .join("\n") + "\n"),
  "utf8"
);

// feature-gap matrix: same derivation (all severities), kept for tooling compat.
writeFileSync(
  join(ROOT, "docs/platform-completion/feature-gap-matrix.json"),
  JSON.stringify(
    {
      generated: "by scripts/ci/generate-readiness-report.mjs from .sweep evidence (pnpm release:gate)",
      generated_at: generatedAt,
      git_sha: gitSha,
      byGate: Object.fromEntries(gateReport.gates.map((g) => [g.key, g.counts])),
      findings: backlogFindings,
      summary: {
        gates: gateReport.total,
        passing: gateReport.passed,
        total_findings: totalFindings,
      },
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log(
  `readiness report regenerated: ${gateReport.passed}/${gateReport.total} gates passing, ${totalFindings} findings`
);
