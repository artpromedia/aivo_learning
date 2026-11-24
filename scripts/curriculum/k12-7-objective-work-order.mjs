#!/usr/bin/env node
/**
 * K12-7 exact objective work order.
 *
 * One row per Pre-K–12 universe objective (the full 4,428 denominator; the 24
 * ADULT life-transition entries are counted separately and never enter it),
 * recording what a curriculum, runtime or release owner needs to act on that
 * exact objective:
 *
 *   authority   jurisdiction, framework and edition, source code and URL
 *   anchor      catalogue grade anchor; for a band standard the band, the
 *               grades AIVO's sequence teaches it at and the placement
 *   skills      the exact graph skill(s), graph id / version / status,
 *               prerequisites and entry point
 *   serving     the pack and template revisions that bind it today (id,
 *               version, content digest, grade label, exact vs band-group)
 *   evidence    item or observation-protocol slots (authoring state) and, when
 *               the v3 review handoff exists, how many items are accepted for
 *               import
 *   loop        phases present / missing, levels the real planner binds and
 *               the tutor's declared levels it does not, response methods and
 *               activity types (renderer / device constraints)
 *   review      graph status and each binding pack's review of record
 *   state       classification, structural completeness, what is missing,
 *               owner
 *
 * It is a JOIN of generated artifacts — the universe, the framework
 * retrievals, the catalogue, the seed graphs, the K12-5 objective-depth ledger
 * (which runs the real resolver and planner), the coverage report shards and
 * the K12-7 band sequence — and decides nothing itself.
 *
 * The delta is computed against a frozen snapshot of the integration base
 * (docs/curriculum/k12-7/baseline-<sha>.json, written once with
 * --snapshot-baseline <sha> from the base's untouched ledgers).
 *
 *   node scripts/curriculum/k12-7-objective-work-order.mjs            write
 *   node scripts/curriculum/k12-7-objective-work-order.mjs --check    exit 1 on drift
 *   node scripts/curriculum/k12-7-objective-work-order.mjs --snapshot-baseline <sha>
 *
 * Run after `pnpm k12:depth` and `pnpm k12:coverage` (it reads their shards)
 * and after building @aivo/skill-graphs.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bandGradesFor, placementOf, BAND_FLAGS } from "./k12-7-band-sequence.mjs";
import { ACCESS_STATUSES, DELIVERY_ROUTES, ROW_STATUSES, SCORED_REVIEW_RECORD_PATH, buildCells, deliveryFor, emptyDeliveryContext, loadDeliveryInputs, scoredLessonReviewFor, scoredLessonReviewKey } from "./k12-7-delivery.mjs";

/** The integration base the K12-7 candidate was measured against, and the audit commit this release starts from. */
export const INTEGRATION_BASE = "d4c36e9e";
export const AUDIT_BASE = "bd1552a7";
/**
 * Version of the work order's SCOPE: the set of Pre-K–12 objective ids it
 * accounts for. Bump it when an objective is added or removed and state the
 * reason in SCOPE_CHANGES; the generator reports the additions and removals
 * against the audit baseline itself.
 */
export const SCOPE_VERSION = "2026-11-18.1";
export const SCOPE_CHANGES = {
  justification: "No objective was added or removed in this release. The denominator is the audit baseline's 4,428 Pre-K–12 objective ids; the 24 adult entries stay counted separately.",
};

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const FRAMEWORK_DIR = join(UNIVERSE_DIR, "sources/frameworks");
const CATALOGUE = join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json");
const DEPTH_DIR = join(REPO_ROOT, "docs/curriculum/k12-5");
const COVERAGE_DIR = join(REPO_ROOT, "docs/curriculum/k12-coverage-report");
const HANDOFF_DIR = join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v3-review");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-7");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

export const SEVEN_PHASES = ["instruction", "guided_practice", "independent_practice", "formative_check", "reteach", "transfer", "summative"];
const GRADE_ORDER = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const gradeRank = (g) => GRADE_ORDER.indexOf(String(g));
export const gradeGroupOf = (g) => {
  if (g === "PreK") return "PreK";
  if (g === "K" || Number(g) <= 2) return "K-2";
  if (Number(g) <= 5) return "3-5";
  if (Number(g) <= 8) return "6-8";
  return "9-12";
};

/**
 * Framework → the authority record a row cites. Every framework in the
 * universe is a United States national or multi-state framework; adoption is
 * a state or district decision, which is why a release row names the
 * jurisdiction it was qualified for separately. `retrieval` names the
 * committed retrieval file whose `framework` string is the edition; the two
 * K-8 CCSS imports predate those files and carry their edition here.
 */
export const FRAMEWORK_AUTHORITY = {
  CSTA: { jurisdiction: "US", retrieval: "csta.json" },
  NGSS: { jurisdiction: "US", retrieval: "ngss.json" },
  C3: { jurisdiction: "US", retrieval: "c3.json" },
  "CCSS-M": { jurisdiction: "US", retrieval: "ccss-math-hs.json", k8Edition: "Common Core State Standards for Mathematics (2010), K-8 standard text" },
  "CCSS-ELA": { jurisdiction: "US", retrieval: "ccss-ela-hs.json", k8Edition: "Common Core State Standards for English Language Arts & Literacy (2010), K-8 standard text" },
};

