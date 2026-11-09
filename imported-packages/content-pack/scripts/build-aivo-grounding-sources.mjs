#!/usr/bin/env node
/**
 * Build AIVO-owned grounding reference sources (B24, decision D-25).
 *
 * 12 of 14 subjects have no rights-cleared third-party grounding text
 * (docs/launch-redteam-2026-10-27/02-gap-register.md; B21 report). AIVO's
 * own authored text IS rights-clear: the learner-language skill summaries
 * in the planner skill graphs (@aivo/skill-graphs seeds, exported to
 * packages/skill-graphs/data/catalogue.generated.json) and the
 * design-approved instructional copy in packages/content-pack/src/lessons.
 * This script compiles that text, per matrix subject and band group, into
 * `reference-passages-jsonl/1` files plus a registry whose every entry is
 * `servingClearance: "cleared"` under decision D-25, decided 2026-11-05 by
 * the owner (docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25):
 * AIVO-owned text is the grounding reference source for all 14 subjects.
 * The curriculum-svc grounding provider still REFUSES any source whose
 * clearance is not "cleared", and serving to learners stays gated by the
 * coverage matrix (unsupported until qualified) and the eval-lane flags.
 * Nothing here clears a third-party right: third-party sources live in
 * grounding-registry.json and are untouched by D-25.
 *
 * Provenance rules (fail closed, recorded in the build report):
 *   1. Every skill passage must come from a committed seed file under
 *      packages/skill-graphs/src/seeds/, resolved from the catalogue's own
 *      `source` line; a missing seed file fails the build.
 *   2. The seed file's provenance header (its leading block comment) is
 *      read. A file whose header declares its learner-facing text as
 *      third-party (markers: ©, "copyright", "all rights reserved", or
 *      "description(s) … verbatim/reproduced") is EXCLUDED whole. A header
 *      that merely cites a framework identifier does not exclude the file —
 *      alignment is a fact; the summary text is AIVO-authored.
 *   3. Per-passage third-party guard: a passage that carries an official
 *      standards-code shape, or appears verbatim in the vendored
 *      third-party source files (data/sources/ccss/), is EXCLUDED — our own
 *      registry must never smuggle third-party statement text under an
 *      AIVO license.
 *   4. The lessons module must still carry its design-package provenance
 *      header ("Adaptive Lesson Shell design package") or it is excluded.
 *
 * Usage:
 *   node packages/content-pack/scripts/build-aivo-grounding-sources.mjs
 *   node packages/content-pack/scripts/build-aivo-grounding-sources.mjs --check
 *     (--check rebuilds in memory and fails on any drift from the committed
 *      files — CI-safe, writes nothing)
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const SEEDS_DIR = join(REPO_ROOT, "packages/skill-graphs/src/seeds");
const LESSONS_SRC = join(REPO_ROOT, "packages/content-pack/src/lessons/all-tutors.ts");
const LESSONS_DIST = join(REPO_ROOT, "packages/content-pack/dist/lessons/index.js");
const CCSS_DIR = join(REPO_ROOT, "packages/content-pack/data/sources/ccss");
const OUT_DIR = join(REPO_ROOT, "packages/content-pack/data/sources/aivo-owned");
const REGISTRY_OUT = join(
  REPO_ROOT,
  "packages/content-pack/data/sources/grounding-registry.aivo-owned.json",
);
const REPORT_OUT = join(OUT_DIR, "build-report.json");

/** Catalogue subject → the 14 coverage-matrix subjects. */
const MATRIX_SUBJECT_OF = {
  math: "math",
  reading: "ela",
  writing: "ela",
  science: "science",
  "social-studies": "social_studies",
  coding: "coding",
  speech: "speech",
  social: "sel", // SEL graphs canonicalise to "social" (@aivo/scoring)
  geography: "geography",
  music: "music",
  "physical-education": "pe",
  "world-languages": "languages",
  engineering: "stem",
  life: "life_skills",
  "executive-function": "life_skills",
  art: "creative",
};

/** Lesson tutor → matrix subject (one authored entry lesson per tutor). */
const TUTOR_MATRIX_SUBJECT = {
  nova: "math",
  sage: "ela",
  spark: "science",
  chrono: "social_studies",
  pixel: "coding",
  echo: "speech",
  harmony: "sel",
  atlas: "geography",
  cadence: "music",
  vigor: "pe",
  lingua: "languages",
  forge: "stem",
  compass: "life_skills",
  muse: "creative",
};

