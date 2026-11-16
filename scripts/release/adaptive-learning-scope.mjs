#!/usr/bin/env node
/**
 * K12-7 adaptive learning release scope matrix.
 *
 * Computes docs/release/adaptive-learning-scope-matrix.json (+ .md) from:
 *
 *   docs/release/adaptive-learning-scope.source.json   declared rows (never a status)
 *   docs/curriculum/k12-7/work-order*.json             one row per objective
 *   docs/release/launch-coverage-matrix.json           rights records, public claims
 *   docs/release/coverage-matrix.json                  measured lesson-shell prepare
 *   docs/release/production-certificate-requirements.json   journey requirement ids
 *   docs/release/adaptive-runtime-policy.json          the candidate's committed flags and route
 *                                                      states (scripts/release/adaptive-runtime-policy.mjs)
 *   packages/item-bank/data/assessment-bank-v3-review/handoff.json   (optional)
 *   docs/assessment/k12-7-placement-inventory.json     (optional, labelled by its own evidence class)
 *
 * See adaptive-learning-scope-core.mjs for the status rules. Every status is
 * computed; a static run can never report a qualified row.
 *
 *   node scripts/release/adaptive-learning-scope.mjs            print the summary
 *   node scripts/release/adaptive-learning-scope.mjs --write    update the tracked matrix
 *   node scripts/release/adaptive-learning-scope.mjs --check    exit 1 on drift or an invalid source
 *   node scripts/release/adaptive-learning-scope.mjs --candidate <sha> --out <dir>
 *        evaluate journey evidence for an exact candidate and write the result
 *        to <dir> (never to the tracked file: a commit changes the SHA)
 *
 * Run after the K12-7 work order (`pnpm k12:work-order`).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MATRIX_SCHEMA, STATUS_ORDER, GRADE_ORDER, gradeRank,
  claimDecisions, computeRow, resolveObjectives, summarize, validateSource,
} from "./adaptive-learning-scope-core.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (p) => join(ROOT, p);
const readJson = (p) => JSON.parse(readFileSync(rel(p), "utf8"));
const sha256File = (p) => createHash("sha256").update(readFileSync(rel(p))).digest("hex");
const exists = (p) => typeof p === "string" && existsSync(rel(p));

export const PATHS = {
  source: "docs/release/adaptive-learning-scope.source.json",
  workOrder: "docs/curriculum/k12-7/work-order.json",
  launchMatrix: "docs/release/launch-coverage-matrix.json",
  measuredPrepare: "docs/release/coverage-matrix.json",
  certificateRequirements: "docs/release/production-certificate-requirements.json",
  runtimePolicy: "docs/release/adaptive-runtime-policy.json",
  handoff: "packages/item-bank/data/assessment-bank-v3-review/handoff.json",
  placementInventory: "docs/assessment/k12-7-placement-inventory.json",
  matrix: "docs/release/adaptive-learning-scope-matrix.json",
  markdown: "docs/release/adaptive-learning-scope-matrix.md",
};

function loadWorkOrder() {
  const index = readJson(PATHS.workOrder);
  const rows = [];
  for (const shard of index.shards) rows.push(...readJson(join("docs/curriculum/k12-7", shard.file)).rows);
  return { index, rows };
}

/** The committed production state of each learner route, from the runtime flags record. */
function routeStates(flagsDoc) {
  const states = new Map();
  for (const route of flagsDoc?.routes ?? []) {
    if (route?.route && route.production) states.set(route.route, { enabled: route.production.enabled ?? null, detail: route.production.detail ?? "", serviceAssignmentHasProductionCaller: route.production.serviceAssignmentHasProductionCaller ?? null });
  }
  return states;
}

/** Repo-relative paths of every suite the P07 database certification requires. */
function dbCertifiedSuites() {
  const path = "scripts/ci/db-certification-manifest.json";
  if (!exists(path)) return null;
  const out = new Set();
  for (const service of readJson(path).services ?? []) {
    for (const suite of service.suites ?? []) out.add(`${service.dir}/${suite.file}`);
  }
  return out;
}

