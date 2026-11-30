#!/usr/bin/env node
/**
 * Journey server-evidence exporter (C12).
 *
 * Reads a candidate's database and writes the signed
 * `aivo.journey-server-evidence/1` export that the journey-evidence verifier
 * (scripts/curriculum/journey-evidence.mjs, C11) checks every live receipt
 * against: for each fixture-learner session, the attempts and the completion
 * the server issued, the delivered objective, content, artifact and rubric
 * versions, the serving-decision receipt, the effective flags, the input mode
 * of each attempt and the support the server recorded.
 *
 *   export AIVO_JOURNEY_EVIDENCE_DATABASE_URL=postgres://<read-only role>@<candidate db>
 *   export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=<key, 32 bytes or more>
 *   node scripts/release/journey-server-evidence-export.mjs \
 *     --candidate <candidate.json> --tenant-id <fixture tenant uuid> \
 *     (--sessions-file <file> | --session-id <uuid> ... | --learners-file <file> | --learner-id <uuid> ...) \
 *     --out <signed export.json> [--exported-at <YYYY-MM-DDTHH:MM:SSZ>]
 *
 *   node scripts/release/journey-server-evidence-export.mjs --print-database-ref
 *
 * READ ONLY. The connection is opened with default_transaction_read_only and
 * every read runs inside one READ ONLY, REPEATABLE READ transaction, so the
 * export is one consistent snapshot and a regression that adds a write fails.
 *
 * NO LEARNER WORK. The queries select named JSON paths (result codes, modes,
 * counts, versions, identifiers); they never select a response, a draft, a
 * transcript, the lesson text or a name. The tenant and each learner leave
 * only as SHA-256 references, the same references the client receipts and the
 * serving-decision receipt carry. Every exported value must be an identifier
 * token; a value that is not is refused, and its text is never printed.
 *
 * WHAT IS REFUSED. The export is all or nothing: one refusal and no file is
 * written. `REFUSALS` lists every code. In short:
 *
 *   - The database must be the candidate's. The manifest names it as
 *     `databaseRef` (SHA-256 over the Postgres cluster's system identifier and
 *     the database name; `--print-database-ref` prints it for the database in
 *     AIVO_JOURNEY_EVIDENCE_DATABASE_URL). A manifest with no `databaseRef`,
 *     or a connection to any other database, is refused before a session is
 *     read. The connection string is never taken from DATABASE_URL.
 *   - The tenant must be the candidate's: SHA-256 of `--tenant-id` must equal
 *     the manifest's `tenantRef`, and every session must belong to it.
 *   - Every session must have been served BY the candidate build. That is
 *     read from the serving-decision receipt learning-svc stored with the
 *     session (`quality_gate_result.lessonServingDecision`): its candidate
 *     label, its build commit, its tenant reference and its serving flags
 *     must be the manifest's. A session with no receipt, another label,
 *     another commit, or no recorded commit is refused.
 *   - A candidate that is not synthetic must have served from a process that
 *     runs the certification boot gate (`staging` or `production`), and the
 *     database must hold no lesson served since `notBefore` by any other
 *     build or candidate.
 *
 * WHAT IS NOT ASSERTED. The commit is the one the serving process reported
 * (GIT_SHA baked into the image). The exporter cannot see the image. Whoever
 * holds the HMAC key can sign an export, so the key belongs with the export
 * job and not with the people who record receipts.
 *
 * TEST DATABASES. A synthetic manifest always yields an export marked
 * `synthetic: true` with a notice. The verifier accepts such an export only
 * beside a synthetic candidate, which awards nothing, so an export of a test
 * database can never support a live pass. The same checks run either way.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  INPUT_MODES,
  SERVER_ASSISTANCE,
  SERVER_EVIDENCE_KEY_ENV,
  SERVER_EVIDENCE_SCHEMA,
  SERVER_WORK_STATUSES,
  SERVING_DECISION_SCHEMA,
  candidateProblems,
  checkServerEvidence,
  serverEvidenceProblems,
  signServerEvidence,
} from "../curriculum/journey-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const EXPORTER_ID = "journey-server-evidence-export/1";
/** The database to read. Deliberately not DATABASE_URL, so an ambient development database is never exported by accident. */
export const DATABASE_URL_ENV = "AIVO_JOURNEY_EVIDENCE_DATABASE_URL";
export const TEST_EXPORT_NOTICE = "TEST OR SAMPLE DATABASE EXPORT - synthetic candidate, not learner, device or release evidence";
/** The process environments in which learning-svc runs the certification boot gate (verify-lesson-scorecard.ts `isProdLike`). */
export const GATED_PROCESS_ENVIRONMENTS = Object.freeze(["production", "staging"]);
export const MAX_SESSIONS = 10_000;

