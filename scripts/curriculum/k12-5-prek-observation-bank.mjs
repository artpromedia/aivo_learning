#!/usr/bin/env node
/**
 * Build the K12-5 PreK observation bank from its authored protocol sources.
 *
 * Sources: scripts/curriculum/prek-observation/<subject>.mjs — one module per
 * universe subject exporting `protocols`, keyed by the PreK skill slug, each
 * with three authored protocols (easier / on_level / harder). Every protocol
 * is an adult-run observation: `prompt` is the setup and cue the adult gives,
 * `exemplar` is what an independent response looks like, `criteria` name the
 * independent criterion, the one permitted prompt, and anything the adult
 * must NOT infer. Difficulty is set size, contrast or familiarity — never
 * speed. The ladder (independent / prompted / partner-assisted / not
 * observed) lives once in the manifest.
 *
 * Output: packages/item-bank/data/assessment-bank-prek/{bank.json,<subject>.json}
 *
 *   node scripts/curriculum/k12-5-prek-observation-bank.mjs           # write
 *   node scripts/curriculum/k12-5-prek-observation-bank.mjs --check   # drift gate
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LADDER, PREK_BANK_DIR, validatePreKBank } from "./k12-5-validate-prek-bank.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCE_DIR = join(REPO_ROOT, "scripts/curriculum/prek-observation");
const OUT_DIR = join(REPO_ROOT, PREK_BANK_DIR);
const REVIEWER = "owner-approved:2026-11-08";

/** Universe subject token → catalogue subject slug. */
const CATALOGUE_SUBJECT = {
  math: "math", reading: "reading", writing: "writing", science: "science",
  "social-studies": "social-studies", social: "social", coding: "coding", speech: "speech",
  geography: "geography", music: "music", "physical-education": "physical-education",
  "world-languages": "world-languages", engineering: "engineering",
  "executive-function": "executive-function", life: "life", art: "art",
};

async function main() {
  const check = process.argv.includes("--check");
  const catalogue = JSON.parse(readFileSync(join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json"), "utf8"));
  const prekSkills = catalogue.skills.filter((s) => s.gradeBand === "PRE_K" && s.id.startsWith("aivo."));
  const bySubject = new Map();
  for (const skill of prekSkills) {
    if (!bySubject.has(skill.subject)) bySubject.set(skill.subject, []);
    bySubject.get(skill.subject).push(skill);
  }

  const files = {};
  const subjects = [];
  const missing = [];
  for (const file of readdirSync(SOURCE_DIR).sort()) {
    if (!file.endsWith(".mjs")) continue;
    const universeSubject = file.replace(/\.mjs$/, "");
    const subject = CATALOGUE_SUBJECT[universeSubject];
    const mod = await import(pathToFileURL(join(SOURCE_DIR, file)).href);
    const protocols = mod.protocols;
    const skills = bySubject.get(subject) ?? [];
    const items = [];
    for (const skill of skills) {
      const slug = skill.id.split(".prek.")[1];
      const authored = protocols[slug];
      if (!authored) { missing.push(skill.id); continue; }
      for (const [index] of skill.evidenceStatements.entries()) {
        for (const difficulty of ["easier", "on_level", "harder"]) {
          const p = authored[difficulty];
          if (!p) { missing.push(`${skill.id}:${difficulty}`); continue; }
          items.push({
            itemKey: `prek.obs.${skill.id}.e${index}.${difficulty}`,
            skillId: skill.id,
            evidenceStatement: index,
            difficulty,
            gradeBand: "PRE_K",
            subject,
            provenance: "ai_drafted",
            reviewer: REVIEWER,
            prompt: p.prompt,
            response: { kind: "observation", exemplar: p.exemplar, criteria: p.criteria },
          });
        }
      }
    }
    for (const slug of Object.keys(protocols)) {
      if (!skills.some((s) => s.id.endsWith(`.prek.${slug}`))) missing.push(`${universeSubject}:${slug} (authored but not a catalogue skill)`);
    }
    if (items.length) {
      subjects.push(subject);
      files[`${subject}.json`] = JSON.stringify({ bankId: "assessment-bank-prek", subject, items }, null, 1) + "\n";
    }
  }
  if (missing.length) {
    console.error(`✗ ${missing.length} PreK skill slot(s) without an authored protocol:\n  ${missing.slice(0, 20).join("\n  ")}${missing.length > 20 ? `\n  … and ${missing.length - 20} more` : ""}`);
    process.exit(1);
  }
  subjects.sort();
  files["bank.json"] = JSON.stringify({
    bankId: "assessment-bank-prek",
    version: 1,
    status: "reviewed",
    provenance: "ai_drafted",
    reviewer: REVIEWER,
    ladder: LADDER,
    subjects,
  }, null, 1) + "\n";

  if (check) {
    const stale = Object.entries(files).filter(([rel, body]) => !existsSync(join(OUT_DIR, rel)) || readFileSync(join(OUT_DIR, rel), "utf8") !== body).map(([rel]) => rel);
    if (stale.length) { console.error(`✗ stale: ${stale.join(", ")} — regenerate with k12-5-prek-observation-bank.mjs`); process.exit(1); }
  } else {
    mkdirSync(OUT_DIR, { recursive: true });
    for (const [rel, body] of Object.entries(files)) writeFileSync(join(OUT_DIR, rel), body);
  }
  const errors = validatePreKBank(REPO_ROOT, catalogue);
  if (errors.length) { for (const e of errors.slice(0, 30)) console.error(e); process.exit(1); }
  const total = Object.values(files).filter((_, i) => i >= 0).length;
  const count = subjects.reduce((a, s) => a + JSON.parse(files[`${s}.json`]).items.length, 0);
  console.log(`${check ? "✓ PreK observation bank fresh" : "wrote PreK observation bank"}: ${count} protocols, ${subjects.length} subjects (${total - 1} shards)`);
}

main().catch((err) => { console.error(err?.stack ?? err); process.exit(1); });
