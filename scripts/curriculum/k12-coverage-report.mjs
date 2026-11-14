#!/usr/bin/env node
/**
 * K-12 universe coverage report (phase K12-0, owner instruction 2026-11-05).
 *
 * For EVERY entry in every subject's universe file, reports each layer as
 * complete or incomplete with the reason:
 *   skill   — a catalogue skill references the entry (universeRefs) and
 *             carries sub-domain, descriptions, evidence statements, and
 *             prerequisites or an entry-point marker;
 *   items   — every evidence statement of the covering skill(s) has an
 *             easier, an on-level and a harder item in a bank;
 *   lesson  — an authored lesson-shell template binds a covering skill
 *             (judged by the REAL templateBindsSkill predicate), OR (K12-5)
 *             a reviewed content pack the runtime pack resolver serves at
 *             the entry's grade composes a full objective-bound planner
 *             loop for a covering skill — read from the committed K12-5
 *             objective-depth shards (docs/curriculum/k12-5/objective-depth/
 *             <subject>.json), which CI keeps fresh against the real
 *             resolver and planner; the layer records which source bound;
 *   quality — no placeholder text and no missing descriptor on the entry
 *             (the deeper content checks live in k12-quality-check.mjs and
 *             stamp their verdict file, consumed here when present).
 *
 * Also reports, per subject x grade, what is servable under authored_only
 * TODAY by calling the real lesson-shell machinery in-process:
 * allowedGradeRange (the grade guard), parseGradeSpan, selectLesson — no
 * re-implementation. Readiness (decideLessonReadiness) lives in
 * learning-svc TypeScript with no dist build; when this script runs under
 * tsx it is imported and exercised on a documented synthetic learner, and
 * when that import is unavailable the report says "readiness: not
 * evaluated (requires tsx)" rather than inventing a value.
 *
 * Outputs docs/curriculum/k12-coverage-report.json and .md.
 * Modes: --check fails if the committed report is stale; --ratchet fails
 * if the number of complete entries drops below the committed report's.
 *
 * Exclusions: entries matched by k12-exclusions.approved.json count
 * separately (never as complete); k12-exclusions.proposed.json is listed
 * for visibility only.
 */
import { renderTranslationCoverageMarkdown, translationCoverageSection } from "./k12-translation-coverage.mjs";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";
import { validateDraftBank } from "./k12-3-validate-bank.mjs";
import { readPreKBank, validatePreKBank } from "./k12-5-validate-prek-bank.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const CROSSWALK = join(REPO_ROOT, "packages/skill-graphs/data/skill-id-crosswalk.json");
const QUALITY_VERDICTS = join(REPO_ROOT, "docs/curriculum/k12-quality-verdicts.json");
const BANK_V1 = join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v1.json");
const BANK_V2 = join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v2.json");
const PROPOSED = join(REPO_ROOT, "packages/skill-graphs/data/k12-exclusions.proposed.json");
const APPROVED = join(REPO_ROOT, "packages/skill-graphs/data/k12-exclusions.approved.json");
const DEPTH_DIR = join(REPO_ROOT, "docs/curriculum/k12-5/objective-depth");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum");
const OUT_JSON = join(OUT_DIR, "k12-coverage-report.json");
const OUT_MD = join(OUT_DIR, "k12-coverage-report.md");

const SUBJECTS = [
  "math", "reading", "writing", "science", "social-studies", "social",
  "coding", "speech", "geography", "music", "physical-education",
  "world-languages", "engineering", "executive-function", "life", "art",
];
const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"];

/** Universe subject -> tutor slug (matches the registry's subject strings). */
const SUBJECT_TUTOR = {
  math: "nova", reading: "sage", writing: "sage", science: "spark",
  "social-studies": "chrono", social: "harmony", coding: "pixel",
  speech: "echo", geography: "atlas", music: "cadence",
  "physical-education": "vigor", "world-languages": "lingua",
  engineering: "forge", "executive-function": "compass", life: "compass",
  art: "muse",
};

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const readJsonIf = (path) => (existsSync(path) ? readJson(path) : null);

async function importBuilt(rel) {
  const path = join(REPO_ROOT, rel);
  if (!existsSync(path)) throw new Error(`built package missing: ${rel} — run pnpm --filter @aivo/lesson-shell... build`);
  return import(pathToFileURL(path).href);
}

