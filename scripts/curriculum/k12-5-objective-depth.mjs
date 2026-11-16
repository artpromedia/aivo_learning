#!/usr/bin/env node
/**
 * K12-5 objective-depth inventory (classroom curriculum seeding program).
 *
 * The universe/layer report (k12-coverage-report.mjs) judges the "lesson"
 * layer by the lesson-shell TEMPLATE registry alone, while the K12-4
 * ledger judges 56 tutor × band slices by PACK PRESENCE alone. Neither
 * says whether a given objective is actually TAUGHT: this script joins
 * every source that can teach or assess a universe entry and reports,
 * per entry, per skill and per evidence statement, what exists and what
 * is missing — so no skill is declared absent while another source
 * carries it, and no slice is declared covered because a pack exists.
 *
 * Sources joined (all from the committed repository, none hand-typed):
 *   universe      packages/skill-graphs/data/k12-universe/<subject>.json
 *   catalogue     packages/skill-graphs/data/catalogue.generated.json
 *                 (+ SEED_GRAPHS for graph status: draft vs reviewed/signed)
 *   bank          packages/item-bank/data/assessment-bank-v3/ (readBankV3)
 *                 + packages/item-bank/data/assessment-bank-prek/ for PRE_K
 *                 evidence slots (readPreKBank; observation protocols)
 *   seeded packs  @aivo/content-pack SEEDED_PACKS (reviewed, sealed)
 *   starter packs services/tutor-svc/src/content-packs (reviewed, sealed)
 *   drafts        services/tutor-svc draft supplements — reported
 *                 SEPARATELY, never as reviewed coverage
 *   templates     @aivo/lesson-shell registry (templateBindsSkill)
 *   runtime       tutor-svc resolvePlanContentPacks (the REAL serving-order
 *                 pack resolver, drafts denied) and composeLearningPlan
 *                 (the REAL objective-bound planner) per bound pack × skill
 *                 × functioning level
 *
 * Classification per PreK-12 universe entry (ADULT entries are reported in
 * their own section and never enter the PreK-12 denominator):
 *   full_gap      no catalogue skill references the entry
 *   mapping_only  skill(s) exist but nothing reviewed teaches them (no pack
 *                 activity, no template)
 *   partial_loop  reviewed teaching exists somewhere, but no pack the
 *                 runtime resolver serves at the entry's grade lets the
 *                 planner compose a full loop for a covering skill
 *   loop_bound    a runtime-bound pack composes a full planner loop for a
 *                 covering skill at STANDARD (levels listed)
 *   complete      loop_bound AND every evidence statement has easier /
 *                 on-level / harder items AND the skill's graph is servable
 *
 * Outputs under docs/curriculum/k12-5/: objective-depth-ledger.json (roll-ups,
 * runtime inventory, pack matrix, sources, shard index), .md, one
 * objective-depth/<subject>.json shard with the per-entry rows, and
 * work-orders.json (manifest) plus work-orders/<subject>.json shards —
 * sharded per subject so no tracked file crosses the repository's 5 MiB
 * ceiling (scripts/ci/check-no-large-weights.mjs), the same layout the v3
 * item bank uses. Run with the tutor service's tsx after building:
 *
 *   pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-5-objective-depth.mjs [--check] [--snapshot <dir>]
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";
import { bankContentDigest } from "./k12-3-validate-bank.mjs";
import { readPreKBank } from "./k12-5-validate-prek-bank.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-5");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const norm = (id) => String(id).trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");

const SUBJECTS = [
  "math", "reading", "writing", "science", "social-studies", "social",
  "coding", "speech", "geography", "music", "physical-education",
  "world-languages", "engineering", "executive-function", "life", "art",
];
const GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const SUBJECT_TUTOR = {
  math: "nova", reading: "sage", writing: "sage", science: "spark",
  "social-studies": "chrono", social: "harmony", coding: "pixel",
  speech: "echo", geography: "atlas", music: "cadence",
  "physical-education": "vigor", "world-languages": "lingua",
  engineering: "forge", "executive-function": "compass", life: "compass",
  art: "muse",
};
const PHASES = ["instruction", "guided_practice", "independent_practice", "formative_check", "reteach", "transfer", "summative"];
const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];
const universeGradeToBand = (g) => (g === "PreK" ? "PRE_K" : g);
const gradeGroup = (g) => {
  if (g === "PreK") return "PreK";
  if (g === "ADULT") return "ADULT";
  if (g === "K" || Number(g) <= 2) return "K-2";
  if (Number(g) <= 5) return "3-5";
  if (Number(g) <= 8) return "6-8";
  return "9-12";
};

async function importDist(rel) {
  const path = join(REPO_ROOT, rel);
  if (!existsSync(path)) throw new Error(`built package missing: ${rel} — build the curriculum packages first`);
  return import(pathToFileURL(path).href);
}
async function importSrc(rel) {
  return import(pathToFileURL(join(REPO_ROOT, rel)).href);
}

function hashTree(dir, filter) {
  const out = {};
  const walk = (d) => {
    for (const name of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, name.name);
      if (name.isDirectory()) walk(p);
      else if (filter(p)) out[relative(REPO_ROOT, p)] = sha256(readFileSync(p));
    }
  };
  walk(dir);
  return out;
}

/**
 * The ledger records content hashes only (no git ref). Ledgers written before
 * that carried a provenance-only `gitHead`; mask it so `--check` compares
 * sources, not branches, against either shape.
 */
