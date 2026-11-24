#!/usr/bin/env node
/**
 * Objective × platform delivery validation for the 4,428 PreK-12 objectives
 * (handoff 2026-11-21, task D: "inventory the actual objective IDs, route
 * them through the registries, track gaps by objective and platform, never
 * fill an absent objective with a generic tap-to-continue screen").
 *
 * Three separate counts, never merged:
 *
 *   inventoried         the objective is in the sha-pinned K12-7 work order.
 *   statically valid    per platform, an eligible route whose content the
 *                       platform's REGISTERED renderers can show without a
 *                       generic fallback, with generation OFF (no model):
 *                         k_lesson_session      every activity type maps to an
 *                                               interaction the platform's
 *                                               kindergarten renderer accepts
 *                                               (tutor-svc kInteractionOf rule;
 *                                               an unknown type silently becomes
 *                                               narration — reported as a gap);
 *                         lesson_shell_prepare  the inventory template composes
 *                                               (the real @aivo/lesson-shell
 *                                               composeLesson) for a bound skill;
 *                                               every step kind and band-scene
 *                                               kind is in the platform's
 *                                               dispatch / renderer registry;
 *                                               a teach step has a studio
 *                                               attached (else the generic teach
 *                                               card); the lesson asks the
 *                                               learner to act; its feature gate
 *                                               is open in committed config;
 *                         prek_observation      the adult observer surface
 *                                               exists on the platform.
 *                       An objective reachable ONLY through the agentic tutor
 *                       plan is `model_required`: it needs a served model and
 *                       a sealed scorecard, so with generation off it has no
 *                       lesson. It is not counted as valid.
 *   witnessed           a passed, candidate-bound `aivo.client-journey-receipt/2`
 *                       naming the objective on that platform, accepted by the
 *                       journey verifier (journey-evidence.mjs) against the
 *                       candidate manifest and the signed server-evidence
 *                       export (--receipts-dir with --candidate and
 *                       --server-evidence). A receipt that does not verify, or
 *                       a `/1` receipt, witnesses nothing. None are committed;
 *                       the count is honest at zero until a signed-in client
 *                       run records one.
 *
 * iOS and Android share the React Native renderers, so their static results
 * are identical; they differ only in witnessed receipts.
 *
 * Outputs (docs/curriculum/k12-7/): objective-delivery-validation.generated.json
 * (totals, per subject × platform, gap index, sources), one shard per subject
 * under objective-delivery-validation/, and objective-delivery-validation.md.
 * `--check` regenerates in memory and fails on drift.
 *
 *   node scripts/curriculum/objective-delivery-validation.mjs [--check]
 *     [--receipts-dir <dir> --candidate <manifest.json> [--server-evidence <file>] [--as-of <ISO time>]]
 *
 * Requires the built packages/lesson-shell (pnpm --filter @aivo/lesson-shell build).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LEGACY_RECEIPT_SCHEMA, RECEIPT_SCHEMA, SERVER_EVIDENCE_KEY_ENV, verifyJourneyEvidence } from "./journey-evidence.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(REPO, "docs/curriculum/k12-7");
const PLATFORMS = ["web", "ios", "android"];
const MODEL_FREE_ROUTES = ["k_lesson_session", "lesson_shell_prepare", "prek_observation"];
const SCHEMA = "aivo.objective-delivery-validation/1";

const read = (rel) => readFileSync(join(REPO, rel), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/* ----------------------------- inventory ------------------------------ */

export function loadWorkOrder() {
  const manifestRel = "docs/curriculum/k12-7/work-order.json";
  const manifest = JSON.parse(read(manifestRel));
  const rows = [];
  for (const shard of manifest.shards) {
    const rel = join("docs/curriculum/k12-7", shard.file);
    const text = read(rel);
    if (sha256(text) !== shard.sha256) throw new Error(`work-order shard drifted from its pin: ${rel}`);
    rows.push(...JSON.parse(text).rows);
  }
  if (rows.length !== manifest.totals.objectives) throw new Error(`work order lists ${rows.length} rows, manifest says ${manifest.totals.objectives}`);
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new Error("duplicate objective ids in the work order");
  return { manifestSha: sha256(read(manifestRel)), rows };
}

