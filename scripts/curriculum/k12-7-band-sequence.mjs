#!/usr/bin/env node
/**
 * K12-7 band-standard school sequence (the "band_scope_sequence_pending"
 * crosswalk).
 *
 * Several frameworks publish standards for a grade BAND, not a grade: CSTA
 * Level 1A and the C3 K-2 indicators cover kindergarten to grade 2; NGSS and
 * C3 also publish 3-5, 6-8 and 9-12 bands; the CCSS high-school standards are
 * one 9-12 band. The universe builder (build-k12-universe.mjs) anchors each
 * band standard at the band-START grade for inventory and flags it
 * `band_scope_sequence_pending` / `hs_band_scope_sequence_pending`; the other
 * grades of the band carry a gap reason saying per-grade placement is a
 * scope-and-sequence decision.
 *
 * That decision already exists in the reviewed skill graphs: every covering
 * skill of a band standard has its own grade. This script reads it out — it
 * decides nothing — and reports, per band standard:
 *
 *   anchorGrade      the inventory grade (band start)
 *   bandGrades       every grade of the band the framework names
 *   sequencedGrades  the grades of the reviewed skills that cover it: where
 *                    AIVO's school sequence actually teaches the standard
 *   placement        anchor_grade | later_in_band | anchor_and_later | unsequenced
 *   teaching         from the K12-5 objective-depth ledger: the entry's
 *                    classification and the packs whose loop the real planner
 *                    binds at STANDARD, with each pack's own grade label
 *
 * A standard sequenced `later_in_band` (for example CSTA 1A-AP-11, anchored at
 * K, taught by a grade-1 skill) is taught by a pack labelled for that later
 * grade and never by a kindergarten pack: the runtime resolves packs per band
 * GROUP (tutor-svc `packCoversBand`), so a K, grade-1 or grade-2 learner who is
 * assigned the objective is served the grade-1 lesson with K-2 delivery, and
 * nothing is relabelled.
 *
 * Outputs under docs/curriculum/k12-7/: band-sequence.json (every flagged
 * entry) and band-sequence.md (the K-2 coding and social-studies tables in
 * full, the other bands summarised).
 *
 *   node scripts/curriculum/k12-7-band-sequence.mjs            write
 *   node scripts/curriculum/k12-7-band-sequence.mjs --check    exit 1 on drift
 *
 * Reads the committed depth shards, so run it AFTER `pnpm k12:depth`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const DEPTH_DIR = join(REPO_ROOT, "docs/curriculum/k12-5/objective-depth");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-7");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

export const BAND_FLAGS = ["band_scope_sequence_pending", "hs_band_scope_sequence_pending"];
const GRADE_ORDER = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const gradeRank = (g) => GRADE_ORDER.indexOf(String(g));

/** The grades of the band a band-anchored entry belongs to, from its anchor and flag. */
export function bandGradesFor(anchorGrade, flags) {
  if (flags.includes("hs_band_scope_sequence_pending")) return ["9", "10", "11", "12"];
  switch (String(anchorGrade)) {
    case "K": return ["K", "1", "2"];
    case "3": return ["3", "4", "5"];
    case "6": return ["6", "7", "8"];
    // CSTA publishes 9-10 and 11-12; NGSS and C3 publish one 9-12 band anchored at 9.
    case "9": return ["9", "10", "11", "12"];
    case "11": return ["11", "12"];
    default: return [String(anchorGrade)];
  }
}

export function placementOf(anchorGrade, sequencedGrades) {
  if (sequencedGrades.length === 0) return "unsequenced";
  const atAnchor = sequencedGrades.includes(String(anchorGrade));
  const later = sequencedGrades.some((g) => g !== String(anchorGrade));
  if (atAnchor && later) return "anchor_and_later";
  return atAnchor ? "anchor_grade" : "later_in_band";
}