const ALL_MATRIX_SUBJECTS = [...new Set(Object.values(TUTOR_MATRIX_SUBJECT))];
const BAND_GROUPS = ["K-2", "3-5", "6-8", "9-12"];

/** Same shape the gateway refuses as a standards code (grounding.py twin). */
const STANDARDS_CODE_RE =
  /\b(?:CCSS|TEKS|NGSS)[A-Za-z0-9.\-]{3,40}\b|\b[A-Z]{2,6}(?:\.[A-Z0-9]{1,8}){2,6}\b/;

/** Header markers that mean the file's learner-facing TEXT is third-party. */
const THIRD_PARTY_TEXT_RE =
  /©|\bcopyright\b|all rights reserved|descriptions?\s+(?:are|is|were)\s+(?:reproduced|verbatim)/i;

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function bandGroupOf(gradeBand) {
  const g = String(gradeBand ?? "").trim().toUpperCase();
  if (g === "K" || g === "PRE_K" || g === "PRE-K") return "K-2";
  const n = Number(g.split("-")[0]);
  if (!Number.isInteger(n)) return null; // e.g. ADULT — recorded as skipped
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  if (n <= 12) return "9-12";
  return null;
}

function normalize(text) {
  return String(text).toLowerCase().replace(/\s+/g, " ").trim();
}

/** The leading block comment of a TS source file ("provenance header"). */
function headerOf(source) {
  const match = source.match(/\/\*\*?[\s\S]*?\*\//);
  return match ? match[0] : "";
}

function loadThirdPartyStatements() {
  const statements = new Set();
  const files = readdirSync(CCSS_DIR).filter((f) => f.endsWith(".json")).sort();
  for (const file of files) {
    const data = JSON.parse(readFileSync(join(CCSS_DIR, file), "utf8")).data ?? {};
    for (const standard of Object.values(data.standards ?? {})) {
      if (typeof standard?.description === "string") {
        statements.add(normalize(standard.description));
      }
    }
  }
  return statements;
}

function seedGraphIdOf(sourceLine) {
  const match = /\(seed ([a-z0-9-]+)(?:,|\))/.exec(String(sourceLine ?? ""));
  return match ? match[1] : null;
}

/** Graph id → seed FILE (a seed file may export several graphs). */
function buildSeedFileIndex() {
  const index = new Map();
  for (const file of readdirSync(SEEDS_DIR).filter((f) => f.endsWith(".ts")).sort()) {
    const source = readFileSync(join(SEEDS_DIR, file), "utf8");
    for (const match of source.matchAll(/^\s*id:\s*"([a-z0-9-]+)"/gm)) {
      if (!index.has(match[1])) index.set(match[1], file);
    }
  }
  return index;
}

async function collectPassages() {
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
  const thirdParty = loadThirdPartyStatements();
  const seedFileIndex = buildSeedFileIndex();
  const exclusions = [];
  const headerVerdicts = new Map(); // seed file → "included" | reason

  /** subject → band → [{passage, aliases, provenance}] */
  const buckets = new Map();
  const put = (subject, band, row) => {
    if (!buckets.has(subject)) buckets.set(subject, new Map());
    const bands = buckets.get(subject);
    if (!bands.has(band)) bands.set(band, []);
    bands.get(band).push(row);
  };

  const skills = [...catalogue.skills].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const skill of skills) {
    const subject = MATRIX_SUBJECT_OF[skill.subject];
    if (!subject) {
      exclusions.push({ id: skill.id, reason: `unmapped subject ${skill.subject}` });
      continue;
    }
    const band = bandGroupOf(skill.gradeBand);
    if (!band) {
      exclusions.push({ id: skill.id, reason: `band outside K-12: ${skill.gradeBand}` });
      continue;
    }
    const graphId = seedGraphIdOf(skill.source);
    const seedFile = graphId ? seedFileIndex.get(graphId) : null;
    if (!graphId || !seedFile) {
      throw new Error(
        `provenance failure: no committed seed file found for ${skill.id} ` +
          `(graph ${graphId ?? "unnamed"}; source: ${skill.source})`,
      );
    }
    if (!headerVerdicts.has(seedFile)) {
      const path = join(SEEDS_DIR, seedFile);
      const header = headerOf(readFileSync(path, "utf8"));
      headerVerdicts.set(
        seedFile,
        THIRD_PARTY_TEXT_RE.test(header)
          ? `provenance header marks third-party text (${seedFile})`
          : "included",
      );
    }
    const verdict = headerVerdicts.get(seedFile);
    if (verdict !== "included") {
      exclusions.push({ id: skill.id, reason: verdict });
      continue;
    }
    const summary = String(skill.summary ?? "").trim();
    const label = String(skill.label ?? "").trim();
    if (!summary) {
      exclusions.push({ id: skill.id, reason: "no authored summary text" });
      continue;
    }
    const passage = `${label}: ${summary}`;
    if (STANDARDS_CODE_RE.test(passage)) {
      exclusions.push({ id: skill.id, reason: "passage carries a standards-code shape" });
      continue;
    }
    if (thirdParty.has(normalize(summary)) || thirdParty.has(normalize(passage))) {
      exclusions.push({ id: skill.id, reason: "passage matches vendored third-party text" });
      continue;
    }
    put(subject, band, {
      passage,
      aliases: [skill.id],
      provenance: `@aivo/skill-graphs seed ${seedFile}`,
    });
  }

  // Authored lesson copy (one entry lesson per tutor; early-band text).
  const lessonsHeader = headerOf(readFileSync(LESSONS_SRC, "utf8"));
  if (!/Adaptive Lesson Shell design package/i.test(lessonsHeader)) {
    exclusions.push({
      id: "lessons/all-tutors",
      reason: "lessons module lost its design-package provenance header",
    });
  } else {
    const { ALL_TUTORS_LESSON_CONTENT } = await import(LESSONS_DIST);
    const entries = [...ALL_TUTORS_LESSON_CONTENT].sort((a, b) =>
      a.tutor < b.tutor ? -1 : 1,
    );
    for (const entry of entries) {
      const subject = TUTOR_MATRIX_SUBJECT[entry.tutor];
      if (!subject) continue;
      const gradeToken = String(entry.lesson?.skill ?? "").split("·").pop();
      const band = bandGroupOf(gradeToken) ?? "K-2";
      const texts = [
        entry.lesson?.objective,
        entry.lesson?.why,
        entry.lesson?.byEnd,
        entry.teach?.title,
        ...(entry.teach?.chunks ?? []),
      ];
      for (const [i, text] of texts.entries()) {
        const passage = String(text ?? "").trim();
        if (!passage || passage.split(/\s+/).length < 4) continue;
        if (STANDARDS_CODE_RE.test(passage) || thirdParty.has(normalize(passage))) {
          exclusions.push({ id: `lesson.${entry.tutor}[${i}]`, reason: "third-party guard" });
          continue;
        }
        put(subject, band, {
          passage,
          aliases: [`lesson.${entry.tutor}.${entry.sceneId}.${i}`],
          provenance: "packages/content-pack/src/lessons/all-tutors.ts",
        });
      }
    }
  }
  return { buckets, exclusions };
}

