#!/usr/bin/env node
/**
 * K-12 universe coverage report (phase K12-0, owner instruction 2026-11-05;
 * layered record B08, 2026-11-08).
 *
 * For EVERY entry in every subject's universe file, reports ONE traceable
 * coverage record made of DISTINCT layers. A pass in one layer never
 * substitutes for another; `complete` means every layer passes:
 *
 *   catalogue     — the entry is declared with a descriptor (no
 *                   descriptor_pending flag);
 *   skill         — a catalogue skill references the entry (universeRefs)
 *                   and carries sub-domain, descriptions and evidence
 *                   statements;
 *   prerequisites — every covering skill declares prerequisites or an
 *                   entry-point marker;
 *   instruction   — instructional content exists for a covering skill, as a
 *                   DISTINCT binding value:
 *                     template            an authored lesson-shell template
 *                                         binds the skill (REAL
 *                                         templateBindsSkill predicate);
 *                     pack_bound          a reviewed content pack the REAL
 *                                         runtime resolver serves at the
 *                                         entry's grade composes a full
 *                                         planner loop for the skill (the
 *                                         K12-5 objective-depth join —
 *                                         imported, not re-implemented);
 *                     template_and_pack   both;
 *                     none                neither.
 *                   PreK is credited only through a PRE_K-labelled pack: a
 *                   K-2 template or a K pack resolving for a PreK learner
 *                   is access fallback, never PreK instruction
 *                   (`template_k_fallback` / `pack_k_fallback`).
 *   items         — every evidence statement of the covering skill(s) has
 *                   an easier, an on-level and a harder item in a bank;
 *   renderer      — the crediting instruction declares an access/response
 *                   mode (template scored-step kinds; the bound pack's
 *                   response modes for THIS skill's activities);
 *   scoring       — the crediting instruction carries a key or rubric for
 *                   every scored step / for the skill's activities;
 *   reviewed      — every covering skill lives in a non-draft (servable)
 *                   graph, the item source is a reviewed bank, and every
 *                   crediting pack carries a review attestation (templates
 *                   are registry-sealed authored content: no separate
 *                   reviewer attestation is tracked for them, which is
 *                   stated, not counted either way);
 *   runtime       — the entry is runtime-eligible at its EXACT grade: a
 *                   crediting template sits inside the real grade guard's
 *                   range for the grade, or the real resolver (drafts
 *                   denied) binds a crediting pack at the grade (PRE_K must
 *                   be exact);
 *   quality       — no placeholder text and no missing descriptor on the
 *                   entry (k12-quality-check.mjs stamps the verdict file).
 *
 * Everything is reported PER SUBJECT and EXACT GRADE (PreK, K, 1..12);
 * tutor-level roll-ups are deliberately absent (a tutor's coverage must
 * not conceal one of its subjects' gaps, e.g. Compass executive-function).
 *
 * Also reports, per subject x grade, what is servable under authored_only
 * TODAY by calling the real lesson-shell machinery in-process:
 * allowedGradeRange (the grade guard), parseGradeSpan, getTemplatesForTutor.
 * Readiness (decideLessonReadiness) is NOT evaluated by this report; it is
 * exercised by services/learning-svc/tests/b01-lesson-readiness.integration.test.ts.
 *
 * Outputs docs/curriculum/k12-coverage-report.json and .md.
 * Modes: --check fails if the committed report is stale; --ratchet fails
 * if the number of complete entries drops below the committed report's.
 *
 * Exclusions: entries matched by k12-exclusions.approved.json count
 * separately (never as complete); k12-exclusions.proposed.json is listed
 * for visibility only.
 *
 * Run with the tutor service's tsx (the K12-5 join imports the TypeScript
 * resolver and planner):
 *   pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-coverage-report.mjs [--check] [--ratchet]
 */