/* --------------------------- renderer facts --------------------------- */

/** Keys of an object-literal registry `const NAME ... = { key: ..., }` in a source file. */
export function registryKeys(source, name) {
  const start = source.indexOf(name);
  if (start < 0) throw new Error(`registry ${name} not found`);
  const open = source.indexOf("{", source.indexOf("=", start));
  let depth = 0;
  let end = open;
  for (; end < source.length; end++) {
    if (source[end] === "{") depth++;
    else if (source[end] === "}" && --depth === 0) break;
  }
  const body = source.slice(open + 1, end);
  const keys = new Set();
  let level = 0;
  for (const line of body.split("\n")) {
    if (level === 0) {
      const m = /^\s*([A-Za-z_][\w]*)\s*:/.exec(line);
      if (m) keys.add(m[1]);
    }
    for (const ch of line) {
      if (ch === "{" || ch === "(" || ch === "[") level++;
      else if (ch === "}" || ch === ")" || ch === "]") level--;
    }
  }
  return [...keys].sort();
}

/** `case "x":` labels in a source file (step-kind dispatch). */
export function caseLabels(source) {
  return [...new Set([...source.matchAll(/case\s+"([a-z_]+)"\s*:/g)].map((m) => m[1]))].sort();
}

/** Members of a string-literal union type `export type NAME = "a" | "b";`. */
export function unionMembers(source, name) {
  const m = new RegExp(`export type ${name}\\s*=([^;]+);`).exec(source);
  if (!m) throw new Error(`type ${name} not found`);
  return [...m[1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]).sort();
}

export function loadRendererFacts() {
  const webStep = "apps/web/src/components/learner/lesson-shell/StepActivity.tsx";
  const nativeStep = "apps/mobile/src/components/lessonShell.tsx";
  const webBand = "apps/web/src/components/learner/stage/band/index.tsx";
  const nativeBand = "apps/mobile/src/components/stage/band/BandActivityNative.tsx";
  const webK = "apps/web/src/components/learner/kindergarten/kModel.ts";
  const nativeK = "apps/mobile/src/components/kindergarten/kModel.ts";
  const webObserver = "apps/web/src/components/learner/kindergarten/KFacilitatorObservation.tsx";
  const nativeObserver = "apps/mobile/src/components/kindergarten/KFacilitatorObservationNative.tsx";
  const web = {
    stepKinds: caseLabels(read(webStep)),
    bandKinds: registryKeys(read(webBand), "WEB_BAND_RENDERERS"),
    kInteractions: unionMembers(read(webK), "KInteraction"),
    observerSurface: existsSync(join(REPO, webObserver)),
  };
  const native = {
    stepKinds: caseLabels(read(nativeStep)),
    bandKinds: registryKeys(read(nativeBand), "NATIVE_BAND_RENDERERS"),
    kInteractions: unionMembers(read(nativeK), "KInteraction"),
    observerSurface: existsSync(join(REPO, nativeObserver)),
  };
  const sources = Object.fromEntries(
    [webStep, nativeStep, webBand, nativeBand, webK, nativeK].map((rel) => [rel, sha256(read(rel))]),
  );
  return { byPlatform: { web, ios: native, android: native }, sources };
}

/** tutor-svc `kInteractionOf` (src/lib/k-lesson-steps.ts), mirrored; `null` = the silent narration fallback. */
export function kInteractionOf(type) {
  switch (type) {
    case "match":
      return "drag_drop";
    case "audio":
    case "video":
      return "narration";
    case "drag_drop":
    case "multiple_choice":
    case "tap":
    case "voice":
    case "narration":
    case "draw":
      return type;
    default:
      return null;
  }
}

