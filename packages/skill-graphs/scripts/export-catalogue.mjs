#!/usr/bin/env node
/**
 * Export the seed skill graphs as a curriculum-authority source catalogue
 * (GL-A4-2): data/catalogue.generated.json in the same shape as
 * packages/content-pack/data/<jurisdiction>/catalogue.json, so
 * curriculum-svc's build_snapshot.py can finally serve ALL 16 canonical
 * subjects instead of ela+math only.
 *
 * - Skill ids are normalized to the authority's dotted-lowercase convention
 *   (normalizeCurriculumSkillId); the seed's original id is preserved in
 *   `source` for auditability.
 * - Subjects are canonicalized to the 16 contract ids (canonicalizeSubject);
 *   a seed subject that cannot be canonicalized fails the export loudly.
 * - One `aivo_global`-scoped content pack per subject: platform-approved
 *   baseline coverage visible to every district until the district curates
 *   its own packs.
 *
 * Usage:
 *   node scripts/export-catalogue.mjs          # write data/catalogue.generated.json
 *   node scripts/export-catalogue.mjs --check  # fail if the file is stale
 *
 * Requires a prior `pnpm build` (imports the compiled dist output).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distIndex = join(pkgRoot, "dist", "index.js");
if (!existsSync(distIndex)) {
  console.error("dist/index.js not found — run `pnpm build` first.");
  process.exit(1);
}
const { SEED_GRAPHS, normalizeCurriculumSkillId } = await import(distIndex);
const { canonicalizeSubject } = await import(
  join(pkgRoot, "..", "aivo-intelligence-contracts", "dist", "index.js")
);

const outPath = join(pkgRoot, "data", "catalogue.generated.json");

// K12-1: sub-domain tags live in one reviewable sidecar per subject
// (data/subdomain-tags/<subject>.json: {"tags": {"<skill id>": {"subDomain":
// "...", "needsReview": true?}}}), joined here so the catalogue carries
// them without editing thirty seed files; K12-2 inlines per skill.
const tagsDir = join(pkgRoot, "data", "subdomain-tags");
const subDomainTags = new Map();
if (existsSync(tagsDir)) {
  const { readdirSync } = await import("node:fs");
  for (const file of readdirSync(tagsDir).sort()) {
    if (!file.endsWith(".json")) continue;
    const doc = JSON.parse(readFileSync(join(tagsDir, file), "utf8"));
    for (const [id, tag] of Object.entries(doc.tags ?? {})) {
      subDomainTags.set(id, tag);
    }
  }
}

const skills = new Map();
const packSkills = new Map(); // canonical subject -> Set<skillId>

for (const graph of SEED_GRAPHS) {
  for (const skill of graph.skills) {
    const subject = canonicalizeSubject(skill.subject ?? graph.subject);
    if (!subject) {
      console.error(
        `seed graph ${graph.id}: subject "${skill.subject ?? graph.subject}" has no canonical id`,
      );
      process.exit(1);
    }
    const id = normalizeCurriculumSkillId(skill.id);
    const tag = subDomainTags.get(id) ?? subDomainTags.get(skill.id);
    const record = {
      id,
      subject,
      gradeBand: skill.gradeBand,
      label: skill.title,
      summary: skill.description ?? "",
      prerequisites: [...(skill.prerequisites ?? [])]
        .map(normalizeCurriculumSkillId)
        .sort(),
      // K12-1: alignment codes are facts the tutors and the universe
      // join on — the exporter no longer drops them.
      frameworkRefs: [...(skill.frameworkRefs ?? [])]
        .map((ref) => ({
          framework: ref.framework,
          code: ref.code,
          ...(ref.label ? { label: ref.label } : {}),
        }))
        .sort((a, b) => `${a.framework}|${a.code}`.localeCompare(`${b.framework}|${b.code}`)),
      ...(skill.subDomain || tag?.subDomain
        ? { subDomain: skill.subDomain ?? tag.subDomain }
        : {}),
      ...(tag?.needsReview ? { subDomainNeedsReview: true } : {}),
      ...(skill.universeRefs?.length ? { universeRefs: [...skill.universeRefs].sort() } : {}),
      ...(skill.evidenceStatements?.length
        ? { evidenceStatements: [...skill.evidenceStatements] }
        : {}),
      ...(skill.entryPoint ? { entryPoint: true } : {}),
      source: `${graph.framework} — ${graph.source} (seed ${graph.id}, original id ${skill.id})`,
    };
    const existing = skills.get(id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(record)) {
      // Same normalized id from two seed graphs with different content —
      // first one wins deterministically (graphs are iterated in SEED_GRAPHS
      // order), but the collision is surfaced.
      console.warn(`duplicate seed skill id ${id} (kept first definition)`);
    }
    if (!existing) skills.set(id, record);
    if (!packSkills.has(subject)) packSkills.set(subject, new Set());
    packSkills.get(subject).add(id);
  }
}

const contentPacks = [...packSkills.keys()].sort().map((subject) => ({
  id: `aivo-seed-${subject}`,
  title: `AIVO baseline — ${subject}`,
  subject,
  gradeBand: "K-12",
  scope: "aivo_global",
  districtIds: [],
  skillIds: [...packSkills.get(subject)].sort(),
  frameworkCode: "AIVO",
}));

const catalogue = {
  country: "US",
  framework: "AIVO",
  note:
    "GENERATED from @aivo/skill-graphs SEED_GRAPHS by scripts/export-catalogue.mjs — do not edit by hand. " +
    "Platform-approved baseline coverage for all 16 canonical subjects, served globally until a district curates its own packs.",
  districts: [],
  skills: [...skills.keys()].sort().map((k) => skills.get(k)),
  contentPacks,
};

const body = `${JSON.stringify(catalogue, null, 2)}\n`;

if (process.argv.includes("--check")) {
  const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : "";
  if (current !== body) {
    console.error("STALE: data/catalogue.generated.json — run `pnpm export:catalogue`.");
    process.exit(1);
  }
  console.log("catalogue.generated.json is in sync with SEED_GRAPHS.");
} else {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, body);
  console.log(
    `wrote data/catalogue.generated.json — ${catalogue.skills.length} skills, ${contentPacks.length} subject packs.`,
  );
}
