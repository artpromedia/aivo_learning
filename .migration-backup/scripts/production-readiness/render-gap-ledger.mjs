#!/usr/bin/env node
/**
 * Render docs/production-readiness/deep-sweep-gap-ledger.md from the .json.
 *
 * The JSON is the single source of truth; the Markdown is generated so the two
 * can never disagree. Run with --check in CI to fail on drift.
 *
 * Usage:
 *   node scripts/production-readiness/render-gap-ledger.mjs          # write
 *   node scripts/production-readiness/render-gap-ledger.mjs --check  # verify
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR = path.join(repoRoot, "docs", "production-readiness");
const SRC = path.join(DIR, "deep-sweep-gap-ledger.json");
const OUT = path.join(DIR, "deep-sweep-gap-ledger.md");
const CHECK = process.argv.includes("--check");

const ledger = JSON.parse(fs.readFileSync(SRC, "utf8"));

const STATUS_BADGE = { fixed: "FIXED", mitigated: "MITIGATED", open: "OPEN" };

function esc(s) {
  return String(s).replace(/\|/g, "\\|");
}

const lines = [];
lines.push("# Deep-sweep gap ledger");
lines.push("");
lines.push("<!-- GENERATED FILE — edit deep-sweep-gap-ledger.json and re-run");
lines.push("     node scripts/production-readiness/render-gap-ledger.mjs -->");
lines.push("");
lines.push(`- **Audited SHA:** \`${ledger.auditedSha}\``);
lines.push(`- **Branch:** \`${ledger.branch}\``);
lines.push("");
lines.push("> **Scope of verification.** " + ledger.scopeNote);
lines.push("");

const counts = {};
for (const f of ledger.findings) {
  counts[f.status] = (counts[f.status] ?? 0) + 1;
}
const bySeverity = {};
for (const f of ledger.findings) {
  bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
}

lines.push("## Summary");
lines.push("");
lines.push("| | Count |");
lines.push("| --- | --- |");
lines.push(`| Findings | ${ledger.findings.length} |`);
for (const sev of ["P0", "P1", "P2", "P3"]) {
  if (bySeverity[sev]) lines.push(`| ${sev} | ${bySeverity[sev]} |`);
}
for (const st of ["fixed", "mitigated", "open"]) {
  if (counts[st]) lines.push(`| ${STATUS_BADGE[st]} | ${counts[st]} |`);
}
lines.push("");

lines.push("### Index");
lines.push("");
lines.push("| ID | Sev | Status | Title | Commit |");
lines.push("| --- | --- | --- | --- | --- |");
for (const f of ledger.findings) {
  lines.push(
    `| [${f.id}](#${f.id.toLowerCase()}) | ${f.severity} | ${STATUS_BADGE[f.status]} | ${esc(f.title)} | ${f.commit ? `\`${f.commit}\`` : "—"} |`,
  );
}
lines.push("");

lines.push("### Severity key");
lines.push("");
for (const [k, v] of Object.entries(ledger.severityKey)) lines.push(`- **${k}** — ${v}`);
lines.push("");
lines.push("### Status key");
lines.push("");
for (const [k, v] of Object.entries(ledger.statusKey)) lines.push(`- **${STATUS_BADGE[k]}** — ${v}`);
lines.push("");

lines.push("## Findings");
lines.push("");

const FIELDS = [
  ["persona", "Persona"],
  ["route", "Route / control"],
  ["reproduction", "Reproduction"],
  ["expected", "Expected behaviour"],
  ["rootCause", "Root cause"],
  ["impact", "Impact"],
  ["invisibleTo", "Why existing gates missed it"],
  ["decision", "Decision"],
  ["fix", "Fix"],
  ["partialProgress", "Partial progress"],
  ["residualRisk", "Residual risk"],
];

for (const f of ledger.findings) {
  lines.push(`### ${f.id}`);
  lines.push("");
  lines.push(`**${esc(f.title)}**`);
  lines.push("");
  lines.push(`\`${f.severity}\` · \`${STATUS_BADGE[f.status]}\`` + (f.commit ? ` · commit \`${f.commit}\`` : ""));
  lines.push("");
  for (const [key, label] of FIELDS) {
    if (f[key]) {
      lines.push(`- **${label}:** ${f[key]}`);
    }
  }
  if (f.tests?.length) {
    lines.push(`- **Tests:**`);
    for (const t of f.tests) lines.push(`  - ${t}`);
  }
  lines.push("");
}

const rendered = lines.join("\n") + "\n";

if (CHECK) {
  const existing = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (existing !== rendered) {
    console.error(
      "FAIL: deep-sweep-gap-ledger.md is out of date with the .json.\n" +
        "      Re-run: node scripts/production-readiness/render-gap-ledger.mjs",
    );
    process.exit(1);
  }
  console.log("OK: gap ledger markdown matches the json.");
} else {
  fs.writeFileSync(OUT, rendered);
  console.log(
    `Wrote ${path.relative(repoRoot, OUT)} — ${ledger.findings.length} findings ` +
      `(${counts.fixed ?? 0} fixed, ${counts.mitigated ?? 0} mitigated, ${counts.open ?? 0} open).`,
  );
}