export function buildBandSequence({ universeDocs, catalogue, depthBySubject }) {
  const skillsByRef = new Map();
  for (const skill of catalogue.skills) {
    for (const ref of skill.universeRefs ?? []) {
      if (!skillsByRef.has(ref)) skillsByRef.set(ref, []);
      skillsByRef.get(ref).push(skill);
    }
  }
  const entries = [];
  for (const doc of universeDocs) {
    const depth = new Map((depthBySubject.get(doc.subject)?.entries ?? []).map((row) => [row.id, row]));
    for (const entry of doc.entries) {
      const flags = (entry.flags ?? []).filter((f) => BAND_FLAGS.includes(f));
      if (flags.length === 0 || entry.grade === "ADULT") continue;
      const covering = (skillsByRef.get(entry.id) ?? [])
        .map((s) => ({ id: s.id, grade: String(s.gradeBand ?? ""), label: s.label ?? "" }))
        .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.id.localeCompare(b.id));
      const sequencedGrades = [...new Set(covering.map((s) => s.grade).filter(Boolean))].sort((a, b) => gradeRank(a) - gradeRank(b));
      const bandGrades = bandGradesFor(entry.grade, entry.flags ?? []);
      const row = depth.get(entry.id);
      const boundLoops = (row?.teaching?.boundPackLoops ?? [])
        .filter((loop) => (loop.plannerLoopLevels ?? []).includes("STANDARD"))
        .map((loop) => ({ packId: loop.packId, packGradeBand: loop.packGradeBand ?? null, skillId: loop.skillId, levels: loop.plannerLoopLevels }));
      entries.push({
        id: entry.id,
        subject: entry.subject,
        subDomain: entry.subDomain,
        framework: entry.source?.framework ?? null,
        code: entry.source?.code ?? null,
        descriptor: entry.descriptor ?? null,
        flag: flags[0],
        anchorGrade: String(entry.grade),
        bandGrades,
        coveringSkills: covering,
        sequencedGrades,
        outsideBand: sequencedGrades.filter((g) => !bandGrades.includes(g)),
        placement: placementOf(entry.grade, sequencedGrades),
        teaching: {
          classification: row?.classification ?? "unknown",
          boundLoops,
          missing: row?.missing ?? [],
        },
      });
    }
  }
  entries.sort((a, b) => a.subject.localeCompare(b.subject) || gradeRank(a.anchorGrade) - gradeRank(b.anchorGrade) || a.id.localeCompare(b.id));

  const summary = {};
  for (const e of entries) {
    const key = `${e.subject}|${e.framework}|${e.anchorGrade}`;
    const bucket = summary[key] ?? (summary[key] = {
      subject: e.subject, framework: e.framework, anchorGrade: e.anchorGrade, bandGrades: e.bandGrades, entries: 0,
      placement: { anchor_grade: 0, later_in_band: 0, anchor_and_later: 0, unsequenced: 0 },
      sequencedOutsideBand: 0,
      classification: {},
    });
    bucket.entries += 1;
    bucket.placement[e.placement] += 1;
    if (e.outsideBand.length) bucket.sequencedOutsideBand += 1;
    bucket.classification[e.teaching.classification] = (bucket.classification[e.teaching.classification] ?? 0) + 1;
  }
  return {
    kind: "aivo.k12-7-band-sequence/1",
    note: "Generated by scripts/curriculum/k12-7-band-sequence.mjs — do not hand-edit. Reads the school sequence out of the reviewed skill graphs (the grade of every covering skill); it makes no placement decision of its own.",
    totals: {
      entries: entries.length,
      byFlag: Object.fromEntries(BAND_FLAGS.map((f) => [f, entries.filter((e) => e.flag === f).length])),
      byPlacement: Object.fromEntries(["anchor_grade", "later_in_band", "anchor_and_later", "unsequenced"].map((p) => [p, entries.filter((e) => e.placement === p).length])),
      sequencedOutsideBand: entries.filter((e) => e.outsideBand.length > 0).length,
    },
    summary: Object.values(summary),
    entries,
  };
}