import { renderTranslationCoverageMarkdown, translationCoverageSection } from "./k12-translation-coverage.mjs";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";
import { validateDraftBank } from "./k12-3-validate-bank.mjs";
import { buildObjectiveDepthLedger } from "./k12-5-objective-depth.mjs";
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
/** Per-subject entry shards (the summary alone stays under the 5 MiB tracked-file ceiling). */
const OUT_SHARD_DIR = join(OUT_DIR, "k12-coverage-report");
const SHARD_KIND = "aivo.k12-coverage-report-shard/2";

/**
 * Read the committed report with its per-entry rows merged back from the
 * subject shards (`layout.entryShards`). A report that still carries
 * `entries` inline (the previous shape, or a test fixture) is returned as is.
 */
export function loadCoverageReport(root = REPO_ROOT) {
  const summary = readJson(join(root, "docs/curriculum/k12-coverage-report.json"));
  if (Array.isArray(summary.entries)) return summary;
  const entries = [];
  for (const rel of summary.layout?.entryShards ?? []) {
    const shard = readJson(join(root, "docs/curriculum", rel));
    entries.push(...(shard.entries ?? []));
  }
  return { ...summary, entries };
}

export const SUBJECTS = [
  "math", "reading", "writing", "science", "social-studies", "social",
  "coding", "speech", "geography", "music", "physical-education",
  "world-languages", "engineering", "executive-function", "life", "art",
];
export const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"];

/** The layers of the coverage record, in reporting order. */
export const LAYERS = [
  "catalogue", "skill", "prerequisites", "instruction", "items",
  "renderer", "scoring", "reviewed", "runtime", "quality",
];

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

/**
 * The instruction layer for one entry — pure, so the drift test can plant
 * defects. `templates` are the authored templates binding a covering skill
 * (with their grade span and facets); `packLoops` are the K12-5 ledger's
 * runtime-bound planner loops for the entry (plannerLoopLevels,
 * packGradeBand, exactGrade). PreK needs an exact PRE_K pack: templates and
 * K-group packs are fallback, named as such and never credited.
 */
export function instructionLayerFor({ grade, templates, packLoops }) {
  const prek = grade === "PreK";
  const loops = packLoops.filter((l) => l.plannerLoopLevels.includes("STANDARD"));
  const creditedLoops = prek ? loops.filter((l) => l.exactGrade && l.packGradeBand === "PRE_K") : loops;
  const creditedTemplates = prek ? [] : templates;
  const fallbacks = [];
  if (prek && templates.length > 0) fallbacks.push("template_k_fallback");
  if (prek && loops.length > creditedLoops.length) fallbacks.push("pack_k_fallback");
  const binding =
    creditedTemplates.length > 0 && creditedLoops.length > 0
      ? "template_and_pack"
      : creditedTemplates.length > 0
        ? "template"
        : creditedLoops.length > 0
          ? "pack_bound"
          : "none";
  const layer = {
    complete: binding !== "none",
    binding,
    templateIds: creditedTemplates.map((t) => t.id),
    packLoops: creditedLoops.map((l) => ({ packId: l.packId, skillId: l.skillId, gradeBand: l.packGradeBand, levels: l.plannerLoopLevels })),
    ...(fallbacks.length ? { fallbackOnly: fallbacks } : {}),
  };
  if (binding === "none") {
    const partial = packLoops.filter((l) => !l.plannerLoopLevels.includes("STANDARD"));
    layer.reason = prek && fallbacks.length
      ? `PreK is served only through K-group content (${fallbacks.join(", ")}); no PRE_K-labelled pack composes a planner loop`
      : partial.length
        ? `bound pack lacks a full planner loop: ${partial.map((l) => `${l.packId}:${l.plannerStandard}`).join("; ")}`
        : "no authored template binds a covering skill and no runtime-bound pack composes a planner loop";
  }
  return layer;
}

