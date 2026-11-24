#!/usr/bin/env node
/**
 * Pilot outcome report (C21): the learning measures of a release candidate,
 * laid out for approved pilot cohorts, beside what authorized observers
 * recorded about learners.
 *
 * It calculates no learning measure of its own. Every numerator, denominator,
 * unassessed count and rate comes from `computeLearningMeasures`
 * (scripts/curriculum/journey-evidence.mjs, C11), called on the observations
 * of receipts the C11 verifier accepted. The whole-ledger figures are the
 * verifier's own `measures`, passed through; the report refuses to be written
 * if recomputing them from the receipts it was given does not reproduce them.
 *
 * Three inputs, all optional:
 *
 *   journey evidence      a candidate manifest, its receipts and the signed
 *                         server export. Verified here with the C11 verifier.
 *                         With none, every journey is untested and every
 *                         measure is unavailable.
 *   aivo.pilot-cohorts/1  which cohorts a pilot may report on. A cohort is a
 *                         scope of the ledger (grades × subjects × platforms)
 *                         with an approval reference. The tool cannot check
 *                         an approval; it reports the reference it was given
 *                         and reports nothing for a cohort without one.
 *   aivo.pilot-observation/1
 *                         what an authorized educator, researcher or
 *                         caregiver saw: where a learner stalled, whether
 *                         they could explain a decision, whether they revised
 *                         after one cue, whether they returned successfully
 *                         with an access aid. Coded values only. A record
 *                         with any other field is refused, so a quote, a
 *                         name or a piece of work cannot enter the report.
 *                         With none, human outcomes are UNMEASURED.
 *
 * Rules the layout follows (docs/curriculum/k12-7/pilot-observation-protocol.md):
 *
 *   - A zero denominator is `unavailable`: never 0% and never 100%.
 *   - Assistive input (AAC, switch, a partner, eye gaze) is not an
 *     instructional hint. It is counted as independent.
 *   - A skipped personal reflection, a slow response and a device failure are
 *     set aside. They are never evidence of low ability and enter no rate.
 *   - Synthetic and fixture input appears only under a heading that says so.
 *   - No learner reference, response, transcript or free text is written.
 *
 *   node scripts/curriculum/pilot-outcome-report.mjs \
 *     [--candidate <candidate.json> --receipts-dir <dir> [--server-evidence <signed export.json>]] \
 *     [--cohorts <cohorts.json>] [--observations-dir <dir>] \
 *     [--as-of <ISO time>] [--out-json <path>] [--out-md <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMMITTED_LEDGER_REL, readCommittedJourneyLedger } from "./committed-journey-ledger.mjs";
import {
  ACCESS_INPUT_MODES,
  DEVICE_CLASSES,
  EVIDENCE_REPORT_SCHEMA,
  GRADE_LABELS,
  INELIGIBLE_REASONS,
  INPUT_MODES,
  JOURNEY_STATUSES,
  MEASURE_DEFINITIONS,
  PLATFORMS,
  SERVER_EVIDENCE_KEY_ENV,
  SUBJECT_IDS,
  UI_STAGES,
  candidateProblems,
  computeLearningMeasures,
  measure,
  verifyJourneyEvidence,
} from "./journey-evidence.mjs";
import { readJourneyReceipts } from "./grade-learner-coverage.mjs";

export const PILOT_REPORT_SCHEMA = "aivo.pilot-outcome-report/1";
export const PILOT_COHORTS_SCHEMA = "aivo.pilot-cohorts/1";
export const PILOT_OBSERVATION_SCHEMA = "aivo.pilot-observation/1";
export const PROTOCOL_REL = "docs/curriculum/k12-7/pilot-observation-protocol.md";
export const SYNTHETIC_REHEARSAL_NOTICE = "SYNTHETIC REHEARSAL. Every value below is invented. Nothing here describes a learner, a device or a release.";
export const COMMITTED_EVIDENCE_SCENARIO = "committed evidence";

export const OBSERVER_ROLES = Object.freeze(["educator", "researcher", "caregiver"]);
export const OBSERVATION_SOURCE_CLASSES = Object.freeze(["authorized_observation", "synthetic"]);
export const STALL_VALUES = Object.freeze([...UI_STAGES, "none", "not_observed"]);
export const EXPLAINED_VALUES = Object.freeze(["yes", "partly", "no", "not_asked", "not_observed"]);
export const REVISED_VALUES = Object.freeze(["yes", "no", "no_cue_given", "not_observed"]);
export const ACCESS_AID_VALUES = Object.freeze([...ACCESS_INPUT_MODES, "none", "not_observed"]);
export const RETURNED_VALUES = Object.freeze(["yes", "no", "not_applicable", "not_observed"]);
/** Things an observer may note that are never evidence about ability. */
export const SET_ASIDE_FLAGS = Object.freeze(["personal_reflection_skipped", "slow_response", "device_failure"]);

/** The three learning measures and the four access and scoring measures, in report order, with the work order's wording. */
export const PILOT_MEASURES = Object.freeze([
  { key: "assessableWorkPerEligibleIndependentCheck", label: "Assessable work per eligible independent check", family: "learning" },
  { key: "correctedRevisionsPerFirstCueOpportunity", label: "Targeted revision per first-cue opportunity", family: "learning" },
  { key: "unaidedSuccessfulTransferPerFreshTransferOpportunity", label: "Unassisted success per unseen transfer opportunity", family: "learning" },
  { key: "unresolvedSubmissions", label: "Unresolved submissions", family: "scoring" },
  { key: "falseNegativeScoring", label: "False-negative scoring", family: "scoring" },
  { key: "deniedInputRecovery", label: "Access recovery after a denied input", family: "access" },
  { key: "completionAfterModeRecovery", label: "Completion after access recovery", family: "access" },
]);