function table(headers, rows) {
  return [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

export function renderMarkdown(doc) {
  const lines = [
    "# K12-7 · Band-standard school sequence",
    "",
    "Generated by `node scripts/curriculum/k12-7-band-sequence.mjs`. Do not edit by hand.",
    "",
    "Frameworks that publish standards for a grade band are anchored in the universe at the band-start grade and",
    "flagged `band_scope_sequence_pending` (CCSS high school: `hs_band_scope_sequence_pending`). The grade at which",
    "AIVO's school sequence teaches each one is the grade of the reviewed skill that covers it. This report reads",
    "that out of the skill graphs; it places nothing itself.",
    "",
    `Flagged entries: **${doc.totals.entries}** (${Object.entries(doc.totals.byFlag).map(([k, v]) => `\`${k}\` ${v}`).join(", ")}).`,
    `Placement: ${Object.entries(doc.totals.byPlacement).map(([k, v]) => `${k} ${v}`).join(" · ")}.`,
    `Entries with a covering skill graded outside the framework's band: ${doc.totals.sequencedOutsideBand}.`,
    "",
    "A standard sequenced later in its band is taught by a pack labelled for that later grade. The runtime resolves",
    "packs per band group, so a learner in any grade of the band who is assigned the objective is served that",
    "lesson; a kindergarten pack never carries a grade-1 or grade-2 skill.",
    "",
    "## Kindergarten to grade 2: coding (CSTA 1A) and social studies (C3 K-2)",
    "",
  ];
  for (const subject of ["coding", "social-studies"]) {
    const rows = doc.entries.filter((e) => e.subject === subject && e.anchorGrade === "K");
    if (rows.length === 0) continue;
    const framework = rows[0].framework;
    const later = rows.filter((e) => e.placement === "later_in_band");
    lines.push(
      `### ${subject} — ${framework}, ${rows.length} band standards`,
      "",
      `Sequenced at kindergarten: ${rows.filter((e) => e.placement === "anchor_grade").length} · at kindergarten and again later: ${rows.filter((e) => e.placement === "anchor_and_later").length} · at grade 1 or 2 only: ${later.length} · unsequenced: ${rows.filter((e) => e.placement === "unsequenced").length}.`,
      "",
      "Standards taught at grade 1 or grade 2 only (the kindergarten-anchored objectives a kindergarten pack cannot teach):",
      "",
      table(
        ["Standard", "Objective", "Reviewed skill (grade)", "Teaching state", "Pack that binds the loop (label)"],
        later.map((e) => [
          `\`${e.code}\``,
          `\`${e.id}\``,
          e.coveringSkills.map((s) => `\`${s.id}\` (${s.grade})`).join(", "),
          e.teaching.classification,
          e.teaching.boundLoops.length ? [...new Set(e.teaching.boundLoops.map((l) => `\`${l.packId}\` (${l.packGradeBand})`))].join(", ") : "none",
        ]),
      ),
      "",
      "All band standards:",
      "",
      table(
        ["Standard", "Sequenced grade(s)", "Placement", "Teaching state"],
        rows.map((e) => [`\`${e.code}\``, e.sequencedGrades.join(", ") || "none", e.placement, e.teaching.classification]),
      ),
      "",
    );
  }
  lines.push(
    "## Every band, summarised",
    "",
    table(
      ["Subject", "Framework", "Anchor", "Band", "Standards", "At anchor", "Later in band", "Both", "Unsequenced", "Outside band", "Complete", "Partial", "Mapping only"],
      doc.summary.map((s) => [
        s.subject, String(s.framework), s.anchorGrade, `${s.bandGrades[0]}–${s.bandGrades[s.bandGrades.length - 1]}`, String(s.entries),
        String(s.placement.anchor_grade), String(s.placement.later_in_band), String(s.placement.anchor_and_later), String(s.placement.unsequenced),
        String(s.sequencedOutsideBand),
        String(s.classification.complete ?? 0), String(s.classification.partial_loop ?? 0), String(s.classification.mapping_only ?? 0),
      ]),
    ),
    "",
    "`Outside band` counts standards with a covering skill graded outside the band the framework names; each is a",
    "graph review item, listed with `outsideBand` in `band-sequence.json`. `Unsequenced` standards have no covering",
    "skill grade and stay open.",
    "",
  );
  return `${lines.join("\n")}`;
}

function loadInputs() {
  const universeDocs = readdirSync(UNIVERSE_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => readJson(join(UNIVERSE_DIR, f))).filter((d) => Array.isArray(d.entries));
  const depthBySubject = new Map();
  for (const doc of universeDocs) {
    const shard = join(DEPTH_DIR, `${doc.subject}.json`);
    if (existsSync(shard)) depthBySubject.set(doc.subject, readJson(shard));
  }
  return { universeDocs, catalogue: readJson(CATALOGUE), depthBySubject };
}

function main() {
  const check = process.argv.includes("--check");
  const doc = buildBandSequence(loadInputs());
  const json = `${JSON.stringify(doc, null, 2)}\n`;
  const md = renderMarkdown(doc);
  const targets = [
    [join(OUT_DIR, "band-sequence.json"), json],
    [join(OUT_DIR, "band-sequence.md"), md],
  ];
  if (check) {
    const stale = targets.filter(([path, text]) => !existsSync(path) || readFileSync(path, "utf8") !== text).map(([path]) => path);
    if (stale.length) {
      console.error(`k12-7 band sequence is stale: ${stale.map((p) => p.replace(`${REPO_ROOT}/`, "")).join(", ")} — run node scripts/curriculum/k12-7-band-sequence.mjs`);
      process.exit(1);
    }
    console.log(`k12-7 band sequence fresh (${doc.totals.entries} band standards).`);
    return;
  }
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [path, text] of targets) writeFileSync(path, text);
  console.log(`wrote band sequence: ${doc.totals.entries} band standards; placement ${JSON.stringify(doc.totals.byPlacement)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