/**
 * Access/response modes and keyed-scoring facts of one authored template.
 * `isGradedStep(step, shell)` is the REAL lesson-shell predicate (a
 * feelings exit ticket with no correct choice is a check-in, not a graded
 * step; an unscored_reflective tutor grades nothing). A graded step is keyed
 * when it carries a correct choice, an order answer, a stage scene with a
 * checked response, or is a speak step (transcript rule). Self-report
 * check-ins are counted apart so they neither credit nor fail scoring.
 */
export function templateFacets(template, { isGradedStep, isScoredKind, shell }) {
  const steps = template.lesson?.steps ?? [];
  const scoredKinds = steps.filter((s) => isScoredKind(s.kind));
  const graded = shell ? scoredKinds.filter((s) => isGradedStep(s, shell)) : scoredKinds;
  const keyed = graded.filter((s) =>
    (Array.isArray(s.choices) && s.choices.some((c) => c.correct)) ||
    (Array.isArray(s.answer) && s.answer.length > 0) ||
    Boolean(s.scene) ||
    s.kind === "speak");
  return {
    modes: [...new Set(scoredKinds.map((s) => s.kind))].sort(),
    gradedSteps: graded.length,
    keyedSteps: keyed.length,
    selfReportSteps: scoredKinds.length - graded.length,
  };
}