export const INTERPRETATION_RULES = Object.freeze([
  "A zero denominator is reported as unavailable. It is never 0% and never 100%.",
  "Assistive input (AAC, switch, a partner, eye gaze) is not an instructional hint. Work done with it counts as independent.",
  "A skipped personal reflection, a slow response and a device failure are set aside. They are never evidence of low ability and enter no rate.",
  "Deferred means not assessed: an ineligible or undetermined check, a first-cue opportunity with no scored revision, a transfer with no scored result. A deferred item is not a failed one.",
  "Nothing here is derived from session duration or tap counts.",
  "Seeded, fixture and synthetic journeys say nothing about real learners. They appear only under a heading that says so.",
]);

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/;
const LABEL = /^[\x20-\x7E]{1,200}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NON_LIVE_MARKER = /^(synthetic|fixture)[-_:.]/i;
/** A field name that would carry learner work, identity or free text. */
const PRIVATE_FIELD = /note|comment|text|quote|response|answer|transcript|work|audio|image|video|recording|screenshot|name|email|learner|student|birth|address/i;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const subset = (allowed) => (value) => Array.isArray(value) && value.length > 0 && new Set(value).size === value.length && value.every((item) => allowed.includes(item));
const oneOf = (allowed) => (value) => allowed.includes(value);
const matches = (re) => (value) => typeof value === "string" && re.test(value);

/** Allow-list check of one flat object. Returns problem codes. */
function shapeProblems(value, spec, where) {
  if (!isObject(value)) return [`malformed:${where}`];
  const problems = [];
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(spec, key)) problems.push(`${PRIVATE_FIELD.test(key) ? "private_field" : "unexpected_field"}:${where}.${key}`);
  }
  for (const [key, rule] of Object.entries(spec)) {
    if (value[key] === undefined) {
      if (!rule.optional) problems.push(`malformed:${where}.${key}:missing`);
    } else if (!rule.test(value[key])) problems.push(`malformed:${where}.${key}`);
  }
  return problems;
}

const COHORT_SPEC = {
  cohortId: { test: matches(TOKEN) },
  label: { test: matches(LABEL) },
  approval: { test: (value) => shapeProblems(value, { status: { test: oneOf(["approved", "not_approved"]) }, reference: { test: (v) => v === null || matches(TOKEN)(v) } }, "approval").length === 0 },
  grades: { test: subset(GRADE_LABELS) },
  subjects: { test: subset(SUBJECT_IDS) },
  platforms: { test: subset(PLATFORMS) },
};

const OBSERVATION_SPEC = {
  schema: { test: (value) => value === PILOT_OBSERVATION_SCHEMA },
  observationId: { test: matches(TOKEN) },
  sourceClass: { test: oneOf(OBSERVATION_SOURCE_CLASSES) },
  notice: { test: matches(LABEL), optional: true },
  candidateId: { test: matches(TOKEN) },
  cohortId: { test: matches(TOKEN) },
  cellId: { test: matches(TOKEN) },
  platform: { test: oneOf(PLATFORMS) },
  observerRole: { test: oneOf(OBSERVER_ROLES) },
  authorizationRef: { test: matches(TOKEN) },
  consentRef: { test: matches(TOKEN) },
  observedOn: { test: (value) => matches(DAY)(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) },
  stalledAt: { test: oneOf(STALL_VALUES) },
  explainedDecision: { test: oneOf(EXPLAINED_VALUES) },
  revisedAfterOneCue: { test: oneOf(REVISED_VALUES) },
  accessAid: { test: oneOf(ACCESS_AID_VALUES) },
  returnedWithAccessAid: { test: oneOf(RETURNED_VALUES) },
  setAside: { test: (value) => Array.isArray(value) && new Set(value).size === value.length && value.every((flag) => SET_ASIDE_FLAGS.includes(flag)) },
};

/** Problems of a cohort manifest. A manifest with problems reports no cohort. */
export function cohortManifestProblems(manifest) {
  const problems = shapeProblems(
    manifest,
    {
      schema: { test: (value) => value === PILOT_COHORTS_SCHEMA },
      synthetic: { test: (value) => typeof value === "boolean", optional: true },
      notice: { test: matches(LABEL), optional: true },
      candidateId: { test: matches(TOKEN) },
      cohorts: { test: (value) => Array.isArray(value) && value.length <= 200 },
    },
    "manifest",
  );
  if (problems.length) return problems;
  manifest.cohorts.forEach((cohort, index) => problems.push(...shapeProblems(cohort, COHORT_SPEC, `cohorts[${index}]`)));
  if (problems.length) return problems;
  if (new Set(manifest.cohorts.map((cohort) => cohort.cohortId)).size !== manifest.cohorts.length) problems.push("malformed:cohorts:duplicate_cohort_id");
  for (const cohort of manifest.cohorts) {
    if (cohort.approval.status === "approved" && cohort.approval.reference === null) problems.push(`malformed:${cohort.cohortId}:approved_without_reference`);
  }
  return problems;
}