function authorityOf(entry, frameworkEditions, universeVersion) {
  const source = entry.source ?? {};
  if (source.aivoScope) {
    return { kind: "aivo_scope", jurisdiction: null, framework: "AIVO", edition: `AIVO K-12 universe ${universeVersion}`, code: null, url: null };
  }
  const known = FRAMEWORK_AUTHORITY[source.framework];
  if (!known) return { kind: "framework", jurisdiction: null, framework: source.framework ?? null, edition: null, code: source.code ?? null, url: source.url ?? null };
  const fromRepoImport = typeof source.url === "string" && source.url.startsWith("repo:");
  return {
    kind: "framework",
    jurisdiction: known.jurisdiction,
    framework: source.framework,
    edition: fromRepoImport && known.k8Edition ? known.k8Edition : (frameworkEditions.get(known.retrieval) ?? null),
    code: source.code ?? null,
    url: source.url ?? null,
  };
}

const SKILL_GRAPHS_NOT_BUILT = "packages/skill-graphs is not built in this checkout. Run `pnpm install`, then `pnpm --filter @aivo/skill-graphs... build`, and run this again.";

export async function loadInputs() {
  const skillGraphs = join(REPO_ROOT, "packages/skill-graphs/dist/index.js");
  if (!existsSync(skillGraphs)) throw new Error(SKILL_GRAPHS_NOT_BUILT);
  const sg = await import(pathToFileURL(skillGraphs).href);
  const universeDocs = readdirSync(UNIVERSE_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => readJson(join(UNIVERSE_DIR, f))).filter((d) => Array.isArray(d.entries));
  const frameworkEditions = new Map(readdirSync(FRAMEWORK_DIR).filter((f) => f.endsWith(".json")).map((f) => [f, readJson(join(FRAMEWORK_DIR, f)).framework ?? null]));
  const ledger = readJson(join(DEPTH_DIR, "objective-depth-ledger.json"));
  const depthBySubject = new Map();
  const coverageBySubject = new Map();
  for (const doc of universeDocs) {
    depthBySubject.set(doc.subject, readJson(join(DEPTH_DIR, "objective-depth", `${doc.subject}.json`)));
    coverageBySubject.set(doc.subject, readJson(join(COVERAGE_DIR, `${doc.subject}.json`)));
  }
  const handoff = new Map(); // subject -> Map<normalized skill, { items, accepted }>
  if (existsSync(join(HANDOFF_DIR, "handoff.json"))) {
    const index = readJson(join(HANDOFF_DIR, "handoff.json"));
    for (const shard of index.shards ?? []) {
      const doc = readJson(join(HANDOFF_DIR, shard.file));
      for (const item of doc.entries ?? []) {
        const key = String(item.skillId).toLowerCase();
        const bucket = handoff.get(key) ?? { items: 0, accepted: 0 };
        bucket.items += 1;
        if (item.importDecision === "accepted") bucket.accepted += 1;
        handoff.set(key, bucket);
      }
    }
  }
  const graphs = new Map();
  for (const graph of sg.SEED_GRAPHS) {
    for (const skill of graph.skills) {
      const id = String(skill.id).trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");
      if (!graphs.has(id)) graphs.set(id, { id: graph.id, version: graph.version ?? null, status: graph.status ?? "legacy", source: graph.source ?? null });
    }
  }
  const catalogue = readJson(CATALOGUE);
  const delivery = await loadDeliveryInputs(REPO_ROOT, new Set(catalogue.skills.map((s) => s.id)));
  return { universeDocs, frameworkEditions, catalogue, ledger, depthBySubject, coverageBySubject, handoff, graphs, handoffPresent: handoff.size > 0, delivery };
}

