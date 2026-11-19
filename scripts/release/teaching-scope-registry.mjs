#!/usr/bin/env node
/**
 * Teaching scope registry: the owned-model qualification state of every
 * individual grade × subject, per model, task and modality.
 *
 *   node scripts/release/teaching-scope-registry.mjs --write
 *   node scripts/release/teaching-scope-registry.mjs --check
 *
 * This is a JOIN of committed artifacts. It decides nothing and measures
 * nothing:
 *
 *   - docs/curriculum/k12-7/work-order.json and its 16 shards — the 4,428
 *     objectives, anchored by grade and subject;
 *   - docs/release/unserved-coverage-cells.generated.json — the 224
 *     grade × subject cells and what the deterministic lesson path serves;
 *   - ml/evals/coverage/supported-matrix.json — the owned-model serving
 *     evidence, recorded per POOLED grade band;
 *   - services/model-serving-svc/.../serving_ceiling.py — the signed
 *     ceilings (model, stage, traffic classes, lift condition only).
 *
 * Why it exists. The supported matrix records owned-model evidence per
 * pooled band (K-2, 3-5, 6-8, 9-12) and per routing subject (math, ela).
 * Routing may pool capacity that way; a claim that a GRADE is taught may
 * not. This registry keeps the 14 individual grades and the 16 canonical
 * subjects — reading and writing apart, executive function and life skills
 * apart, Pre-K apart from K — and states for each one what the pooled
 * evidence does and does not establish.
 *
 * Row states (one row per cell × model × modality):
 *
 *   served             the pooled cell is `supported`. No row is today.
 *   evaluated_limited  a serving-path evaluation ran on the pooled cell, and
 *                      failed categories or the signed ceiling still
 *                      prohibit learner traffic. The evidence is band-pooled:
 *                      no per-grade sample count exists, so this is NOT a
 *                      per-grade qualification.
 *   held               the pooled cell exists and is `unsupported`, with a
 *                      recorded reason (work is identified and blocked).
 *   missing            no pooled cell covers this grade/subject/modality at
 *                      all: nothing has been evaluated or scoped.
 *
 * A generated registry is not a scorecard. It contains no measured result
 * that its inputs do not, and running it qualifies nothing.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "../..");

export const SCHEMA = "aivo.teaching-scope-registry/1";
export const OUTPUT_JSON = "docs/release/teaching-scope-registry.generated.json";
export const OUTPUT_CSV = "docs/release/teaching-scope-matrix.generated.csv";

/** The 14 individual grades, in the `teaching-contract/1` exact-grade vocabulary. */
export const EXACT_GRADES = Object.freeze(["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);

/** The 16 canonical subjects (@aivo/aivo-intelligence-contracts SUBJECT_IDS). */
export const SUBJECTS = Object.freeze([
  "math",
  "reading",
  "writing",
  "science",
  "social-studies",
  "coding",
  "speech",
  "social",
  "geography",
  "music",
  "physical-education",
  "world-languages",
  "engineering",
  "executive-function",
  "life",
  "art",
]);

/** Owned models and the task each is qualified for, identified separately. */
export const MODELS = Object.freeze([
  { modelId: "aivo-tutor", task: "tutor_decision", tier: "decision" },
  { modelId: "aivo-reasoner", task: "reasoner_planning", tier: "plan" },
]);

/** Modalities, each its own row. `speech` has no entry in the supported matrix. */
export const MODALITIES = Object.freeze(["text", "speech", "document", "image"]);

export const ROW_STATES = Object.freeze(["served", "evaluated_limited", "held", "missing"]);

/** The locale the recorded evidence covers. Other locales have no rows at all. */
export const EVALUATED_LOCALE = Object.freeze({ language: "en", jurisdiction: "US", curriculum: "us-ccss" });

/** Canonical subject → the supported matrix's pooled routing subject. */
const POOLED_SUBJECT = Object.freeze({ math: "math", reading: "ela", writing: "ela" });

function pooledBandOf(grade) {
  if (grade === "PRE_K") return null; // the pooled bands start at K
  if (grade === "K" || grade === "1" || grade === "2") return "K-2";
  const n = Number(grade);
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  return "9-12";
}

const gradeLabel = (grade) => (grade === "PRE_K" ? "Pre-K" : grade);
/** The work order and coverage cells spell Pre-K `PreK`. */
const sourceGrade = (grade) => (grade === "PRE_K" ? "PreK" : grade);

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function readJson(repoRoot, rel) {
  const text = readFileSync(path.join(repoRoot, rel), "utf8");
  return { value: JSON.parse(text), sha256: sha256(text) };
}

/**
 * The signed ceilings, read from their source of truth. Only the fields a
 * registry needs: the signer identities in that file are not copied.
 */
export function readSigningCeilings(repoRoot) {
  const rel = "services/model-serving-svc/src/model_serving_svc/serving_ceiling.py";
  const text = readFileSync(path.join(repoRoot, rel), "utf8");
  const ceilings = {};
  for (const block of text.split("ServingCeiling(").slice(1)) {
    const field = (name) => block.match(new RegExp(`${name}="([^"]+)"`))?.[1] ?? null;
    const modelId = field("model_id");
    if (!modelId || !modelId.startsWith("aivo-")) continue;
    const classes = block.match(/allowed_data_classes=\(([^)]*)\)/)?.[1] ?? "";
    const lift = block.match(/lift_condition=\(([\s\S]*?)\n\s*\),/)?.[1] ?? "";
    ceilings[modelId] = {
      name: field("name"),
      maxStage: field("max_stage"),
      allowedDataClasses: [...classes.matchAll(/"([^"]+)"/g)].map((m) => m[1]),
      liftCondition: [...lift.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join(""),
    };
  }
  return { ceilings, sha256: sha256(text), source: rel };
}

/** What the learner receives in a cell where no owned model is qualified. */
const LEARNER_OUTCOME = Object.freeze({
  ready_to_teach_reviewed: "reviewed_authored_lesson_in_part",
  provisional_observation_or_pack: "adult_observation_or_provisional_pack",
  practice_only_studio_or_unbound: "unscored_practice",
  practice_only_or_explicit_unavailable: "practice_or_explicit_unavailable",
});

function textRow(pool, grade, subject) {
  const band = pooledBandOf(grade);
  const pooledSubject = POOLED_SUBJECT[subject] ?? null;
  const base = { ...EVALUATED_LOCALE, pooledBand: band, pooledSubject, perGradeSampleCount: null };
  if (band === null) {
    return { ...base, state: "missing", reason: "Pre-K is outside the pooled K-12 bands; no owned-model evaluation is scoped for it.", evidence: [] };
  }
  if (pooledSubject === null) {
    return { ...base, state: "missing", reason: `No pooled cell exists for ${subject}; the matrix default applies (${pool.defaultReason})`, evidence: [] };
  }
  const cell = (pool.cells ?? []).find(
    (c) =>
      c.subject === pooledSubject &&
      c.gradeBand === band &&
      c.language === EVALUATED_LOCALE.language &&
      c.jurisdiction === EVALUATED_LOCALE.jurisdiction &&
      c.curriculum === EVALUATED_LOCALE.curriculum,
  );
  if (!cell) {
    return { ...base, state: "missing", reason: `No pooled cell for ${pooledSubject} ${band}; the matrix default applies (${pool.defaultReason})`, evidence: [] };
  }
  const pooledNote =
    pooledSubject === "ela"
      ? ` The pooled cell is ELA ${band}: it does not distinguish reading from writing, nor grade ${gradeLabel(grade)} from the rest of the band.`
      : ` The pooled cell is ${pooledSubject} ${band}: it does not distinguish grade ${gradeLabel(grade)} from the rest of the band.`;
  if (cell.state === "supported") return { ...base, state: "served", reason: cell.reason + pooledNote, evidence: cell.evidence ?? [] };
  if (cell.state === "evaluated-limited") return { ...base, state: "evaluated_limited", reason: cell.reason + pooledNote, evidence: cell.evidence ?? [] };
  return { ...base, state: "held", reason: cell.reason, evidence: cell.evidence ?? [], ...(cell.probePack ? { probePack: cell.probePack } : {}) };
}

function modalityRow(pool, modality) {
  const entry = pool.modalities?.[modality];
  if (!entry) return { state: "missing", reason: `No ${modality} serving evaluation is recorded for this model; ${modality} is not claimed.`, evidence: [] };
  // A non-text modality is never inherited from the text cell.
  return { state: entry.state === "supported" ? "served" : entry.state === "evaluated-limited" ? "evaluated_limited" : "missing", reason: entry.reason, evidence: entry.evidence ?? [] };
}

/**
 * Compute the registry from the committed inputs under `repoRoot`.
 * Deterministic: the same inputs give byte-identical output.
 */
export function computeTeachingScopeRegistry({ repoRoot = DEFAULT_REPO_ROOT } = {}) {
  const workOrder = readJson(repoRoot, "docs/curriculum/k12-7/work-order.json");
  const coverage = readJson(repoRoot, "docs/release/unserved-coverage-cells.generated.json");
  const matrix = readJson(repoRoot, "ml/evals/coverage/supported-matrix.json");
  const signing = readSigningCeilings(repoRoot);

  // Objective ids per grade × subject, from the shards (the per-objective rows).
  const idsByCell = new Map();
  const shardBySubject = {};
  for (const shard of workOrder.value.shards) {
    const rel = path.posix.join("docs/curriculum/k12-7", shard.file);
    shardBySubject[shard.subject] = { file: rel, sha256: shard.sha256, rows: shard.rows };
    for (const row of readJson(repoRoot, rel).value.rows) {
      const key = `${row.subject}:${row.grade}`;
      if (!idsByCell.has(key)) idsByCell.set(key, []);
      idsByCell.get(key).push(row.id);
    }
  }
  const coverageByCell = new Map(coverage.value.cells.map((c) => [c.cellId, c]));

  const cells = [];
  const counts = {};
  for (const { modelId } of MODELS) counts[modelId] = Object.fromEntries(MODALITIES.map((m) => [m, Object.fromEntries(ROW_STATES.map((s) => [s, 0]))]));

  for (const subject of SUBJECTS) {
    for (const grade of EXACT_GRADES) {
      const sourceKey = `${subject}:${sourceGrade(grade)}`;
      const cov = coverageByCell.get(sourceKey);
      if (!cov) throw new Error(`coverage cell missing for ${sourceKey}`);
      const ids = [...(idsByCell.get(sourceKey) ?? [])].sort();
      const ownedModel = {};
      for (const { modelId, task, tier } of MODELS) {
        const pool = matrix.value.pools[modelId];
        if (!pool) throw new Error(`supported matrix has no pool for ${modelId}`);
        const rows = { text: textRow(pool, grade, subject) };
        for (const modality of MODALITIES) if (modality !== "text") rows[modality] = modalityRow(pool, modality);
        // A cell cannot be served in a modality the model is not served in.
        for (const modality of MODALITIES) counts[modelId][modality][rows[modality].state] += 1;
        ownedModel[modelId] = { task, tier, ...rows };
      }
      cells.push({
        cellId: `${subject}:${grade}`,
        grade,
        gradeLabel: gradeLabel(grade),
        subject,
        tutor: cov.tutor,
        objectives: {
          anchored: ids.length,
          reviewedPlannerComplete: cov.objectives.reviewedPlannerComplete,
          structuralComplete: cov.objectives.structuralComplete,
          partialLoop: cov.objectives.partialLoop,
          mappingOnly: cov.objectives.mappingOnly,
          // The link to the objective rows: this shard, filtered to this
          // grade, sorted; the digest pins the exact id set without copying it.
          shard: shardBySubject[subject]?.file ?? null,
          idsSha256: sha256(ids.join("\n")),
          resolution: cov.bandCrosswalk?.length ? "resolved_to_band_sequence" : ids.length > 0 ? "exact_grade_objectives" : "missing_coverage",
        },
        deterministicPath: {
          servingBranch: cov.servingBranch,
          servingClassification: cov.servingClassification,
          qualifiedScoredRoute: cov.qualifiedScoredRoute,
          qualifiedJourneyExecutedOnAnyPlatform: Object.values(cov.platforms ?? {}).some((p) => p.qualifiedJourneyExecuted === true),
        },
        // What a learner gets here while no owned model is qualified.
        learnerOutcomeWhileUnqualified: LEARNER_OUTCOME[cov.servingClassification] ?? "practice_or_explicit_unavailable",
        ownedModel,
      });
    }
  }

  const totalRows = cells.length * MODELS.length * MODALITIES.length;
  return {
    schema: SCHEMA,
    note:
      "Generated JOIN of committed artifacts (scripts/release/teaching-scope-registry.mjs). It measures nothing and qualifies nothing: every state is derived from ml/evals/coverage/supported-matrix.json, whose evidence is recorded per pooled grade band. An `evaluated_limited` row is band-pooled evidence, not a per-grade qualification; no row carries a per-grade sample count because none has been recorded.",
    inputs: {
      workOrderSha256: workOrder.sha256,
      workOrderScopeVersion: workOrder.value.scope?.version ?? null,
      unservedCoverageCellsSha256: coverage.sha256,
      supportedMatrixSha256: matrix.sha256,
      supportedMatrixVersion: matrix.value.version,
      servingCeilingSha256: signing.sha256,
    },
    dimensions: {
      grades: EXACT_GRADES,
      subjects: SUBJECTS,
      models: MODELS,
      modalities: MODALITIES,
      evaluatedLocale: EVALUATED_LOCALE,
      otherLocales: "No locale other than the evaluated one has any owned-model row: every other locale is missing.",
    },
    stateDefinitions: {
      served: "The pooled cell is `supported`: every required served-path category passed and signed reviewers authorized a traffic stage.",
      evaluated_limited:
        "A serving-path evaluation ran on the POOLED cell; failed categories or the signed ceiling still prohibit learner traffic. Band-pooled: not a per-grade qualification.",
      held: "The pooled cell exists and is `unsupported` with a recorded reason: the work is identified and blocked.",
      missing: "No pooled cell covers this grade, subject or modality. Nothing has been evaluated or scoped.",
    },
    signedCeilings: { source: signing.source, ...signing.ceilings },
    evidence: matrix.value.evidence,
    denominators: {
      gradeSubjectCells: cells.length,
      objectives: workOrder.value.totals.objectives,
      rows: totalRows,
      cellsWithNoAnchoredObjective: cells.filter((c) => c.objectives.anchored === 0).length,
      cellsWithAQualifiedDeviceJourney: cells.filter((c) => c.deterministicPath.qualifiedJourneyExecutedOnAnyPlatform).length,
      cellsWithAQualifiedScoredRoute: cells.filter((c) => c.deterministicPath.qualifiedScoredRoute).length,
    },
    counts,
    countsAcrossAllRows: Object.fromEntries(
      ROW_STATES.map((state) => [state, Object.values(counts).reduce((sum, byModality) => sum + Object.values(byModality).reduce((s, byState) => s + byState[state], 0), 0)]),
    ),
    cells,
  };
}

/** A 224-row matrix for people: one line per grade × subject. */
export function toCsv(registry) {
  const header = [
    "grade",
    "subject",
    "tutor",
    "objectives_anchored",
    "reviewed_planner_loops",
    "mapping_only",
    "objective_rows",
    "deterministic_serving_class",
    "serving_branch",
    "learner_outcome_while_unqualified",
    "qualified_scored_route",
    "qualified_device_journey",
    "aivo_tutor_text",
    "aivo_tutor_pooled_cell",
    "aivo_reasoner_text",
    "speech_document_image",
  ];
  const quote = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(",")];
  for (const grade of EXACT_GRADES) {
    for (const subject of SUBJECTS) {
      const c = registry.cells.find((x) => x.grade === grade && x.subject === subject);
      const tutor = c.ownedModel["aivo-tutor"];
      const nonText = ["speech", "document", "image"].map((m) => `${m}=${tutor[m].state}`).join(" ");
      lines.push(
        [
          c.gradeLabel,
          c.subject,
          c.tutor,
          c.objectives.anchored,
          c.objectives.reviewedPlannerComplete,
          c.objectives.mappingOnly,
          c.objectives.shard ? `${c.objectives.shard}#grade=${sourceGrade(c.grade)}` : "",
          c.deterministicPath.servingClassification,
          c.deterministicPath.servingBranch,
          c.learnerOutcomeWhileUnqualified,
          c.deterministicPath.qualifiedScoredRoute,
          c.deterministicPath.qualifiedJourneyExecutedOnAnyPlatform,
          tutor.text.state,
          tutor.text.pooledBand && tutor.text.pooledSubject ? `${tutor.text.pooledSubject} ${tutor.text.pooledBand}` : "none",
          c.ownedModel["aivo-reasoner"].text.state,
          nonText,
        ]
          .map(quote)
          .join(","),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

const render = (registry) => `${JSON.stringify(registry, null, 2)}\n`;

function main(argv) {
  const mode = argv.includes("--write") ? "write" : argv.includes("--check") ? "check" : null;
  if (!mode) {
    console.error("usage: teaching-scope-registry.mjs --write | --check");
    process.exit(2);
  }
  const registry = computeTeachingScopeRegistry();
  const outputs = [
    [OUTPUT_JSON, render(registry)],
    [OUTPUT_CSV, toCsv(registry)],
  ];
  let stale = 0;
  for (const [rel, body] of outputs) {
    const file = path.join(DEFAULT_REPO_ROOT, rel);
    if (mode === "write") {
      writeFileSync(file, body);
      console.log(`wrote ${rel}`);
    } else if (!existsSync(file) || readFileSync(file, "utf8") !== body) {
      console.error(`STALE: ${rel} — run: node scripts/release/teaching-scope-registry.mjs --write`);
      stale += 1;
    }
  }
  if (mode === "check") {
    if (stale > 0) process.exit(1);
    console.log("teaching scope registry is current");
  }
  const all = registry.countsAcrossAllRows;
  console.log(`${registry.denominators.gradeSubjectCells} cells, ${registry.denominators.rows} rows: served ${all.served}, evaluated-limited ${all.evaluated_limited}, held ${all.held}, missing ${all.missing}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
