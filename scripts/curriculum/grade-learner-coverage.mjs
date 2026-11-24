import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { normalizeSkillId } from "./k12-7-delivery.mjs";
import {
  EXPECTED_JOURNEYS,
  SERVER_EVIDENCE_KEY_ENV,
  renderJourneyEvidenceMarkdown,
  verifyJourneyEvidence,
} from "./journey-evidence.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const docs = "docs/curriculum/k12-7";
const backlogSha256 = "16ab332aaaf7d49401c606d334312622bcf581f92016a327f3b48218deb5dfed";
const auditReference = "f5f38e83f8e7eff35950f8ea088f9ed0c96948f7";
const implementationBase = "833e4c68a8099f12b5c18ce5d99bec92d808e2ef";
const grades = ["PreK", "K", ...Array.from({ length: 12 }, (_, n) => String(n + 1))];
const platforms = ["web", "ios", "android"];
const statuses = ["passed", "failed", "unavailable", "held", "untested"];
const displayGrade = (grade) => grade === "PreK" ? "Pre-K" : grade;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sort = (items) => [...items].sort();

function keyed(rows, key) {
  const index = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!id || index.has(id)) throw new Error(`Missing or duplicate key: ${id}`);
    index.set(id, row);
  }
  return index;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      field += char;
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if (char === "\n" && !quoted) {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Backlog CSV has an unterminated quoted field");
  if (row.length || field) rows.push([...row, field.replace(/\r$/, "")]);
  return rows;
}

export function readBacklog(text) {
  const [headers, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""));
  const fields = ["objective_id", "anchor_grade", "subject_code"].map((name) => headers?.indexOf(name) ?? -1);
  if (fields.includes(-1)) throw new Error("Backlog CSV is missing objective identity columns");
  return rows.map((row) => {
    const [id, grade, subject] = fields.map((index) => row[index]);
    if (row.length !== headers.length || !id || !grade || !subject) throw new Error("Invalid backlog row");
    return { id, grade: grade === "Pre-K" ? "PreK" : grade, subject };
  });
}

export function reconcileBacklog(baseline, current) {
  const prior = keyed(baseline, (row) => row.id);
  const now = keyed(current, (row) => row.id);
  return {
    baselineObjectives: prior.size,
    addedIds: sort([...now.keys()].filter((id) => !prior.has(id))),
    missingIds: sort([...prior.keys()].filter((id) => !now.has(id))),
    changedIds: sort([...now.keys()].filter((id) => {
      const a = prior.get(id);
      const b = now.get(id);
      return a && (a.grade !== b.grade || a.subject !== b.subject);
    })),
  };
}

function objectiveStatus(row) {
  switch (row.status) {
    case "missing_content": return "unavailable";
    case "policy_held":
    case "review_pending": return "held";
    default: return "untested";
  }
}

function gradesInBand(band) {
  const [first, last = first] = band.split("-").map((grade) => grade === "PRE_K" ? "PreK" : grade);
  const from = grades.indexOf(first);
  const to = grades.indexOf(last);
  if (from < 0 || to < from) throw new Error(`Unknown studio grade band: ${band}`);
  return grades.slice(from, to + 1);
}