export function buildWorkOrder(inputs, baseline = null, auditBaseline = null) {
  const { universeDocs, frameworkEditions, catalogue, ledger, depthBySubject, coverageBySubject, handoff, graphs, handoffPresent } = inputs;
  const deliveryContext = inputs.delivery ?? emptyDeliveryContext();
  const skillsById = new Map(catalogue.skills.map((s) => [s.id, s]));
  const packs = new Map(ledger.packInventory.map((p) => [p.id, p]));
  const ownerByShard = new Map(); // subject|gradeGroup -> owner (the K12-5 manifest's owners)
  const manifestPath = join(DEPTH_DIR, "work-orders.json");
  if (existsSync(manifestPath)) for (const s of readJson(manifestPath).shards ?? []) ownerByShard.set(`${s.subject}|${s.gradeGroup}`, s.owner);

  const rows = [];
  for (const doc of universeDocs) {
    const depth = new Map(depthBySubject.get(doc.subject).entries.map((r) => [r.id, r]));
    const coverage = new Map(coverageBySubject.get(doc.subject).entries.map((r) => [r.id, r]));
    for (const entry of doc.entries) {
      if (entry.grade === "ADULT") continue;
      const d = depth.get(entry.id);
      const c = coverage.get(entry.id);
      if (!d) throw new Error(`no objective-depth row for ${entry.id}: run pnpm k12:depth`);
      const bandFlag = (entry.flags ?? []).find((f) => BAND_FLAGS.includes(f)) ?? null;
      const coveringGrades = [...new Set(d.skills.map((s) => String(skillsById.get(s.id)?.gradeBand ?? "")).filter(Boolean))].sort((a, b) => gradeRank(a) - gradeRank(b));
      const declaredLevels = ledger.tutorLevels?.[d.tutor] ?? [];
      const loops = d.teaching.boundPackLoops ?? [];
      const boundLoops = loops.filter((l) => (l.plannerLoopLevels ?? []).includes("STANDARD"));
      // The loop a reader should look at first: a bound one, else the one with the most phases.
      const best = boundLoops[0] ?? [...loops].sort((a, b) => b.phases.length - a.phases.length)[0] ?? null;
      const phasesPresent = best ? best.phases : (d.teaching.reviewedPhasesAnywhere ?? []);
      const levelsBound = [...new Set(boundLoops.flatMap((l) => l.plannerLoopLevels))].sort((a, b) => declaredLevels.indexOf(a) - declaredLevels.indexOf(b));
      const isPreK = entry.grade === "PreK";
      let accepted = null;
      if (handoffPresent && !isPreK) accepted = d.skills.reduce((n, s) => n + (handoff.get(s.id)?.accepted ?? 0), 0);
      const row = {
        id: entry.id,
        subject: entry.subject,
        grade: String(entry.grade),
        gradeGroup: gradeGroupOf(String(entry.grade)),
        subDomain: entry.subDomain,
        tutor: d.tutor,
        descriptor: entry.descriptor ?? null,
        authority: authorityOf(entry, frameworkEditions, doc.version),
        anchor: bandFlag
          ? { grade: String(entry.grade), bandFlag, bandGrades: bandGradesFor(entry.grade, entry.flags ?? []), sequencedGrades: coveringGrades, placement: placementOf(entry.grade, coveringGrades) }
          : { grade: String(entry.grade), bandFlag: null },
        skills: d.skills.map((s) => ({
          id: s.id,
          grade: String(skillsById.get(s.id)?.gradeBand ?? ""),
          graph: s.graph,
          graphVersion: graphs.get(s.id)?.version ?? null,
          graphStatus: s.graphStatus,
          prerequisites: s.prerequisites ?? [],
          entryPoint: s.entryPoint === true,
        })),
        serving: {
          packs: boundLoops.map((l) => ({
            id: l.packId, version: packs.get(l.packId)?.version ?? null, contentDigest: packs.get(l.packId)?.contentDigest ?? null,
            gradeLabel: l.packGradeBand ?? null, exactGrade: l.exactGrade === true, skillId: l.skillId, levels: l.plannerLoopLevels,
          })),
          templates: [...new Set(d.templates ?? [])].sort(),
        },
        evidence: {
          kind: isPreK ? "observation_protocol" : "item",
          bank: isPreK ? "assessment-bank-prek" : "assessment-bank-v3",
          statements: d.skills.reduce((n, s) => n + (s.evidenceStatements ?? 0), 0),
          slotsComplete: d.items.complete === true,
          missingSlots: d.items.missingCount ?? 0,
          acceptedForImport: accepted,
        },
        loop: {
          phasesPresent,
          missingPhases: SEVEN_PHASES.filter((p) => !phasesPresent.includes(p)),
          levelsBound,
          declaredLevelsNotBound: declaredLevels.filter((l) => !levelsBound.includes(l)),
          responseModes: [...new Set(boundLoops.flatMap((l) => l.responseModes ?? []))].sort(),
          activityTypes: [...new Set(boundLoops.flatMap((l) => l.activityTypes ?? []))].sort(),
        },
        language: { content: "en", assessment: "en" },
        review: {
          graphServable: d.graphServable === true,
          packs: [...new Map(boundLoops.map((l) => [l.packId, { id: l.packId, reviewOfRecord: packs.get(l.packId)?.reviewOfRecord ?? null }])).values()],
          draftPhases: d.teaching.draftPhases ?? [],
        },
        classification: d.classification,
        structuralComplete: c?.complete === true,
        remaining: d.classification !== "complete",
        missing: d.missing ?? [],
        owner: ownerByShard.get(`${entry.subject}|${gradeGroupOf(String(entry.grade))}`) ?? `curriculum-${entry.subject} (subject specialist) with ${d.tutor} renderer owner`,
      };
      // Delivery layer: course, routes (inventory / eligible / served /
      // evidence), equivalent forms, one computed status and access status,
      // and the work still owed by kind.
      rows.push({ ...row, ...deliveryFor(row, d, deliveryContext) });
    }
  }
  rows.sort((a, b) => a.subject.localeCompare(b.subject) || gradeRank(a.grade) - gradeRank(b.grade) || a.id.localeCompare(b.id));

  const cell = () => ({ objectives: 0, reviewedPlannerComplete: 0, structuralComplete: 0, partialLoop: 0, mappingOnly: 0 });
  const bySubjectGrade = {};
  for (const r of rows) {
    const b = (bySubjectGrade[`${r.subject}|${r.grade}`] ??= { subject: r.subject, grade: r.grade, ...cell() });
    b.objectives += 1;
    if (r.classification === "complete") b.reviewedPlannerComplete += 1;
    if (r.structuralComplete) b.structuralComplete += 1;
    if (r.classification === "partial_loop") b.partialLoop += 1;
    if (r.classification === "mapping_only") b.mappingOnly += 1;
  }

  const totals = {
    objectives: rows.length,
    reviewedPlannerComplete: rows.filter((r) => r.classification === "complete").length,
    structuralComplete: rows.filter((r) => r.structuralComplete).length,
    partialLoop: rows.filter((r) => r.classification === "partial_loop").length,
    mappingOnly: rows.filter((r) => r.classification === "mapping_only").length,
    remaining: rows.filter((r) => r.remaining).length,
    adultCountedSeparately: ledger.denominators?.universeEntriesAdult ?? null,
  };

  // Delivery roll-ups. Each count is its own measure: a status never stands
  // in for the reviewed-planner count above, and neither is an executed journey.
  const subjects = [...new Set(rows.map((r) => r.subject))].sort();
  const cells = buildCells(rows, subjects, deliveryContext);
  const pathsOf = (r) => r.delivery?.paths ?? [];
  const delivery = {
    joined: deliveryContext.present === true,
    byStatus: Object.fromEntries(ROW_STATUSES.map((st) => [st, rows.filter((r) => r.status === st).length])),
    byAccess: Object.fromEntries(ACCESS_STATUSES.map((st) => [st, rows.filter((r) => r.access?.status === st).length])),
    byRoute: Object.fromEntries(DELIVERY_ROUTES.map((route) => [route, {
      inInventory: rows.filter((r) => pathsOf(r).some((p) => p.route === route && p.inventory.length > 0)).length,
      eligibleToServe: rows.filter((r) => pathsOf(r).some((p) => p.route === route && p.eligibleToServe)).length,
      withLocalRouteReceipt: rows.filter((r) => (r.delivery?.served.localRouteReceipts ?? []).some((x) => x.route === route)).length,
      executedJourneys: 0,
    }])),
    withPlannerAudit: rows.filter((r) => (r.delivery?.served.plannerAudits ?? []).length > 0).length,
    withDelayedForm: rows.filter((r) => r.forms?.delayedFormAvailable).length,
    workByType: Object.fromEntries(["content", "review", "runtime", "device"].map((t) => [t, rows.filter((r) => (r.work ?? []).some((w) => w.type === t)).length])),
    studioPracticeWrappers: { ownerAttested: deliveryContext.studioPracticeReview.attestedCount ?? 0, attestation: deliveryContext.studioPracticeReview.attested ?? null, pendingReview: deliveryContext.studioPracticeReview.pendingCount ?? 0, pendingKeys: deliveryContext.studioPracticeReview.pendingKeys ?? [] },
    scoredLessons: [...deliveryContext.scoredLessonsBySkill.entries()].flatMap(([skill, list]) => list.map((l) => ({ skill, id: l.id, key: l.key, reviewKey: scoredLessonReviewKey(l), version: l.version, contentDigest: deliveryContext.reviewDigests.get(`scored_lesson_forms:${scoredLessonReviewKey(l)}`)?.digest ?? null, ...(({ status, recordedReviews, reason }) => ({ reviewStatus: status, recordedReviews, reviewBasis: reason }))(scoredLessonReviewFor(l, deliveryContext.reviewDigests.get(`scored_lesson_forms:${scoredLessonReviewKey(l)}`) ?? null, deliveryContext.scoredReviewRecord)), gate: "AIVO_FEATURE_SCORED_LESSONS", passedCompletenessGate: l.passedCompletenessGate }))),
    scoredLessonReviewRecord: deliveryContext.scoredReviewRecord
      ? { path: SCORED_REVIEW_RECORD_PATH, environment: deliveryContext.scoredReviewRecord.source?.environment ?? null, class: deliveryContext.scoredReviewRecord.source?.class ?? null, exportedAt: deliveryContext.scoredReviewRecord.source?.exportedAt ?? null }
      : null,
    cells: {
      total: cells.length,
      withExactGradeObjectives: cells.filter((c) => c.resolution.kind === "exact_grade_objectives").length,
      resolvedToBandSequence: cells.filter((c) => c.resolution.kind === "resolved_to_band_sequence").length,
      missingCoverage: cells.filter((c) => c.resolution.kind === "missing_coverage").length,
    },
  };

  // Scope: the ids this work order accounts for, versioned, with changes
  // against the audit baseline computed here.
  const ids = rows.map((r) => r.id).sort();
  const scope = {
    version: SCOPE_VERSION,
    objectives: ids.length,
    objectiveIdsSha256: sha256(ids.join("\n")),
    adultCountedSeparately: totals.adultCountedSeparately,
    auditBaseline: auditBaseline
      ? {
          sha: auditBaseline.sha,
          objectives: auditBaseline.totals.objectives,
          added: ids.filter((id) => !auditBaseline.entries.some((e) => e.id === id)),
          removed: auditBaseline.entries.filter((e) => !ids.includes(e.id)).map((e) => e.id),
          counts: {
            reviewedPlannerComplete: { baseline: auditBaseline.totals.reviewedPlannerComplete, now: totals.reviewedPlannerComplete },
            structuralComplete: { baseline: auditBaseline.totals.structuralComplete, now: totals.structuralComplete },
            partialLoop: { baseline: auditBaseline.totals.partialLoop, now: totals.partialLoop },
            mappingOnly: { baseline: auditBaseline.totals.mappingOnly, now: totals.mappingOnly },
          },
        }
      : null,
    ...SCOPE_CHANGES,
  };

  let delta = null;
  if (baseline) {
    const before = new Map(baseline.entries.map((e) => [e.id, e]));
    const newlyComplete = rows.filter((r) => r.classification === "complete" && before.get(r.id)?.classification !== "complete");
    const regressed = rows.filter((r) => r.classification !== "complete" && before.get(r.id)?.classification === "complete");
    const added = rows.filter((r) => !before.has(r.id)).map((r) => r.id);
    const removed = baseline.entries.filter((e) => !rows.some((r) => r.id === e.id)).map((e) => e.id);
    const table = {};
    for (const r of rows) {
      const t = (table[`${r.subject}|${r.grade}`] ??= { subject: r.subject, grade: r.grade, objectives: 0, before: 0, after: 0 });
      t.objectives += 1;
      if (before.get(r.id)?.classification === "complete") t.before += 1;
      if (r.classification === "complete") t.after += 1;
    }
    delta = {
      baseline: { sha: baseline.sha, totals: baseline.totals },
      after: { reviewedPlannerComplete: totals.reviewedPlannerComplete, structuralComplete: totals.structuralComplete },
      newlyComplete: newlyComplete.map((r) => ({ id: r.id, subject: r.subject, grade: r.grade, from: before.get(r.id)?.classification ?? "absent", packs: r.serving.packs.map((p) => `${p.id}@${p.version}`) })),
      regressed: regressed.map((r) => ({ id: r.id, subject: r.subject, grade: r.grade, to: r.classification })),
      denominator: { before: baseline.totals.objectives, after: totals.objectives, added, removed },
      changedCells: Object.values(table).filter((t) => t.before !== t.after),
    };
  }

  return {
    kind: "aivo.k12-7-objective-work-order/2",
    note: "Generated by scripts/curriculum/k12-7-objective-work-order.mjs — do not hand-edit. One row per Pre-K–12 universe objective; ADULT entries are counted separately. 'reviewedPlannerComplete' is the K12-5 objective-depth 'complete' (a runtime-bound reviewed pack composes the planner loop at STANDARD, every evidence slot is authored, the graph is servable); 'structuralComplete' is the layered coverage report's 'complete'. Neither is content qualification, an executed journey or release evidence.",
    handoffJoined: handoffPresent,
    totals,
    scope,
    delivery,
    bySubjectGrade: Object.values(bySubjectGrade),
    cells,
    delta,
    rows,
  };
}