/** Structural problems of one observation record. An empty list means well formed, not authorized. */
export function observationProblems(record) {
  const problems = shapeProblems(record, OBSERVATION_SPEC, "observation");
  if (problems.length) return problems;
  if (record.accessAid === "none" && !["not_applicable", "not_observed"].includes(record.returnedWithAccessAid)) problems.push("malformed:observation.returnedWithAccessAid:without_access_aid");
  if (record.accessAid !== "none" && record.accessAid !== "not_observed" && record.returnedWithAccessAid === "not_applicable") problems.push("malformed:observation.returnedWithAccessAid:not_applicable_with_access_aid");
  return problems;
}

const zeroStatus = () => Object.fromEntries([...JOURNEY_STATUSES.map((status) => [status, 0]), ["total", 0]]);
const count = (items, keyOf, keys) => {
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const item of items) counts[keyOf(item)] = (counts[keyOf(item)] ?? 0) + 1;
  return counts;
};

/** What observers recorded, by code. Rates use the C11 `measure` rule: no denominator, no rate. */
function tallyHumanObservation(records) {
  const by = (field, values) => count(records, (record) => record[field], values);
  const explained = by("explainedDecision", EXPLAINED_VALUES);
  const revised = by("revisedAfterOneCue", REVISED_VALUES);
  const returned = by("returnedWithAccessAid", RETURNED_VALUES);
  return {
    records: records.length,
    byObserverRole: by("observerRole", OBSERVER_ROLES),
    stalledAt: by("stalledAt", STALL_VALUES),
    explainedDecision: { ...measure(explained.yes, explained.yes + explained.partly + explained.no, explained.not_asked + explained.not_observed), partly: explained.partly },
    revisedAfterOneCue: measure(revised.yes, revised.yes + revised.no, revised.no_cue_given + revised.not_observed),
    returnedWithAccessAid: measure(returned.yes, returned.yes + returned.no, returned.not_applicable + returned.not_observed),
    accessAid: by("accessAid", ACCESS_AID_VALUES),
    // Context only. None of these is a result about the learner.
    setAside: Object.fromEntries(SET_ASIDE_FLAGS.map((flag) => [flag, records.filter((record) => record.setAside.includes(flag)).length])),
  };
}

export const HUMAN_OUTCOME_DEFINITIONS = Object.freeze({
  stalledAt: "The stage at which the observer saw the learner stop making progress, or `none`. A stall is where the design lost the learner; it is not a score.",
  explainedDecision: {
    numerator: "Observed sessions in which the learner, asked in their own response mode, explained a decision they made.",
    denominator: "Observed sessions in which the learner was asked (yes, partly or no).",
    unassessed: "Sessions in which the learner was not asked, or the observer could not tell.",
  },
  revisedAfterOneCue: {
    numerator: "Observed sessions in which the learner changed their work after exactly one cue.",
    denominator: "Observed sessions in which exactly one cue was given and the observer saw what followed.",
    unassessed: "Sessions with no cue, or not observed.",
  },
  returnedWithAccessAid: {
    numerator: "Observed sessions in which the learner came back to the task with an access aid and carried on successfully.",
    denominator: "Observed sessions in which an access aid was used and the observer saw the outcome.",
    unassessed: "Sessions with no access aid, or not observed.",
  },
  setAside: "A skipped personal reflection, a slow response or a device failure the observer noted. Context only: never counted against the learner.",
});

function latestNonLive(report, receiptById, rowFilter) {
  const byRow = new Map();
  for (const refused of report?.refusedNonLive ?? []) {
    if (!rowFilter(refused.rowId)) continue;
    const receipt = receiptById.get(refused.receiptId);
    if (!receipt) throw new Error(`pilot report: receipt ${refused.receiptId} is in the evidence report but not in the receipts given`);
    const current = byRow.get(refused.rowId);
    if (!current || receipt.attempt.ordinal > current.attempt.ordinal) byRow.set(refused.rowId, receipt);
  }
  return byRow;
}

/**
 * Build the pilot report. Pure.
 *
 * @param {object}   input
 * @param {object[]} input.platformRows     the ledger's platform rows
 * @param {object|null} input.evidence      the C11 evidence report for the candidate, or null when no candidate exists
 * @param {unknown[]} [input.receipts]      the parsed receipts that report was verified from
 * @param {object|null} [input.cohortManifest] aivo.pilot-cohorts/1
 * @param {unknown[]} [input.observations]  parsed aivo.pilot-observation/1 records
 * @param {string[]} [input.observationSources] a label per record, for the refusal list
 * @param {number}   input.now              report time, epoch ms
 * @param {string}   input.scenario         what the report was built from
 */