function studioLedger(checklist, shell, rows, objectiveRows) {
  const pairs = keyed(checklist.rows, (row) => `${row.tutor}:${row.model_kind}`);
  const offers = new Map([...pairs.keys()].map((key) => [key, []]));
  const byContent = new Map();
  for (const row of rows) {
    for (const path of row.delivery.paths) {
      if (path.route !== "lesson_shell_prepare") continue;
      for (const item of path.inventory) {
        const entries = byContent.get(item.id) ?? [];
        entries.push({ row, item, path });
        byContent.set(item.id, entries);
      }
    }
  }
  function add({ tutor, kind, skillId, contentId, version, gradeBand, role }) {
    const key = `${tutor}:${kind}`;
    if (!pairs.has(key)) throw new Error(`Unregistered studio: ${key}`);
    const band = gradesInBand(gradeBand);
    const matches = skillId === null ? [] : (byContent.get(contentId) ?? []).filter(({ row }) =>
      row.tutor === tutor && row.skills.some((skill) => normalizeSkillId(skill.id) === normalizeSkillId(skillId)));
    offers.get(key).push({
      skillId, contentId, version, gradeBand, eligibleGrades: band.map(displayGrade), role,
      releaseMode: role === "practice" ? "studio_practice_unscored" : "authored_only",
      learnerPath: { web: `/learner/stage/${tutor}`, native: "TutorStage" },
      matches: matches.map(({ row, item, path }) => ({
        subject: row.subject, objectiveId: row.id, pathAdvertised: path.eligibleToServe,
        contentGateOpen: item.gateOpenInCommittedConfig ?? null,
        cellIds: objectiveRows.get(row.id).cellIds.filter((cellId) => band.includes(cellId.slice(cellId.lastIndexOf(":") + 1))),
      })).sort((a, b) => a.objectiveId.localeCompare(b.objectiveId)),
    });
  }
  for (const entry of shell.STUDIO_PRACTICE_MANIFEST) {
    add({ ...entry, contentId: shell.studioPracticeTemplateId(entry), version: shell.STUDIO_PRACTICE_VERSION, role: "practice" });
  }
  for (const template of shell.getAllTemplates()) {
    const tutor = template.tutorSlug;
    if (tutor === "homework") continue;
    const adaptation = {
      learnerTenantId: "coverage", tutorSlug: tutor, subject: "x", gradeLevel: null, targetGradeLevel: null,
      currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
      strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
      provenance: { model: { name: "coverage", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
    };
    const targets = [null, ...(template.graphSkillIds ?? []).flatMap((skillId) => [{ skillId, role: "target" }, { skillId, role: "bridge" }])];
    for (const objective of targets) {
      const { lesson, teachingAttachment } = shell.composeLesson({ template, adaptation, mode: "lesson", objective });
      if (teachingAttachment.status !== "attached" || teachingAttachment.path !== "segment") continue;
      const segment = lesson.steps.find((step) => step.id === teachingAttachment.stepId)?.teaching;
      if (!segment || shell.TEACHING_STUDIOS[segment.domain].tutor !== tutor) throw new Error(`Studio origin mismatch: ${template.id}`);
      if (!template.gradeBand) throw new Error(`Missing studio grade band: ${template.id}`);
      add({ tutor, kind: segment.model.kind, skillId: objective?.skillId ?? null, role: objective?.role ?? "template",
        contentId: template.id, version: template.version, gradeBand: template.gradeBand });
    }
  }
  return sort(pairs.keys()).map((id) => {
    const row = pairs.get(id);
    const sources = offers.get(id);
    if (!sources.length) throw new Error(`No source for studio: ${id}`);
    return {
      id, tutor: row.tutor, kind: row.model_kind,
      rendererDispatch: row.renderer_dispatch, backendEvidence: row.authored_prepare,
      priorJourneyStatus: { web: row.web_journey, native: row.native_journey },
      status: "untested", journeyEvidenceByPlatform: Object.fromEntries(platforms.map((platform) => [platform, null])),
      sources,
    };
  });
}

export function buildLedger({ workOrder, rows, sequence, serving, baseline, checklist, shell }) {
  const subjects = sort(workOrder.shards.map((shard) => shard.subject));
  const sourceCells = keyed(serving.cells, (cell) => cell.cellId);
  const scopeCells = keyed(workOrder.cells, (cell) => `${cell.subject}:${cell.grade}`);
  const objectiveIndex = keyed(rows, (row) => row.id);
  const sequenced = keyed(sequence.entries, (row) => row.id);
  if (rows.length !== workOrder.totals.objectives || subjects.length !== 16 ||
      sourceCells.size !== grades.length * subjects.length || scopeCells.size !== sourceCells.size) {
    throw new Error("Work order or release inventory denominator mismatch");
  }
  for (const entry of sequence.entries) {
    const row = objectiveIndex.get(entry.id);
    if (row?.subject !== entry.subject || row.grade !== entry.anchorGrade) throw new Error(`Unmatched band entry: ${entry.id}`);
  }
  const pools = new Map();
  const objectives = sort(objectiveIndex.keys()).map((id) => {
    const row = objectiveIndex.get(id);
    const entry = sequenced.get(id);
    const relevantGrades = grades.filter((grade) => grade === row.grade || entry?.bandGrades.includes(grade));
    const gradesSequenced = entry ? entry.sequencedGrades.map(displayGrade) : null;
    const cellIds = relevantGrades.map((grade) => `${row.subject}:${grade}`);
    for (const cellId of cellIds) {
      if (!scopeCells.has(cellId)) throw new Error(`Unknown cell ${cellId} for ${id}`);
      const pool = pools.get(cellId) ?? [];
      pool.push(id);
      pools.set(cellId, pool);
    }
    const status = objectiveStatus(row);
    return {
      id, anchorGrade: displayGrade(row.grade), subject: row.subject, tutor: row.tutor, cellIds,
      gradesSequenced, course: row.course?.kind === "grade" ? null : row.course,
      status, sourceDeliveryStatus: row.status, statusReason: row.statusReason, owner: row.owner,
      content: row.serving.packs.map(({ id: contentId, version }) => ({ contentId, version })),
      practiceOrTeachingRoutes: row.delivery.paths.filter((path) => path.eligibleToServe).map((path) => path.route),
      responseMethods: row.loop.responseModes, evidenceKind: row.evidence.kind,
      learnerVisibleState: status === "unavailable" ? "no_objective_content" :
        status === "held" ? "review_or_policy_required" :
          row.status === "unscored_practice" ? "practice_only" : null,
      journeyEvidenceByPlatform: Object.fromEntries(platforms.map((platform) => [platform, null])),
    };
  });
  const objectiveRows = keyed(objectives, (row) => row.id);
  const platformRows = grades.flatMap((grade) => subjects.flatMap((subject) => {
    const cellId = `${subject}:${grade}`;
    const cell = sourceCells.get(cellId);
    const scope = scopeCells.get(cellId);
    if (!cell || !scope) throw new Error(`Unmatched inventory cell: ${cellId}`);
    const objectiveIds = pools.get(cellId) ?? [];
    const pool = objectiveIds.map((id) => objectiveRows.get(id));
    const courses = sort(new Set(pool.flatMap(({ course }) => [course?.traditional, course?.integrated].filter(Boolean))));
    return platforms.map((platform) => {
      const advertised = cell.platforms[platform];
      const status = advertised.onlineServing === "explicit_unavailable" || !pool.length ? "unavailable"
        : pool.every((row) => row.status !== "untested") ? pool.some((row) => row.status === "held") ? "held" : "unavailable"
          : "untested";
      return {
        id: `${cellId}:${platform}`, cellId, grade: displayGrade(grade), subject, tutor: scope.tutor, platform,
        releaseInventoryTutor: cell.tutor,
        ordinaryEntryPoint: platform === "web" ? "/learner" : "LearnerHome",
        objectiveIds, courses, expectedServingBranch: cell.servingBranch,
        servingClassification: advertised.onlineServing, offlineCapability: advertised.offlineCapability,
        supportedInputs: advertised.supportedInputs, status, blockers: cell.unservedCauseCodes,
        learnerVisibleState: status === "unavailable" ? "no_objective_content" : status === "held" ? "review_or_policy_required" : null,
        owner: pool[0]?.owner ?? `curriculum-${subject} (subject specialist) with ${scope.tutor} renderer owner`,
        selectedObjective: null, deliveredObjective: null, enrolledGrade: null, deliveryGrade: null,
        course: null, contentId: null, contentVersion: null, teachingMode: null, practiceMode: null,
        stagesReached: [], outcome: null, commit: null, flags: null, environment: null, evidenceLink: null,
      };
    });
  }));
  const ledger = {
    schema: "aivo.grade-learner-coverage/v1", auditReference, implementationBase,
    evidenceClass: "source/registry", liveServingComparison: "not_run",
    runtimeDefaults: serving.effectiveRuntimeConfiguration,
    backlogReconciliation: { csvSha256: backlogSha256, ...reconcileBacklog(baseline, rows) },
    adultObjectivesCountedSeparately: workOrder.totals.adultCountedSeparately,
    clientCertificationGate: buildClientCertificationGate(platformRows),
    platformRows, objectives, studios: studioLedger(checklist, shell, rows, objectiveRows),
  };
  return ledger;
}

export function buildClientCertificationGate(platformRows) {
  const byClient = {};
  for (const platform of platforms) {
    const clientRows = platformRows.filter((row) => row.platform === platform);
    const passed = clientRows.filter((row) => row.status === "passed").length;
    const failed = clientRows.filter((row) => row.status === "failed").length;
    const unavailable = clientRows.filter((row) => row.status === "unavailable").length;
    const held = clientRows.filter((row) => row.status === "held").length;
    const untested = clientRows.filter((row) => row.status === "untested").length;
    byClient[platform] = {
      passed,
      total: clientRows.length,
      failed,
      unavailable,
      held,
      untested,
      ready: clientRows.length === 224 && passed === 224,
    };
  }
  const totalPassed = platforms.reduce((sum, p) => sum + byClient[p].passed, 0);
  return {
    requiredPassedPerClient: 224,
    requiredTotalPassed: 672,
    totalPassed,
    byClient,
    allClientsCertified: platforms.every((p) => byClient[p].ready),
  };
}

function collectReceiptFiles(dirPath) {
  const out = [];
  for (const entry of sort(readdirSync(dirPath))) {
    const full = join(dirPath, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectReceiptFiles(full));
    else if (entry.endsWith(".json")) out.push(full);
  }
  return out;
}

/**
 * R10 / C11: fail-closed ingestion of candidate-bound web/iOS/Android journey receipts.
 *
 * `context` is `{ candidate, serverEvidence, serverEvidenceKey, now, sources, strict }`
 * (see journey-evidence.mjs). Every receipt is verified against the candidate and the
 * signed server-evidence export before it can change a row. A receipt that does not
 * verify is listed under `journeyEvidence.rejected` with its reasons and changes nothing;
 * `strict: true` throws instead when any receipt was rejected or refused. An
 * `aivo.client-journey-receipt/1` receipt carries no provenance and is always rejected.
 *
 * A row counts once per candidate and platform. Its verified receipts become
 * `row.attempts`, ordered by attempt number: `row.auditStatus` is the first attempt's
 * outcome and `row.status` the latest, so a passing retest keeps the first failure. A
 * blocked attempt has `completionReceiptId: null`. Rows with no verified attempt keep
 * their ledger status. Recomputes clientCertificationGate.
 */
export function ingestJourneyReceipts(ledger, receipts, context = {}) {
  if (!Array.isArray(receipts)) throw new Error("Journey receipts must be an array");
  const cloned = structuredClone(ledger);
  if (context.candidate === undefined) {
    if (receipts.length) throw new Error("Journey receipts cannot be verified without a candidate manifest");
    cloned.clientCertificationGate = buildClientCertificationGate(cloned.platformRows);
    return cloned;
  }

  const report = verifyJourneyEvidence({
    platformRows: cloned.platformRows,
    receipts,
    sources: context.sources,
    candidate: context.candidate,
    serverEvidence: context.serverEvidence,
    serverEvidenceKey: context.serverEvidenceKey,
    now: context.now,
  });
  const refused = [...report.rejected, ...report.refusedNonLive];
  if (context.strict && refused.length) {
    throw new Error(
      `Journey receipts refused (${refused.length}): ${refused.slice(0, 5).map((entry) => `${entry.source}: ${entry.reasons.join(", ")}`).join("; ")}`,
    );
  }

  const rowById = keyed(cloned.platformRows, (row) => row.id);
  const objById = keyed(cloned.objectives, (row) => row.id);
  const studioById = keyed(cloned.studios, (row) => row.id);
  for (const cell of report.cells) {
    if (!cell.attempts.length) continue;
    const row = rowById.get(cell.id);
    const last = cell.attempts.at(-1);
    const { delivered } = last;
    row.selectedObjective = delivered.selectedObjectiveId;
    row.deliveredObjective = delivered.objectiveId;
    row.enrolledGrade = delivered.enrolledGrade ?? row.grade;
    row.deliveryGrade = delivered.deliveryGrade ?? row.grade;
    row.course = delivered.course ?? row.course;
    row.contentId = delivered.contentId;
    row.contentVersion = delivered.contentVersion;
    row.artifactVersion = delivered.artifactVersion;
    row.rubricVersion = delivered.rubricVersion;
    row.teachingMode = delivered.teachingMode ?? row.teachingMode;
    row.practiceMode = delivered.practiceMode ?? row.practiceMode;
    row.stagesReached = last.stagesReached;
    row.outcome = last.outcome;
    row.commit = report.candidate.commit;
    row.flags = last.effectiveFlags;
    row.environment = report.candidate.environment;
    row.evidenceLink = last.evidenceLink;
    row.taskId = last.taskId;
    row.completionReceiptId = last.completionId;
    row.inputMode = last.inputMode;
    row.supportHistory = last.supportHistory;
    row.clientBuild = last.clientBuild;
    row.deviceClass = last.deviceClass;
    row.auditStatus = cell.auditStatus;
    row.status = cell.status;
    row.attempts = cell.attempts;
    row.learnerVisibleState =
      cell.status === "passed"
        ? "verified_journey_completed"
        : cell.status === "unavailable"
          ? "no_objective_content"
          : cell.status === "failed"
            ? "journey_failed"
            : "review_or_policy_required";

    const evidence = {
      cellId: cell.cellId,
      taskId: last.taskId,
      completionReceiptId: last.completionId,
      outcome: last.outcome,
      commit: report.candidate.commit,
      evidenceLink: last.evidenceLink,
    };
    const obj = delivered.objectiveId === null ? undefined : objById.get(delivered.objectiveId);
    if (obj) {
      obj.journeyEvidenceByPlatform[cell.platform] = evidence;
      if (platforms.every((p) => obj.journeyEvidenceByPlatform[p]?.outcome === "passed")) {
        obj.status = "passed";
      }
    }
    const studio = delivered.studioId === null ? undefined : studioById.get(delivered.studioId);
    if (studio) {
      studio.journeyEvidenceByPlatform[cell.platform] = evidence;
      if (platforms.every((p) => studio.journeyEvidenceByPlatform[p]?.outcome === "passed")) {
        studio.status = "passed";
      }
    }
  }

  if (report.receipts.acceptedLive > 0) {
    cloned.evidenceClass = "verified_live_receipts";
    cloned.liveServingComparison = "verified_receipts_ingested";
  }
  cloned.clientCertificationGate = buildClientCertificationGate(cloned.platformRows);
  cloned.journeyEvidence = report;
  return cloned;
}

function group(rows, keys) {
  const groups = new Map();
  for (const row of rows) for (const key of new Set(keys(row))) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function table(title, groups) {
  return [`### ${title}`, "", "| Group | Passed | Total | Failed | Unavailable | Held | Untested |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...[...groups].map(([name, rows]) => {
      const counts = statuses.map((status) => rows.filter((row) => row.status === status).length);
      return `| ${name} | ${counts[0]} | ${rows.length} | ${counts.slice(1).join(" | ")} |`;
    }), ""].join("\n");
}

function summary(ledger) {
  const { platformRows, objectives, studios, backlogReconciliation: backlog, clientCertificationGate: gate } = ledger;
  const ids = (list) => list.length ? list.map((id) => `\`${id}\``).join(", ") : "none";
  const tutorMismatches = [...group(platformRows.filter((row) => row.tutor !== row.releaseInventoryTutor),
    (row) => [`${row.subject}: work order \`${row.tutor}\`, release inventory \`${row.releaseInventoryTutor}\``])]
    .map(([mismatch, rows]) => `- ${mismatch} (${rows.length} platform rows; live resolution unverified).`);
  const evidenceBanner = ledger.liveServingComparison === "verified_receipts_ingested"
    ? `Verified client journey receipts ingested (${gate.totalPassed}/${gate.requiredTotalPassed} passed across web/iOS/Android; allClientsCertified=${gate.allClientsCertified}).`
    : "Static source/registry inventory only; no authenticated live serving comparison, executed journey, or learner evidence recorded.";
  return [
    "# Grade learner experience coverage", "",
    "After building the workspace lesson-shell package, run `node scripts/curriculum/grade-learner-coverage.mjs`; add `--check` to verify drift. To verify candidate-bound web/iOS/Android journey receipts, add `--receipts-dir <dir> --candidate <manifest.json> --evidence-out <dir> [--server-evidence <file>] [--strict] [--require-all-clients-certified]`; the evidence report is written to `--evidence-out` and this source ledger is left unchanged (see `journey-evidence.md`).",
    `Audit reference: \`${ledger.auditReference}\`; implementation base: \`${ledger.implementationBase}\`.`, "",
    evidenceBanner,
    "Expected learner-visible states and advertised inputs are not observations. Practice or observation does not pass scored teaching.",
    "For each grade, the objective pool includes relevant band standards; reviewed skill sequencing is separate from band membership.", "",
    ...tutorMismatches, "",
    "## Audit backlog reconciliation", "",
    `Compared identity (ID, anchor grade, subject) against ${backlog.baselineObjectives} backlog entries. The attachment can be independently checked with ` +
      "`--backlog /path/to/Aivo_4428_Objective_Implementation_Backlog.csv`.", "",
    `- Added IDs: ${ids(backlog.addedIds)}`, `- Missing IDs: ${ids(backlog.missingIds)}`,
    `- Changed identity metadata: ${ids(backlog.changedIds)}`, "",
    "## Platform journey ledger", "",
    table("By client", group(platformRows, (row) => [row.platform])),
    table("By grade", group(platformRows, (row) => [row.grade])),
    table("By subject", group(platformRows, (row) => [row.subject])),
    "## Academic-content completeness (distinct objectives)", "",
    `${objectives.length} Pre-K–12 objectives; ${ledger.adultObjectivesCountedSeparately} adult objectives counted separately.`,
    "Objectives can belong to multiple course pathways; do not sum course counts into the objective denominator.", "",
    table("By anchor grade", group(objectives, (row) => [row.anchorGrade])),
    table("By subject", group(objectives, (row) => [row.subject])),
    table("By course", group(objectives, ({ course }) => course
      ? [course.traditional, course.integrated].filter(Boolean).length
        ? [course.traditional, course.integrated].filter(Boolean) : ["Course assignment unresolved"]
      : ["Not course-specific"])),
    "## Studio registry coverage", "",
    "Each row is a tutor–kind pair. Links use specific template/skill/grade intersections; no subject or platform inherits a pass from a registry, compose or prepare test. Unlinked sources remain unverified against the objective roster.", "",
    table("By tutor", group(studios, (row) => [row.tutor])),
    table("By prior backend evidence", group(studios, (row) => [row.backendEvidence])),
  ].join("\n");
}

const OBJECTIVE_SHARDS_DIR = "grade-learner-coverage-objectives";

function shardObjectives(objectives) {
  const bySubject = new Map();
  for (const row of objectives) {
    const list = bySubject.get(row.subject) ?? [];
    list.push(row);
    bySubject.set(row.subject, list);
  }
  const shardFiles = [];
  const manifest = [];
  for (const subject of sort(bySubject.keys())) {
    const rows = bySubject.get(subject);
    const lines = rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n");
    const content = `{\n  "schema": "aivo.grade-learner-coverage-objectives-shard/v1",\n  "subject": ${JSON.stringify(subject)},\n  "rows": [\n${lines}\n  ]\n}\n`;
    const rel = `${OBJECTIVE_SHARDS_DIR}/${subject}.json`;
    shardFiles.push({ path: `${docs}/${rel}`, content });
    manifest.push({ subject, file: rel, rows: rows.length, sha256: sha256(content) });
  }
  return { shardFiles, manifest };
}

function jsonText({ objectives, platformRows, studios, ...metadata }, objectiveShards) {
  const lines = (rows) => rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n");
  const head = { ...metadata, objectiveCount: objectives.length, objectiveShards };
  return `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "platformRows": [\n${lines(platformRows)}\n  ],\n  "studios": [\n${lines(studios)}\n  ]\n}\n`;
}

/** Every receipt under a directory, in path order. A file holds one receipt or an array of them. */
export function readJourneyReceipts(receiptsDir) {
  const receipts = [];
  const sources = [];
  for (const file of collectReceiptFiles(receiptsDir)) {
    const name = relative(receiptsDir, file).split(sep).join("/");
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // Not JSON: kept as a receipt the verifier rejects, so the file is reported rather than skipped.
      parsed = null;
    }
    const list = Array.isArray(parsed) ? parsed : [parsed];
    list.forEach((receipt, index) => {
      receipts.push(receipt);
      sources.push(list.length > 1 ? `${name}#${index}` : name);
    });
  }
  return { receipts, sources };
}