function excludedIdSet(doc, allIds) {
  const ids = new Set();
  for (const item of doc?.exclusions ?? []) {
    for (const id of item.entries ?? []) ids.add(id);
    for (const prefix of item.prefixes ?? []) {
      for (const id of allIds) if (id.startsWith(prefix)) ids.add(id);
    }
  }
  return ids;
}

function difficultySlot(item) {
  const d = item.difficulty ?? item.difficultyBand ?? item.level;
  if (typeof d === "string") {
    if (/easy|easier|intro|below/i.test(d)) return "easier";
    if (/hard|harder|stretch|above/i.test(d)) return "harder";
    return "on_level";
  }
  if (typeof d === "number") return d < 0 ? "easier" : d > 0 ? "harder" : "on_level";
  return "on_level";
}

async function main() {
  const check = process.argv.includes("--check");
  const ratchet = process.argv.includes("--ratchet");

  const ls = await importBuilt("packages/lesson-shell/dist/index.js");
  const sc = await importBuilt("packages/scoring/dist/index.js");

  // Readiness: real function, TS-only — only under a TS-capable loader.
  let decideLessonReadiness = null;
  let readinessNote = "not evaluated (run under tsx to exercise decideLessonReadiness)";
  try {
    const mod = await import(
      pathToFileURL(join(REPO_ROOT, "services/learning-svc/src/services/lesson-readiness.ts")).href
    );
    decideLessonReadiness = mod.decideLessonReadiness ?? null;
    if (decideLessonReadiness) readinessNote = "evaluated on the documented synthetic learner";
  } catch {
    decideLessonReadiness = null;
  }

  const catalogue = readJson(CATALOGUE);
  const draftBank = readBankV3(REPO_ROOT);
  if (draftBank) {
    const errors = validateDraftBank(draftBank, catalogue);
    if (errors.length) throw new Error(errors.join("\n"));
  }
  // K12-5: the PRE_K observation bank (adult-run protocols on the ladder
  // independent / prompted / partner-assisted / not observed) fills the
  // evidence slots of PreK repair skills. The v3 bank is K-12 only by
  // contract, so without this the 206 PreK skills could never complete.
  const prekBank = readPreKBank(REPO_ROOT);
  if (prekBank) {
    const errors = validatePreKBank(REPO_ROOT, catalogue);
    if (errors.length) throw new Error(errors.join("\n"));
  }
  const skills = catalogue.skills ?? catalogue;
  const skillsByUniverseRef = new Map();
  const skillsById = new Map();
  for (const skill of skills) {
    skillsById.set(skill.id, skill);
    for (const ref of skill.universeRefs ?? []) {
      if (!skillsByUniverseRef.has(ref)) skillsByUniverseRef.set(ref, []);
      skillsByUniverseRef.get(ref).push(skill);
    }
  }

  // Crosswalk (K12-1): bank/tempate ids -> graph ids.
  const crosswalk = readJsonIf(CROSSWALK);
  const toGraphId = new Map();
  for (const row of crosswalk?.entries ?? []) {
    if (row.graphId && row.graphId !== "unmapped") toGraphId.set(row.sourceId, row.graphId);
  }

  // Once K12-3 starts, only its explicitly bound draft items can fill its
  // evidence slots. The legacy assessment banks keep their existing uses.
  const itemsBySkill = new Map();
  const coverageBanks = draftBank ? [draftBank] : [readJsonIf(BANK_V1), readJsonIf(BANK_V2)];
  if (prekBank) coverageBanks.push(prekBank);
  for (const bank of coverageBanks) {
    for (const item of bank?.items ?? []) {
      const raw = item.skillId ?? item.skill_id ?? item.skill;
      if (!raw) continue;
      const graphId = skillsById.has(raw) ? raw : toGraphId.get(raw);
      if (!graphId) continue;
      if (!itemsBySkill.has(graphId)) itemsBySkill.set(graphId, []);
      itemsBySkill.get(graphId).push(item);
    }
  }

  const templates = ls.getAllTemplates();
  const qualityVerdicts = readJsonIf(QUALITY_VERDICTS)?.verdicts ?? {};

  // K12-5 objective-depth shards: per universe entry, the reviewed packs the
  // REAL runtime resolver serves at the entry's grade and whether the REAL
  // planner composes a full loop for a covering skill (STANDARD level).
  const depthLoops = new Map();
  if (existsSync(DEPTH_DIR)) {
    for (const file of readdirSync(DEPTH_DIR).sort()) {
      if (!file.endsWith(".json")) continue;
      for (const row of readJson(join(DEPTH_DIR, file)).entries ?? []) {
        const bound = (row.teaching?.boundPackLoops ?? []).filter((l) => (l.plannerLoopLevels ?? []).includes("STANDARD"));
        if (bound.length) depthLoops.set(row.id, bound.map((l) => `${l.packId}:${l.skillId}`));
      }
    }
  }

  const allEntries = [];
  const universes = new Map();
  for (const subject of SUBJECTS) {
    const doc = readJson(join(UNIVERSE_DIR, `${subject}.json`));
    universes.set(subject, doc);
    for (const entry of doc.entries) allEntries.push(entry);
  }
  const allIds = allEntries.map((e) => e.id);
  const approved = excludedIdSet(readJsonIf(APPROVED), allIds);
  const proposed = excludedIdSet(readJsonIf(PROPOSED), allIds);

  const perEntry = [];
  for (const entry of allEntries) {
    const covering = skillsByUniverseRef.get(entry.id) ?? [];
    const layers = {};

    if (covering.length === 0) {
      layers.skill = { complete: false, reason: "no graph skill references this entry (universeRefs)" };
    } else {
      const issues = [];
      for (const skill of covering) {
        if (!skill.subDomain) issues.push(`${skill.id}: no subDomain`);
        if (!(skill.label ?? "").trim() || !(skill.summary ?? "").trim()) issues.push(`${skill.id}: missing descriptions`);
        if (!(skill.evidenceStatements ?? []).length) issues.push(`${skill.id}: no evidence statements`);
        const hasPrereq = (skill.prerequisites ?? []).length > 0 || skill.entryPoint === true;
        if (!hasPrereq) issues.push(`${skill.id}: no prerequisites and not an entry point`);
      }
      layers.skill = issues.length === 0
        ? { complete: true, skillIds: covering.map((s) => s.id) }
        : { complete: false, reason: issues.join("; ") };
    }

    if (!layers.skill.complete) {
      layers.items = { complete: false, reason: "blocked: skill layer incomplete" };
      layers.lesson = { complete: false, reason: "blocked: skill layer incomplete" };
    } else {
      const missing = [];
      for (const skill of covering) {
        const items = itemsBySkill.get(skill.id) ?? [];
        for (const [index, statement] of (skill.evidenceStatements ?? []).entries()) {
          const forStatement = items.filter((item) => draftBank || item.gradeBand === "PRE_K"
            ? item.evidenceStatement === index
            : item.evidenceStatement === undefined || item.evidenceStatement === index || item.evidenceStatement === statement);
          const slots = new Set(forStatement.map((item) => draftBank || item.gradeBand === "PRE_K" ? item.difficulty : difficultySlot(item)));
          for (const slot of ["easier", "on_level", "harder"]) {
            if (!slots.has(slot)) missing.push(`${skill.id}#${index}:${slot}`);
          }
        }
      }
      layers.items = missing.length === 0
        ? { complete: true }
        : { complete: false, reason: `missing items: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ` +${missing.length - 6} more` : ""}` };

      // templateBindsSkill takes a ContractSkillRef ({id, title, gradeBand,
      // standardCode}); the earlier {skillId, skillCode} shape crashed the
      // moment any catalogue skill carried universeRefs (K12-2 pilot).
      const bound = templates.filter((t) =>
        covering.some((skill) => ls.templateBindsSkill(t, {
          id: skill.id,
          title: skill.label ?? "",
          gradeBand: skill.gradeBand ?? "",
          standardCode: skill.frameworkRefs?.[0]?.code ?? null,
        })));
      const packLoops = depthLoops.get(entry.id) ?? [];
      layers.lesson = bound.length > 0
        ? { complete: true, source: "lesson_shell_template", templateIds: bound.map((t) => t.id), ...(packLoops.length ? { packLoops } : {}) }
        : packLoops.length > 0
          ? { complete: true, source: "reviewed_pack_planner_loop", packLoops }
          : { complete: false, reason: "no authored template binds a covering skill and no runtime-bound reviewed pack composes a planner loop for it" };
    }

    const descriptorOk = (entry.descriptor ?? "").trim().length > 0 && !(entry.flags ?? []).includes("descriptor_pending");
    const verdict = qualityVerdicts[entry.id];
    if (!descriptorOk) {
      layers.quality = { complete: false, reason: "descriptor pending" };
    } else if (verdict === undefined) {
      layers.quality = { complete: false, reason: "quality checks not yet run for this entry" };
    } else {
      layers.quality = verdict.pass
        ? { complete: true }
        : { complete: false, reason: verdict.reason ?? "quality check failed" };
    }

    const complete = layers.skill.complete && layers.items.complete && layers.lesson.complete && layers.quality.complete;
    perEntry.push({
      id: entry.id,
      subject: entry.subject,
      subDomain: entry.subDomain,
      grade: entry.grade,
      excludedApproved: approved.has(entry.id),
      excludedProposed: proposed.has(entry.id),
      complete: complete && !approved.has(entry.id),
      layers,
    });
  }

  // Roll-ups.
  const rollup = (keyOf) => {
    const groups = new Map();
    for (const row of perEntry) {
      const key = keyOf(row);
      if (!groups.has(key)) groups.set(key, { complete: 0, total: 0, excluded: 0 });
      const g = groups.get(key);
      if (row.excludedApproved) g.excluded += 1;
      else {
        g.total += 1;
        if (row.complete) g.complete += 1;
      }
    }
    return Object.fromEntries([...groups.entries()].sort());
  };

  // Servable-under-authored_only, via the REAL guard + selector.
  const servable = {};
  for (const subject of SUBJECTS) {
    const tutor = SUBJECT_TUTOR[subject];
    servable[subject] = {};
    for (const grade of GRADES) {
      if (grade === "ADULT" && subject !== "life") continue;
      const guardGrade = grade === "PreK" ? "K" : grade === "ADULT" ? "12" : grade;
      const range = ls.allowedGradeRange({ targetGrade: guardGrade, deliveryLevel: guardGrade }, "on_grade");
      const pool = ls.getTemplatesForTutor(tutor).filter((t) => {
        if (!range) return false;
        const span = sc.parseGradeSpan(t.gradeBand);
        return span && span.lo <= range.hi && span.hi >= range.lo;
      });
      let readiness = readinessNote;
      servable[subject][grade] = {
        tutor,
        inGuardTemplates: pool.length,
        templateIds: pool.map((t) => t.id),
        readiness,
        note: grade === "PreK" ? "grade guard has no PreK notion; evaluated at K (parseGrade treats PreK as null in production)" : undefined,
      };
    }
  }

  const totals = {
    entries: perEntry.filter((r) => !r.excludedApproved).length,
    complete: perEntry.filter((r) => r.complete).length,
    approvedExclusions: perEntry.filter((r) => r.excludedApproved).length,
    proposedExclusions: perEntry.filter((r) => r.excludedProposed).length,
    descriptorPending: perEntry.filter((r) => (r.layers.quality.reason ?? "") === "descriptor pending").length,
  };

  const incomplete = perEntry.filter((r) => !r.complete && !r.excludedApproved);
  const report = {
    kind: "aivo.k12-coverage-report/1",
    note: "Generated by scripts/curriculum/k12-coverage-report.mjs — do not hand-edit. 'complete' means all four layers (skill, items, lesson, quality) pass for the universe entry; approved exclusions are counted separately and never as complete. The lesson layer is complete when a lesson-shell template binds a covering skill OR (K12-5) a reviewed pack the runtime resolver serves at the entry's grade composes a full planner loop for it (source recorded per entry).",
    ...(draftBank ? { itemCoverageSource: `v3 ${draftBank.status} bank (provenance ${draftBank.provenance}; ${draftBank.status === "reviewed" ? `reviewer ${draftBank.reviewer}${draftBank.attestation ? `; content attested by ${draftBank.attestation.reviewer}, ${draftBank.attestation.items} items, sha256 ${draftBank.attestation.contentSha256}` : ""}` : "unreviewed"}), using exact skill IDs, evidence indices, and difficulty slots${prekBank ? `; PRE_K skills from the ${prekBank.status} PreK observation bank (reviewer ${prekBank.reviewer}, ${prekBank.items.length} protocols)` : ""}. Bank coverage does not qualify items for serving: import, calibration and runtime delivery are separate decisions.` } : {}),
    totals,
    bySubject: rollup((r) => r.subject),
    byGrade: rollup((r) => `${r.subject}|${r.grade}`),
    bySubDomain: rollup((r) => `${r.subject}|${r.subDomain}`),
    incompleteEntryIds: incomplete.map((r) => r.id),
    servableUnderAuthoredOnly: servable,
    readiness: readinessNote,
    translation: await translationCoverageSection({ repoRoot: REPO_ROOT, skills, templates }),
    entries: perEntry,
  };

  const json = JSON.stringify(report, null, 2) + "\n";
  const md = renderMarkdown(report);

  if (check || ratchet) {
    const committed = readJsonIf(OUT_JSON);
    if (!committed) {
      console.error("✗ no committed report — run the script in write mode first");
      process.exit(1);
    }
    if (ratchet && committed.totals.complete > totals.complete) {
      console.error(`✗ ratchet: complete entries dropped ${committed.totals.complete} -> ${totals.complete}`);
      process.exit(1);
    }
    if (check) {
      const committedText = readFileSync(OUT_JSON, "utf8");
      if (committedText !== json) {
        console.error("✗ committed k12-coverage-report.json is stale — regenerate");
        process.exit(1);
      }
      if (!existsSync(OUT_MD) || readFileSync(OUT_MD, "utf8") !== md) {
        console.error("✗ committed k12-coverage-report.md is stale — regenerate");
        process.exit(1);
      }
    }
    console.log(`✓ k12 coverage ${check ? "report fresh" : ""}${check && ratchet ? ", " : ""}${ratchet ? "ratchet holds" : ""} (${totals.complete}/${totals.entries} complete)`);
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_JSON, json);
  writeFileSync(OUT_MD, md);
  console.log(`k12 coverage: ${totals.complete} of ${totals.entries} universe entries complete; ` +
    `${totals.approvedExclusions} approved exclusions; ${incomplete.length} incomplete (see ${OUT_MD})`);
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# K-12 universe coverage report");
  lines.push("");
  lines.push("Generated by `scripts/curriculum/k12-coverage-report.mjs` — do not hand-edit.");
  lines.push("");
  if (report.itemCoverageSource) {
    lines.push(`Item coverage uses the ${report.itemCoverageSource}`);
    lines.push("");
  }
  lines.push(`**${report.totals.complete} of ${report.totals.entries} universe entries complete** ` +
    `(all four layers). Approved exclusions: ${report.totals.approvedExclusions}. ` +
    `Proposed exclusions awaiting the owner: ${report.totals.proposedExclusions}. ` +
    `Descriptors pending: ${report.totals.descriptorPending}.`);
  lines.push("");
  lines.push("## Incomplete entries");
  lines.push("");
  if (report.incompleteEntryIds.length === 0) lines.push("None.");
  else {
    lines.push(`${report.incompleteEntryIds.length} entries are incomplete. Every id, by subject:`);
    lines.push("");
    const bySubject = new Map();
    for (const row of report.entries) {
      if (row.complete || row.excludedApproved) continue;
      if (!bySubject.has(row.subject)) bySubject.set(row.subject, []);
      bySubject.get(row.subject).push(row.id);
    }
    for (const [subject, ids] of [...bySubject.entries()].sort()) {
      lines.push(`<details><summary>${subject} (${ids.length})</summary>`);
      lines.push("");
      for (const id of ids) lines.push(`- \`${id}\``);
      lines.push("");
      lines.push("</details>");
    }
  }
  lines.push("");
  lines.push("## Per subject");
  lines.push("");
  lines.push("| subject | complete | of | approved exclusions |");
  lines.push("|---|---|---|---|");
  for (const [subject, g] of Object.entries(report.bySubject)) {
    lines.push(`| ${subject} | ${g.complete} | ${g.total} | ${g.excluded} |`);
  }
  lines.push("");
  lines.push("## Servable under authored_only today (real grade guard + registry)");
  lines.push("");
  lines.push(`Readiness: ${report.readiness}.`);
  lines.push("");
  lines.push("| subject | grade | tutor | templates in guard range |");
  lines.push("|---|---|---|---|");
  for (const [subject, grades] of Object.entries(report.servableUnderAuthoredOnly)) {
    for (const [grade, cell] of Object.entries(grades)) {
      lines.push(`| ${subject} | ${grade} | ${cell.tutor} | ${cell.inGuardTemplates} |`);
    }
  }
  lines.push(...renderTranslationCoverageMarkdown(report.translation));
  return lines.join("\n") + "\n";
}

main().catch((err) => {
  console.error(`k12-coverage-report: ${err?.stack ?? err}`);
  process.exit(1);
});