export function buildPilotReport({ platformRows, evidence = null, receipts = [], cohortManifest = null, observations = [], observationSources = [], now, scenario }) {
  if (!Array.isArray(platformRows) || platformRows.length === 0) throw new Error("pilot report: the ledger's platform rows are required");
  if (!Number.isFinite(now)) throw new Error("pilot report: report time is not a valid time");
  if (typeof scenario !== "string" || scenario === "") throw new Error("pilot report: state what the report was built from (scenario)");
  if (evidence !== null && evidence.schema !== EVIDENCE_REPORT_SCHEMA) throw new Error(`pilot report: evidence is not an ${EVIDENCE_REPORT_SCHEMA}`);

  const receiptById = new Map();
  for (const receipt of receipts) {
    if (isObject(receipt) && typeof receipt.receiptId === "string" && !receiptById.has(receipt.receiptId)) receiptById.set(receipt.receiptId, receipt);
  }
  const rowById = new Map(platformRows.map((row) => [row.id, row]));
  const cells = evidence
    ? evidence.cells
    : platformRows.map((row) => ({ id: row.id, cellId: row.cellId, grade: row.grade, subject: row.subject, platform: row.platform, status: row.status, auditStatus: row.status, attempts: [] }));
  if (cells.length !== platformRows.length || cells.some((cell) => !rowById.has(cell.id))) throw new Error("pilot report: the evidence report does not cover the ledger it was given");

  /** Observation rows of the receipts the verifier accepted, one entry per journey. */
  const entries = (scopeCells, pick) =>
    scopeCells.flatMap((cell) => {
      if (!cell.attempts.length) return [];
      const attempt = pick(cell.attempts);
      const receipt = receiptById.get(attempt.receiptId);
      if (!receipt || !Array.isArray(receipt.observations) || receipt.observations.length !== attempt.observationCount) {
        throw new Error(`pilot report: receipt ${attempt.receiptId} is not the receipt the evidence report was verified from`);
      }
      return [{ grade: cell.grade, subject: cell.subject, platform: cell.platform, observations: receipt.observations }];
    });
  const latest = (attempts) => attempts.at(-1);
  const first = (attempts) => attempts[0];

  // The verifier's own figures are the whole-ledger figures. Recomputing them from the receipts must reproduce them.
  const ledgerMeasures = evidence
    ? evidence.measures
    : { definitions: MEASURE_DEFINITIONS, resolved: computeLearningMeasures([]), firstAttempt: computeLearningMeasures([]) };
  if (evidence) {
    for (const [name, pick] of [["resolved", latest], ["firstAttempt", first]]) {
      if (JSON.stringify(computeLearningMeasures(entries(cells, pick))) !== JSON.stringify(evidence.measures[name])) {
        throw new Error(`pilot report: the receipts given do not reproduce the evidence report's ${name} measures`);
      }
    }
  }

  const synthetic = evidence?.candidate?.synthetic === true || cohortManifest?.synthetic === true;

  /** Everything the report says about one scope of the ledger. */
  function scopeView(inScope, dimensions) {
    const scopeCells = cells.filter((cell) => inScope(cell));
    const resolvedEntries = entries(scopeCells, latest);
    const lastAttempts = scopeCells.flatMap((cell) => (cell.attempts.length ? [{ platform: cell.platform, ...latest(cell.attempts) }] : []));
    const checks = resolvedEntries.flatMap((entry) => entry.observations.filter((observation) => observation.kind === "independent_check"));
    const nonLive = latestNonLive(evidence, receiptById, (rowId) => rowId !== null && rowById.has(rowId) && inScope(rowById.get(rowId)));
    const retested = scopeCells.filter((cell) => cell.attempts.length > 1);
    const status = (statusOf) => {
      const counts = zeroStatus();
      for (const cell of scopeCells) {
        counts[statusOf(cell)] += 1;
        counts.total += 1;
      }
      return counts;
    };
    return {
      journeys: { resolved: status((cell) => cell.status), firstAttempt: status((cell) => cell.auditStatus) },
      attempts: {
        journeysWithAVerifiedAttempt: lastAttempts.length,
        attemptsRecorded: scopeCells.reduce((sum, cell) => sum + cell.attempts.length, 0),
        journeysRetested: retested.length,
        firstFailureRetained: retested.filter((cell) => cell.auditStatus !== "passed").length,
        note: "A retried journey counts once: by its latest verified attempt (resolved) or by its first (first attempt).",
      },
      measures: {
        resolved: computeLearningMeasures(resolvedEntries, dimensions),
        firstAttempt: computeLearningMeasures(entries(scopeCells, first), dimensions),
      },
      // Why independent checks were set aside (the `unassessed` count of the first measure, by reason).
      setAsideIndependentChecks: {
        ...count(checks.filter((check) => !check.eligible), (check) => check.ineligibleReason, INELIGIBLE_REASONS),
        assessability_undetermined: checks.filter((check) => check.eligible && check.assessable === null).length,
        note: "Set aside, not failed. A skipped personal reflection, a device failure and access-limited work are never evidence of low ability.",
      },
      devices: {
        byDeviceClass: count(lastAttempts, (attempt) => attempt.deviceClass, DEVICE_CLASSES),
        deviceNotRecorded: lastAttempts.filter((attempt) => attempt.deviceClass !== "browser" && attempt.device === null).length,
        platformsWithNoVerifiedAttempt: (dimensions?.platforms ?? PLATFORMS).filter((platform) => !lastAttempts.some((attempt) => attempt.platform === platform)),
        note: "A journey with no recorded device, and a platform with no verified attempt, are missing data. Their measures are unavailable; they are not zero.",
      },
      rehearsal: nonLive.size
        ? {
            notice: "Computed from fixture or synthetic receipts. Not learner, device or release evidence; shown only to exercise the layout.",
            journeys: nonLive.size,
            measures: computeLearningMeasures(
              [...nonLive].map(([rowId, receipt]) => ({ grade: rowById.get(rowId).grade, subject: rowById.get(rowId).subject, platform: rowById.get(rowId).platform, observations: receipt.observations })),
              dimensions,
            ),
          }
        : null,
    };
  }

  // Cohorts.
  const manifestProblems = cohortManifest === null ? [] : cohortManifestProblems(cohortManifest);
  const candidateId = evidence?.candidate?.candidateId ?? null;
  if (cohortManifest !== null && manifestProblems.length === 0 && cohortManifest.candidateId !== candidateId) manifestProblems.push("cohort_manifest_candidate_mismatch");
  const usableManifest = cohortManifest !== null && manifestProblems.length === 0;
  const cohortState = (cohort) =>
    cohort.approval.status !== "approved" ? "not_reported" : cohortManifest.synthetic === true || NON_LIVE_MARKER.test(cohort.cohortId) ? "rehearsal_only" : "approved";
  const inCohort = (cohort) => (row) => cohort.grades.includes(row.grade) && cohort.subjects.includes(row.subject) && cohort.platforms.includes(row.platform);
  const cohortById = new Map((usableManifest ? cohortManifest.cohorts : []).map((cohort) => [cohort.cohortId, cohort]));

  // Human observation records.
  const accepted = [];
  const rehearsalRecords = [];
  const refusedObservations = [];
  const seen = new Set();
  observations.forEach((record, index) => {
    const refuse = (reasons) => refusedObservations.push({ source: observationSources[index] ?? `observation[${index}]`, observationId: isObject(record) && matches(TOKEN)(record.observationId) ? record.observationId : null, reasons });
    const problems = observationProblems(record);
    if (problems.length) return refuse(problems);
    if (seen.has(record.observationId)) return refuse(["duplicate_observation"]);
    seen.add(record.observationId);
    const cohort = cohortById.get(record.cohortId);
    if (!cohort) return refuse(["unknown_cohort"]);
    const row = rowById.get(`${record.cellId}:${record.platform}`);
    if (!row || !inCohort(cohort)(row)) return refuse(["outside_cohort_scope"]);
    if (record.candidateId !== candidateId) return refuse(["candidate_mismatch"]);
    const state = cohortState(cohort);
    if (state === "not_reported") return refuse(["cohort_not_approved"]);
    const markers = [record.observationId, record.authorizationRef, record.consentRef];
    if (record.sourceClass === "synthetic" || state === "rehearsal_only" || synthetic) {
      rehearsalRecords.push(record);
      return undefined;
    }
    if (markers.some((value) => NON_LIVE_MARKER.test(value))) return refuse(["synthetic_marker_in_authorized_observation"]);
    accepted.push(record);
    return undefined;
  });

  const humanOutcomes = (records, rehearsal) =>
    records.length === 0
      ? { status: "unmeasured", reason: "No authorized observation record was supplied for this scope.", records: 0 }
      : { status: rehearsal ? "rehearsal_only" : "observed", ...tallyHumanObservation(records) };

  const cohorts = (usableManifest ? cohortManifest.cohorts : []).map((cohort) => {
    const state = cohortState(cohort);
    const head = { cohortId: cohort.cohortId, label: cohort.label, approval: cohort.approval, reported: state };
    if (state === "not_reported") return { ...head, reason: "The cohort manifest does not mark this cohort approved. Nothing is reported for it." };
    // Listed in the ledger's order, whatever order the manifest used.
    const dimensions = {
      grades: GRADE_LABELS.filter((grade) => cohort.grades.includes(grade)),
      subjects: SUBJECT_IDS.filter((subject) => cohort.subjects.includes(subject)),
      platforms: PLATFORMS.filter((platform) => cohort.platforms.includes(platform)),
    };
    const mine = (records) => records.filter((record) => record.cohortId === cohort.cohortId);
    return {
      ...head,
      scope: dimensions,
      ...scopeView(inCohort(cohort), dimensions),
      humanOutcomes: humanOutcomes(mine(accepted), false),
      humanOutcomesRehearsal: mine(rehearsalRecords).length ? humanOutcomes(mine(rehearsalRecords), true) : null,
    };
  });

  const ledgerView = scopeView(() => true, undefined);
  return {
    schema: PILOT_REPORT_SCHEMA,
    scenario,
    generatedAt: new Date(now).toISOString(),
    notice: synthetic ? SYNTHETIC_REHEARSAL_NOTICE : null,
    protocol: PROTOCOL_REL,
    rules: INTERPRETATION_RULES,
    candidate: evidence
      ? {
          candidateId: evidence.candidate.candidateId,
          commit: evidence.candidate.commit,
          environment: evidence.candidate.environment,
          synthetic: evidence.candidate.synthetic === true,
          verifiedAt: evidence.verifiedAt,
          serverEvidence: evidence.provenance.serverEvidence,
          serverEvidenceReason: evidence.provenance.reason,
          receipts: evidence.receipts,
        }
      : null,
    ledger: { rows: platformRows.length, source: COMMITTED_LEDGER_REL },
    definitions: { measures: MEASURE_DEFINITIONS, humanOutcomes: HUMAN_OUTCOME_DEFINITIONS, pilotMeasures: PILOT_MEASURES },
    wholeLedger: {
      note: "Every journey of the ledger. This is not a cohort; it is the verifier's own figure, passed through.",
      ...ledgerView,
      measures: { resolved: ledgerMeasures.resolved, firstAttempt: ledgerMeasures.firstAttempt },
      rehearsal: evidence?.rehearsal ? { notice: evidence.rehearsal.notice, journeys: evidence.rehearsal.measures.journeys, measures: evidence.rehearsal.measures } : null,
    },
    cohortManifest: {
      supplied: cohortManifest !== null,
      synthetic: cohortManifest?.synthetic === true,
      problems: manifestProblems,
      approvedCohorts: cohorts.filter((cohort) => cohort.reported === "approved").length,
      note: "An approval reference is reported as given. This tool cannot check that an approval exists or what it covers.",
    },
    cohorts,
    humanOutcomes: {
      status: accepted.length ? "observed" : "unmeasured",
      statement: accepted.length
        ? `${accepted.length} authorized observation records were supplied. They are what the observers recorded; the tool cannot check the authorization or consent they cite.`
        : "Human outcomes are UNMEASURED. No authorized educator or learner observation was supplied, so nothing is known here about where a learner stalls, whether they can explain a decision, whether they revise after one cue or whether they return successfully with an access aid.",
      authorizedRecords: accepted.length,
      rehearsalRecords: rehearsalRecords.length,
      refused: refusedObservations,
    },
  };
}