export function maskGitHead(text) {
  return text
    .replace(/"gitHead": (null|"[^"]*")/g, '"gitHead": "<masked>"')
    .replace(/git HEAD: `[^`]*`/g, "git HEAD: `<masked>`");
}

/**
 * The human act a pack's release notes record as its review of record
 * (K12-7). Read from the pack itself, never assigned here:
 *   owner_attested     the notes carry `owner-attested:<date>` (the one
 *                      owner form of scripts/curriculum/attestation-rule.mjs)
 *   owner_approved     the notes record the owner's dated approval in prose
 *                      (the K12-5 PreK packs)
 *   sealed_code_review a seed sealed in source with no owner statement in
 *                      its notes: the merged pull request is the review of
 *                      record (docs/curriculum/k12-4/wave-4-review.md)
 */
export function reviewOfRecordOf(pack) {
  if (!pack?.review?.reviewerId) return null;
  const notes = String(pack.review.releaseNotes ?? "");
  const attested = [...notes.matchAll(/owner-attested:(\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]).sort();
  if (attested.length) return { kind: "owner_attested", date: attested[attested.length - 1] };
  const approved = notes.match(/owner[^.]{0,80}?approved on (\d{4}-\d{2}-\d{2})/i) ?? notes.match(/owner-approved[^.]{0,120}?\((\d{4}-\d{2}-\d{2})\)/i);
  if (approved) return { kind: "owner_approved", date: approved[1] };
  return { kind: "sealed_code_review", date: String(pack.review.reviewedAt ?? "").slice(0, 10) || null };
}

/**
 * Build the whole objective-depth ledger in memory (every join the file
 * header lists, nothing read from a committed report). Shared with
 * k12-coverage-report.mjs, whose instructional-content layer credits the
 * SAME runtime-bound planner loops this ledger classifies — one join, two
 * reports, no re-implementation. Requires a TS-capable loader (tutor-svc's
 * tsx) because the real resolver and planner are TypeScript sources.
 */
export async function buildObjectiveDepthLedger() {
  const sg = await importDist("packages/skill-graphs/dist/index.js");
  const cp = await importDist("packages/content-pack/dist/index.js");
  const ls = await importDist("packages/lesson-shell/dist/index.js");
  const tutorRegistry = await importSrc("services/tutor-svc/src/modes/registry.ts");
  const starters = await importSrc("services/tutor-svc/src/content-packs/index.ts");
  const drafts = await importSrc("services/tutor-svc/src/content-packs/draft-supplements.ts");
  const learningPlan = await importSrc("services/tutor-svc/src/routes/learningPlan.ts");
  const planner = await importSrc("services/tutor-svc/src/agent/planner.ts");
  const adaptive = await importSrc("services/tutor-svc/src/agent/adaptive-state.ts");
  const pedagogy = await importSrc("services/tutor-svc/src/agent/pedagogy/registry.ts");

  // ── Sources and hashes ────────────────────────────────────────────────
  const catalogue = readJson(CATALOGUE);
  const skills = catalogue.skills;
  const skillsById = new Map(skills.map((s) => [s.id, s]));
  const skillsByUniverseRef = new Map();
  for (const s of skills) for (const ref of s.universeRefs ?? []) {
    if (!skillsByUniverseRef.has(ref)) skillsByUniverseRef.set(ref, []);
    skillsByUniverseRef.get(ref).push(s);
  }
  const graphStatusBySkill = new Map();
  const graphIdBySkill = new Map();
  for (const graph of sg.SEED_GRAPHS) {
    for (const skill of graph.skills) {
      const id = norm(skill.id);
      if (!graphStatusBySkill.has(id)) {
        graphStatusBySkill.set(id, graph.status ?? "legacy");
        graphIdBySkill.set(id, graph.id);
      }
    }
  }
  // The v3 bank is K-12 only by contract; PRE_K evidence slots are filled by
  // the PreK observation bank (adult-run protocols on the four-state ladder),
  // which carries the same skillId / evidenceStatement / difficulty keys.
  const bank = readBankV3(REPO_ROOT);
  // The ledger copies the bank's attestation into its sources, so it must
  // cover the content read here (k12-3-validate-bank.mjs is the full check).
  if (bank?.attestation && bank.attestation.contentSha256 !== bankContentDigest(bank.items)) {
    throw new Error("the v3 bank's attestation does not cover its current item content: run node scripts/curriculum/k12-3-validate-bank.mjs");
  }
  const prekBank = readPreKBank(REPO_ROOT);
  const itemsBySkill = new Map();
  for (const item of [...(bank?.items ?? []), ...(prekBank?.items ?? [])]) {
    const id = norm(item.skillId);
    if (!itemsBySkill.has(id)) itemsBySkill.set(id, []);
    itemsBySkill.get(id).push(item);
  }

  const seeded = Object.values(cp.SEEDED_PACKS);
  const starterPacks = Object.entries(starters.STARTER_CONTENT_PACKS).map(([tutor, pack]) => ({ tutor, pack }));
  const reviewedPacks = [
    ...seeded.map((pack) => ({ pack, kind: "seeded" })),
    ...starterPacks.map(({ pack }) => ({ pack, kind: "starter" })),
  ];
  const draftSupplements = drafts.DRAFT_PACK_SUPPLEMENTS;

  // phases per (packId, normalized skill) across reviewed packs
  const packSkillPhases = new Map(); // packId -> Map<skillId, Set<phase>>
  // per (packId, normalized skill): the renderer/access modes and the
  // scorer kinds the skill's own activities carry — the coverage report's
  // renderer and scoring layers read these per bound loop, never a
  // pack-wide total that another skill's activities could satisfy.
  const packSkillFacets = new Map(); // packId -> Map<skillId, facets>
  function skillFacetsOf(pack) {
    const m = new Map();
    const packModes = new Map(LEVELS.map((l) => [l, pack.levelAdaptations?.[l]?.responseModes ?? []]));
    for (const a of pack.activities) {
      const id = norm(a.skillId);
      const f = m.get(id) ?? { activityTypes: new Set(), responseModes: new Set(), levels: new Set(), choiceKeyed: 0, voiceKeyed: 0, rubric: 0, freeForm: 0, activities: 0 };
      f.activities += 1;
      f.activityTypes.add(a.type);
      for (const l of a.adaptations?.functioningLevels ?? []) {
        f.levels.add(l);
        for (const mode of packModes.get(l) ?? []) f.responseModes.add(mode);
      }
      for (const v of Object.values(a.adaptations?.variants ?? {})) if (v?.responseMode) f.responseModes.add(v.responseMode);
      if (Array.isArray(a.choices) && a.choices.some((c) => c.correct)) f.choiceKeyed += 1;
      if (a.type === "voice" && a.expectedAnswer) f.voiceKeyed += 1;
      if (a.rubric) f.rubric += 1;
      if (a.freeForm) f.freeForm += 1;
      m.set(id, f);
    }
    return m;
  }
  const anywherePhases = new Map(); // skillId -> Set<phase> (reviewed only)
  const anywherePacks = new Map(); // skillId -> Set<packId>
  for (const { pack } of reviewedPacks) {
    const m = new Map();
    for (const a of pack.activities) {
      const id = norm(a.skillId);
      if (!m.has(id)) m.set(id, new Set());
      m.get(id).add(a.phase ?? "unphased");
      if (!anywherePhases.has(id)) anywherePhases.set(id, new Set());
      anywherePhases.get(id).add(a.phase ?? "unphased");
      if (!anywherePacks.has(id)) anywherePacks.set(id, new Set());
      anywherePacks.get(id).add(pack.id);
    }
    packSkillPhases.set(pack.id, m);
    packSkillFacets.set(pack.id, skillFacetsOf(pack));
  }
  const draftSkillPhases = new Map(); // skillId -> Set<phase> from drafts only
  for (const sup of draftSupplements) {
    for (const a of sup.activities ?? []) {
      const id = norm(a.skillId);
      if (!draftSkillPhases.has(id)) draftSkillPhases.set(id, new Set());
      draftSkillPhases.get(id).add(a.phase ?? "unphased");
    }
  }

  const templates = ls.getAllTemplates();
  const templateBinds = (skill) => templates.filter((t) => ls.templateBindsSkill(t, {
    id: skill.id,
    title: skill.label ?? "",
    gradeBand: skill.gradeBand ?? "",
    standardCode: skill.frameworkRefs?.[0]?.code ?? null,
  })).map((t) => t.id);

  // ── Runtime pack resolution per tutor × band (drafts denied) ─────────
  const tutors = tutorRegistry.listTutorDefinitions();
  const runtime = {}; // tutor -> band -> [{id, source, gradeBand}]
  for (const [key, def] of tutors) {
    runtime[key] = {};
    for (const band of def.gradeBands) {
      const candidates = learningPlan.resolvePlanContentPacks(key, undefined, band, { AIVO_DRAFT_TUTOR_CONTENT: "deny" });
      runtime[key][band] = candidates.map(({ pack, source }) => ({ id: pack.id, source, gradeBand: pack.gradeBand, exact: pack.gradeBand === band }));
    }
  }

  // ── Real planner per (tutor, pack, skill, level) — memoised ──────────
  const NOW = () => new Date("2026-11-08T00:00:00Z");
  const planMemo = new Map();
  const packById = new Map(reviewedPacks.map(({ pack }) => [pack.id, pack]));
  function planLoop(tutorKey, packId, skillOriginalId, level) {
    const memoKey = `${tutorKey}|${packId}|${skillOriginalId}|${level}`;
    if (planMemo.has(memoKey)) return planMemo.get(memoKey);
    const def = tutorRegistry.getTutorDefinition(tutorKey);
    const pack = packById.get(packId);
    let result;
    if (!def || !pack || !def.functioningLevels.includes(level)) result = { ok: false, reason: "level_not_declared" };
    else {
      const pedagogyPack = pedagogy.getPedagogyPack(tutorKey);
      if (!pedagogyPack) result = { ok: false, reason: "no_pedagogy_pack" };
      else {
        try {
          const adaptiveState = adaptive.buildAdaptiveStateV2({
            brainContext: { grade_band: pack.gradeBand, functioning_level_profile: { level } },
            functioningLevel: level,
            def,
            aiPersonalizationConsent: false,
            now: NOW,
          });
          const plan = planner.composeLearningPlan({
            tutorKey, def, pedagogyPack, contentPack: pack, adaptiveState,
            tenantId: "inventory", learnerId: "inventory", tutorProfileVersion: "inventory",
            allowScaffold: true, objectiveSkillIds: [skillOriginalId], draftSupplement: null,
            now: NOW, idFactory: () => "inventory",
          });
          result = { ok: plan.objective.skillIds.includes(skillOriginalId), reason: plan.objective.skillIds.includes(skillOriginalId) ? "bound" : "planner_chose_other_objective" };
        } catch (err) {
          result = { ok: false, reason: err instanceof planner.PlannerError ? err.code : "error" };
        }
      }
    }
    planMemo.set(memoKey, result);
    return result;
  }
  // original (seed-spelled) skill id for a catalogue skill: planner matches on pack activity skillIds
  const originalIdByNorm = new Map();
  for (const { pack } of reviewedPacks) for (const a of pack.activities) originalIdByNorm.set(norm(a.skillId), a.skillId);

  // ── Universe walk ─────────────────────────────────────────────────────
  const entries = [];
  const adultEntries = [];
  for (const subject of SUBJECTS) {
    const doc = readJson(join(UNIVERSE_DIR, `${subject}.json`));
    for (const entry of doc.entries) (entry.grade === "ADULT" ? adultEntries : entries).push(entry);
  }

  function assess(entry) {
    const tutor = SUBJECT_TUTOR[entry.subject];
    const band = universeGradeToBand(entry.grade);
    const covering = skillsByUniverseRef.get(entry.id) ?? [];
    const boundPacks = runtime[tutor]?.[band] ?? [];
    const row = {
      id: entry.id, subject: entry.subject, grade: entry.grade, subDomain: entry.subDomain, tutor,
      skills: [], templates: [], boundPackIds: boundPacks.map((p) => p.id),
      boundExactGrade: boundPacks.some((p) => p.exact),
      items: { complete: false, missingSlots: [] },
      teaching: { reviewedPhasesAnywhere: [], reviewedPacksAnywhere: [], draftPhases: [], boundPackLoops: [] },
      graphServable: false,
      classification: "full_gap",
      missing: [],
    };
    if (covering.length === 0) {
      row.missing.push("catalogue skill with universeRefs");
      return row;
    }
    const missingSlots = [];
    const phasesAnywhere = new Set();
    const packsAnywhere = new Set();
    const draftPhases = new Set();
    let anyServable = false;
    for (const skill of covering) {
      const status = graphStatusBySkill.get(skill.id) ?? "unknown";
      const servable = status !== "draft";
      if (servable) anyServable = true;
      row.skills.push({
        id: skill.id, label: skill.label, graph: graphIdBySkill.get(skill.id) ?? null, graphStatus: status,
        evidenceStatements: (skill.evidenceStatements ?? []).length,
        prerequisites: skill.prerequisites ?? [], entryPoint: skill.entryPoint === true,
      });
      const items = itemsBySkill.get(skill.id) ?? [];
      for (const [index] of (skill.evidenceStatements ?? []).entries()) {
        const slots = new Set(items.filter((i) => i.evidenceStatement === index).map((i) => i.difficulty));
        for (const slot of ["easier", "on_level", "harder"]) if (!slots.has(slot)) missingSlots.push(`${skill.id}#${index}:${slot}`);
      }
      if ((skill.evidenceStatements ?? []).length === 0) missingSlots.push(`${skill.id}: no evidence statements`);
      for (const p of anywherePhases.get(skill.id) ?? []) phasesAnywhere.add(p);
      for (const p of anywherePacks.get(skill.id) ?? []) packsAnywhere.add(p);
      for (const p of draftSkillPhases.get(skill.id) ?? []) draftPhases.add(p);
      row.templates.push(...templateBinds(skill));
      for (const bp of boundPacks) {
        const phases = packSkillPhases.get(bp.id)?.get(skill.id);
        if (!phases) continue;
        const original = originalIdByNorm.get(skill.id) ?? skill.id;
        const levels = LEVELS.filter((level) => planLoop(tutor, bp.id, original, level).ok);
        const standard = planLoop(tutor, bp.id, original, "STANDARD");
        const facets = packSkillFacets.get(bp.id)?.get(skill.id);
        const pack = packById.get(bp.id);
        row.teaching.boundPackLoops.push({
          packId: bp.id, source: bp.source, skillId: skill.id, phases: PHASES.filter((p) => phases.has(p)),
          sevenPhases: PHASES.every((p) => phases.has(p)), plannerLoopLevels: levels, plannerStandard: standard.reason,
          // Exact-grade binding (the pack is labelled for THIS grade) vs the
          // band-group fallback the resolver serves; PreK credit needs exact.
          packGradeBand: bp.gradeBand, exactGrade: bp.exact,
          // The pack's review attestation (sealed reviewer + timestamp), or null.
          review: pack?.review?.reviewerId ? { reviewerId: pack.review.reviewerId, reviewedAt: pack.review.reviewedAt ?? null } : null,
          // Renderer/access modes and scorer kinds of THIS skill's activities.
          responseModes: [...(facets?.responseModes ?? [])].sort(),
          activityTypes: [...(facets?.activityTypes ?? [])].sort(),
          scorers: facets
            ? { choiceKeyed: facets.choiceKeyed, voiceKeyed: facets.voiceKeyed, rubric: facets.rubric, freeForm: facets.freeForm, activities: facets.activities }
            : null,
        });
      }
    }
    row.graphServable = anyServable;
    row.items = { complete: missingSlots.length === 0, missingSlots: missingSlots.slice(0, 12), missingCount: missingSlots.length };
    row.teaching.reviewedPhasesAnywhere = PHASES.filter((p) => phasesAnywhere.has(p));
    row.teaching.reviewedPacksAnywhere = [...packsAnywhere].sort();
    row.teaching.draftPhases = PHASES.filter((p) => draftPhases.has(p));
    const loopBound = row.teaching.boundPackLoops.some((l) => l.plannerLoopLevels.includes("STANDARD"));
    const taughtAnywhere = phasesAnywhere.size > 0 || row.templates.length > 0;
    if (loopBound) row.classification = row.items.complete && anyServable ? "complete" : "loop_bound";
    else if (taughtAnywhere) row.classification = "partial_loop";
    else row.classification = "mapping_only";
    if (!loopBound) {
      if (!taughtAnywhere) row.missing.push("reviewed teaching activities for the covering skill (no pack, no template)");
      else if (row.teaching.boundPackLoops.length === 0) row.missing.push(`teaching exists (${row.teaching.reviewedPacksAnywhere.join(", ") || "template only"}) but no runtime-bound pack at grade ${entry.grade} carries the skill`);
      else row.missing.push(`bound pack lacks a full planner loop: ${row.teaching.boundPackLoops.map((l) => `${l.packId}:${l.plannerStandard}`).join("; ")}`);
    }
    if (!row.items.complete) row.missing.push(`${missingSlots.length} assessment slot(s) without a reviewed item`);
    if (!anyServable) row.missing.push("covering skill lives only in a draft graph (not servable)");
    if (!row.boundExactGrade && entry.grade === "PreK") row.missing.push("no PRE_K-labelled pack: PreK is served only through K-2 fallback");
    return row;
  }

  const ledger = entries.map(assess);
  const adultLedger = adultEntries.map(assess);

  // ── Roll-ups ──────────────────────────────────────────────────────────
  const classes = ["full_gap", "mapping_only", "partial_loop", "loop_bound", "complete"];
  const emptyCount = () => Object.fromEntries([...classes, "entries", "skillMapped", "itemsComplete", "taughtAnywhere", "templateBound", "prekExactBound"].map((k) => [k, 0]));
  const bySubjectGrade = {};
  const bySubject = {};
  const bump = (bucket, row) => {
    bucket.entries += 1;
    bucket[row.classification] += 1;
    if (row.skills.length) bucket.skillMapped += 1;
    if (row.items.complete) bucket.itemsComplete += 1;
    if (row.teaching.reviewedPhasesAnywhere.length || row.templates.length) bucket.taughtAnywhere += 1;
    if (row.templates.length) bucket.templateBound += 1;
    if (row.grade === "PreK" && row.boundExactGrade) bucket.prekExactBound += 1;
  };
  for (const row of ledger) {
    const key = `${row.subject}|${row.grade}`;
    bySubjectGrade[key] ??= emptyCount();
    bySubject[row.subject] ??= emptyCount();
    bump(bySubjectGrade[key], row);
    bump(bySubject[row.subject], row);
  }
  const totals = emptyCount();
  for (const row of ledger) bump(totals, row);

  // ── Pack inventory: phases per skill, access, renderer, scorer ───────
  const packInventory = reviewedPacks.map(({ pack, kind }) => {
    const bySkill = packSkillPhases.get(pack.id);
    const levelCounts = Object.fromEntries(LEVELS.map((l) => [l, 0]));
    const responseModes = Object.fromEntries(LEVELS.map((l) => [l, new Set(pack.levelAdaptations?.[l]?.responseModes ?? [])]));
    const types = new Set();
    let rubrics = 0, freeForm = 0, voiceKeyed = 0, choiceKeyed = 0;
    for (const a of pack.activities) {
      types.add(a.type);
      for (const l of a.adaptations?.functioningLevels ?? []) levelCounts[l] += 1;
      for (const [l, v] of Object.entries(a.adaptations?.variants ?? {})) if (v?.responseMode) responseModes[l]?.add(v.responseMode);
      if (a.rubric) rubrics += 1;
      if (a.freeForm) freeForm += 1;
      if (a.type === "voice" && a.expectedAnswer) voiceKeyed += 1;
      if (Array.isArray(a.choices) && a.choices.some((c) => c.correct)) choiceKeyed += 1;
    }
    const skillRows = [...bySkill.entries()].map(([skillId, phases]) => ({
      skillId, phases: PHASES.filter((p) => phases.has(p)), sevenPhases: PHASES.every((p) => phases.has(p)),
      inCatalogue: skillsById.has(skillId), graphStatus: graphStatusBySkill.get(skillId) ?? "unknown",
    }));
    return {
      id: pack.id, kind, version: pack.version, subject: pack.subject, gradeBand: pack.gradeBand,
      skillGraphRefs: pack.skillGraphRefs, activities: pack.activities.length, assets: pack.assets.length,
      reviewer: pack.review?.reviewerId ?? null, reviewedAt: pack.review?.reviewedAt ?? null, publishedAt: pack.publishedAt,
      // K12-7: the exact revision a release row cites, and the human act the
      // pack's own release notes record as its review of record.
      contentDigest: pack.review?.contentDigest ?? null,
      reviewOfRecord: reviewOfRecordOf(pack),
      activityTypes: [...types].sort(), levelActivityCounts: levelCounts,
      responseModesByLevel: Object.fromEntries(Object.entries(responseModes).map(([l, s]) => [l, [...s].sort()])),
      scorers: { choiceKeyed, voiceKeyed, rubrics, freeForm },
      skills: skillRows.sort((a, b) => a.skillId.localeCompare(b.skillId)),
      skillsWithSevenPhases: skillRows.filter((r) => r.sevenPhases).length,
    };
  });

  // K12-7: the functioning levels each tutor declares (the planner refuses
  // any other), so a row can say which declared levels a loop does NOT bind.
  const tutorLevels = Object.fromEntries([...tutors].map(([key, def]) => [key, [...def.functioningLevels]]));

  // ── Tutor × subject × exact grade serving ledger ─────────────────────
  const tutorLedger = [];
  for (const [key, def] of tutors) {
    for (const band of def.gradeBands) {
      const bound = runtime[key][band];
      const universeGrade = band === "PRE_K" ? "PreK" : band;
      const subjectsForTutor = SUBJECTS.filter((s) => SUBJECT_TUTOR[s] === key);
      for (const subject of subjectsForTutor) {
        const rows = (band === "ADULT" ? adultLedger : ledger).filter((r) => r.subject === subject && r.grade === universeGrade);
        tutorLedger.push({
          tutor: key, subject, gradeBand: band,
          boundPacks: bound.map((p) => `${p.source}${p.exact ? "" : ` (pack grade ${p.gradeBand}, group fallback)`}`),
          exactGradePack: bound.some((p) => p.exact),
          universeEntries: rows.length,
          complete: rows.filter((r) => r.classification === "complete").length,
          loopBound: rows.filter((r) => r.classification === "loop_bound" || r.classification === "complete").length,
          mappingOnlyOrGap: rows.filter((r) => r.classification === "mapping_only" || r.classification === "full_gap").length,
        });
      }
    }
  }

  // ── Work orders (nonoverlapping shards) ──────────────────────────────
  const workOrders = {};
  for (const row of ledger) {
    if (row.classification === "complete") continue;
    const shard = row.grade === "PreK" ? `${row.subject}/PreK` : `${row.subject}/${gradeGroup(row.grade)}`;
    workOrders[shard] ??= { shard, subject: row.subject, gradeGroup: row.grade === "PreK" ? "PreK" : gradeGroup(row.grade), tutor: row.tutor, owner: `curriculum-${row.subject} (subject specialist) with ${row.tutor} renderer owner`, rows: [] };
    const skillRows = row.skills.length ? row.skills : [{ id: null, evidenceStatements: 0 }];
    for (const skill of skillRows) {
      const statements = skill.id ? (skillsById.get(skill.id)?.evidenceStatements ?? []) : [];
      const evidence = statements.length ? statements.map((text, index) => ({ index, text, slotsMissing: row.items.missingSlots.filter((m) => m.startsWith(`${skill.id}#${index}:`)).map((m) => m.split(":").pop()) })) : [{ index: null, text: null, slotsMissing: ["no evidence statements authored"] }];
      workOrders[shard].rows.push({
        subject: row.subject, level: row.grade, subDomain: row.subDomain, universeEntry: row.id, skillId: skill.id,
        graphStatus: skill.graphStatus ?? null, classification: row.classification, evidence, missing: row.missing,
        reviewedTeachingPacks: row.teaching.reviewedPacksAnywhere, boundPackIds: row.boundPackIds, templates: row.templates,
      });
    }
  }

  // Content hashes only: the checked-out ref differs per branch/CI checkout,
  // so recording it would make --check fail everywhere but the generating branch.
  const sources = {
    catalogue: sha256(readFileSync(CATALOGUE)),
    universe: hashTree(UNIVERSE_DIR, (p) => p.endsWith(".json")),
    bank: hashTree(join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v3"), (p) => p.endsWith(".json")),
    bankStatus: bank ? { status: bank.status, provenance: bank.provenance, reviewer: bank.reviewer, items: bank.items.length, attestation: bank.attestation ?? null } : null,
    contentPackSeeds: hashTree(join(REPO_ROOT, "packages/content-pack/src/seeds"), (p) => p.endsWith(".ts")),
    starterPacks: hashTree(join(REPO_ROOT, "services/tutor-svc/src/content-packs"), (p) => p.endsWith(".ts")),
    skillGraphSeeds: hashTree(join(REPO_ROOT, "packages/skill-graphs/src/seeds"), (p) => p.endsWith(".ts")),
  };

  const report = {
    kind: "aivo.k12-5-objective-depth/1",
    note: "Generated by scripts/curriculum/k12-5-objective-depth.mjs — do not hand-edit. Reviewed sources only count toward classification; draft supplements are listed separately and never as coverage. ADULT entries are reported apart from the PreK-12 denominator.",
    denominators: {
      universeEntriesPreK12: ledger.length, universeEntriesAdult: adultLedger.length,
      catalogueSkills: skills.length, catalogueSkillsWithUniverseRefs: skills.filter((s) => (s.universeRefs ?? []).length).length,
      evidenceStatements: skills.reduce((a, s) => a + (s.evidenceStatements ?? []).length, 0),
      reviewedPacks: reviewedPacks.length, seededPacks: seeded.length, starterPacks: starterPacks.length,
      reviewedActivities: reviewedPacks.reduce((a, { pack }) => a + pack.activities.length, 0),
      distinctSkillsTaughtInSeededPacks: new Set(seeded.flatMap((p) => p.activities.map((a) => norm(a.skillId)))).size,
      seededSkillsWithInstruction: [...new Map(seeded.flatMap((p) => p.activities.map((a) => [norm(a.skillId), null]))).keys()].filter((id) => [...seeded].some((p) => p.activities.some((a) => norm(a.skillId) === id && a.phase === "instruction"))).length,
      seededSkillsWithSevenPhases: (() => { const m = new Map(); for (const p of seeded) for (const a of p.activities) { const id = norm(a.skillId); if (!m.has(id)) m.set(id, new Set()); m.get(id).add(a.phase); } return [...m.values()].filter((s) => PHASES.every((p) => s.has(p))).length; })(),
      draftSupplements: draftSupplements.length, draftActivities: draftSupplements.reduce((a, s) => a + (s.activities?.length ?? 0), 0),
      lessonTemplates: templates.length,
    },
    totals, bySubject, bySubjectGrade,
    adult: { entries: adultLedger.length, byClassification: Object.fromEntries(classes.map((c) => [c, adultLedger.filter((r) => r.classification === c).length])), ids: adultLedger.map((r) => r.id) },
    runtime, tutorLevels, tutorLedger, packInventory, workOrders: Object.values(workOrders).sort((a, b) => a.shard.localeCompare(b.shard)),
    entries: ledger, adultEntries: adultLedger, sources,
  };
  return report;
}