function assessmentInventory() {
  const out = { v3ReviewHandoff: null, placementBank: null };
  if (exists(PATHS.handoff)) {
    const h = readJson(PATHS.handoff);
    const totals = h.totals ?? {};
    out.v3ReviewHandoff = {
      source: PATHS.handoff,
      release: h.release?.id ?? null,
      items: totals.items ?? null,
      acceptedForImport: totals.byDecision?.accepted ?? 0,
      candidates: totals.byDecision?.candidate ?? null,
      byBlocker: totals.byBlocker ?? null,
    };
  }
  if (exists(PATHS.placementInventory)) {
    const p = readJson(PATHS.placementInventory);
    const report = p.importedBanks?.report ?? null;
    out.placementBank = {
      source: PATHS.placementInventory,
      label: p.label ?? null,
      notAStagingOrProductionInventory: p.notAStagingOrProductionInventory === true,
      bankId: report?.bankId ?? null,
      defaultVersion: report?.winning ?? null,
      selectionRule: report?.selection?.rule ?? null,
      items: report?.items?.total ?? null,
      itemsBySubject: report?.items?.bySubject ?? null,
      note: "An inventory of the committed banks imported into a disposable database. It is not an inventory of staging or production.",
    };
  }
  return out;
}

function certificateJourneyReader() {
  const cache = new Map();
  return (certificatePath, journeyId) => {
    if (!exists(certificatePath)) return null;
    if (!cache.has(certificatePath)) cache.set(certificatePath, readJson(certificatePath));
    const cert = cache.get(certificatePath);
    const condition = (cert.conditions ?? []).find((c) => c.id === journeyId);
    if (!condition) return null;
    const classes = new Set();
    const profiles = new Set();
    for (const src of condition.sources ?? []) {
      const cls = String(src.evidenceClass ?? src.class ?? "");
      if (cls === "deployed-device") classes.add("mobile");
      if (cls === "deployed") classes.add("web");
      for (const profile of src.learningProfiles ?? []) profiles.add(profile);
    }
    return { candidateSha: cert.candidate?.sha ?? null, status: condition.status, deviceClasses: classes, profiles };
  };
}