async function main() {
  const check = process.argv.includes("--check");
  const ratchet = process.argv.includes("--ratchet");

  const ls = await importBuilt("packages/lesson-shell/dist/index.js");
  const sc = await importBuilt("packages/scoring/dist/index.js");

  // The K12-5 join: universe → catalogue → bank → reviewed packs → the REAL
  // runtime pack resolver (drafts denied) → the REAL objective-bound
  // planner. One compute, two reports; this report never re-implements it.
  const depth = await buildObjectiveDepthLedger();
  const depthById = new Map([...depth.entries, ...depth.adultEntries].map((r) => [r.id, r]));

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
  const bankReviewed = draftBank ? draftBank.status === "reviewed" : false;

  const templates = ls.getAllTemplates();
  const templateById = new Map(templates.map((t) => [t.id, t]));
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

  // The real grade guard's template pool per (tutor, grade) — reused by the
  // runtime layer and the servable table.
  const guardPool = new Map();
  const poolFor = (tutor, grade) => {
    const key = `${tutor}|${grade}`;
    if (guardPool.has(key)) return guardPool.get(key);
    const guardGrade = grade === "PreK" ? "K" : grade === "ADULT" ? "12" : grade;
    const range = ls.allowedGradeRange({ targetGrade: guardGrade, deliveryLevel: guardGrade }, "on_grade");
    const pool = ls.getTemplatesForTutor(tutor).filter((t) => {
      if (!range) return false;
      const span = sc.parseGradeSpan(t.gradeBand);
      return span && span.lo <= range.hi && span.hi >= range.lo;
    });
    guardPool.set(key, pool);
    return pool;
  };

  const perEntry = [];
  for (const entry of allEntries) {
    const covering = skillsByUniverseRef.get(entry.id) ?? [];
    const depthRow = depthById.get(entry.id) ?? null;
    const tutor = SUBJECT_TUTOR[entry.subject];
    const layers = {};

    const descriptorOk = (entry.descriptor ?? "").trim().length > 0 && !(entry.flags ?? []).includes("descriptor_pending");
    layers.catalogue = descriptorOk
      ? { complete: true }
      : { complete: false, reason: "descriptor pending" };

    if (covering.length === 0) {
      layers.skill = { complete: false, reason: "no graph skill references this entry (universeRefs)" };
    } else {
      const issues = [];
      for (const skill of covering) {
        if (!skill.subDomain) issues.push(`${skill.id}: no subDomain`);
        if (!(skill.label ?? "").trim() || !(skill.summary ?? "").trim()) issues.push(`${skill.id}: missing descriptions`);
        if (!(skill.evidenceStatements ?? []).length) issues.push(`${skill.id}: no evidence statements`);
      }
      layers.skill = issues.length === 0
        ? { complete: true, skillIds: covering.map((s) => s.id) }
        : { complete: false, reason: issues.join("; "), skillIds: covering.map((s) => s.id) };
    }

    if (covering.length === 0) {
      layers.prerequisites = { complete: false, reason: "blocked: skill layer incomplete" };
    } else {
      const missing = covering.filter((s) => !((s.prerequisites ?? []).length > 0 || s.entryPoint === true));
      layers.prerequisites = missing.length === 0
        ? { complete: true }
        : { complete: false, reason: missing.map((s) => `${s.id}: no prerequisites and not an entry point`).join("; ") };
    }

    const blocked = (why) => ({ complete: false, reason: `blocked: ${why}` });
    if (!layers.skill.complete) {
      layers.instruction = { ...blocked("skill layer incomplete"), binding: "none", templateIds: [], packLoops: [] };
      layers.items = blocked("skill layer incomplete");
      layers.renderer = blocked("skill layer incomplete");
      layers.scoring = blocked("skill layer incomplete");
      layers.reviewed = blocked("skill layer incomplete");
      layers.runtime = blocked("skill layer incomplete");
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
      // Only the entry's own tutor's templates can credit it: the runtime
      // selector (`getTemplatesForTutor`) never serves another tutor's
      // template, and the display-code suffix heuristic in
      // `skillCodeMatchesSkill` would otherwise bind, e.g., Muse's
      // "Expression" arts lesson to the reading skill `...rf.4.expression`.
      const bound = templates.filter((t) => t.tutorSlug === tutor).filter((t) =>
        covering.some((skill) => ls.templateBindsSkill(t, {
          id: skill.id,
          title: skill.label ?? "",
          gradeBand: skill.gradeBand ?? "",
          standardCode: skill.frameworkRefs?.[0]?.code ?? null,
        })));
      const packLoops = depthRow?.teaching?.boundPackLoops ?? [];
      layers.instruction = instructionLayerFor({ grade: entry.grade, templates: bound, packLoops });

      const creditedTemplates = layers.instruction.templateIds.map((id) => templateById.get(id)).filter(Boolean);
      const creditedLoops = packLoops.filter((l) =>
        layers.instruction.packLoops.some((c) => c.packId === l.packId && c.skillId === l.skillId));

      if (!layers.instruction.complete) {
        layers.renderer = blocked("no crediting instruction");
        layers.scoring = blocked("no crediting instruction");
      } else {
        const modes = new Set();
        const scoringIssues = [];
        for (const t of creditedTemplates) {
          const f = templateFacets(t, { isGradedStep: ls.isGradedStep, isScoredKind: ls.isScoredKind, shell: ls.getTutorShell(t.tutorSlug) });
          for (const m of f.modes) modes.add(`template:${m}`);
          if (f.gradedSteps === 0) scoringIssues.push(`${t.id}: no graded step (${f.selfReportSteps} self-report check-in(s) only)`);
          else if (f.keyedSteps < f.gradedSteps) scoringIssues.push(`${t.id}: ${f.gradedSteps - f.keyedSteps} graded step(s) without a key`);
        }
        for (const l of creditedLoops) {
          for (const m of l.responseModes ?? []) modes.add(`pack:${m}`);
          const s = l.scorers;
          if (!s || s.choiceKeyed + s.voiceKeyed + s.rubric === 0) scoringIssues.push(`${l.packId}/${l.skillId}: no keyed choice, keyed voice or rubric activity`);
        }
        layers.renderer = modes.size > 0
          ? { complete: true, modes: [...modes].sort() }
          : { complete: false, reason: "crediting instruction declares no response/access mode" };
        layers.scoring = scoringIssues.length === 0
          ? { complete: true }
          : { complete: false, reason: scoringIssues.join("; ") };
      }

      const reviewIssues = [];
      for (const s of depthRow?.skills ?? []) {
        if (s.graphStatus === "draft") reviewIssues.push(`${s.id}: graph ${s.graph ?? "?"} is draft (not servable)`);
      }
      // PreK evidence slots are filled by the PreK observation bank (the v3
      // bank is K-12 only), so the reviewed layer judges THAT bank's status
      // for PreK entries and the v3 bank's for every other grade.
      const entryBankReviewed = entry.grade === "PreK" ? prekBank?.status === "reviewed" : bankReviewed;
      if (!entryBankReviewed) reviewIssues.push(entry.grade === "PreK" ? "PreK observation bank is missing or not reviewed" : "item source is not a reviewed bank");
      for (const l of creditedLoops) if (!l.review) reviewIssues.push(`${l.packId}: no review attestation`);
      layers.reviewed = reviewIssues.length === 0
        ? {
            complete: true,
            ...(creditedTemplates.length ? { templateReview: "registry_sealed_authored_content (no separate reviewer attestation tracked)" } : {}),
          }
        : { complete: false, reason: reviewIssues.join("; ") };

      // Runtime eligibility at the EXACT grade.
      if (!layers.instruction.complete) {
        layers.runtime = blocked("no crediting instruction");
      } else {
        const pool = new Set(poolFor(tutor, entry.grade).map((t) => t.id));
        const servableTemplates = entry.grade === "PreK" ? [] : creditedTemplates.filter((t) => pool.has(t.id)).map((t) => t.id);
        const resolverBound = creditedLoops.filter((l) => (entry.grade === "PreK" ? l.exactGrade : true));
        layers.runtime = servableTemplates.length > 0 || resolverBound.length > 0
          ? {
              complete: true,
              ...(servableTemplates.length ? { templatesInGuardRange: servableTemplates } : {}),
              ...(resolverBound.length ? { resolverBoundPacks: [...new Set(resolverBound.map((l) => `${l.packId}${l.exactGrade ? "" : " (band-group)"}`))] } : {}),
            }
          : { complete: false, reason: entry.grade === "PreK"
              ? "no PRE_K-labelled pack resolves for PreK (grade guard has no PreK notion)"
              : "crediting template outside the grade guard's range and no resolver-bound pack at this grade" };
      }
    }

    // Legacy template-only view, kept for consumers of the previous shape.
    layers.lesson = layers.instruction.templateIds?.length
      ? { complete: true, templateIds: layers.instruction.templateIds }
      : { complete: false, reason: layers.skill.complete ? "no authored template binds a covering skill" : "blocked: skill layer incomplete" };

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

    const complete = LAYERS.every((layer) => layers[layer].complete);
    perEntry.push({
      id: entry.id,
      subject: entry.subject,
      subDomain: entry.subDomain,
      grade: entry.grade,
      excludedApproved: approved.has(entry.id),
      excludedProposed: proposed.has(entry.id),
      complete: complete && !approved.has(entry.id),
      depthClassification: depthRow?.classification ?? null,
      layers,
    });
  }

  // Roll-ups: per layer, per instruction binding, complete.
  const emptyGroup = () => ({
    complete: 0,
    total: 0,
    excluded: 0,
    layers: Object.fromEntries(LAYERS.map((l) => [l, 0])),
    instruction: { template: 0, pack_bound: 0, template_and_pack: 0, none: 0 },
  });
  const rollup = (keyOf) => {
    const groups = new Map();
    for (const row of perEntry) {
      const key = keyOf(row);
      if (!groups.has(key)) groups.set(key, emptyGroup());
      const g = groups.get(key);
      if (row.excludedApproved) g.excluded += 1;
      else {
        g.total += 1;
        if (row.complete) g.complete += 1;
        for (const l of LAYERS) if (row.layers[l].complete) g.layers[l] += 1;
        g.instruction[row.layers.instruction.binding] += 1;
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
      const pool = poolFor(tutor, grade);
      servable[subject][grade] = {
        tutor,
        inGuardTemplates: pool.length,
        templateIds: pool.map((t) => t.id),
        // The real resolver's packs at this exact grade (drafts denied).
        resolverPacks: (depth.runtime[tutor]?.[grade === "PreK" ? "PRE_K" : grade] ?? []).map((p) => ({ id: p.id, gradeBand: p.gradeBand, exact: p.exact })),
        note: grade === "PreK" ? "grade guard has no PreK notion; template pool evaluated at K and NOT credited for PreK (parseGrade treats PreK as null in production)" : undefined,
      };
    }
  }

  const totals = {
    entries: perEntry.filter((r) => !r.excludedApproved).length,
    complete: perEntry.filter((r) => r.complete).length,
    approvedExclusions: perEntry.filter((r) => r.excludedApproved).length,
    proposedExclusions: perEntry.filter((r) => r.excludedProposed).length,
    descriptorPending: perEntry.filter((r) => (r.layers.quality.reason ?? "") === "descriptor pending").length,
    layers: Object.fromEntries(LAYERS.map((l) => [l, perEntry.filter((r) => !r.excludedApproved && r.layers[l].complete).length])),
    instruction: {
      template: perEntry.filter((r) => !r.excludedApproved && r.layers.instruction.binding === "template").length,
      pack_bound: perEntry.filter((r) => !r.excludedApproved && r.layers.instruction.binding === "pack_bound").length,
      template_and_pack: perEntry.filter((r) => !r.excludedApproved && r.layers.instruction.binding === "template_and_pack").length,
      none: perEntry.filter((r) => !r.excludedApproved && r.layers.instruction.binding === "none").length,
      prekFallbackOnly: perEntry.filter((r) => !r.excludedApproved && r.grade === "PreK" && r.layers.instruction.fallbackOnly?.length).length,
    },
    /** The K12-5 ledger's own classification counts, for reconciliation (same entries, different unit). */
    objectiveDepth: depth.totals ? { complete: depth.totals.complete, loop_bound: depth.totals.loop_bound, partial_loop: depth.totals.partial_loop, mapping_only: depth.totals.mapping_only, full_gap: depth.totals.full_gap } : null,
  };

  const incomplete = perEntry.filter((r) => !r.complete && !r.excludedApproved);
  const report = {
    kind: "aivo.k12-coverage-report/2",
    note: "Generated by scripts/curriculum/k12-coverage-report.mjs — do not hand-edit. 'complete' means EVERY layer (catalogue, skill, prerequisites, instruction, items, renderer, scoring, reviewed, runtime, quality) passes for the universe entry; a pass in one layer never substitutes for another. The instruction layer's binding is a distinct value (template | pack_bound | template_and_pack | none); pack_bound reuses the K12-5 objective-depth join (real resolver + real planner). PreK is credited only through PRE_K-labelled packs. Approved exclusions are counted separately and never as complete. 'layers.lesson' is the legacy template-only view.",
    ...(draftBank ? { itemCoverageSource: `v3 ${draftBank.status} bank (provenance ${draftBank.provenance}; ${draftBank.status === "reviewed" ? `reviewer ${draftBank.reviewer}${draftBank.attestation ? `; content attested by ${draftBank.attestation.reviewer}, ${draftBank.attestation.items} items, sha256 ${draftBank.attestation.contentSha256}` : ""}` : "unreviewed"}), using exact skill IDs, evidence indices, and difficulty slots${prekBank ? `; PRE_K skills from the ${prekBank.status} PreK observation bank (reviewer ${prekBank.reviewer}, ${prekBank.items.length} protocols)` : ""}. Bank coverage does not qualify items for serving: import, calibration and runtime delivery are separate decisions.` } : {}),
    totals,
    bySubject: rollup((r) => r.subject),
    byGrade: rollup((r) => `${r.subject}|${r.grade}`),
    bySubDomain: rollup((r) => `${r.subject}|${r.subDomain}`),
    incompleteEntryIds: incomplete.map((r) => r.id),
    servableUnderAuthoredOnly: servable,
    readiness: "not evaluated by this report (decideLessonReadiness is exercised by services/learning-svc/tests/b01-lesson-readiness.integration.test.ts)",
    translation: await translationCoverageSection({ repoRoot: REPO_ROOT, skills, templates }),
    entries: perEntry,
  };

  // Layout: the summary (everything but the per-entry rows) in
  // k12-coverage-report.json, one entry shard per subject in
  // k12-coverage-report/<subject>.json — the report crossed the repository's
  // 5 MiB tracked-file ceiling once every layer carried its reason.
  const { entries: _entries, ...summary } = report;
  const shards = {};
  for (const subject of SUBJECTS) {
    shards[`k12-coverage-report/${subject}.json`] =
      JSON.stringify({ kind: SHARD_KIND, subject, entries: perEntry.filter((r) => r.subject === subject) }, null, 1) + "\n";
  }
  const json = JSON.stringify({
    ...summary,
    layout: {
      note: "Per-entry rows live in k12-coverage-report/<subject>.json (loadCoverageReport merges them back); sharded per subject to stay under the repository's 5 MiB tracked-file ceiling.",
      entryShards: Object.keys(shards),
    },
  }, null, 2) + "\n";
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
      const stale = [];
      if (readFileSync(OUT_JSON, "utf8") !== json) stale.push("k12-coverage-report.json");
      for (const [rel, body] of Object.entries(shards)) {
        const path = join(OUT_DIR, rel);
        if (!existsSync(path) || readFileSync(path, "utf8") !== body) stale.push(rel);
      }
      if (!existsSync(OUT_MD) || readFileSync(OUT_MD, "utf8") !== md) stale.push("k12-coverage-report.md");
      if (stale.length) {
        console.error(`✗ committed coverage report stale (${stale.join(", ")}) — regenerate with pnpm k12:coverage`);
        process.exit(1);
      }
    }
    console.log(`✓ k12 coverage ${check ? "report fresh" : ""}${check && ratchet ? ", " : ""}${ratchet ? "ratchet holds" : ""} (${totals.complete}/${totals.entries} complete)`);
    return;
  }

  mkdirSync(OUT_SHARD_DIR, { recursive: true });
  writeFileSync(OUT_JSON, json);
  for (const [rel, body] of Object.entries(shards)) writeFileSync(join(OUT_DIR, rel), body);
  writeFileSync(OUT_MD, md);
  console.log(`k12 coverage: ${totals.complete} of ${totals.entries} universe entries complete; ` +
    `${totals.approvedExclusions} approved exclusions; ${incomplete.length} incomplete (see ${OUT_MD})`);
}