function buildOutputs(buckets) {
  /** path (relative to data/sources) → file bytes */
  const files = new Map();
  const registrySources = [];
  const counts = {};
  for (const subject of [...ALL_MATRIX_SUBJECTS].sort()) {
    const bands = buckets.get(subject);
    if (!bands || bands.size === 0) continue;
    const fileEntries = [];
    counts[subject] = {};
    for (const band of BAND_GROUPS) {
      const rows = bands.get(band);
      if (!rows || rows.length === 0) continue;
      const lines = rows.map((row) =>
        JSON.stringify({ passage: row.passage, aliases: row.aliases }),
      );
      const rel = `aivo-owned/${subject.replace(/_/g, "-")}-${band.toLowerCase()}.jsonl`;
      const bytes = Buffer.from(lines.join("\n") + "\n", "utf8");
      files.set(rel, bytes);
      fileEntries.push({ path: rel, gradeBand: band, sha256: sha256(bytes) });
      counts[subject][band] = rows.length;
    }
    registrySources.push({
      sourceId: `aivo-owned-${subject.replace(/_/g, "-")}`,
      title: `AIVO-owned instructional text — ${subject} (skill summaries + authored lesson copy)`,
      authority: "AIVO",
      authorityName: "AIVO Learning (own authored text)",
      subject,
      language: "en",
      jurisdiction: "US",
      curriculum: "aivo-owned",
      format: "reference-passages-jsonl/1",
      codePrefixes: [],
      license: {
        identifier: "AIVO-proprietary",
        url: "https://aivolearning.com",
        rightsHolder: "AIVO Learning",
        attribution: "AIVO Learning — AIVO-authored skill summaries and lesson copy.",
        servingClearance: "cleared",
        clearanceBasis:
          "Decision D-25, decided 2026-11-05 by the owner: AIVO owns this text (authored " +
          "skill summaries and design-package lesson copy) and it is the grounding " +
          "reference source for all 14 subjects " +
          "(docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25). Clears no " +
          "third-party right: framework codes are stored as references only.",
        recordedIn: [
          "docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25",
          "packages/content-pack/scripts/build-aivo-grounding-sources.mjs",
        ],
      },
      files: fileEntries,
    });
  }
  const registry = {
    kind: "aivo.grounding-reference-registry/1",
    version: "2026-11-05.aivo-owned.2",
    description:
      "AIVO-owned grounding reference sources (B24, decision D-25): AIVO-authored skill " +
      "summaries from the planner skill graphs and authored lesson copy, compiled per " +
      "coverage-matrix subject and band group by " +
      "packages/content-pack/scripts/build-aivo-grounding-sources.mjs (--check verifies " +
      "drift). Every entry is servingClearance cleared under decision D-25, decided " +
      "2026-11-05 by the owner " +
      "(docs/launch-redteam-2026-10-27/05-human-decisions.md#d-25). This file is " +
      "deliberately SEPARATE from grounding-registry.json (third-party sources, " +
      "untouched by D-25).",
    sources: registrySources,
  };
  return { files, registry, counts };
}