/* ------------------------------ rendering ------------------------------ */

const rate = (m) => (m.status === "unavailable" ? "unavailable" : `${(m.rate * 100).toFixed(1)}%`);
const cell = (m) => `${m.numerator} / ${m.denominator} (${rate(m)})`;
const ordered = (groups, order) => [...order.filter((key) => Object.hasOwn(groups, key)), ...Object.keys(groups).filter((key) => !order.includes(key))];
const LEARNING = PILOT_MEASURES.filter((entry) => entry.family === "learning");
const OTHER = PILOT_MEASURES.filter((entry) => entry.family !== "learning");

function measureTables(measures) {
  const groups = [
    ["All", { all: measures.overall }, ["all"]],
    ["Grade", measures.byGrade, GRADE_LABELS],
    ["Subject", measures.bySubject, SUBJECT_IDS],
    ["Platform", measures.byPlatform, PLATFORMS],
    ["Response mode", measures.byMode, INPUT_MODES],
  ];
  const rows = (render) => groups.flatMap(([dimension, group, order]) => ordered(group, order).map((key) => `| ${dimension} | ${key} | ${render(group[key])} |`));
  return [
    "Each measure is numerator / denominator (rate). Deferred is the count not assessed for that measure.",
    "",
    `| Breakdown | Group | ${LEARNING.map((entry) => entry.label).join(" | ")} | Deferred: check | Deferred: revision | Deferred: transfer |`,
    `| --- | --- | ${LEARNING.map(() => "---").join(" | ")} | ---: | ---: | ---: |`,
    ...rows((metrics) => [...LEARNING.map((entry) => cell(metrics[entry.key])), ...LEARNING.map((entry) => metrics[entry.key].unassessed)].join(" | ")),
    "",
    `| Breakdown | Group | ${OTHER.map((entry) => entry.label).join(" | ")} |`,
    `| --- | --- | ${OTHER.map(() => "---").join(" | ")} |`,
    ...rows((metrics) => OTHER.map((entry) => cell(metrics[entry.key])).join(" | ")),
    "",
  ];
}