export function layout(doc) {
  const files = {};
  const bySubject = {};
  for (const row of doc.rows) (bySubject[row.subject] ??= []).push(row);
  const { rows: _rows, ...summary } = doc;
  const shards = [];
  for (const subject of Object.keys(bySubject).sort()) {
    const body = `${JSON.stringify({ kind: "aivo.k12-7-objective-work-order-shard/2", subject, rows: bySubject[subject] }, null, 1)}\n`;
    files[`work-order/${subject}.json`] = body;
    shards.push({ subject, file: `work-order/${subject}.json`, rows: bySubject[subject].length, remaining: bySubject[subject].filter((r) => r.remaining).length, sha256: sha256(body) });
  }
  files["work-order.json"] = `${JSON.stringify({ ...summary, shards }, null, 1)}\n`;
  files["work-order.md"] = renderMarkdown(doc);
  return files;
}

function mdTable(headers, rows) {
  return [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

function renderMarkdown(doc) {
  const subjects = [...new Set(doc.bySubjectGrade.map((c) => c.subject))].sort();
  const cellOf = (s, g) => doc.bySubjectGrade.find((c) => c.subject === s && c.grade === g);
  const L = [
    "# K12-7 · Exact objective work order",
    "",
    "Generated by `node scripts/curriculum/k12-7-objective-work-order.mjs`. Do not edit by hand. Rows live in",
    "`work-order/<subject>.json` (one row per objective); this file is the roll-up.",
    "",
    `Pre-K–12 objectives: **${doc.totals.objectives}** (ADULT entries counted separately: ${doc.totals.adultCountedSeparately}).`,
    `Reviewed planner loop complete: **${doc.totals.reviewedPlannerComplete}** · structural coverage complete: **${doc.totals.structuralComplete}** · partial loop: ${doc.totals.partialLoop} · mapping only: ${doc.totals.mappingOnly} · remaining: **${doc.totals.remaining}**.`,
    "",
    "The two counts measure different things and are never substituted for each other: the first is the K12-5",
    "objective-depth ledger (the real planner binds a reviewed loop), the second the layered coverage report. Neither",
    "is content qualification, an executed journey or release evidence.",
    "",
  ];
  if (doc.delta) {
    const d = doc.delta;
    L.push(
      `## Delta against the integration base \`${d.baseline.sha.slice(0, 12)}\``,
      "",
      mdTable(["Measure", "Base", "This tree"], [
        ["Pre-K–12 objectives (denominator)", String(d.denominator.before), String(d.denominator.after)],
        ["Reviewed planner loop complete", String(d.baseline.totals.reviewedPlannerComplete), String(d.after.reviewedPlannerComplete)],
        ["Structural coverage complete", String(d.baseline.totals.structuralComplete), String(d.after.structuralComplete)],
      ]),
      "",
      `Denominator changes: ${d.denominator.added.length} added, ${d.denominator.removed.length} removed. Regressions: ${d.regressed.length}.`,
      "",
    );
    if (d.changedCells.length) {
      L.push("### Cells that changed", "", mdTable(["Subject", "Grade", "Objectives", "Complete before", "Complete after"], d.changedCells.map((c) => [c.subject, c.grade, String(c.objectives), String(c.before), String(c.after)])), "");
    }
    if (d.newlyComplete.length) {
      L.push("### Newly complete objectives", "", mdTable(["Objective", "Subject", "Grade anchor", "Was", "Bound by"], d.newlyComplete.map((n) => [`\`${n.id}\``, n.subject, n.grade, n.from, n.packs.map((p) => `\`${p}\``).join(", ")])), "");
    }
    if (d.regressed.length) {
      L.push("### Regressed objectives", "", mdTable(["Objective", "Subject", "Grade", "Now"], d.regressed.map((n) => [`\`${n.id}\``, n.subject, n.grade, n.to])), "");
    }
  }
  L.push(
    "## Reviewed planner loop complete / objectives, by subject and grade anchor",
    "",
    mdTable(["Subject", ...GRADE_ORDER], subjects.map((s) => [s, ...GRADE_ORDER.map((g) => { const c = cellOf(s, g); return c ? `${c.reviewedPlannerComplete}/${c.objectives}` : "—"; })])),
    "",
    "A dash means the universe anchors no objective in that cell. Band standards are anchored at the band-start",
    "grade; see `band-sequence.md` for the grade AIVO's sequence teaches each one at.",
    "",
    "## Remaining objectives by subject and grade group",
    "",
  );
  const groups = ["PreK", "K-2", "3-5", "6-8", "9-12"];
  L.push(mdTable(["Subject", ...groups, "Total"], subjects.map((s) => {
    const counts = groups.map((g) => doc.rows.filter((r) => r.subject === s && r.gradeGroup === g && r.remaining).length);
    return [s, ...counts.map(String), String(counts.reduce((a, b) => a + b, 0))];
  })), "");
  if (doc.delivery?.joined) L.push(...renderDelivery(doc, subjects, groups));
  return `${L.join("\n")}`;
}

const STATUS_LABELS = {
  qualified_scored_teaching: "Qualified scored teaching",
  scored_teaching_unqualified: "Scored teaching, not yet qualified",
  observed_or_rubric: "Observed or rubric-based",
  review_pending: "Review pending",
  policy_held: "Policy-held",
  unscored_practice: "Unscored practice",
  missing_content: "Missing content",
};
const ROUTE_LABELS = {
  prek_observation: "Pre-K adult observation",
  k_lesson_session: "Kindergarten lesson route",
  tutor_agent_plan: "Tutor planner",
  lesson_shell_prepare: "Lesson shell",
};

/** The delivery sections of the roll-up: what a learner receives, kept apart from what exists. */
function renderDelivery(doc, subjects, groups) {
  const d = doc.delivery;
  const L = [];
  const s = doc.scope;
  L.push(
    "## Scope",
    "",
    `Scope version **${s.version}**: ${s.objectives} Pre-K–12 objective ids (sha256 of the sorted id list \`${s.objectiveIdsSha256.slice(0, 16)}\`); adult entries counted separately: ${s.adultCountedSeparately}.`,
  );
  if (s.auditBaseline) {
    const c = s.auditBaseline.counts;
    L.push(
      `Against the audit baseline \`${s.auditBaseline.sha.slice(0, 12)}\` (${s.auditBaseline.objectives} ids): ${s.auditBaseline.added.length} added, ${s.auditBaseline.removed.length} removed.`,
      "",
      mdTable(["Count", "Audit baseline", "This tree"], [
        ["Reviewed planner loop complete", String(c.reviewedPlannerComplete.baseline), String(c.reviewedPlannerComplete.now)],
        ["Partial loop", String(c.partialLoop.baseline), String(c.partialLoop.now)],
        ["Mapping only", String(c.mappingOnly.baseline), String(c.mappingOnly.now)],
        ["Structural coverage complete", String(c.structuralComplete.baseline), String(c.structuralComplete.now)],
      ]),
    );
  }
  L.push("", s.justification, "");

  L.push(
    "## What a learner receives",
    "",
    "Every objective has one computed status. It is a different measure from the reviewed-planner count above: that",
    "count says a reviewed loop exists; the status says what the committed routes and policy do with it. A status",
    "is never an executed journey: none is recorded for any objective.",
    "",
    mdTable(["Status", "Objectives", "Meaning"], [
      ["Qualified scored teaching", String(d.byStatus.qualified_scored_teaching), "A reviewed scored loop is bound, an assessment item is accepted for the objective and the serving cell is supported"],
      ["Scored teaching, not yet qualified", String(d.byStatus.scored_teaching_unqualified), "A reviewed-of-record path with keyed scoring is bound; each row lists the qualification it still owes"],
      ["Observed or rubric-based", String(d.byStatus.observed_or_rubric), "Evidence is an adult observation (Pre-K) or a rubric judgement, by design"],
      ["Review pending", String(d.byStatus.review_pending), "Content is authored and waits for a human review decision; disabled or practice only until then"],
      ["Policy-held", String(d.byStatus.policy_held), "Content exists and a committed policy keeps it from serving"],
      ["Unscored practice", String(d.byStatus.unscored_practice), "Only practice that records nothing reaches the skill, by design of that practice"],
      ["Missing content", String(d.byStatus.missing_content), "Nothing teaches the skill, or teaching exists and is not bound at the grade"],
    ]),
    "",
    "### Status by subject",
    "",
    mdTable(["Subject", ...ROW_STATUSES.map((st) => STATUS_LABELS[st]), "Total"], subjects.map((subject) => {
      const rows = doc.rows.filter((r) => r.subject === subject);
      return [subject, ...ROW_STATUSES.map((st) => String(rows.filter((r) => r.status === st).length)), String(rows.length)];
    })),
    "",
    "### Status by grade group",
    "",
    mdTable(["Grade group", ...ROW_STATUSES.map((st) => STATUS_LABELS[st]), "Total"], groups.map((g) => {
      const rows = doc.rows.filter((r) => r.gradeGroup === g);
      return [g, ...ROW_STATUSES.map((st) => String(rows.filter((r) => r.status === st).length)), String(rows.length)];
    })),
    "",
    "## Inventory, eligible to serve, served, evidence",
    "",
    "Four columns that are never substituted for each other. Inventory: content exists for the objective on the",
    "route. Eligible: the committed policy lets the route serve it to a learner enrolled at the objective's grade.",
    "Local route receipt: a committed receipt of a local, synthetic run through the real route names the skill.",
    "Executed journey: a learner journey on a supported client.",
    "",
    mdTable(["Route", "In inventory", "Eligible to serve", "With a local route receipt", "Executed journeys"], DELIVERY_ROUTES.map((route) => {
      const r = d.byRoute[route];
      return [ROUTE_LABELS[route], String(r.inInventory), String(r.eligibleToServe), String(r.withLocalRouteReceipt), String(r.executedJourneys)];
    })),
    "",
    `Objectives with a planner audit (a static run of the real resolver and planner, not a route run): ${d.withPlannerAudit}.`,
    `Objectives with a fresh form held in reserve for a delayed check: ${d.withDelayedForm}.`,
    "",
    "The tutor planner and the lesson shell select different material. The planner binds content packs; the lesson",
    "shell serves lesson-shell lessons and never a pack. An objective the planner can teach is not thereby taught by",
    "an ordinary lesson-shell launch, and each row lists both routes separately.",
    "",
    "## Access",
    "",
    mdTable(["Access status", "Objectives"], [
      ["Every level the tutor declares is bound", String(d.byAccess.all_declared_levels_bound)],
      ["Inaccessible response method (a declared level has no bound loop)", String(d.byAccess.inaccessible_response_method)],
      ["Not applicable (no loop is bound at any level)", String(d.byAccess.not_applicable)],
    ]),
    "",
    "## The 224 grade and subject cells",
    "",
    `All ${d.cells.total} cells are in \`work-order.json\` (\`cells\`): ${d.cells.withExactGradeObjectives} have objectives anchored at that exact grade, ${d.cells.resolvedToBandSequence} resolve to a band sequence, ${d.cells.missingCoverage} record missing coverage.`,
    "",
    "Each entry below is `objectives anchored / of those with scored, observed or rubric-based teaching of record`.",
    "`B n` marks a cell with no exact-grade objective that the band sequence teaches n standards at; `none` marks",
    "missing coverage.",
    "",
    mdTable(["Subject", ...GRADE_ORDER], subjects.map((subject) => [subject, ...GRADE_ORDER.map((g) => {
      const c = doc.cells.find((x) => x.subject === subject && x.grade === g);
      if (!c) return "?";
      if (c.resolution.kind === "resolved_to_band_sequence") return `B ${c.resolution.taughtAtThisGrade}`;
      if (c.resolution.kind === "missing_coverage") return "none";
      return `${c.objectivesAnchored}/${c.statusCounts.qualified_scored_teaching + c.statusCounts.scored_teaching_unqualified + c.statusCounts.observed_or_rubric}`;
    })])),
    "",
    "### Cells with no objective anchored at the exact grade",
    "",
    "A band standard is anchored once, at the first grade of its band, and still counts once. These cells are the",
    "other grades of a band. The resolution is read from the reviewed skill graph; no applicability decision is",
    "recorded here, because none has been made.",
    "",
    mdTable(["Subject", "Grade", "Resolution", "Band standards covering the grade", "Taught at this grade", "Of those, status"], doc.cells.filter((c) => c.resolution.kind !== "exact_grade_objectives").map((c) => [
      c.subject, c.grade, c.resolution.kind === "resolved_to_band_sequence" ? "band sequence" : "missing coverage",
      String(c.resolution.bandStandardsCoveringGrade ?? 0), String(c.resolution.taughtAtThisGrade ?? 0),
      Object.entries(c.resolution.taughtAtThisGradeByStatus ?? {}).map(([st, n]) => `${STATUS_LABELS[st].toLowerCase()} ${n}`).join("; ") || "none",
    ])),
    "",
    "## Reviews of record that this layer reads",
    "",
    `Studio practice lessons: ${d.studioPracticeWrappers.ownerAttested} wrappers carry the owner attestation \`${d.studioPracticeWrappers.attestation}\` (wrapper copy only; it names no individual reviewer and is not a qualified-educator review). ${d.studioPracticeWrappers.pendingReview} are pending and reviewed by no one (${d.studioPracticeWrappers.pendingKeys.map((k) => `\`${k}\``).join(", ") || "none"}).`,
    "",
  );
  if (d.scoredLessons.length) {
    L.push(
      "Scored lessons (content review kind `scored_lesson_forms`). The decisions live in the review table of the",
      "environment where reviewers record them. They count here only through the exported record",
      `\`${SCORED_REVIEW_RECORD_PATH}\`, for the exact digest below.`,
      d.scoredLessonReviewRecord
        ? `A record is committed: environment \`${d.scoredLessonReviewRecord.environment}\`, class \`${d.scoredLessonReviewRecord.class}\`, exported ${d.scoredLessonReviewRecord.exportedAt}.`
        : "No record is committed, so no review is counted: each lesson is disabled by its rollout gate and served as practice only if the gate is opened before review.",
      "",
      mdTable(["Skill", "Lesson", "Review key and version", "Content digest", "Review status", "Approvals counted", "Basis", "Completeness gate"], d.scoredLessons.map((l) => [
        `\`${l.skill}\``, `\`${l.id}\``, `\`${l.key}\` v${l.version}`, l.contentDigest ? `\`${l.contentDigest.slice(0, 16)}\`` : "see the review packet", l.reviewStatus, String(l.recordedReviews), l.reviewBasis, l.passedCompletenessGate ? "passed" : "refused",
      ])),
      "",
    );
  }
  L.push(
    "## Work owed, by kind",
    "",
    "Each row's `work` names what is owed for that exact objective. An objective can owe more than one kind.",
    "",
    mdTable(["Kind", "Objectives", "What it is"], [
      ["Content", String(d.workByType.content), "Author a teaching loop, complete a partial loop, add level variants, or replace an unscored practice with a scored lesson"],
      ["Review", String(d.workByType.review), "A human decision: a content review, or the two reads each assessment item needs"],
      ["Runtime", String(d.workByType.runtime), "Bind existing teaching at the grade, or change a policy that holds reviewed content"],
      ["Device", String(d.workByType.device), "An executed learner journey on a supported client"],
    ]),
    "",
  );
  return L;
}