async function main() {
  const check = process.argv.includes("--check");
  const { buckets, exclusions } = await collectPassages();
  const { files, registry, counts } = buildOutputs(buckets);

  const registryBytes = Buffer.from(JSON.stringify(registry, null, 2) + "\n", "utf8");
  const report = {
    kind: "aivo.aivo-owned-grounding-build-report/1",
    builtFrom: {
      catalogue: "packages/skill-graphs/data/catalogue.generated.json",
      catalogueSha256: sha256(readFileSync(CATALOGUE)),
      lessons: "packages/content-pack/src/lessons/all-tutors.ts",
    },
    passageCounts: counts,
    totalPassages: Object.values(counts).reduce(
      (n, bands) => n + Object.values(bands).reduce((a, b) => a + b, 0),
      0,
    ),
    subjects: Object.keys(counts).length,
    exclusions,
  };
  const reportBytes = Buffer.from(JSON.stringify(report, null, 2) + "\n", "utf8");

  if (check) {
    const problems = [];
    const compare = (path, bytes) => {
      if (!existsSync(path)) problems.push(`missing: ${path}`);
      else if (!readFileSync(path).equals(bytes)) problems.push(`drift: ${path}`);
    };
    for (const [rel, bytes] of files) {
      compare(join(REPO_ROOT, "packages/content-pack/data/sources", rel), bytes);
    }
    compare(REGISTRY_OUT, registryBytes);
    compare(REPORT_OUT, reportBytes);
    if (problems.length > 0) {
      console.error("✗ aivo-owned grounding sources drift from their inputs:");
      for (const p of problems) console.error(`  - ${p}`);
      console.error("  regenerate: node packages/content-pack/scripts/build-aivo-grounding-sources.mjs");
      process.exit(1);
    }
    console.log(
      `✓ aivo-owned grounding sources match their inputs (${report.totalPassages} passages, ` +
        `${report.subjects} subjects)`,
    );
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  for (const [rel, bytes] of files) {
    writeFileSync(join(REPO_ROOT, "packages/content-pack/data/sources", rel), bytes);
  }
  writeFileSync(REGISTRY_OUT, registryBytes);
  writeFileSync(REPORT_OUT, reportBytes);
  console.log(`wrote ${files.size} passage files + registry + report`);
  console.log("passage counts per subject/band:");
  for (const [subject, bands] of Object.entries(counts)) {
    console.log(`  ${subject}: ${JSON.stringify(bands)}`);
  }
  console.log(`exclusions: ${exclusions.length} (see ${REPORT_OUT})`);
  console.log(
    "NOTE: every source is servingClearance cleared under decision D-25 (decided " +
      "2026-11-05). Serving to learners stays gated by the coverage matrix and the " +
      "eval-lane flags; the provider still refuses any source that is not \"cleared\".",
  );
}

main().catch((err) => {
  console.error(`build-aivo-grounding-sources: ${err?.stack ?? err}`);
  process.exit(1);
});
