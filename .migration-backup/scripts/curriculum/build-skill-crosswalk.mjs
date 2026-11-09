#!/usr/bin/env node
/**
 * Build the skill-id crosswalk (phase K12-1): every skill id used by the
 * item banks and lesson templates, resolved to a catalogue graph id or
 * honestly left "unmapped" / "needs_review" — never forced.
 *
 * Sources joined:
 *   - the 414 distinct skillIds in packages/item-bank/src/seed-*.ts;
 *   - every skillId in assessment-bank-v1.json and -v2.json;
 *   - every template skillCode and graphSkillId in the lesson-shell
 *     registry (via the built dist — the real registry, not a re-parse).
 *
 * Mechanical rules (deterministic, evidence recorded):
 *   exact-id            normalize(sourceId) is a catalogue id
 *   seed-item-ordinal   normalize(sourceId minus a trailing ".<n>") is one
 *   framework-code      the id/code equals a catalogue skill's frameworkRef
 * Anything else is written as "unmapped" with mechanically gathered
 * candidates (same subject, overlapping grade, token overlap) for the
 * adjudication pass, which may upgrade to a mapping WITH evidence or to
 * "needs_review" — adjudications live as reviewable files under
 * data/skill-id-crosswalk.adjudications/ and are merged by this script,
 * so regeneration never silently discards a human-reviewable judgment.
 *
 * Usage:
 *   node scripts/curriculum/build-skill-crosswalk.mjs          # write
 *   node scripts/curriculum/build-skill-crosswalk.mjs --check  # drift gate
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(REPO_ROOT, "packages/skill-graphs/data/skill-id-crosswalk.json");
const ADJUDICATED_DIR = join(REPO_ROOT, "packages/skill-graphs/data/skill-id-crosswalk.adjudications");

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

const { normalizeCurriculumSkillId } = await import(
  pathToFileURL(join(REPO_ROOT, "packages/skill-graphs/dist/index.js")).href
);
const ls = await import(pathToFileURL(join(REPO_ROOT, "packages/lesson-shell/dist/index.js")).href);

const catalogue = readJson(join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json"));
const skills = catalogue.skills ?? catalogue;
const graphIds = new Set(skills.map((s) => s.id));
const byCode = new Map();
for (const s of skills) {
  for (const ref of s.frameworkRefs ?? []) {
    const key = ref.code.toLowerCase().replace(/[^a-z0-9]+/g, ".");
    if (!byCode.has(key)) byCode.set(key, []);
    byCode.get(key).push(s.id);
  }
}

/** Collect source ids. */
const sources = new Map(); // sourceId -> {kinds: Set}
const add = (id, kind) => {
  if (!id) return;
  if (!sources.has(id)) sources.set(id, new Set());
  sources.get(id).add(kind);
};

const seedDir = join(REPO_ROOT, "packages/item-bank/src");
for (const file of readdirSync(seedDir).filter((f) => /^seed-.*\.ts$/.test(f)).sort()) {
  const text = readFileSync(join(seedDir, file), "utf8");
  for (const match of text.matchAll(/skillId:\s*"([^"]+)"/g)) add(match[1], "seed");
}
for (const [bank, kind] of [["assessment-bank-v1.json", "v1"], ["assessment-bank-v2.json", "v2"]]) {
  const path = join(REPO_ROOT, "packages/item-bank/data", bank);
  if (!existsSync(path)) continue;
  for (const item of readJson(path).items ?? []) add(item.skillId ?? item.skill_id, kind);
}
for (const template of ls.getAllTemplates()) {
  add(template.skillCode, "template-code");
  for (const gid of template.graphSkillIds ?? []) add(gid, "template-graph-id");
}