function humanLines(outcomes) {
  if (outcomes.status === "unmeasured") return [`**Unmeasured.** ${outcomes.reason}`, ""];
  const stalled = Object.entries(outcomes.stalledAt).filter(([, n]) => n > 0).map(([stage, n]) => `${stage} ${n}`).join(", ");
  const aids = Object.entries(outcomes.accessAid).filter(([, n]) => n > 0).map(([aid, n]) => `${aid} ${n}`).join(", ");
  return [
    `${outcomes.records} observation records.`,
    "",
    "| Observed | Numerator | Denominator | Not asked or not observed | Rate |",
    "| --- | ---: | ---: | ---: | --- |",
    `| Explained a decision | ${outcomes.explainedDecision.numerator} | ${outcomes.explainedDecision.denominator} | ${outcomes.explainedDecision.unassessed} | ${rate(outcomes.explainedDecision)} |`,
    `| Revised after one cue | ${outcomes.revisedAfterOneCue.numerator} | ${outcomes.revisedAfterOneCue.denominator} | ${outcomes.revisedAfterOneCue.unassessed} | ${rate(outcomes.revisedAfterOneCue)} |`,
    `| Returned successfully with an access aid | ${outcomes.returnedWithAccessAid.numerator} | ${outcomes.returnedWithAccessAid.denominator} | ${outcomes.returnedWithAccessAid.unassessed} | ${rate(outcomes.returnedWithAccessAid)} |`,
    "",
    `Where learners stalled: ${stalled || "nothing recorded"}. Partly explained: ${outcomes.explainedDecision.partly}. Access aid in use: ${aids || "nothing recorded"}.`,
    `Set aside, never counted against a learner: ${SET_ASIDE_FLAGS.map((flag) => `${flag} ${outcomes.setAside[flag]}`).join(", ")}.`,
    "",
  ];
}

const helpLine = (help) =>
  `Help on independent checks and transfer: ${help.unaided} unaided, ${help.assistiveInputOnly} assistive input only, ${help.instructionalHelp} instructional help (${help.independent} of ${help.total} independent). Assistive input is not an instructional hint.`;

