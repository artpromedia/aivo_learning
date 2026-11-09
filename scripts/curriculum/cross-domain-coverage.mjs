#!/usr/bin/env node
/**
 * Cross-domain full-topic review ledger (cross-domain-relation/v1).
 *
 * For EVERY canonical catalogue skill, reports its cross-domain review
 * state from the shipped relation catalogue (@aivo/pedagogy
 * CROSS_DOMAIN_RELATIONS) and the explicit review decisions file:
 *
 *   reviewed_relation       a reviewed, servable relation names the skill
 *   no_valid_bridge         a reviewer recorded that no valid bridge exists
 *   proposed_relation_only  only unreviewed proposals name it
 *   not_reviewed            nobody has reviewed it for cross-domain bridges
 *
 * The denominator is the whole catalogue; nothing is excluded to make the
 * numbers look better. `fullReady` is true only when every skill is either
 * reviewed_relation or no_valid_bridge. --check fails when the committed
 * report is stale or the relation catalogue fails validation; it does NOT
 * fail merely because review is incomplete (that is reported, honestly).
 *
 * Outputs docs/curriculum/cross-domain-coverage.json and .md.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const DECISIONS = join(REPO_ROOT, "docs/curriculum/cross-domain-review-decisions.json");
const OUT_JSON = join(REPO_ROOT, "docs/curriculum/cross-domain-coverage.json");
const OUT_MD = join(REPO_ROOT, "docs/curriculum/cross-domain-coverage.md");

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

async function main() {
  const check = process.argv.includes("--check");
  const built = join(REPO_ROOT, "packages/pedagogy/dist/index.js");
  if (!existsSync(built)) throw new Error("built package missing: packages/pedagogy/dist — run pnpm --filter @aivo/pedagogy build");
  const ped = await import(pathToFileURL(built).href);
  const now = new Date("2026-11-09T00:00:00.000Z"); // fixed: the report must be reproducible
  const skills = readJson(CATALOGUE).skills;
  const decisions = readJson(DECISIONS).decisions ?? [];
  const relations = ped.CROSS_DOMAIN_RELATIONS;

  const validation = ped.validateRelationCatalogue(relations, skills);
  const decisionIssues = decisions
    .filter((d) => !d.skillId || d.decision !== "no_valid_bridge" || !d.reviewer?.reviewerId || !d.reviewer?.decidedAt)
    .map((d) => `decision for ${d.skillId ?? "?"} lacks a real reviewer record or a known decision`);

  const bySkill = new Map(skills.map((s) => [s.id, { reviewed: [], proposed: [] }]));
  for (const r of relations) {
    const bucket = ped.relationIsServable(r, now) ? "reviewed" : r.review.status === "retired" ? null : "proposed";
    if (!bucket) continue;
    for (const id of [r.source.skillId, r.target.skillId]) bySkill.get(id)?.[bucket].push(r.id);
  }
  const noBridge = new Set(decisions.filter((d) => d.decision === "no_valid_bridge").map((d) => d.skillId));

  const rows = skills.map((s) => {
    const rel = bySkill.get(s.id);
    const status = rel.reviewed.length ? "reviewed_relation" : noBridge.has(s.id) ? "no_valid_bridge" : rel.proposed.length ? "proposed_relation_only" : "not_reviewed";
    return { id: s.id, subject: s.subject, gradeBand: s.gradeBand ?? null, status, relations: [...rel.reviewed, ...rel.proposed].sort() };
  });
  const STATUSES = ["reviewed_relation", "no_valid_bridge", "proposed_relation_only", "not_reviewed"];
  const count = (list) => Object.fromEntries(STATUSES.map((k) => [k, list.filter((r) => r.status === k).length]));
  const subjects = [...new Set(rows.map((r) => r.subject))].sort();
  const bySubject = Object.fromEntries(subjects.map((sub) => {
    const list = rows.filter((r) => r.subject === sub);
    return [sub, { required: list.length, ...count(list) }];
  }));
  const totals = { required: rows.length, ...count(rows) };
  const report = {
    schema: "cross-domain-coverage/v1",
    generatedBy: "scripts/curriculum/cross-domain-coverage.mjs",
    catalogueSkills: rows.length,
    relations: {
      total: relations.length,
      byReviewStatus: Object.fromEntries(["proposed", "reviewed", "retired"].map((k) => [k, relations.filter((r) => r.review.status === k).length])),
      servable: relations.filter((r) => ped.relationIsServable(r, now)).length,
      list: relations.map((r) => ({ id: r.id, kind: r.kind, source: r.source.skillId, target: r.target.skillId, review: r.review.status })),
    },
    validation: { ok: validation.ok && decisionIssues.length === 0, issues: [...validation.issues.map((i) => `${i.relationId}: ${i.code} — ${i.message}`), ...decisionIssues] },
    totals,
    fullReady: totals.reviewed_relation + totals.no_valid_bridge === totals.required,
    bySubject,
    skills: rows,
  };
  const json = `${JSON.stringify(report, null, 2)}\n`;
  const md = [
    "# Cross-domain review coverage",
    "",
    "Generated by `scripts/curriculum/cross-domain-coverage.mjs` — do not hand-edit.",
    "",
    `**Full-ready: ${report.fullReady ? "yes" : "no"}.** ${totals.reviewed_relation + totals.no_valid_bridge} of ${totals.required} catalogue skills have a reviewed cross-domain decision (a reviewed relation or an explicit no-valid-bridge decision). ${totals.proposed_relation_only} are named only by unreviewed proposals; ${totals.not_reviewed} have not been reviewed.`,
    "",
    `Relations: ${relations.length} total, ${report.relations.servable} servable (reviewed). Validation: ${report.validation.ok ? "pass" : "FAIL"}.`,
    "",
    "| subject | required | reviewed relation | no valid bridge | proposed only | not reviewed |",
    "|---|---|---|---|---|---|",
    ...subjects.map((s) => { const b = bySubject[s]; return `| ${s} | ${b.required} | ${b.reviewed_relation} | ${b.no_valid_bridge} | ${b.proposed_relation_only} | ${b.not_reviewed} |`; }),
    `| **total** | ${totals.required} | ${totals.reviewed_relation} | ${totals.no_valid_bridge} | ${totals.proposed_relation_only} | ${totals.not_reviewed} |`,
    "",
    "## Relations",
    "",
    "| id | kind | source | target | review |",
    "|---|---|---|---|---|",
    ...report.relations.list.map((r) => `| ${r.id} | ${r.kind} | \`${r.source}\` | \`${r.target}\` | ${r.review} |`),
    "",
  ].join("\n");

  if (check) {
    if (!report.validation.ok) {
      console.error(`✗ cross-domain relation catalogue invalid:\n  ${report.validation.issues.join("\n  ")}`);
      process.exit(1);
    }
    if (!existsSync(OUT_JSON) || readFileSync(OUT_JSON, "utf8") !== json || !existsSync(OUT_MD) || readFileSync(OUT_MD, "utf8") !== md) {
      console.error("✗ committed cross-domain coverage report is stale — regenerate");
      process.exit(1);
    }
    console.log(`✓ cross-domain coverage fresh and valid (${totals.reviewed_relation + totals.no_valid_bridge}/${totals.required} reviewed; full-ready: ${report.fullReady ? "yes" : "no"})`);
    return;
  }
  writeFileSync(OUT_JSON, json);
  writeFileSync(OUT_MD, md);
  console.log(`wrote ${OUT_JSON} and ${OUT_MD}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