function snapshotBaseline(sha) {
  const universeDocs = readdirSync(UNIVERSE_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => readJson(join(UNIVERSE_DIR, f))).filter((d) => Array.isArray(d.entries));
  const entries = [];
  const sources = {};
  for (const doc of universeDocs) {
    const depthPath = join(DEPTH_DIR, "objective-depth", `${doc.subject}.json`);
    const covPath = join(COVERAGE_DIR, `${doc.subject}.json`);
    sources[`docs/curriculum/k12-5/objective-depth/${doc.subject}.json`] = sha256(readFileSync(depthPath));
    sources[`docs/curriculum/k12-coverage-report/${doc.subject}.json`] = sha256(readFileSync(covPath));
    const coverage = new Map(readJson(covPath).entries.map((r) => [r.id, r]));
    for (const row of readJson(depthPath).entries) {
      if (row.grade === "ADULT") continue;
      entries.push({ id: row.id, subject: row.subject, grade: String(row.grade), classification: row.classification, structuralComplete: coverage.get(row.id)?.complete === true });
    }
  }
  entries.sort((a, b) => a.id.localeCompare(b.id));
  const doc = {
    kind: "aivo.k12-7-baseline/1",
    note: "Frozen snapshot of the integration base's objective states, read from the base's untouched generated ledgers. Written once; never regenerated from a later tree.",
    sha,
    totals: {
      objectives: entries.length,
      reviewedPlannerComplete: entries.filter((e) => e.classification === "complete").length,
      structuralComplete: entries.filter((e) => e.structuralComplete).length,
      partialLoop: entries.filter((e) => e.classification === "partial_loop").length,
      mappingOnly: entries.filter((e) => e.classification === "mapping_only").length,
    },
    sources,
    entries,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  const path = join(OUT_DIR, `baseline-${sha.slice(0, 8)}.json`);
  writeFileSync(path, `${JSON.stringify(doc)}\n`);
  console.log(`baseline snapshot ${path.replace(`${REPO_ROOT}/`, "")}: ${JSON.stringify(doc.totals)}`);
}

/** The frozen snapshot for one base commit (by its 8-character prefix), or null. */
function findBaseline(prefix = INTEGRATION_BASE) {
  const path = join(OUT_DIR, `baseline-${prefix}.json`);
  return existsSync(path) ? readJson(path) : null;
}

async function main() {
  const snap = process.argv.indexOf("--snapshot-baseline");
  if (snap >= 0) {
    const sha = process.argv[snap + 1];
    if (!/^[0-9a-f]{40}$/.test(sha ?? "")) { console.error("--snapshot-baseline needs the full 40-character base commit SHA"); process.exit(2); }
    snapshotBaseline(sha);
    return;
  }
  const check = process.argv.includes("--check");
  if (!existsSync(join(REPO_ROOT, "packages/skill-graphs/dist/index.js"))) { console.error(`k12-7 work order: ${SKILL_GRAPHS_NOT_BUILT}`); process.exit(2); }
  const doc = buildWorkOrder(await loadInputs(), findBaseline(INTEGRATION_BASE), findBaseline(AUDIT_BASE));
  const files = layout(doc);
  if (check) {
    const stale = Object.entries(files).filter(([rel, body]) => !existsSync(join(OUT_DIR, rel)) || readFileSync(join(OUT_DIR, rel), "utf8") !== body).map(([rel]) => rel);
    if (stale.length) { console.error(`k12-7 work order is stale: ${stale.join(", ")} — run node scripts/curriculum/k12-7-objective-work-order.mjs`); process.exit(1); }
    console.log(`k12-7 work order fresh (${doc.totals.reviewedPlannerComplete}/${doc.totals.objectives} reviewed planner loops complete, ${doc.totals.remaining} remaining).`);
    return;
  }
  mkdirSync(join(OUT_DIR, "work-order"), { recursive: true });
  for (const [rel, body] of Object.entries(files)) writeFileSync(join(OUT_DIR, rel), body);
  console.log(`k12-7 work order: ${doc.totals.reviewedPlannerComplete}/${doc.totals.objectives} reviewed planner loops complete, ${doc.totals.structuralComplete} structurally complete, ${doc.totals.remaining} remaining${doc.delta ? `; ${doc.delta.newlyComplete.length} newly complete vs ${doc.delta.baseline.sha.slice(0, 8)}, ${doc.delta.regressed.length} regressed` : ""}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