async function main() {
  const check = process.argv.includes("--check");
  const snapIdx = process.argv.indexOf("--snapshot");
  const snapshotDir = snapIdx >= 0 ? resolve(process.argv[snapIdx + 1]) : null;

  const report = await buildObjectiveDepthLedger();
  const { totals, denominators } = report;
  const ledger = { length: denominators.universeEntriesPreK12 };
  const adultLedger = { length: denominators.universeEntriesAdult };

  const files = layoutReport(report);
  const outDir = snapshotDir ?? OUT_DIR;
  if (check && !snapshotDir) {
    const stale = [];
    for (const [rel, body] of Object.entries(files)) {
      const path = join(outDir, rel);
      if (!existsSync(path) || maskGitHead(readFileSync(path, "utf8")) !== maskGitHead(body)) stale.push(rel);
    }
    if (stale.length) { console.error(`✗ stale: ${stale.join(", ")} — regenerate with k12-5-objective-depth.mjs`); process.exit(1); }
    console.log(`✓ k12-5 objective-depth ledger fresh (${totals.complete}/${ledger.length} complete, ${totals.loop_bound} loop-bound, ${totals.partial_loop} partial, ${totals.mapping_only} mapping-only, ${totals.full_gap} gaps)`);
    return;
  }
  writeLayout(outDir, files);
  if (snapshotDir) console.log(`snapshot written to ${snapshotDir}`);
  else console.log(`k12-5 objective depth: ${totals.complete}/${ledger.length} complete, ${totals.loop_bound} loop-bound, ${totals.partial_loop} partial, ${totals.mapping_only} mapping-only, ${totals.full_gap} gaps; ADULT ${adultLedger.length} separate`);
}