/* ------------------------------ checks -------------------------------- */

export function checkKLesson(row, facts) {
  const gaps = [];
  const interactions = [];
  for (const type of row.loop?.activityTypes ?? []) {
    const interaction = kInteractionOf(type);
    if (interaction === null) {
      gaps.push(`k_type_falls_back_to_narration:${type}`);
      continue;
    }
    interactions.push(interaction);
    if (!facts.kInteractions.includes(interaction)) gaps.push(`k_interaction_unrendered:${interaction}`);
  }
  if (!interactions.some((i) => i !== "narration")) gaps.push("no_learner_action");
  return gaps;
}

function stepNeedsLearner(step) {
  if (["welcome", "teach", "reflect", "checkin"].includes(step.kind)) return false;
  const answer = step.scene?.answer?.kind;
  return answer !== "none";
}

export function checkLessonShell(row, path, facts, shell, templatesById) {
  const results = [];
  for (const item of path.inventory) {
    const gaps = [];
    if (item.gateOpenInCommittedConfig === false) gaps.push(`gate_closed:${item.gate ?? "unnamed"}`);
    const template = templatesById.get(item.id);
    if (!template) {
      gaps.push(`template_not_composable_statically:${item.kind}`);
      results.push({ item: item.id, gaps });
      continue;
    }
    // The runtime binding predicate, given the contract skill shape the
    // planner hands the shell: graph id plus the objective's standard code.
    const refFor = (s) => ({ id: s.id, title: row.descriptor ?? s.id, gradeBand: row.grade, standardCode: row.authority?.code ?? null });
    const skill = row.skills.find((s) => shell.templateBindsSkill(template, refFor(s)));
    const objective = skill ? { skillId: shell.boundSkillIdFor(template, refFor(skill)), role: "target" } : null;
    if (!objective && (template.graphSkillIds ?? []).length > 0) gaps.push("template_does_not_bind_objective_skill");
    let composed;
    try {
      composed = shell.composeLesson({ template, adaptation: COVERAGE_ADAPTATION(template.tutorSlug), mode: "lesson", objective });
    } catch (err) {
      gaps.push(`compose_failed:${String(err?.message ?? err).slice(0, 80)}`);
      results.push({ item: item.id, gaps });
      continue;
    }
    const steps = composed.lesson.steps ?? [];
    for (const step of steps) {
      if (!facts.stepKinds.includes(step.kind)) gaps.push(`unknown_activity_fallback:step:${step.kind}`);
      const band = step.scene?.bandActivity?.kind;
      if (band && !facts.bandKinds.includes(band)) gaps.push(`unknown_activity_fallback:band:${band}`);
    }
    if (steps.some((s) => s.kind === "teach") && composed.teachingAttachment?.status !== "attached") {
      gaps.push(`generic_teach_card:${composed.teachingAttachment?.reason ?? composed.teachingAttachment?.status ?? "unknown"}`);
    }
    if (!steps.some(stepNeedsLearner)) gaps.push("no_learner_action");
    results.push({ item: item.id, gaps: [...new Set(gaps)].sort() });
  }
  return results;
}