/** Every reason the exporter refuses to write an export. */
export const REFUSALS = Object.freeze({
  candidate_manifest_invalid: "The candidate manifest is not a valid aivo.journey-candidate/1.",
  candidate_names_no_database: "The candidate manifest has no databaseRef, so nothing says which database is the candidate's.",
  database_not_the_candidates: "The connected database is not the one the candidate manifest names.",
  database_timezone_not_utc: "The database's default time zone is not UTC, so its timestamps cannot be read as UTC.",
  database_serves_another_deployment: "The database holds lessons served since the candidate began by another build or candidate. It is not the candidate's alone.",
  tenant_not_the_candidates: "SHA-256 of the tenant ID is not the candidate manifest's tenantRef.",
  no_sessions_requested: "No session or learner was named.",
  no_sessions_found: "The named learners have no lesson session in the candidate's window.",
  too_many_sessions: "More sessions than one export may hold.",
  identifier_not_a_uuid: "A session or learner ID is not a UUID.",
  session_not_found: "A named session does not exist in this database.",
  session_outside_candidate_tenant: "A named session belongs to another tenant.",
  learner_not_found: "A named learner does not exist in this database.",
  learner_outside_candidate_tenant: "A named learner belongs to another tenant.",
  session_not_a_lesson_shell_session: "A named session was not served by the lesson shell, so it has no attempts or completion to export.",
  session_before_candidate: "A session started before the candidate's notBefore.",
  session_without_serving_receipt: "A session has no serving-decision receipt, so nothing ties it to a build.",
  session_serving_receipt_malformed: "A session's serving-decision receipt is not an aivo.lesson-serving-decision/1 serve.",
  session_tenant_reference_mismatch: "A session's serving-decision receipt names another tenant than the session row.",
  session_outside_candidate: "A session was served by a process labelled with another candidate, or with none.",
  session_build_not_recorded: "A session's serving-decision receipt records no build commit.",
  session_outside_candidate_build: "A session was served by another commit than the candidate's.",
  session_flag_mismatch: "A serving flag the server recorded differs from the candidate manifest's.",
  session_environment_not_certification_gated: "A session of a candidate that is not synthetic was served by a process outside staging and production.",
  value_not_exportable: "A value that must be an identifier is not one. Its text is not shown.",
  attempt_not_classifiable: "An attempt's recorded result, input mode or receipt is outside the vocabulary the exporter knows.",
  completion_inconsistent: "A session is marked completed but its completion record is missing or incomplete.",
  signing_key_missing: `${SERVER_EVIDENCE_KEY_ENV} is missing or shorter than 32 bytes.`,
  export_does_not_verify: "The written export failed the verifier's own check. This is a defect in the exporter.",
});

/**
 * How one server event type counts in `supportHistory`. Only types the runtime
 * itself treats one way are listed: a hint request records a hint, a
 * read-aloud never does, a break is a break. `task_support_served` is classed
 * by its own `kind` (an accommodation is access; anything else is help).
 * Types the runtime treats case by case (`explain_again_requested`,
 * `another_way_requested`, `adaptive_action_applied`, `support_used`, the
 * teaching events) are not exported: the exporter does not guess a class.
 */