/**
 * Split one in-memory report into the committed file layout: a summary
 * ledger (everything but the per-entry rows and the work-order rows), one
 * per-entry shard per subject, a work-order manifest and one work-order
 * shard per subject. Deterministic; the --check mode compares every file.
 */
export function layoutReport(report) {
  const files = {};
  const entryShards = {};
  for (const row of [...report.entries, ...report.adultEntries]) (entryShards[row.subject] ??= []).push(row);
  const workShards = {};
  for (const shard of report.workOrders) (workShards[shard.subject] ??= []).push(shard);
  const subjects = Object.keys(entryShards).sort();
  const { entries: _e, adultEntries: _a, workOrders: _w, ...summary } = report;
  files["objective-depth-ledger.json"] = JSON.stringify({
    ...summary,
    layout: {
      note: "Per-entry rows live in objective-depth/<subject>.json (PreK-12 and ADULT rows, each row carrying its grade); work orders live in work-orders.json (manifest) and work-orders/<subject>.json. Sharded per subject to stay under the repository's 5 MiB tracked-file ceiling.",
      entryShards: subjects.map((s) => `objective-depth/${s}.json`),
      workOrderShards: Object.keys(workShards).sort().map((s) => `work-orders/${s}.json`),
    },
  }, null, 1) + "\n";
  for (const subject of subjects) {
    files[`objective-depth/${subject}.json`] = JSON.stringify({ kind: "aivo.k12-5-objective-depth-shard/1", subject, entries: entryShards[subject] }, null, 1) + "\n";
  }
  files["work-orders.json"] = JSON.stringify({
    kind: "aivo.k12-5-work-orders/1",
    note: "Generated by scripts/curriculum/k12-5-objective-depth.mjs — nonoverlapping subject × grade-group shards; every row is one universe entry × covering skill with its evidence statements and the exact missing pieces. ADULT life-transition entries are excluded from these PreK-12 shards and listed in objective-depth-ledger.json#adult. Rows live in work-orders/<subject>.json.",
    shards: report.workOrders.map((w) => ({ shard: w.shard, subject: w.subject, gradeGroup: w.gradeGroup, tutor: w.tutor, owner: w.owner, rows: w.rows.length, file: `work-orders/${w.subject}.json`,
      byClassification: Object.fromEntries(["full_gap", "mapping_only", "partial_loop", "loop_bound"].map((c) => [c, w.rows.filter((r) => r.classification === c).length])) })),
  }, null, 1) + "\n";
  for (const subject of Object.keys(workShards).sort()) {
    files[`work-orders/${subject}.json`] = JSON.stringify({ kind: "aivo.k12-5-work-orders-shard/1", subject, shards: workShards[subject] }, null, 1) + "\n";
  }
  files["objective-depth-ledger.md"] = renderMarkdown(report);
  return files;
}