function scopeLines(view) {
  const j = view.journeys.resolved;
  const o = view.measures.resolved.overall;
  const aside = view.setAsideIndependentChecks;
  return [
    `Journeys: ${j.total}. Passed ${j.passed}, failed ${j.failed}, held ${j.held}, unavailable ${j.unavailable}, untested ${j.untested}.`,
    `Verified attempts: ${view.attempts.journeysWithAVerifiedAttempt} journeys, ${view.attempts.attemptsRecorded} attempts recorded, ${view.attempts.journeysRetested} retried (${view.attempts.firstFailureRetained} first failures kept). ${view.attempts.note}`,
    `Devices: ${DEVICE_CLASSES.map((name) => `${name} ${view.devices.byDeviceClass[name]}`).join(", ")}; device not recorded ${view.devices.deviceNotRecorded}; platforms with no verified attempt: ${view.devices.platformsWithNoVerifiedAttempt.join(", ") || "none"}. ${view.devices.note}`,
    "",
    `Unresolved submissions: ${o.unresolvedSubmissions.numerator} of ${o.unresolvedSubmissions.denominator}. Deferred: ${o.assessableWorkPerEligibleIndependentCheck.unassessed} independent checks, ${o.correctedRevisionsPerFirstCueOpportunity.unassessed} first-cue opportunities, ${o.unaidedSuccessfulTransferPerFreshTransferOpportunity.unassessed} transfer opportunities.`,
    `Independent checks set aside, by reason: ${[...INELIGIBLE_REASONS, "assessability_undetermined"].map((reason) => `${reason} ${aside[reason]}`).join(", ")}. ${aside.note}`,
    helpLine(o.help),
    "",
    ...measureTables(view.measures.resolved),
    `First attempts (each journey by its first verified attempt): ${LEARNING.map((entry) => `${entry.label.toLowerCase()} ${cell(view.measures.firstAttempt.overall[entry.key])}`).join("; ")}.`,
    "",
    ...(view.rehearsal
      ? [
          "### Rehearsal only: not evidence",
          "",
          `**${view.rehearsal.notice}**`,
          "",
          `${view.rehearsal.journeys} journeys from fixture or synthetic receipts. ${helpLine(view.rehearsal.measures.overall.help)}`,
          "",
          ...measureTables(view.rehearsal.measures),
        ]
      : []),
  ];
}