/**
 * Verify a directory of journey receipts against a ledger and write
 * `journey-evidence.json` and `journey-evidence.md` to `evidenceOut`. The
 * committed source ledger is never written. Returns the report and the exit
 * code the command should end with: 1 when `strict` and any receipt was
 * refused or rejected, or when the certification gate was required and failed.
 */
export function writeJourneyEvidence(ledger, {
  receiptsDir, candidatePath, serverEvidencePath = null, evidenceOut, now = Date.now(), serverEvidenceKey = null,
  strict = false, requireAllClientsCertified = false, log = console,
}) {
  const { receipts, sources } = readJourneyReceipts(receiptsDir);
  const evidence = ingestJourneyReceipts(ledger, receipts, {
    sources,
    candidate: JSON.parse(readFileSync(candidatePath, "utf8")),
    serverEvidence: serverEvidencePath ? JSON.parse(readFileSync(serverEvidencePath, "utf8")) : null,
    serverEvidenceKey,
    now,
  });
  const gate = evidence.clientCertificationGate;
  const report = { ...evidence.journeyEvidence, clientCertificationGate: gate };
  mkdirSync(evidenceOut, { recursive: true });
  writeFileSync(join(evidenceOut, "journey-evidence.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(evidenceOut, "journey-evidence.md"), renderJourneyEvidenceMarkdown(report));
  const counts = report.totals.resolved;
  const refused = report.receipts.refusedNonLive + report.receipts.rejected;
  log.log(
    `Verified ${report.receipts.read} receipts against ${report.denominator.journeys} journeys: ` +
      `${counts.passed} passed, ${counts.failed} failed, ${counts.held} held, ${counts.unavailable} unavailable, ${counts.untested} untested; ` +
      `${report.receipts.refusedNonLive} refused as fixture or synthetic, ${report.receipts.rejected} rejected.`,
  );
  let exitCode = 0;
  if (strict && refused > 0) {
    log.error(`Strict: ${refused} receipts were refused or rejected; see ${join(evidenceOut, "journey-evidence.md")}`);
    exitCode = 1;
  }
  if (requireAllClientsCertified && !gate.allClientsCertified) {
    log.error(`Client certification gate failed: expected 224 verified passes per client (web/ios/android), got ${JSON.stringify(gate.byClient)}`);
    exitCode = 1;
  }
  return { report, exitCode };
}

async function main(args) {
  const read = (path) => readFileSync(resolve(root, path), "utf8");
  const json = (path) => JSON.parse(read(path));
  const workOrderPath = `${docs}/work-order.json`;
  const workOrder = json(workOrderPath);
  const baseline = json(`${docs}/baseline-bd1552a7.json`).entries;
  let check = false;
  let receiptsDir = null;
  let candidatePath = null;
  let serverEvidencePath = null;
  let evidenceOut = null;
  let asOf = null;
  let strict = false;
  let requireAllClientsCertified = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--check") check = true;
    else if (args[i] === "--require-all-clients-certified") requireAllClientsCertified = true;
    else if (args[i] === "--strict") strict = true;
    else if (args[i] === "--receipts-dir" && args[i + 1]) receiptsDir = resolve(args[++i]);
    else if (args[i] === "--candidate" && args[i + 1]) candidatePath = resolve(args[++i]);
    else if (args[i] === "--server-evidence" && args[i + 1]) serverEvidencePath = resolve(args[++i]);
    else if (args[i] === "--evidence-out" && args[i + 1]) evidenceOut = resolve(args[++i]);
    else if (args[i] === "--as-of" && args[i + 1]) asOf = args[++i];
    else if (args[i] === "--backlog" && args[i + 1]) {
      const csv = readFileSync(args[++i], "utf8");
      const { addedIds, missingIds, changedIds } = reconcileBacklog(readBacklog(csv), baseline);
      if (sha256(csv) !== backlogSha256 || addedIds.length || missingIds.length || changedIds.length) {
        throw new Error(`Backlog attachment does not match frozen identity: ${JSON.stringify({ addedIds, missingIds, changedIds })}`);
      }
    } else throw new Error(`Unexpected argument: ${args[i]}`);
  }
  const now = asOf === null ? Date.now() : Date.parse(asOf);
  if (receiptsDir) {
    // Evidence goes to its own directory, never over the committed source ledger.
    if (check) throw new Error("--check verifies the committed source ledger and cannot be combined with --receipts-dir");
    if (!candidatePath || !evidenceOut) throw new Error("--receipts-dir requires --candidate <manifest.json> and --evidence-out <dir>");
    if (!relative(receiptsDir, evidenceOut).startsWith("..")) throw new Error("--evidence-out must be outside --receipts-dir");
    if (!Number.isFinite(now)) throw new Error(`--as-of is not a time: ${asOf}`);
  } else if (candidatePath || serverEvidencePath || evidenceOut || asOf !== null || strict) {
    throw new Error("--candidate, --server-evidence, --evidence-out, --as-of and --strict apply only with --receipts-dir");
  }
  const rows = workOrder.shards.flatMap((entry) => {
    const raw = read(resolve(dirname(workOrderPath), entry.file));
    const shard = JSON.parse(raw);
    if (sha256(raw) !== entry.sha256 || entry.subject !== shard.subject || entry.rows !== shard.rows.length) {
      throw new Error(`Work order shard drift: ${entry.file}`);
    }
    return shard.rows;
  });
  const ledger = buildLedger({
    workOrder, rows, baseline, sequence: json(`${docs}/band-sequence.json`),
    serving: json("docs/release/unserved-coverage-cells.generated.json"),
    checklist: json("docs/teaching-studios/studio-kind-checklist.json"),
    shell: await import("../../packages/lesson-shell/dist/index.js"),
  });
  if (ledger.platformRows.length !== EXPECTED_JOURNEYS) {
    throw new Error(`Journey denominator is ${ledger.platformRows.length}, expected ${EXPECTED_JOURNEYS}`);
  }
  if (receiptsDir) {
    const { exitCode } = writeJourneyEvidence(ledger, {
      receiptsDir, candidatePath, serverEvidencePath, evidenceOut, now, strict, requireAllClientsCertified,
      serverEvidenceKey: process.env[SERVER_EVIDENCE_KEY_ENV] ?? null,
    });
    process.exitCode = exitCode;
    return;
  }
  if (requireAllClientsCertified && !ledger.clientCertificationGate.allClientsCertified) {
    throw new Error(
      `Client certification gate failed: expected 224 verified passes per client (web/ios/android), got ${JSON.stringify(ledger.clientCertificationGate.byClient)}`,
    );
  }
  const { shardFiles, manifest: objectiveShards } = shardObjectives(ledger.objectives);
  const outputs = [
    { path: `${docs}/grade-learner-coverage.generated.json`, content: jsonText(ledger, objectiveShards) },
    { path: `${docs}/grade-learner-coverage.md`, content: summary(ledger) },
    ...shardFiles,
  ];
  if (!check) {
    mkdirSync(resolve(root, `${docs}/${OBJECTIVE_SHARDS_DIR}`), { recursive: true });
  }
  for (const { path: relPath, content } of outputs) {
    if (check) {
      if (read(relPath) !== content) throw new Error(`Coverage ledger drift: ${relPath}`);
    } else {
      writeFileSync(resolve(root, relPath), content);
    }
  }
  console.log(`${check ? "Verified" : "Generated"} ${ledger.platformRows.length} platform rows, ${rows.length} distinct objective rows (${objectiveShards.length} shards) and ${ledger.studios.length} tutor-kind rows.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