export function writeLayout(outDir, files) {
  mkdirSync(join(outDir, "objective-depth"), { recursive: true });
  mkdirSync(join(outDir, "work-orders"), { recursive: true });
  for (const [rel, body] of Object.entries(files)) writeFileSync(join(outDir, rel), body);
}

function renderMarkdown(r) {
  const L = [];
  const d = r.denominators;
  L.push("# K12-5 objective-depth ledger");
  L.push("");
  L.push("Generated by `scripts/curriculum/k12-5-objective-depth.mjs` — do not hand-edit. Reviewed sources only; draft supplements are listed apart and never count. ADULT entries are outside the PreK-12 denominator.");
  L.push("");
  L.push("## Denominators (never interchange)");
  L.push("");
  L.push("| unit | count |");
  L.push("|---|---:|");
  for (const [k, v] of Object.entries(d)) L.push(`| ${k} | ${v} |`);
  L.push("");
  L.push("## PreK-12 universe entries by classification");
  L.push("");
  L.push("| classification | entries | meaning |");
  L.push("|---|---:|---|");
  L.push(`| complete | ${r.totals.complete} | runtime-bound pack composes a full planner loop, every evidence statement has 3 reviewed items, graph servable |`);
  L.push(`| loop_bound | ${r.totals.loop_bound} | planner loop bound at the entry's grade, items or graph status still short |`);
  L.push(`| partial_loop | ${r.totals.partial_loop} | reviewed teaching exists somewhere but no bound pack composes the loop at this grade |`);
  L.push(`| mapping_only | ${r.totals.mapping_only} | skill (and usually items) exist, nothing reviewed teaches it |`);
  L.push(`| full_gap | ${r.totals.full_gap} | no catalogue skill references the entry |`);
  L.push("");
  L.push(`Other layer facts over the same ${r.totals.entries} entries: skill-mapped ${r.totals.skillMapped}, items complete ${r.totals.itemsComplete}, taught anywhere (reviewed) ${r.totals.taughtAnywhere}, lesson-shell template bound ${r.totals.templateBound}, PreK entries with a PRE_K-labelled bound pack ${r.totals.prekExactBound}.`);
  L.push("");
  L.push("## Per subject × exact level");
  L.push("");
  L.push("| subject | level | entries | skill | items | taught anywhere | loop bound | complete | mapping-only | gap |");
  L.push("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const subject of Object.keys(r.bySubject)) {
    for (const grade of GRADES) {
      const c = r.bySubjectGrade[`${subject}|${grade}`];
      if (!c) continue;
      L.push(`| ${subject} | ${grade} | ${c.entries} | ${c.skillMapped} | ${c.itemsComplete} | ${c.taughtAnywhere} | ${c.loop_bound + c.complete} | ${c.complete} | ${c.mapping_only} | ${c.full_gap} |`);
    }
    const s = r.bySubject[subject];
    L.push(`| **${subject}** | **all** | **${s.entries}** | **${s.skillMapped}** | **${s.itemsComplete}** | **${s.taughtAnywhere}** | **${s.loop_bound + s.complete}** | **${s.complete}** | **${s.mapping_only}** | **${s.full_gap}** |`);
  }
  L.push("");
  L.push(`## ADULT life-transition entries (${r.adult.entries}, kept separate)`);
  L.push("");
  L.push(Object.entries(r.adult.byClassification).map(([k, v]) => `${k}: ${v}`).join(" · "));
  L.push("");
  L.push("## Tutor × subject × exact grade — runtime serving inventory");
  L.push("");
  L.push("Bound packs come from the real `resolvePlanContentPacks` (drafts denied) in serving order; `group fallback` means the pack is labelled for another grade in the same band group.");
  L.push("");
  L.push("| tutor | subject | grade | exact-grade pack | bound packs | universe entries | loop bound | complete | mapping-only or gap |");
  L.push("|---|---|---|---|---|---:|---:|---:|---:|");
  for (const t of r.tutorLedger) L.push(`| ${t.tutor} | ${t.subject} | ${t.gradeBand} | ${t.exactGradePack ? "yes" : "no"} | ${t.boundPacks.join("<br>") || "none"} | ${t.universeEntries} | ${t.loopBound} | ${t.complete} | ${t.mappingOnlyOrGap} |`);
  L.push("");
  L.push("## Access / renderer / scorer matrix per reviewed pack");
  L.push("");
  L.push("| pack | kind | subject | grade | activities | types | STD/SUP/LV/NV/PS activities | scorers (choice/voice/rubric/freeForm) | skills | skills with all 7 phases |");
  L.push("|---|---|---|---|---:|---|---|---|---:|---:|");
  for (const p of r.packInventory) {
    const lc = p.levelActivityCounts;
    L.push(`| ${p.id}@${p.version} | ${p.kind} | ${p.subject} | ${p.gradeBand} | ${p.activities} | ${p.activityTypes.join(", ")} | ${lc.STANDARD}/${lc.SUPPORTED}/${lc.LOW_VERBAL}/${lc.NON_VERBAL}/${lc.PRE_SYMBOLIC} | ${p.scorers.choiceKeyed}/${p.scorers.voiceKeyed}/${p.scorers.rubrics}/${p.scorers.freeForm} | ${p.skills.length} | ${p.skillsWithSevenPhases} |`);
  }
  L.push("");
  L.push("## Work-order shards (nonoverlapping)");
  L.push("");
  L.push("| shard | tutor | rows (entry × skill) | full gaps | mapping-only | partial | loop-bound (items/graph short) |");
  L.push("|---|---|---:|---:|---:|---:|---:|");
  for (const w of r.workOrders) {
    const c = (k) => w.rows.filter((x) => x.classification === k).length;
    L.push(`| ${w.shard} | ${w.tutor} | ${w.rows.length} | ${c("full_gap")} | ${c("mapping_only")} | ${c("partial_loop")} | ${c("loop_bound")} |`);
  }
  L.push("");
  L.push("## Sources");
  L.push("");
  L.push(`Catalogue sha256 \`${r.sources.catalogue}\` · bank ${r.sources.bankStatus ? `${r.sources.bankStatus.status} (${r.sources.bankStatus.reviewer}, ${r.sources.bankStatus.items} items; provenance ${r.sources.bankStatus.provenance}${r.sources.bankStatus.attestation ? `; content attested by ${r.sources.bankStatus.attestation.reviewer}, sha256 ${r.sources.bankStatus.attestation.contentSha256}` : ""})` : "absent"}. Every seed, universe and bank file hash is in objective-depth-ledger.json#sources.`);
  return L.join("\n") + "\n";
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((err) => {
    console.error(`k12-5-objective-depth: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