function renderMarkdown(report) {
  const lines = [];
  const L = report.totals.layers;
  const I = report.totals.instruction;
  lines.push("# K-12 universe coverage report");
  lines.push("");
  lines.push("Generated by `scripts/curriculum/k12-coverage-report.mjs` — do not hand-edit.");
  lines.push("");
  if (report.itemCoverageSource) {
    lines.push(`Item coverage uses the ${report.itemCoverageSource}`);
    lines.push("");
  }
  lines.push(`**${report.totals.complete} of ${report.totals.entries} universe entries complete** ` +
    `(every layer). Approved exclusions: ${report.totals.approvedExclusions}. ` +
    `Proposed exclusions awaiting the owner: ${report.totals.proposedExclusions}. ` +
    `Descriptors pending: ${report.totals.descriptorPending}.`);
  lines.push("");
  lines.push("## Layers (distinct; a pass in one never substitutes for another)");
  lines.push("");
  lines.push("| layer | entries passing | meaning |");
  lines.push("|---|---:|---|");
  const meaning = {
    catalogue: "declared universe entry with a descriptor",
    skill: "catalogue skill references the entry with sub-domain, descriptions, evidence statements",
    prerequisites: "every covering skill declares prerequisites or an entry point",
    instruction: "authored template binds the skill (template) and/or a runtime-bound reviewed pack composes a planner loop (pack_bound); PreK only through PRE_K packs",
    items: "every evidence statement has easier / on-level / harder items",
    renderer: "crediting instruction declares a response/access mode",
    scoring: "crediting instruction carries a key or rubric for its scored work",
    reviewed: "graph servable (non-draft), reviewed item bank, review-attested packs",
    runtime: "runtime-eligible at the exact grade (real grade guard / real resolver, drafts denied)",
    quality: "quality verdict passes (placeholders, clones, keys)",
  };
  for (const layer of LAYERS) lines.push(`| ${layer} | ${L[layer]} | ${meaning[layer]} |`);
  lines.push("");
  lines.push(`Instruction binding: template ${I.template} · pack_bound ${I.pack_bound} · template_and_pack ${I.template_and_pack} · none ${I.none}. PreK entries served only through K-group content (not credited): ${I.prekFallbackOnly}.`);
  if (report.totals.objectiveDepth) {
    const d = report.totals.objectiveDepth;
    lines.push("");
    lines.push(`Reconciliation with the K12-5 objective-depth ledger (same entries, its own unit — never interchanged): complete ${d.complete}, loop_bound ${d.loop_bound}, partial_loop ${d.partial_loop}, mapping_only ${d.mapping_only}, full_gap ${d.full_gap}.`);
  }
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
  lines.push(`| subject | complete | of | approved exclusions | ${LAYERS.join(" | ")} | template / pack_bound / both |`);
  lines.push(`|---|---|---|---|${LAYERS.map(() => "---:").join("|")}|---|`);
  for (const [subject, g] of Object.entries(report.bySubject)) {
    lines.push(`| ${subject} | ${g.complete} | ${g.total} | ${g.excluded} | ${LAYERS.map((l) => g.layers[l]).join(" | ")} | ${g.instruction.template} / ${g.instruction.pack_bound} / ${g.instruction.template_and_pack} |`);
  }
  lines.push("");
  lines.push("## Per subject × exact grade");
  lines.push("");
  lines.push("Every grade is its own row (PreK, K, 1..12; ADULT for life). No tutor roll-up: a tutor's other subject never credits this one.");
  lines.push("");
  lines.push(`| subject | grade | complete | of | ${LAYERS.join(" | ")} | template / pack_bound / both / none |`);
  lines.push(`|---|---|---:|---:|${LAYERS.map(() => "---:").join("|")}|---|`);
  for (const subject of SUBJECTS) {
    for (const grade of GRADES) {
      const g = report.byGrade[`${subject}|${grade}`];
      if (!g) continue;
      lines.push(`| ${subject} | ${grade} | ${g.complete} | ${g.total} | ${LAYERS.map((l) => g.layers[l]).join(" | ")} | ${g.instruction.template} / ${g.instruction.pack_bound} / ${g.instruction.template_and_pack} / ${g.instruction.none} |`);
    }
  }
  lines.push("");
  lines.push("## Servable under authored_only today (real grade guard + registry + real pack resolver)");
  lines.push("");
  lines.push(`Readiness: ${report.readiness}.`);
  lines.push("");
  lines.push("| subject | grade | tutor | templates in guard range | resolver-bound packs (exact grade marked *) |");
  lines.push("|---|---|---|---|---|");
  for (const [subject, grades] of Object.entries(report.servableUnderAuthoredOnly)) {
    for (const [grade, cell] of Object.entries(grades)) {
      const packs = cell.resolverPacks.map((p) => `${p.id}${p.exact ? "*" : ""}`).join(", ") || "none";
      lines.push(`| ${subject} | ${grade} | ${cell.tutor} | ${cell.inGuardTemplates} | ${packs} |`);
    }
  }
  lines.push(...renderTranslationCoverageMarkdown(report.translation));
  return lines.join("\n") + "\n";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((err) => {
    console.error(`k12-coverage-report: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