/** A people-readable rendering of the pilot report. It adds no number the report does not hold. */
export function renderPilotReportMarkdown(report) {
  const d = report.definitions;
  return [
    "# Pilot outcome report",
    "",
    `Generated by \`scripts/curriculum/pilot-outcome-report.mjs\` from: ${report.scenario}. Do not edit by hand.`,
    "",
    ...(report.notice ? [`**${report.notice}**`, ""] : []),
    `Generated at ${report.generatedAt}. Observation protocol: \`${report.protocol}\`.`,
    "",
    "## What this report can and cannot say",
    "",
    report.candidate
      ? `Candidate \`${report.candidate.candidateId}\` at commit \`${report.candidate.commit}\` in \`${report.candidate.environment}\`${report.candidate.synthetic ? " (SYNTHETIC)" : ""}. Verified at ${report.candidate.verifiedAt}; server evidence ${report.candidate.serverEvidence}${report.candidate.serverEvidenceReason ? ` (${report.candidate.serverEvidenceReason})` : ""}. Receipts read ${report.candidate.receipts.read}, accepted as live ${report.candidate.receipts.acceptedLive}, refused as fixture or synthetic ${report.candidate.receipts.refusedNonLive}, rejected ${report.candidate.receipts.rejected}.`
      : "No release candidate exists and no journey has been run. Every journey is untested and every measure below is unavailable.",
    `Cohort manifest: ${report.cohortManifest.supplied ? `supplied${report.cohortManifest.synthetic ? " (SYNTHETIC)" : ""}, ${report.cohortManifest.approvedCohorts} approved cohorts` : "none supplied; no approved cohort exists"}.${report.cohortManifest.problems.length ? ` Problems: ${report.cohortManifest.problems.map((problem) => `\`${problem}\``).join(", ")}.` : ""} ${report.cohortManifest.note}`,
    "",
    report.humanOutcomes.statement,
    "",
    ...report.rules.map((rule) => `- ${rule}`),
    "",
    "## Definitions",
    "",
    "| Measure | Numerator | Denominator | Deferred (not assessed) |",
    "| --- | --- | --- | --- |",
    ...d.pilotMeasures.map((entry) => `| ${entry.label} | ${d.measures[entry.key].numerator} | ${d.measures[entry.key].denominator} | ${d.measures[entry.key].unassessed} |`),
    ...[["explainedDecision", "explained a decision"], ["revisedAfterOneCue", "revised after one cue"], ["returnedWithAccessAid", "returned successfully with an access aid"]].map(
      ([key, label]) => `| Observed: ${label} | ${d.humanOutcomes[key].numerator} | ${d.humanOutcomes[key].denominator} | ${d.humanOutcomes[key].unassessed} |`,
    ),
    "",
    `Observed: where a learner stalled. ${d.humanOutcomes.stalledAt}`,
    `Observed: set aside. ${d.humanOutcomes.setAside}`,
    "",
    ...report.cohorts.flatMap((cohort) =>
      cohort.reported === "not_reported"
        ? [`## Cohort ${cohort.cohortId}: not reported`, "", `${cohort.label}. ${cohort.reason}`, ""]
        : [
            `## Cohort ${cohort.cohortId}${cohort.reported === "rehearsal_only" ? " (rehearsal only)" : ""}`,
            "",
            `${cohort.label}. Approval reference: \`${cohort.approval.reference}\`${cohort.reported === "rehearsal_only" ? " (synthetic; no approval exists)" : " (as given; not checked by this tool)"}.`,
            `Scope: grades ${cohort.scope.grades.join(", ")}; subjects ${cohort.scope.subjects.join(", ")}; platforms ${cohort.scope.platforms.join(", ")}.`,
            "",
            ...scopeLines(cohort),
            "### Learner observations",
            "",
            ...humanLines(cohort.humanOutcomes),
            ...(cohort.humanOutcomesRehearsal ? ["### Learner observations, rehearsal only: not evidence", "", "**Synthetic observation records. No learner was observed.**", "", ...humanLines(cohort.humanOutcomesRehearsal)] : []),
          ],
    ),
    "## Whole ledger (not a cohort)",
    "",
    report.wholeLedger.note,
    "",
    ...scopeLines(report.wholeLedger),
    "## Observation records",
    "",
    `Authorized records counted: ${report.humanOutcomes.authorizedRecords}. Rehearsal records: ${report.humanOutcomes.rehearsalRecords}. Refused: ${report.humanOutcomes.refused.length}.`,
    ...(report.humanOutcomes.refused.length
      ? ["", "| Source | Observation | Reasons |", "| --- | --- | --- |", ...report.humanOutcomes.refused.map((entry) => `| ${entry.source} | ${entry.observationId ?? "unknown"} | ${entry.reasons.map((reason) => `\`${reason}\``).join(", ")} |`)]
      : []),
    "",
  ].join("\n");
}

/* --------------------------------- CLI --------------------------------- */

/** Every JSON file under a directory, in path order. A file holds one record or an array of them. */
export function readObservationRecords(dir) {
  const records = [];
  const sources = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith(".json")) {
        let parsed;
        try {
          parsed = JSON.parse(fs.readFileSync(file, "utf8"));
        } catch {
          parsed = null; // reported as a refused record, not skipped
        }
        const list = Array.isArray(parsed) ? parsed : [parsed];
        list.forEach((record, index) => {
          records.push(record);
          sources.push(`${path.relative(dir, file).split(path.sep).join("/")}${list.length > 1 ? `#${index}` : ""}`);
        });
      }
    }
  };
  walk(dir);
  return { records, sources };
}

/** Gather the inputs from the working tree, verify the receipts with the C11 verifier, and build the report. Writes nothing. */
export function buildPilotReportFromTree({ root, candidatePath, receiptsDir, serverEvidencePath, cohortsPath, observationsDir, now = Date.now(), serverEvidenceKey = null, scenario } = {}) {
  if (Boolean(candidatePath) !== Boolean(receiptsDir)) throw new Error("journey evidence needs both --candidate and --receipts-dir");
  if (serverEvidencePath && !candidatePath) throw new Error("--server-evidence applies only with --candidate and --receipts-dir");
  const ledger = readCommittedJourneyLedger(root);
  let evidence = null;
  let receipts = [];
  if (candidatePath) {
    const candidate = JSON.parse(fs.readFileSync(path.resolve(candidatePath), "utf8"));
    const problems = candidateProblems(candidate);
    if (problems.length) throw new Error(`candidate manifest is invalid: ${problems.join(", ")}`);
    const read = readJourneyReceipts(path.resolve(receiptsDir));
    receipts = read.receipts;
    evidence = verifyJourneyEvidence({
      platformRows: ledger.platformRows,
      receipts,
      sources: read.sources,
      candidate,
      serverEvidence: serverEvidencePath ? JSON.parse(fs.readFileSync(path.resolve(serverEvidencePath), "utf8")) : null,
      serverEvidenceKey,
      now,
    });
  }
  const observed = observationsDir ? readObservationRecords(path.resolve(observationsDir)) : { records: [], sources: [] };
  return buildPilotReport({
    platformRows: ledger.platformRows,
    evidence,
    receipts,
    cohortManifest: cohortsPath ? JSON.parse(fs.readFileSync(path.resolve(cohortsPath), "utf8")) : null,
    observations: observed.records,
    observationSources: observed.sources,
    now,
    scenario: scenario ?? (evidence ? `candidate ${evidence.candidate.candidateId}` : COMMITTED_EVIDENCE_SCENARIO),
  });
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--") && argv[i + 1] !== undefined && !argv[i + 1].startsWith("--")) args[a.slice(2)] = argv[(i += 1)];
    else throw new Error(`unexpected argument ${a}`);
  }
  return args;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const now = args["as-of"] === undefined ? Date.now() : Date.parse(args["as-of"]);
    if (!Number.isFinite(now)) throw new Error(`--as-of is not a time: ${args["as-of"]}`);
    const report = buildPilotReportFromTree({
      candidatePath: args.candidate,
      receiptsDir: args["receipts-dir"],
      serverEvidencePath: args["server-evidence"],
      cohortsPath: args.cohorts,
      observationsDir: args["observations-dir"],
      serverEvidenceKey: process.env[SERVER_EVIDENCE_KEY_ENV] ?? null,
      now,
    });
    for (const [flag, text] of [["out-json", `${JSON.stringify(report, null, 2)}\n`], ["out-md", renderPilotReportMarkdown(report)]]) {
      if (!args[flag]) continue;
      fs.mkdirSync(path.dirname(path.resolve(args[flag])), { recursive: true });
      fs.writeFileSync(path.resolve(args[flag]), text);
    }
    const j = report.wholeLedger.journeys.resolved;
    console.log(
      `pilot-outcome-report: ${report.cohortManifest.approvedCohorts} approved cohorts; ${j.passed} passed, ${j.failed} failed, ${j.held} held, ${j.unavailable} unavailable, ${j.untested} untested of ${j.total} journeys; ` +
        `human outcomes ${report.humanOutcomes.status}${report.notice ? " (SYNTHETIC REHEARSAL)" : ""}.`,
    );
  } catch (err) {
    console.error(`pilot-outcome-report: ${err.message}`);
    process.exit(1);
  }
}