/** Candidate helper for unmapped ids. */
const tokens = (text) => new Set(String(text).toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2));
function candidates(sourceId) {
  const parts = String(sourceId).split(".");
  const subjectHint = parts[0];
  const gradeHint = parts.at(-1);
  const sourceTokens = tokens(parts.slice(1, -1).join(" "));
  const scored = [];
  for (const s of skills) {
    if (subjectHint && !s.subject.startsWith(subjectHint.slice(0, 4)) && subjectHint !== "ela") continue;
    const labelTokens = tokens(`${s.id} ${s.label} ${s.summary}`);
    let overlap = 0;
    for (const t of sourceTokens) if (labelTokens.has(t)) overlap += 1;
    const gradeMatch = String(s.gradeBand).toLowerCase() === String(gradeHint).toLowerCase();
    const score = overlap * 2 + (gradeMatch ? 1 : 0);
    if (score > 0) scored.push({ id: s.id, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 5).map((c) => c.id);
}

const adjudicated = {};
if (existsSync(ADJUDICATED_DIR)) {
  for (const file of readdirSync(ADJUDICATED_DIR).filter((f) => f.endsWith(".json")).sort()) {
    for (const [sourceId, adj] of Object.entries(readJson(join(ADJUDICATED_DIR, file)).entries ?? {})) {
      adjudicated[sourceId] = adj;
    }
  }
}

const entries = [];
for (const [sourceId, kinds] of [...sources.entries()].sort()) {
  const norm = normalizeCurriculumSkillId(sourceId);
  let entry = null;
  if (graphIds.has(norm)) {
    entry = { graphId: norm, confidence: "high", evidence: "exact-id: normalized source id is a catalogue id" };
  } else {
    const stripped = norm.replace(/\.\d+$/, "");
    if (stripped !== norm && graphIds.has(stripped)) {
      entry = {
        graphId: stripped,
        confidence: "high",
        evidence: "seed-item-ordinal: source id is a catalogue id plus a trailing item number",
      };
    } else {
      // Template skillCodes often read "3.NF.A.2 — Fractions on a number
      // line": the part before the dash is the framework code.
      const codePart = String(sourceId).split("—")[0].trim();
      for (const key of new Set([
        String(sourceId).toLowerCase().replace(/[^a-z0-9]+/g, "."),
        codePart.toLowerCase().replace(/[^a-z0-9]+/g, "."),
      ])) {
        const codeHits = byCode.get(key) ?? [];
        if (codeHits.length === 1) {
          entry = {
            graphId: codeHits[0],
            confidence: "high",
            evidence: "framework-code: the source's code part equals that skill's frameworkRef code",
          };
          break;
        }
        if (codeHits.length > 1) {
          entry = {
            graphId: "needs_review",
            confidence: "none",
            evidence: `framework-code matches ${codeHits.length} skills: ${codeHits.join(", ")}`,
          };
          break;
        }
      }
    }
  }
  if (!entry) {
    const adj = adjudicated[sourceId];
    if (adj) {
      entry = { graphId: adj.graphId, confidence: adj.confidence, evidence: `adjudicated: ${adj.evidence}` };
    } else {
      entry = { graphId: "unmapped", confidence: "none", evidence: "no mechanical match", candidates: candidates(sourceId) };
    }
  }
  entries.push({ sourceId, sourceKinds: [...kinds].sort(), ...entry });
}

const summary = {
  total: entries.length,
  mapped: entries.filter((e) => e.graphId !== "unmapped" && e.graphId !== "needs_review").length,
  needsReview: entries.filter((e) => e.graphId === "needs_review").length,
  unmapped: entries.filter((e) => e.graphId === "unmapped").length,
};

const doc = {
  kind: "aivo.skill-id-crosswalk/1",
  note: "Generated by scripts/curriculum/build-skill-crosswalk.mjs — do not hand-edit (adjudications go in skill-id-crosswalk.adjudicated.json). unmapped entries are the authoring backlog for K12-2; a match is never forced.",
  summary,
  entries,
};
const text = JSON.stringify(doc, null, 2) + "\n";

if (process.argv.includes("--check") || process.argv.includes("--ratchet")) {
  if (!existsSync(OUT)) {
    console.error("✗ skill-id-crosswalk.json missing — regenerate with scripts/curriculum/build-skill-crosswalk.mjs");
    process.exit(1);
  }
  if (process.argv.includes("--ratchet")) {
    // Report-mode allowlist that only shrinks: the committed unmapped set
    // is today's known backlog; a NEW id reaching the banks or templates
    // without a crosswalk verdict fails here.
    const committed = readJson(OUT);
    const committedUnmapped = new Set(
      (committed.entries ?? []).filter((e) => e.graphId === "unmapped").map((e) => e.sourceId),
    );
    const grown = entries.filter((e) => e.graphId === "unmapped" && !committedUnmapped.has(e.sourceId));
    if (grown.length > 0) {
      console.error(`✗ ${grown.length} NEW unmapped skill id(s) — map or adjudicate them (the allowlist only shrinks):`);
      for (const e of grown.slice(0, 20)) console.error(`  - ${e.sourceId} (${e.sourceKinds.join(", ")})`);
      process.exit(1);
    }
  }
  if (process.argv.includes("--check") && readFileSync(OUT, "utf8") !== text) {
    console.error("✗ skill-id-crosswalk.json is stale — regenerate with scripts/curriculum/build-skill-crosswalk.mjs");
    process.exit(1);
  }
  console.log(`✓ skill-id crosswalk ${process.argv.includes("--check") ? "in sync" : "ratchet holds"} (${summary.mapped}/${summary.total} mapped, ${summary.needsReview} needs_review, ${summary.unmapped} unmapped)`);
} else {
  writeFileSync(OUT, text);
  console.log(`crosswalk: ${summary.total} source ids — ${summary.mapped} mapped, ${summary.needsReview} needs_review, ${summary.unmapped} unmapped`);
}