export function buildMatrix({ candidateSha = null } = {}) {
  const source = readJson(PATHS.source);
  const { index: workOrder, rows: objectives } = loadWorkOrder();
  const launch = readJson(PATHS.launchMatrix);
  const measured = readJson(PATHS.measuredPrepare);
  const requirements = readJson(PATHS.certificateRequirements);
  const flags = exists(PATHS.runtimePolicy) ? readJson(PATHS.runtimePolicy) : null;

  const rights = new Map(Object.entries(launch.rights ?? {}));
  const journeyIds = new Set((requirements.journeys ?? []).map((j) => j.id));
  const problems = validateSource(source, { workOrderRows: objectives, fileExists: exists, rightsIds: new Set(rights.keys()), journeyIds, dbCertifiedSuites: dbCertifiedSuites() });
  if (problems.length) return { problems, matrix: null };

  const byId = new Map(objectives.map((o) => [o.id, o]));
  const states = routeStates(flags);
  const context = {
    rights,
    fileExists: exists,
    candidateSha,
    measuredEnforce: (tutor, grade) => measured.enforce?.[tutor]?.[grade] ?? null,
    routeState: (route) => states.get(route) ?? null,
    certificateJourney: certificateJourneyReader(),
  };

  const rows = [];
  // Inventory rows: the whole denominator, one per subject x grade anchor.
  const cells = new Map();
  for (const o of objectives) {
    const key = `${o.subject}|${o.grade}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(o);
  }
  for (const [key, list] of [...cells.entries()].sort((a, b) => a[1][0].subject.localeCompare(b[1][0].subject) || gradeRank(a[1][0].grade) - gradeRank(b[1][0].grade))) {
    const [subject, grade] = key.split("|");
    rows.push(computeRow({
      id: `inv.${subject}.${grade.toLowerCase()}`,
      kind: "inventory",
      title: `${subject}, grade anchor ${grade}: every catalogued objective`,
      subject,
      owner: list[0].owner,
      enrolled: { grades: [grade] },
    }, list, context));
  }
  for (const decl of source.sequences ?? []) {
    const list = resolveObjectives(decl, objectives).map((id) => byId.get(id));
    const evidence = (source.journeyEvidence ?? []).filter((e) => e.row === decl.id);
    rows.push(computeRow({ ...decl, kind: "sequence" }, list, { ...context, journeyEvidence: evidence }));
  }
  for (const decl of source.outOfScope ?? []) {
    const list = resolveObjectives(decl, objectives).map((id) => byId.get(id));
    rows.push(computeRow({ ...decl, kind: "out_of_scope" }, list, context));
  }

  const inputs = {};
  for (const [name, path] of Object.entries(PATHS)) {
    if (name === "matrix" || name === "markdown") continue;
    inputs[path] = exists(path) ? sha256File(path) : null;
  }
  for (const shard of workOrder.shards) inputs[`docs/curriculum/k12-7/${shard.file}`] = shard.sha256;
  // The database certification manifest changes whenever any service adds a
  // suite. Only the membership of the suites this source CITES as ci-real-db
  // bears on a row, so that — not the whole file — is what the matrix binds to.
  const certified = dbCertifiedSuites();
  const cited = [...(source.sequences ?? [])].flatMap((row) => (row.provisionalMode?.evidence ?? []).filter((ev) => ev.class === "ci-real-db").map((ev) => ev.path)).sort();
  inputs["scripts/ci/db-certification-manifest.json#cited-suites"] = createHash("sha256").update(JSON.stringify(cited.map((path) => [path, certified ? certified.has(path) : null]))).digest("hex");

  const matrix = {
    schema: MATRIX_SCHEMA,
    sourceVersion: source.version,
    note: "Generated by scripts/release/adaptive-learning-scope.mjs — do not hand-edit. Every status is computed from repository evidence (adaptive-learning-scope-core.mjs); nothing here is declared and nothing waives a missing requirement. The tracked file is a static evaluation: it is bound to the content hashes under `inputs`, not to a commit, and it can never report a qualified row. A candidate evaluation is produced with --candidate <sha> for the release evidence packet.",
    launchScope: source.launchScope,
    runtimePolicy: flags
      ? {
        source: PATHS.runtimePolicy,
        note: "The candidate's COMMITTED configuration, not a live environment.",
        routes: (flags.routes ?? []).map((r) => ({ route: r.route, production: r.production })),
        flags: (flags.flags ?? []).map((f) => ({ flag: f.flag, service: f.service, production: f.production })),
      }
      : { source: null, note: `${PATHS.runtimePolicy} is absent: route state is unknown.` },
    summary: summarize(rows, { workOrderTotals: workOrder.totals, assessmentInventory: assessmentInventory(), candidateSha }),
    coverageDelta: workOrder.delta
      ? {
        baseline: workOrder.delta.baseline,
        after: workOrder.delta.after,
        denominator: { before: workOrder.delta.denominator.before, after: workOrder.delta.denominator.after },
        newlyComplete: workOrder.delta.newlyComplete.length,
        regressed: workOrder.delta.regressed.length,
      }
      : null,
    claimDecisions: claimDecisions(launch.advertisedClaims, rows, source.pendingClaimChanges),
    inputs,
    rows,
  };
  return { problems: [], matrix };
}

const mdTable = (headers, body) => [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|");

export function renderMarkdown(matrix) {
  const s = matrix.summary;
  const seq = matrix.rows.filter((r) => r.kind === "sequence");
  const inv = matrix.rows.filter((r) => r.kind === "inventory");
  const oos = matrix.rows.filter((r) => r.kind === "out_of_scope");
  const L = [
    "# Adaptive learning release scope matrix (K12-7)",
    "",
    "Generated by `node scripts/release/adaptive-learning-scope.mjs --write`. Do not edit by hand.",
    "",
    "Every status below is computed from repository evidence. This tracked file is a static evaluation: it cannot",
    "report a qualified row, because an executed candidate journey exists only inside a certificate evaluation.",
    "",
    "| Status | Meaning |",
    "|---|---|",
    "| mapped | Exact curriculum and skill mapping exists. Reviewed teachable material or a serving decision is missing. |",
    "| authored | Every objective of the row has a reviewed loop the planner binds, and every binding pack names its review of record. Assessment, device and journey proof are still owed. |",
    "| provisionally_usable | A declared practice or entry-check mode has repository evidence on the row's route; the deferred evidence is listed. |",
    "| qualified | Rights, content review, applicable measurement, supported renderers and an executed candidate journey are all accepted for the declared scope. |",
    "| blocked / out_of_scope | Owner, missing dependency and learner-facing response are recorded; an exclusion needs a scope decision. |",
    "",
    "## The four counts (never substituted for each other)",
    "",
    mdTable(["Count", "Value", "Source"], [
      ["Pre-K–12 objectives (denominator)", String(s.denominator.prek12Objectives), "K12 universe; ADULT entries counted separately: " + String(s.denominator.adultCountedSeparately)],
      ["Structural curriculum coverage", `${s.counts.structuralCurriculumCoverage.complete} / ${s.counts.structuralCurriculumCoverage.of}`, "`docs/curriculum/k12-coverage-report.json`"],
      ["Reviewed planner coverage", `${s.counts.reviewedPlannerCoverage.complete} / ${s.counts.reviewedPlannerCoverage.of}`, "`docs/curriculum/k12-5/objective-depth-ledger.json`"],
      ["Eligible assessment inventory (v3 items accepted for import)", s.counts.eligibleAssessmentInventory?.v3ReviewHandoff ? `${s.counts.eligibleAssessmentInventory.v3ReviewHandoff.acceptedForImport} / ${s.counts.eligibleAssessmentInventory.v3ReviewHandoff.items}` : "handoff not present", "`packages/item-bank/data/assessment-bank-v3-review/handoff.json`"],
      ["Executed qualifying journeys", String(s.counts.executedQualifyingJourneys), matrix.summary.candidateSha ? `candidate \`${matrix.summary.candidateSha.slice(0, 12)}\`` : "static evaluation (no candidate)"],
    ]),
    "",
  ];
  if (matrix.coverageDelta) {
    const d = matrix.coverageDelta;
    L.push(
      `Against the integration base \`${d.baseline.sha.slice(0, 12)}\`: reviewed planner coverage ${d.baseline.totals.reviewedPlannerComplete} → ${d.after.reviewedPlannerComplete}, structural coverage ${d.baseline.totals.structuralComplete} → ${d.after.structuralComplete}, denominator ${d.denominator.before} → ${d.denominator.after}; ${d.newlyComplete} objective(s) newly complete, ${d.regressed} regressed. The objective ids are in \`docs/curriculum/k12-7/work-order.md\`.`,
      "",
    );
  }
  L.push(
    "## Declared sequence rows",
    "",
    mdTable(["Row", "Status", "Objectives", "Reviewed loops", "Routes", "Profiles", "Owner", "Next requirement"], seq.map((r) => [
      `\`${r.id}\`<br>${esc(r.title)}`,
      `**${r.status}**`,
      String(r.counts.objectives),
      `${r.counts.reviewedPlannerComplete}/${r.counts.objectives}`,
      [...new Set(r.entrypoints.map((e) => e.route))].join(", "),
      r.profiles.map((x) => x.replace("functioning:", "")).join(", "),
      esc(r.owner),
      esc(r.next ?? "—"),
    ])),
    "",
  );
  for (const r of seq) {
    L.push(`### \`${r.id}\` — ${r.status}`, "", esc(r.title), "");
    L.push(`- Enrolled: ${r.enrolled?.course ? `course ${r.enrolled.course}` : `grade(s) ${(r.enrolled?.grades ?? []).join(", ")}`} · platforms: ${r.platforms.join(", ")} · connectivity: ${r.connectivity.join(", ")} · language: ${r.language.content} (content), ${r.language.assessment} (assessment)`);
    L.push(`- Entrypoints: ${r.entrypoints.map((e) => `${e.product} / ${e.role} → ${e.route}`).join("; ")}`);
    L.push(`- Authorities: ${r.authorities.map((a) => `${a.framework}${a.edition ? ` — ${a.edition}` : ""}${a.jurisdiction ? ` (${a.jurisdiction})` : ""}`).join("; ")}`);
    if (r.environments) L.push(`- Environments: ${r.environments.join("; ")}`);
    if (r.courseSequence) L.push(`- Course sequence: ${esc(JSON.stringify(r.courseSequence))}`);
    L.push(`- Working-level reach (objectives bound per level): ${Object.entries(r.workingLevelReach).map(([l, n]) => `${l} ${n}/${r.counts.objectives}`).join(", ") || "none"}`);
    L.push(`- Measurement: ${r.measurement?.kind ?? "none"}${r.measurement?.contract ? ` (\`${r.measurement.contract}\`)` : ""}; assessment items accepted for import: ${r.counts.assessmentAcceptedForImport ?? "n/a"}`);
    L.push(`- Packs: ${r.versions.packs.map((pk) => `\`${pk.id}@${pk.version}\` (${pk.reviewOfRecord ? `${pk.reviewOfRecord.kind} ${pk.reviewOfRecord.date}` : "no review of record"})`).join(", ") || "none"}`);
    if (r.provisionalMode) L.push(`- Provisional mode: ${r.provisionalMode.mode}; evidence ${r.provisionalMode.evidence.map((e) => `\`${e.path}\` (${e.class})`).join(", ")}; deferred: ${r.provisionalMode.deferred.map(esc).join("; ")}`);
    if (r.blocked) L.push(`- Blocked: owner ${esc(r.blocked.owner)}; missing ${esc(r.blocked.missingDependency)}; learner-facing response: ${esc(r.blocked.learnerFacingResponse)}`);
    for (const [stage, label] of [["toAuthored", "To authored"], ["toProvisionallyUsable", "To provisionally usable"], ["toQualified", "To qualified"]]) {
      const list = r.reasons[stage];
      if (list.length) L.push(`- ${label}: ${list.map((x) => `${esc(x.detail)} _[${esc(x.owner)}]_`).join("; ")}`);
    }
    L.push("");
  }
  L.push("## Out of scope", "", mdTable(["Row", "Scope decision", "Owner", "Learner-facing response"], oos.map((r) => [`\`${r.id}\`<br>${esc(r.title)}`, `${r.scopeDecision.state}${r.scopeDecision.reference ? ` — ${esc(r.scopeDecision.reference)}` : ""}`, esc(r.owner), esc(r.learnerFacingResponse)])), "");
  L.push(
    "## Inventory: reviewed loops / objectives by subject and grade anchor",
    "",
    "Status letter: `A` authored (every objective has a reviewed, planner-bound loop), `M` mapped, `B` blocked. These",
    "rows are the denominator; a subject × grade cell is not a route and is never more than authored.",
    "",
  );
  const subjects = [...new Set(inv.map((r) => r.subject))].sort();
  L.push(mdTable(["Subject", ...GRADE_ORDER], subjects.map((subject) => [subject, ...GRADE_ORDER.map((g) => {
    const r = inv.find((x) => x.subject === subject && x.enrolled.grades[0] === g);
    if (!r) return "—";
    const letter = r.status === "authored" ? "A" : r.status === "blocked" ? "B" : "M";
    return `${letter} ${r.counts.reviewedPlannerComplete}/${r.counts.objectives}`;
  })])), "");
  L.push(`Inventory rows by status: ${STATUS_ORDER.map((st) => `${st} ${s.rows.inventory[st]}`).join(" · ")}. Sequence rows by status: ${STATUS_ORDER.map((st) => `${st} ${s.rows.sequences[st]}`).join(" · ")}.`, "");
  L.push("## Public, sales and store claims", "", mdTable(["Claim", "State", "Surfaces", "Decision", "Pending change"], matrix.claimDecisions.map((c) => [`\`${c.claim}\``, c.state, c.surfaces.join(", "), esc(c.decision), c.pendingChange ? esc(`${c.pendingChange.change} — ${c.pendingChange.reference}`) : "—"])), "");
  L.push("A broad adaptive coverage claim stays on hold until qualified rows cover its full stated scope.", "");
  return L.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const candidateSha = flag("--candidate");
  const outDir = flag("--out");
  if (candidateSha && !/^[0-9a-f]{40}$/.test(candidateSha)) { console.error("--candidate needs a full 40-character commit SHA"); process.exit(2); }
  const { problems, matrix } = buildMatrix({ candidateSha });
  if (problems.length) {
    console.error(`adaptive learning scope source is invalid (${problems.length}):`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    process.exit(1);
  }
  const json = `${JSON.stringify(matrix, null, 1)}\n`;
  const md = renderMarkdown(matrix);
  const s = matrix.summary;
  const line = `adaptive learning scope: ${s.denominator.prek12Objectives} objectives; structural ${s.counts.structuralCurriculumCoverage.complete}, reviewed planner ${s.counts.reviewedPlannerCoverage.complete}, journeys ${s.counts.executedQualifyingJourneys}; sequence rows ${STATUS_ORDER.map((st) => `${st} ${s.rows.sequences[st]}`).join(", ")}`;
  if (candidateSha) {
    if (!outDir) { console.error("--candidate writes a candidate evaluation: pass --out <dir> (the tracked matrix is never bound to a commit)"); process.exit(2); }
    mkdirSync(resolve(outDir), { recursive: true });
    writeFileSync(join(resolve(outDir), "adaptive-learning-scope-matrix.candidate.json"), json);
    writeFileSync(join(resolve(outDir), "adaptive-learning-scope-matrix.candidate.md"), md);
    console.log(`${line} — candidate ${candidateSha.slice(0, 12)} written to ${outDir}`);
    return;
  }
  if (s.denominator.inventoryRowObjectives !== s.denominator.prek12Objectives) {
    console.error(`denominator broken: inventory rows hold ${s.denominator.inventoryRowObjectives} objectives, the universe ${s.denominator.prek12Objectives}`);
    process.exit(1);
  }
  if (args.includes("--check")) {
    const stale = [[PATHS.matrix, json], [PATHS.markdown, md]].filter(([p, body]) => !exists(p) || readFileSync(rel(p), "utf8") !== body).map(([p]) => p);
    if (stale.length) { console.error(`adaptive learning scope matrix is stale: ${stale.join(", ")} — run node scripts/release/adaptive-learning-scope.mjs --write`); process.exit(1); }
    console.log(`${line} — fresh`);
    return;
  }
  if (args.includes("--write")) {
    writeFileSync(rel(PATHS.matrix), json);
    writeFileSync(rel(PATHS.markdown), md);
  }
  console.log(line);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