export const SUPPORT_EVENT_CLASSES = Object.freeze({
  hint_requested: "instructional",
  scaffold_applied: "instructional",
  speak_model_revealed: "instructional",
  read_aloud_requested: "assistive",
  voice_fallback_used: "assistive",
  response_method_changed: "assistive",
  break_started: "regulation",
  regulation_tool_used: "regulation",
  emergency_assist_used: "regulation",
});
const TASK_SUPPORT_EVENT = "task_support_served";
const ATTEMPT_EVENT = "response_submitted";
const VERDICT_SUFFIX = ":verdict";

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const SHA40 = /^[0-9a-f]{40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const UTC_ZONES = new Set(["utc", "etc/utc", "gmt", "etc/gmt", "uct", "etc/uct", "zulu", "etc/zulu", "universal", "etc/universal", "gmt0", "etc/gmt0", "etc/greenwich", "greenwich"]);
/** Wall-clock timestamps written as UTC, rendered as the ISO form the verifier reads. */
const ISO = `YYYY-MM-DD"T"HH24:MI:SS.MS"Z"`;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** The opaque reference an export carries in place of a tenant or learner ID. */
export function sha256Ref(id) {
  return createHash("sha256").update(String(id)).digest("hex");
}

/**
 * The reference a candidate manifest and an export name a database by: the
 * Postgres cluster's system identifier (fixed when the cluster is
 * initialised, different for every cluster) and the database name. It names
 * no host and no credential. A physical copy of the cluster shares the
 * identifier; it is a copy of the candidate's data.
 */
export function databaseRefOf({ systemIdentifier, databaseName }) {
  if (!/^\d{1,20}$/.test(String(systemIdentifier)) || typeof databaseName !== "string" || !databaseName) {
    throw new Error("databaseRefOf needs the cluster system identifier and the database name");
  }
  return createHash("sha256").update(`aivo-journey-evidence-database/v1\n${systemIdentifier}\n${databaseName}`).digest("hex");
}

/** Thrown with every reason found. Nothing was written. */
export class ExportRefusal extends Error {
  constructor(refusals) {
    super(`journey server evidence was not exported: ${refusals.map((refusal) => [refusal.code, refusal.sessionId, refusal.detail].filter(Boolean).join(" ")).join("; ")}`);
    this.name = "ExportRefusal";
    this.refusals = refusals;
  }
}

const refusal = (code, extra = {}) => {
  if (!Object.hasOwn(REFUSALS, code)) throw new Error(`unknown refusal code ${code}`);
  return { code, ...extra };
};

/* ------------------------------ classification ----------------------------- */

/**
 * One attempt as the server recorded it, classified into the verifier's six
 * results. `attempt` is the `response_submitted` row, `verdict` the row the
 * same transaction wrote under `<attemptId>:verdict` (or null).
 *
 *   correct        the verdict is `correct`
 *   incorrect      the verdict is `incorrect`, or `support` (a second miss,
 *                  answered by solving together)
 *   access_barrier a required support was unavailable, or the capture the
 *                  response needed was denied
 *   not_yet        a whole-learner "not there yet": kept, never a wrong answer
 *   withheld       the work was kept but withheld from scoring by policy
 *   unresolved     the server holds no verdict on correctness: an ungraded
 *                  step (`accepted`), work waiting for a scorer or an adult
 *                  review, or an attempt row with no verdict row
 *
 * Returns null when the record is outside the vocabulary; the caller refuses.
 */
export function classifyAttempt(attempt, verdict) {
  const recordedResult = verdict?.result ?? null;
  const validity = verdict?.validity ?? (attempt.accessBarrier ? "access_barrier" : null);
  const reasonCode = verdict?.reasonCode ?? verdict?.workReasonCode ?? null;
  let result;
  if (verdict === null || recordedResult === null) result = "unresolved";
  else if (recordedResult === "correct") result = "correct";
  else if (recordedResult === "incorrect" || recordedResult === "support") result = "incorrect";
  else if (recordedResult === "accepted") result = "unresolved";
  else if (recordedResult === "recorded") {
    if (attempt.accessBarrier || validity === "access_barrier" || reasonCode === "capture_denied") result = "access_barrier";
    else if (attempt.notYet || reasonCode === "not_yet") result = "not_yet";
    else if (attempt.withheld || attempt.safetyRouted) result = "withheld";
    else result = "unresolved";
  } else return null;
  return {
    result,
    recordedResult,
    validity,
    reasonCode,
    workStatus: verdict?.workStatus ?? null,
    assistance: verdict?.assistance ?? null,
    countsTowardMastery: verdict?.countsTowardMastery ?? null,
  };
}

/** The serving flags a session ran under, named as the candidate manifest names them (generated-lesson-candidate.mjs `candidateFlags`). */
export function effectiveFlagsOf(receipt) {
  return {
    lessonScriptMode: receipt.serving.configuredMode,
    lessonServingState: receipt.serving.state,
    generatedLessonsKillSwitch: receipt.serving.killSwitch !== null,
    lessonPromptVersion: receipt.versions.buildPromptVersion,
    lessonModelPolicyVersion: receipt.versions.buildModelPolicyVersion,
    lessonSchemaVersion: receipt.versions.lessonSchemaVersion,
    lessonScorerVersion: receipt.versions.scorerVersion,
  };
}

function servedReceiptProblem(receipt) {
  if (!isObject(receipt)) return "not_an_object";
  if (receipt.schema !== SERVING_DECISION_SCHEMA) return "schema";
  if (receipt.outcome !== "served") return "not_a_serve";
  if (!isObject(receipt.serving) || !isObject(receipt.scope) || !isObject(receipt.versions) || !isObject(receipt.scope.start)) return "shape";
  if (!HEX64.test(receipt.scope.tenantRef ?? "")) return "tenant_ref";
  return null;
}

/* --------------------------------- building -------------------------------- */

/**
 * Build the unsigned export body from rows already read. Pure: the database
 * reader and the tests both feed it. Throws `ExportRefusal` with every
 * reason; returns the body only when nothing was refused.
 *
 * @param {object} input
 * @param {object} input.candidate          aivo.journey-candidate/1
 * @param {string} input.tenantId           the fixture tenant's raw ID (never written)
 * @param {string} input.databaseRef        `databaseRefOf` of the connected database
 * @param {string} input.databaseTimeZone   the database's default time zone
 * @param {object} input.requested          `{ sessionIds, learnerIds }` as named by the operator
 * @param {object[]} input.sessions         session rows (see `readCandidateRows`)
 * @param {object[]} input.learners         learner rows for `requested.learnerIds`
 * @param {object[]} input.events           attempt, verdict and support rows of those sessions
 * @param {object[]} input.summaries        completion summary rows of those sessions
 * @param {number} input.otherDeploymentSessions  lessons since notBefore served by another build or candidate
 * @param {(tenantId: string, learnerId: string, sessionId: string) => string} input.deriveCompletionId
 * @param {string} input.exportedAt
 */
export function buildServerEvidence(input) {
  const { candidate, tenantId, requested, deriveCompletionId, exportedAt } = input;
  const refusals = [];
  const stop = () => {
    throw new ExportRefusal(refusals);
  };

  const manifestProblems = candidateProblems(candidate);
  if (manifestProblems.length) {
    refusals.push(refusal("candidate_manifest_invalid", { detail: manifestProblems.join(",") }));
    stop();
  }
  const synthetic = candidate.synthetic === true;
  if (candidate.databaseRef == null) refusals.push(refusal("candidate_names_no_database"));
  else if (candidate.databaseRef !== input.databaseRef) refusals.push(refusal("database_not_the_candidates"));
  if (typeof tenantId !== "string" || sha256Ref(tenantId) !== candidate.tenantRef) refusals.push(refusal("tenant_not_the_candidates"));
  if (!UTC_ZONES.has(String(input.databaseTimeZone ?? "").toLowerCase())) refusals.push(refusal("database_timezone_not_utc"));
  if (!TIME.test(exportedAt ?? "")) throw new Error("exportedAt must be a UTC time such as 2026-11-24T12:00:00Z");
  if (refusals.length) stop();

  const sessionIds = [...new Set((requested.sessionIds ?? []).map((id) => String(id).toLowerCase()))];
  const learnerIds = [...new Set((requested.learnerIds ?? []).map((id) => String(id).toLowerCase()))];
  if (!sessionIds.length && !learnerIds.length) refusals.push(refusal("no_sessions_requested"));
  for (const id of [...sessionIds, ...learnerIds]) if (!UUID.test(id)) refusals.push(refusal("identifier_not_a_uuid"));
  if (refusals.length) stop();

  const sessionById = new Map(input.sessions.map((row) => [row.id.toLowerCase(), row]));
  for (const id of sessionIds) {
    const row = sessionById.get(id);
    if (!row) refusals.push(refusal("session_not_found", { sessionId: id }));
    else if (row.tenantId.toLowerCase() !== tenantId.toLowerCase()) refusals.push(refusal("session_outside_candidate_tenant", { sessionId: id }));
  }
  const learnerById = new Map(input.learners.map((row) => [row.id.toLowerCase(), row]));
  for (const id of learnerIds) {
    const row = learnerById.get(id);
    // A learner is named by its reference only: the raw ID is never printed.
    if (!row) refusals.push(refusal("learner_not_found", { detail: `learnerRef=${sha256Ref(id).slice(0, 12)}` }));
    else if (row.tenantId.toLowerCase() !== tenantId.toLowerCase()) refusals.push(refusal("learner_outside_candidate_tenant", { detail: `learnerRef=${sha256Ref(id).slice(0, 12)}` }));
  }
  if (refusals.length) stop();

  const eventsBySession = new Map();
  for (const event of input.events) {
    const list = eventsBySession.get(event.sessionId.toLowerCase()) ?? [];
    list.push(event);
    eventsBySession.set(event.sessionId.toLowerCase(), list);
  }
  const summaryBySession = new Map(input.summaries.map((row) => [row.sessionId.toLowerCase(), row]));
  const notBefore = Date.parse(candidate.notBefore);
  const named = new Set(sessionIds);
  const wantedLearners = new Set(learnerIds);

  const sessions = [];
  for (const row of [...input.sessions].sort((a, b) => a.id.localeCompare(b.id))) {
    const sessionId = row.id.toLowerCase();
    const explicitly = named.has(sessionId);
    if (!explicitly && !wantedLearners.has(row.learnerId.toLowerCase())) continue;
    const fail = (code, detail) => refusals.push(refusal(code, { sessionId, ...(detail ? { detail } : {}) }));
    // Sessions found through a learner are the lesson-shell sessions of the candidate's window; a session named outright must qualify.
    if (row.tenantId.toLowerCase() !== tenantId.toLowerCase()) {
      fail("session_outside_candidate_tenant");
      continue;
    }
    if (!row.isLessonShell) {
      if (explicitly) fail("session_not_a_lesson_shell_session");
      continue;
    }
    if (!TIME.test(row.startedAt ?? "") || Date.parse(row.startedAt) < notBefore) {
      if (explicitly) fail("session_before_candidate");
      continue;
    }

    const receipt = row.servingDecision;
    if (receipt == null) {
      fail("session_without_serving_receipt");
      continue;
    }
    const receiptProblem = servedReceiptProblem(receipt);
    if (receiptProblem) {
      fail("session_serving_receipt_malformed", receiptProblem);
      continue;
    }
    const before = refusals.length;
    if (receipt.scope.tenantRef !== sha256Ref(row.tenantId)) fail("session_tenant_reference_mismatch");
    if (receipt.scope.candidateId !== candidate.candidateId) fail("session_outside_candidate");
    if (receipt.scope.buildCommit == null) fail("session_build_not_recorded");
    else if (receipt.scope.buildCommit !== candidate.commit) fail("session_outside_candidate_build");
    if (!synthetic && !GATED_PROCESS_ENVIRONMENTS.includes(receipt.scope.environment)) fail("session_environment_not_certification_gated");
    const effectiveFlags = effectiveFlagsOf(receipt);
    for (const [flag, value] of Object.entries(candidate.flags ?? {})) {
      if (Object.hasOwn(effectiveFlags, flag) && effectiveFlags[flag] !== value) fail("session_flag_mismatch", flag);
    }

    // Every exported string must be an identifier. A value that is not is refused by field name; its text is never shown.
    const token = (value, field) => {
      if (value === null || value === undefined) return null;
      const text = String(value);
      if (TOKEN.test(text)) return text;
      fail("value_not_exportable", field);
      return null;
    };
    const servingDecision = {
      schema: SERVING_DECISION_SCHEMA,
      source: token(receipt.source, "servingDecision.source"),
      fallbackReason: token(receipt.fallbackReason, "servingDecision.fallbackReason"),
      state: token(receipt.serving.state, "servingDecision.state"),
      configuredMode: token(receipt.serving.configuredMode, "servingDecision.configuredMode"),
      configuredSource: token(receipt.serving.configuredSource, "servingDecision.configuredSource"),
      generationMode: token(receipt.serving.generationMode, "servingDecision.generationMode"),
      killSwitch: token(receipt.serving.killSwitch, "servingDecision.killSwitch"),
      decidedBy: token(receipt.serving.decidedBy, "servingDecision.decidedBy"),
      targetMode: token(receipt.serving.targetMode, "servingDecision.targetMode"),
      pendingCertification: receipt.serving.pendingCertification === true,
      environment: token(receipt.scope.environment, "servingDecision.environment"),
      candidateId: token(receipt.scope.candidateId, "servingDecision.candidateId"),
      buildCommit: SHA40.test(receipt.scope.buildCommit ?? "") ? receipt.scope.buildCommit : null,
      startMode: token(receipt.scope.start.mode, "servingDecision.startMode"),
      tutorSlug: token(receipt.scope.start.tutorSlug, "servingDecision.tutorSlug"),
      buildPromptVersion: token(receipt.versions.buildPromptVersion, "servingDecision.buildPromptVersion"),
      buildModelPolicyVersion: token(receipt.versions.buildModelPolicyVersion, "servingDecision.buildModelPolicyVersion"),
      lessonSchemaVersion: token(receipt.versions.lessonSchemaVersion, "servingDecision.lessonSchemaVersion"),
      scorerVersion: token(receipt.versions.scorerVersion, "servingDecision.scorerVersion"),
      servedPromptVersion: token(receipt.versions.servedPromptVersion, "servingDecision.servedPromptVersion"),
      servedModelPolicyVersion: token(receipt.versions.servedModelPolicyVersion, "servingDecision.servedModelPolicyVersion"),
      generatedScriptId: token(receipt.versions.generatedScriptId, "servingDecision.generatedScriptId"),
      templateId: token(receipt.versions.template?.id, "servingDecision.templateId"),
      templateVersion: token(receipt.versions.template?.version, "servingDecision.templateVersion"),
    };

    // Completion: only what the server issued. A session that did not complete has none, and none is made up.
    const summary = summaryBySession.get(sessionId) ?? null;
    const completed = row.status === "COMPLETED";
    let completion = null;
    if (completed) {
      const evidenceOutcome = summary?.masteryDerived === false ? "participation_only" : summary?.evidenceOutcome ?? null;
      if (!summary || summary.completed !== true || !TIME.test(row.completedAt ?? "") || evidenceOutcome === null) fail("completion_inconsistent");
      else {
        completion = {
          completionId: token(deriveCompletionId(row.tenantId, row.learnerId, row.id), "completion.completionId"),
          issuedAt: row.completedAt,
          evidenceOutcome: token(evidenceOutcome, "completion.evidenceOutcome"),
        };
      }
    }

    // Attempts: one per `response_submitted` row written under an attempt key, with the verdict the same transaction wrote.
    const events = eventsBySession.get(sessionId) ?? [];
    const verdictByAttempt = new Map(
      events.filter((event) => event.clientEventId?.endsWith(VERDICT_SUFFIX)).map((event) => [event.clientEventId.slice(0, -VERDICT_SUFFIX.length), event]),
    );
    const attempts = [];
    for (const event of events) {
      // An attempt key never holds ':'. The runtime's own rows for an attempt (`<key>:verdict`, `<key>:stage`, ...) do, and are not attempts.
      if (event.eventType !== ATTEMPT_EVENT || event.clientEventId == null || event.clientEventId.includes(":")) continue;
      const verdictRow = verdictByAttempt.get(event.clientEventId) ?? null;
      const classified = classifyAttempt(
        { accessBarrier: event.accessBarrier === true, notYet: event.notYet === true, withheld: event.withheld === true, safetyRouted: event.safetyRouted === true },
        verdictRow && {
          result: verdictRow.verdictResult,
          validity: verdictRow.verdictValidity,
          reasonCode: verdictRow.verdictReasonCode,
          countsTowardMastery: verdictRow.verdictCounts,
          workStatus: verdictRow.workStatus,
          assistance: verdictRow.workAssistance,
          workReasonCode: verdictRow.workReasonCode,
        },
      );
      const hintsUsed = Number(event.hintsUsed ?? 0);
      if (
        classified === null ||
        !INPUT_MODES.includes(event.inputMode) ||
        !Number.isSafeInteger(hintsUsed) || hintsUsed < 0 ||
        !TIME.test(event.issuedAt ?? "") ||
        (classified.workStatus !== null && !SERVER_WORK_STATUSES.includes(classified.workStatus)) ||
        (classified.assistance !== null && !SERVER_ASSISTANCE.includes(classified.assistance))
      ) {
        fail("attempt_not_classifiable");
        continue;
      }
      attempts.push({
        attemptId: token(event.clientEventId, "attempt.attemptId"),
        result: classified.result,
        inputMode: event.inputMode,
        hintsUsed,
        issuedAt: event.issuedAt,
        recordedResult: token(classified.recordedResult, "attempt.recordedResult"),
        validity: token(classified.validity, "attempt.validity"),
        reasonCode: token(classified.reasonCode, "attempt.reasonCode"),
        workStatus: classified.workStatus,
        assistance: classified.assistance,
        countsTowardMastery: typeof classified.countsTowardMastery === "boolean" ? classified.countsTowardMastery : null,
      });
    }

    // Support the server recorded, counted by event type. Classes come from SUPPORT_EVENT_CLASSES; nothing else is guessed.
    const supportCounts = new Map();
    for (const event of events) {
      const supportClass =
        event.eventType === TASK_SUPPORT_EVENT ? (event.kind === "accommodation" ? "assistive" : "instructional") : SUPPORT_EVENT_CLASSES[event.eventType];
      if (!supportClass) continue;
      const key = `${event.eventType}\n${supportClass}`;
      supportCounts.set(key, (supportCounts.get(key) ?? 0) + 1);
    }
    const supportHistory = [...supportCounts]
      .map(([key, count]) => ({ kind: key.split("\n")[0], class: key.split("\n")[1], count }))
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.class.localeCompare(b.class));

    // The adaptive plan revision the session is at (0 until the plan is revised): the `planVersion` the client is sent.
    // `skillCode` is a display label on some authored lessons ("3.NF.A.2 - Fractions on a number line"). It stands in for
    // the objective, as it does on the completion receipt, only when it is an identifier; otherwise there is none.
    // X-07: Prefer the canonical objective ID (`u.*`) persisted at prepare / completion; conflicting prepare, Today, or
    // completion canonical IDs remain unresolved (`null`) rather than exporting an incorrect objective.
    const CANONICAL_OBJ = /^u\.[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/i;
    const skillCode = TOKEN.test(row.skillCode ?? "") ? row.skillCode : null;
    const canonicalObj = token(row.canonicalObjectiveId ?? null, "objectiveId");
    const todayObj = token(row.todayObjectiveId ?? null, "objectiveId");
    const summaryObj = completed ? token(summary?.objectiveId ?? null, "objectiveId") : null;
    let resolvedObjectiveId;
    if (canonicalObj && todayObj && canonicalObj !== todayObj) {
      resolvedObjectiveId = null;
    } else if (completed) {
      const boundCanonical = [canonicalObj, todayObj].find((v) => v && CANONICAL_OBJ.test(v)) ?? null;
      if (summaryObj && CANONICAL_OBJ.test(summaryObj)) {
        resolvedObjectiveId = boundCanonical && boundCanonical !== summaryObj ? null : summaryObj;
      } else if (boundCanonical) {
        resolvedObjectiveId = boundCanonical;
      } else {
        resolvedObjectiveId = summaryObj ?? todayObj ?? skillCode;
      }
    } else {
      resolvedObjectiveId = canonicalObj ?? todayObj ?? null;
    }
    const planVersion = Number(row.planVersion ?? 0);
    if (!Number.isSafeInteger(planVersion) || planVersion < 0) fail("value_not_exportable", "artifactVersion");
    const session = {
      sessionId: token(row.id.toLowerCase(), "sessionId"),
      learnerRef: sha256Ref(row.learnerId),
      // The objective the completion was recorded against. Before a completion: the canonical/Today objective bound at prepare, or none.
      objectiveId: resolvedObjectiveId,
      contentId: token(row.templateId, "contentId"),
      // Content and rubric versions are completion facts (the completion receipt's sourceVersion and policyVersion).
      contentVersion: completed ? token(summary?.contentVersion ?? "authored-v1", "contentVersion") : null,
      artifactVersion: `plan-v${planVersion}`,
      rubricVersion: completed ? token(summary?.policyVersion, "rubricVersion") : null,
      attempts,
      completion,
      status: token(row.status, "status"),
      startedAt: row.startedAt,
      servingDecision,
      effectiveFlags,
      supportHistory,
    };
    if (refusals.length === before) sessions.push(session);
  }

  if (!refusals.length && !sessions.length) refusals.push(refusal("no_sessions_found"));
  if (!synthetic && input.otherDeploymentSessions > 0) {
    refusals.push(refusal("database_serves_another_deployment", { detail: `sessions=${input.otherDeploymentSessions}` }));
  }
  if (sessions.length > MAX_SESSIONS) refusals.push(refusal("too_many_sessions"));
  if (refusals.length) stop();

  const body = {
    schema: SERVER_EVIDENCE_SCHEMA,
    ...(synthetic ? { synthetic: true, notice: TEST_EXPORT_NOTICE } : {}),
    candidateId: candidate.candidateId,
    commit: candidate.commit,
    environment: candidate.environment,
    tenantRef: candidate.tenantRef,
    databaseRef: input.databaseRef,
    exporter: EXPORTER_ID,
    exportedAt,
    otherDeploymentSessions: input.otherDeploymentSessions,
    sessions,
  };
  const shape = serverEvidenceProblems(body);
  if (shape.length) throw new ExportRefusal([refusal("export_does_not_verify", { detail: shape.slice(0, 5).join(",") })]);
  return body;
}

/* --------------------------------- database -------------------------------- */

/** The `postgres` driver is a dependency of @aivo/db; resolve it from there so this script needs no root dependency. */
function loadPostgres() {
  return createRequire(path.join(ROOT, "packages", "db", "package.json"))("postgres");
}

/** A read-only connection to the database named by `url`. */
export function openReadOnly(url) {
  if (!url) throw new Error(`${DATABASE_URL_ENV} is not set`);
  return loadPostgres()(url, { max: 1, onnotice: () => {}, connection: { default_transaction_read_only: "on" } });
}

/** The connected database's reference and default time zone. */
export async function readDatabaseIdentity(sql) {
  const [row] = await sql`
    SELECT (SELECT system_identifier::text FROM pg_control_system()) AS "systemIdentifier",
           current_database()::text AS "databaseName",
           current_setting('TimeZone') AS "timeZone"`;
  return { databaseRef: databaseRefOf(row), timeZone: row.timeZone };
}

/**
 * Read everything `buildServerEvidence` needs, inside one read-only snapshot.
 * The queries name the JSON paths they read: no response, draft, transcript,
 * lesson text or name is selected.
 */
export async function readCandidateRows(sql, { candidate, tenantId, sessionIds = [], learnerIds = [] }) {
  const sessions = [...new Set(sessionIds.map((id) => String(id).toLowerCase()))].filter((id) => UUID.test(id));
  // Only well-formed IDs reach a query, so the uuid columns are compared as uuids and their indexes apply.
  // A malformed ID, or a tenant that is not a UUID, is refused by `buildServerEvidence`.
  const tenant = UUID.test(tenantId) ? tenantId.toLowerCase() : null;
  const learners = tenant === null ? [] : [...new Set(learnerIds.map((id) => String(id).toLowerCase()))].filter((id) => UUID.test(id));
  const notBefore = new Date(Date.parse(candidate.notBefore)).toISOString();
  return sql.begin("isolation level repeatable read read only", async (tx) => {
    const identity = await readDatabaseIdentity(tx);
    // Nothing is read from a database that is not the candidate's.
    if (candidate.databaseRef == null || candidate.databaseRef !== identity.databaseRef) {
      return { ...identity, sessions: [], learners: [], events: [], summaries: [], otherDeploymentSessions: 0 };
    }
    const sessionRows = sessions.length || learners.length
      ? await tx`
          SELECT s.id::text AS "id", s.tenant_id::text AS "tenantId", s.learner_id::text AS "learnerId", s.status::text AS "status",
                 to_char(s.started_at, ${ISO}) AS "startedAt", to_char(s.completed_at, ${ISO}) AS "completedAt",
                 (coalesce(s.session_data, '{}'::jsonb) ? 'lessonShell') AS "isLessonShell",
                 s.session_data #>> '{lessonShell,templateId}' AS "templateId",
                 s.session_data #>> '{lessonShell,lesson,skillCode}' AS "skillCode",
                 s.session_data #>> '{lessonShell,canonicalObjectiveId}' AS "canonicalObjectiveId",
                 s.session_data #>> '{lessonShell,todayBinding,objectiveId}' AS "todayObjectiveId",
                 s.session_data #>> '{lessonShell,state,adaptive,planVersion}' AS "planVersion",
                 s.quality_gate_result -> 'lessonServingDecision' AS "servingDecision"
            FROM lesson_sessions s
           WHERE s.id = ANY(${sessions}::uuid[])
              OR (s.learner_id = ANY(${learners}::uuid[]) AND s.tenant_id = ${tenant}::uuid
                  AND s.started_at >= (${notBefore}::timestamptz AT TIME ZONE 'UTC'))
           ORDER BY s.id`
      : [];
    const learnerRows = learners.length
      ? await tx`SELECT l.id::text AS "id", l.tenant_id::text AS "tenantId" FROM learners l WHERE l.id = ANY(${learners}::uuid[])`
      : [];
    const found = sessionRows.map((row) => row.id);
    const events = found.length
      ? await tx`
          SELECT e.lesson_session_id::text AS "sessionId", e.event_type AS "eventType", e.client_event_id AS "clientEventId",
                 to_char(e.created_at, ${ISO}) AS "issuedAt",
                 e.payload ->> 'inputMode' AS "inputMode", e.payload ->> 'hintsUsed' AS "hintsUsed", e.payload ->> 'kind' AS "kind",
                 (e.payload ? 'accessBarrier') AS "accessBarrier",
                 (e.payload #>> '{wholeLearner,notYet}' = 'true') AS "notYet",
                 (e.payload #>> '{wholeLearner,withheld}' IS NOT NULL) AS "withheld",
                 (e.payload ? 'safetyRoute') AS "safetyRouted",
                 e.payload #>> '{verdict,result}' AS "verdictResult",
                 e.payload #>> '{verdict,validity}' AS "verdictValidity",
                 e.payload #>> '{verdict,reasonCode}' AS "verdictReasonCode",
                 CASE jsonb_typeof(e.payload #> '{verdict,countsTowardMastery}') WHEN 'boolean'
                      THEN (e.payload #>> '{verdict,countsTowardMastery}')::boolean END AS "verdictCounts",
                 e.payload #>> '{verdict,workReceipt,status}' AS "workStatus",
                 e.payload #>> '{verdict,workReceipt,assistance}' AS "workAssistance",
                 e.payload #>> '{verdict,workReceipt,reasonCode}' AS "workReasonCode"
            FROM lesson_shell_events e
           WHERE e.lesson_session_id = ANY(${found}::uuid[])
           ORDER BY e.created_at, e.id`
      : [];
    const summaries = found.length
      ? await tx`
          SELECT m.lesson_session_id::text AS "sessionId", m.completed AS "completed",
                 CASE jsonb_typeof(m.summary -> 'masteryDerived') WHEN 'boolean' THEN (m.summary ->> 'masteryDerived')::boolean END AS "masteryDerived",
                 m.summary #>> '{governedCompletion,evidenceOutcome}' AS "evidenceOutcome",
                 m.summary #>> '{governedCompletion,objectiveId}' AS "objectiveId",
                 m.summary #>> '{governedCompletion,contentVersion}' AS "contentVersion",
                 m.summary #>> '{governedCompletion,policyVersion}' AS "policyVersion"
            FROM lesson_session_summaries m
           WHERE m.lesson_session_id = ANY(${found}::uuid[])`
      : [];
    // Lessons served since the candidate began by a process that knows its build and is not this candidate's.
    const [{ count }] = await tx`
      SELECT count(*)::int AS "count"
        FROM lesson_sessions s
       WHERE s.started_at >= (${notBefore}::timestamptz AT TIME ZONE 'UTC')
         AND s.quality_gate_result ? 'lessonServingDecision'
         AND (   (s.quality_gate_result #>> '{lessonServingDecision,scope,candidateId}' IS NOT NULL
                  AND s.quality_gate_result #>> '{lessonServingDecision,scope,candidateId}' <> ${candidate.candidateId})
              OR (s.quality_gate_result #>> '{lessonServingDecision,scope,buildCommit}' IS NOT NULL
                  AND s.quality_gate_result #>> '{lessonServingDecision,scope,buildCommit}' <> ${candidate.commit})
              OR (s.quality_gate_result #>> '{lessonServingDecision,scope,buildCommit}' IS NOT NULL
                  AND s.quality_gate_result #>> '{lessonServingDecision,scope,candidateId}' IS NULL))`;
    return { ...identity, sessions: sessionRows, learners: learnerRows, events, summaries, otherDeploymentSessions: count };
  });
}

/** `deriveCompletionId` from the protocol package: the one derivation learning-svc itself uses. */
export async function loadDeriveCompletionId() {
  const dist = path.join(ROOT, "packages", "tutor-surface-protocol", "dist", "index.js");
  if (!fs.existsSync(dist)) throw new Error("packages/tutor-surface-protocol is not built; run `pnpm --filter @aivo/tutor-surface-protocol build`");
  const { deriveCompletionId } = await import(pathToFileURL(dist).href);
  if (typeof deriveCompletionId !== "function") throw new Error("@aivo/tutor-surface-protocol does not export deriveCompletionId");
  return deriveCompletionId;
}

/**
 * Read the candidate's database and return the signed export. Writes nothing
 * to the database and nothing to disk. Throws `ExportRefusal` when anything is
 * refused.
 */
export async function exportJourneyServerEvidence({ sql, candidate, tenantId, sessionIds = [], learnerIds = [], key, exportedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z") }) {
  if (typeof key !== "string" || Buffer.byteLength(key) < 32) throw new ExportRefusal([refusal("signing_key_missing")]);
  const manifestProblems = candidateProblems(candidate);
  if (manifestProblems.length) throw new ExportRefusal([refusal("candidate_manifest_invalid", { detail: manifestProblems.join(",") })]);
  const rows = await readCandidateRows(sql, { candidate, tenantId: String(tenantId ?? ""), sessionIds, learnerIds });
  const body = buildServerEvidence({
    candidate,
    tenantId,
    databaseRef: rows.databaseRef,
    databaseTimeZone: rows.timeZone,
    requested: { sessionIds, learnerIds },
    sessions: rows.sessions,
    learners: rows.learners,
    events: rows.events,
    summaries: rows.summaries,
    otherDeploymentSessions: rows.otherDeploymentSessions,
    deriveCompletionId: await loadDeriveCompletionId(),
    exportedAt,
  });
  const signed = signServerEvidence(body, key);
  // The file is only useful if the verifier accepts it for this candidate. Check with the verifier itself.
  const check = checkServerEvidence(signed, { key, candidate });
  if (!check.verified) throw new ExportRefusal([refusal("export_does_not_verify", { detail: check.reason })]);
  return signed;
}

/* ----------------------------------- CLI ----------------------------------- */

function readIds(file) {
  const text = fs.readFileSync(path.resolve(file), "utf8").trim();
  if (text.startsWith("[")) return JSON.parse(text).map(String);
  return text.split(/\s+/).filter(Boolean);
}

function parseArgs(argv) {
  const args = { sessionIds: [], learnerIds: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = () => {
      if (argv[i + 1] === undefined) throw new Error(`${flag} needs a value`);
      return argv[(i += 1)];
    };
    if (flag === "--print-database-ref") args.printDatabaseRef = true;
    else if (flag === "--candidate") args.candidate = value();
    else if (flag === "--tenant-id") args.tenantId = value();
    else if (flag === "--session-id") args.sessionIds.push(value());
    else if (flag === "--learner-id") args.learnerIds.push(value());
    else if (flag === "--sessions-file") args.sessionIds.push(...readIds(value()));
    else if (flag === "--learners-file") args.learnerIds.push(...readIds(value()));
    else if (flag === "--out") args.out = value();
    else if (flag === "--exported-at") args.exportedAt = value();
    else throw new Error(`unexpected argument ${flag}`);
  }
  return args;
}

async function main(argv) {
  const args = parseArgs(argv);
  const sql = openReadOnly(process.env[DATABASE_URL_ENV]);
  try {
    if (args.printDatabaseRef) {
      const identity = await readDatabaseIdentity(sql);
      process.stdout.write(`${identity.databaseRef}\n`);
      return;
    }
    if (!args.candidate || !args.tenantId || !args.out) throw new Error("--candidate, --tenant-id and --out are required");
    const out = path.resolve(args.out);
    if (fs.existsSync(out)) throw new Error(`${args.out} already exists; an export is never overwritten`);
    const candidate = JSON.parse(fs.readFileSync(path.resolve(args.candidate), "utf8"));
    const signed = await exportJourneyServerEvidence({
      sql,
      candidate,
      tenantId: args.tenantId,
      sessionIds: args.sessionIds,
      learnerIds: args.learnerIds,
      key: process.env[SERVER_EVIDENCE_KEY_ENV],
      ...(args.exportedAt ? { exportedAt: args.exportedAt } : {}),
    });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(signed, null, 2)}\n`, { flag: "wx" });
    const attempts = signed.sessions.reduce((sum, session) => sum + session.attempts.length, 0);
    const completions = signed.sessions.filter((session) => session.completion !== null).length;
    console.log(
      `journey-server-evidence-export: wrote ${args.out} (${signed.synthetic ? "TEST OR SAMPLE EXPORT, no live evidence" : `candidate ${signed.candidateId}`}): ` +
        `${signed.sessions.length} sessions, ${attempts} attempts, ${completions} completions`,
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).catch((err) => {
    // Refusal codes, session IDs and field names only. Never a connection string or a row value.
    console.error(`journey-server-evidence-export: ${err instanceof ExportRefusal ? err.message : String(err?.message ?? err).replace(/postgres(?:ql)?:\/\/\S+/gi, "<redacted-url>")}`);
    process.exitCode = 1;
  });
}