const COVERAGE_ADAPTATION = (tutor) => ({
  learnerTenantId: "coverage",
  tutorSlug: tutor,
  subject: "x",
  gradeLevel: null,
  targetGradeLevel: null,
  currentAbilityLevel: "on_grade",
  difficultyBand: "on_grade",
  masteryBySkill: {},
  confidenceBySkill: {},
  strengths: [],
  needs: [],
  accommodations: [],
  preferredScaffolds: [],
  pacing: "moderate",
  renderProfile: {},
  provenance: { model: { name: "coverage", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
});

/* ------------------------------ receipts ------------------------------ */

/**
 * Objectives witnessed per platform. A receipt is a claim: it marks an
 * objective witnessed only when the journey verifier (journey-evidence.mjs)
 * accepts it for the candidate, against the signed server-evidence export,
 * and the cell's latest verified attempt passed. `verification` is
 * `{ platformRows, candidate, serverEvidence, serverEvidenceKey, now }`;
 * without it every receipt is counted as read and none is witnessed. An
 * `aivo.client-journey-receipt/1` receipt carries no provenance and never
 * witnesses anything.
 */
export function loadWitnessed(receiptsDir, verification = null) {
  const witnessed = new Map();
  if (!receiptsDir) return { witnessed, receiptCount: 0 };
  const receipts = [];
  for (const file of readdirSync(receiptsDir).filter((f) => f.endsWith(".json")).sort()) {
    const parsed = JSON.parse(readFileSync(join(receiptsDir, file), "utf8"));
    for (const r of Array.isArray(parsed) ? parsed : [parsed]) {
      if (r?.schema !== LEGACY_RECEIPT_SCHEMA && r?.schema !== RECEIPT_SCHEMA) throw new Error(`${file}: unsupported receipt schema`);
      if (!PLATFORMS.includes(r.platform)) throw new Error(`${file}: invalid platform`);
      receipts.push(r);
    }
  }
  if (verification) {
    const report = verifyJourneyEvidence({ ...verification, receipts });
    for (const cell of report.cells) {
      const objective = cell.status === "passed" ? cell.attempts.at(-1).delivered.objectiveId : null;
      if (!objective) continue;
      const set = witnessed.get(objective) ?? new Set();
      set.add(cell.platform);
      witnessed.set(objective, set);
    }
  }
  return { witnessed, receiptCount: receipts.length };
}

/* ------------------------------- build -------------------------------- */

export function validateObjective(row, facts, shell, templatesById, witnessedPlatforms) {
  const eligible = row.delivery.paths.filter((p) => p.eligibleToServe);
  const modelFree = eligible.filter((p) => MODEL_FREE_ROUTES.includes(p.route));
  const agent = eligible.some((p) => p.route === "tutor_agent_plan");
  const platforms = {};
  for (const platform of PLATFORMS) {
    const f = facts.byPlatform[platform];
    const attempts = [];
    for (const path of modelFree) {
      if (path.route === "k_lesson_session") attempts.push({ route: path.route, gaps: checkKLesson(row, f) });
      else if (path.route === "prek_observation") attempts.push({ route: path.route, gaps: f.observerSurface ? [] : ["observer_surface_missing"] });
      else if (path.route === "lesson_shell_prepare") {
        const items = checkLessonShell(row, path, f, shell, templatesById);
        const ok = items.find((i) => i.gaps.length === 0);
        attempts.push({ route: path.route, item: ok?.item ?? null, gaps: ok ? [] : [...new Set(items.flatMap((i) => i.gaps))].sort() });
      }
    }
    const valid = attempts.find((a) => a.gaps.length === 0);
    const staticStatus = valid ? "validated" : attempts.length > 0 ? "gap" : agent ? "model_required" : "no_route";
    platforms[platform] = {
      staticStatus,
      route: valid?.route ?? null,
      ...(valid?.item ? { item: valid.item } : {}),
      gaps: valid ? [] : [...new Set(attempts.flatMap((a) => a.gaps))].sort(),
      witnessed: witnessedPlatforms?.has(platform) ?? false,
    };
  }
  return {
    id: row.id,
    subject: row.subject,
    grade: row.grade,
    tutor: row.tutor,
    modelFreeRoutes: modelFree.map((p) => p.route).sort(),
    agentPlanEligible: agent,
    platforms,
  };
}

export function buildValidation({ rows, manifestSha }, facts, shell, witnessedInfo) {
  const templates = [...shell.getAllTemplates(), ...shell.getAllStudioPracticeTemplates()];
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const objectives = rows.map((row) => validateObjective(row, facts, shell, templatesById, witnessedInfo.witnessed.get(row.id)));
  const zero = () => ({ inventoried: 0, validated: 0, gap: 0, model_required: 0, no_route: 0, witnessed: 0 });
  const totals = Object.fromEntries(PLATFORMS.map((p) => [p, zero()]));
  const bySubject = {};
  const gapIndex = {};
  for (const o of objectives) {
    bySubject[o.subject] ??= Object.fromEntries(PLATFORMS.map((p) => [p, zero()]));
    for (const p of PLATFORMS) {
      const r = o.platforms[p];
      for (const bucket of [totals[p], bySubject[o.subject][p]]) {
        bucket.inventoried++;
        bucket[r.staticStatus]++;
        if (r.witnessed) bucket.witnessed++;
      }
      for (const g of r.gaps) {
        const code = g.split(":").slice(0, 2).join(":");
        gapIndex[code] ??= { web: 0, ios: 0, android: 0 };
        gapIndex[code][p]++;
      }
    }
  }
  return {
    schema: SCHEMA,
    note: "Static delivery validation with generation OFF. Witnessed counts only passed signed-in client receipts. model_required objectives have no lesson without a served model and are not counted as valid.",
    inputs: { workOrderManifestSha256: manifestSha, rendererSources: facts.sources, receiptCount: witnessedInfo.receiptCount },
    renderers: {
      web: facts.byPlatform.web,
      native: facts.byPlatform.ios,
    },
    objectiveCount: objectives.length,
    totals,
    bySubject: Object.fromEntries(Object.entries(bySubject).sort()),
    gapIndex: Object.fromEntries(Object.entries(gapIndex).sort()),
    objectives,
  };
}

/* ------------------------------ output -------------------------------- */

export function render(validation) {
  const shards = {};
  for (const o of validation.objectives) (shards[o.subject] ??= []).push(o);
  const files = {};
  const shardIndex = [];
  for (const [subject, list] of Object.entries(shards).sort()) {
    const text = JSON.stringify({ schema: SCHEMA, subject, objectives: list }, null, 1) + "\n";
    const rel = `objective-delivery-validation/${subject}.json`;
    files[rel] = text;
    shardIndex.push({ subject, file: rel, objectives: list.length, sha256: sha256(text) });
  }
  const { objectives: _omit, ...summary } = validation;
  files["objective-delivery-validation.generated.json"] = JSON.stringify({ ...summary, shards: shardIndex }, null, 1) + "\n";
  files["objective-delivery-validation.md"] = markdown(validation);
  return files;
}

function markdown(v) {
  const t = v.totals;
  const lines = [
    "# Objective × platform delivery validation",
    "",
    "Generated by `scripts/curriculum/objective-delivery-validation.mjs`. Do not edit by hand; run it with `--check` in CI.",
    "",
    "This ledger separates three things that are easy to conflate:",
    "",
    "- **Inventoried:** the objective is in the sha-pinned K12-7 work order.",
    "- **Statically validated:** with generation off, an eligible route's content binds to renderers registered on that platform, with no generic fallback screen and at least one learner action.",
    "- **Witnessed:** a passed signed-in client journey receipt names the objective on that platform.",
    "",
    "An objective reachable only through the agentic tutor plan is `model_required`: it has no lesson until a model is served and qualified, so it is not counted as validated. iOS and Android share the React Native renderers, so their static results match.",
    "",
    "## Totals",
    "",
    "| Platform | Inventoried | Statically validated | Gap | Model required | No route | Witnessed |",
    "|---|---|---|---|---|---|---|",
    ...PLATFORMS.map((p) => `| ${p} | ${t[p].inventoried} | ${t[p].validated} | ${t[p].gap} | ${t[p].model_required} | ${t[p].no_route} | ${t[p].witnessed} |`),
    "",
    "## By subject (web; native identical except witnessed)",
    "",
    "| Subject | Objectives | Validated | Gap | Model required | Witnessed web / iOS / Android |",
    "|---|---|---|---|---|---|",
    ...Object.entries(v.bySubject).map(([s, b]) => `| ${s} | ${b.web.inventoried} | ${b.web.validated} | ${b.web.gap} | ${b.web.model_required} | ${b.web.witnessed} / ${b.ios.witnessed} / ${b.android.witnessed} |`),
    "",
    "## Gaps",
    "",
    Object.keys(v.gapIndex).length === 0 ? "No static gaps on any model-free route." : "| Gap | web | iOS | Android |\n|---|---|---|---|\n" + Object.entries(v.gapIndex).map(([g, c]) => `| \`${g}\` | ${c.web} | ${c.ios} | ${c.android} |`).join("\n"),
    "",
    "Gap codes: `k_type_falls_back_to_narration` (an activity type the kindergarten projection does not know becomes a no-response narration step), `k_interaction_unrendered`, `unknown_activity_fallback` (the platform shows the generic \"continue\" card), `generic_teach_card` (a teach step with no studio attached), `no_learner_action`, `gate_closed` (feature gate off in committed config), `template_not_composable_statically`, `template_does_not_bind_objective_skill`, `compose_failed`, `observer_surface_missing`.",
    "",
    `Receipts read: ${v.inputs.receiptCount}. Per-objective rows are in \`objective-delivery-validation/<subject>.json\`.`,
    "",
  ];
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const receiptsIdx = args.indexOf("--receipts-dir");
  const receiptsDir = receiptsIdx >= 0 ? resolve(args[receiptsIdx + 1]) : null;
  const option = (name) => (args.indexOf(name) >= 0 ? args[args.indexOf(name) + 1] : null);
  let verification = null;
  if (receiptsDir) {
    // Receipts witness an objective only through the journey verifier, bound to a candidate.
    const candidatePath = option("--candidate");
    if (!candidatePath) throw new Error("--receipts-dir requires --candidate <manifest.json>; unverified receipts witness nothing");
    const serverEvidencePath = option("--server-evidence");
    const asOf = option("--as-of");
    const now = asOf === null ? Date.now() : Date.parse(asOf);
    if (!Number.isFinite(now)) throw new Error(`--as-of is not a time: ${asOf}`);
    verification = {
      platformRows: JSON.parse(read("docs/curriculum/k12-7/grade-learner-coverage.generated.json")).platformRows,
      candidate: JSON.parse(readFileSync(resolve(candidatePath), "utf8")),
      serverEvidence: serverEvidencePath ? JSON.parse(readFileSync(resolve(serverEvidencePath), "utf8")) : null,
      serverEvidenceKey: process.env[SERVER_EVIDENCE_KEY_ENV] ?? null,
      now,
    };
  }
  const shellPath = join(REPO, "packages/lesson-shell/dist/index.js");
  if (!existsSync(shellPath)) throw new Error("packages/lesson-shell/dist is not built — run `pnpm --filter @aivo/lesson-shell build`");
  const shell = await import(pathToFileURL(shellPath).href);
  const validation = buildValidation(loadWorkOrder(), loadRendererFacts(), shell, loadWitnessed(receiptsDir, verification));
  const files = render(validation);
  const drift = [];
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(OUT_DIR, rel);
    if (check) {
      if (!existsSync(abs) || readFileSync(abs, "utf8") !== text) drift.push(relative(REPO, abs));
    } else {
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, text);
    }
  }
  const t = validation.totals;
  console.log(`objectives ${validation.objectiveCount}; web validated ${t.web.validated}, gap ${t.web.gap}, model_required ${t.web.model_required}, witnessed ${t.web.witnessed}; native validated ${t.ios.validated}, gap ${t.ios.gap}`);
  if (check && drift.length) {
    console.error(`stale: ${drift.join(", ")} — run node scripts/curriculum/objective-delivery-validation.mjs`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
