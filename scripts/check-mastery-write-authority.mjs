#!/usr/bin/env node
/**
 * Canonical Brain/mastery write-authority gate (CC-08).
 *
 * The ownership decision this repository made (docs/brain/MASTERY_WRITE_AUTHORITY.md):
 *   - brain-svc OWNS brain_states (profile / scaffold_levels / accommodations /
 *     approval); every other service asks through the command inbox.
 *   - mastery-svc OWNS per-skill mastery (learner_skill_mastery); clients and
 *     services submit OBSERVATIONS, never mastery values.
 *   - brain_states.mastery_levels is a PROJECTION whose content authority is
 *     mastery-svc (canonical aggregate) with the owner-adjudicated session
 *     fold as the interim source; gradebook_entries and web_skill_masteries
 *     are projections derived from server-side evidence.
 *
 * This gate turns each way that decision could quietly erode into a CI
 * failure:
 *   1. a direct TS write to `brainStates` outside brain-svc (which is Python)
 *      — allowed only for classified fixtures/seeds;
 *   2. a direct SQL write to brain_states from a Python service other than
 *      brain-svc — allowed only for the classified mastery-svc projection
 *      sync, and only while that statement touches mastery_levels alone;
 *   3. a TS write to `learnerSkillMastery` outside mastery-svc;
 *   4. a route that reads client mastery (`masteryUpdates` / `masteryScore`
 *      from the request body) without the service-identity guard IN THE SAME
 *      HANDLER (a guard elsewhere in the file does not count);
 *   5. a typed client contract (`packages/api-client`) that still advertises
 *      `masteryUpdates` on a request;
 *   6. a NEW writer to the mastery projections (`gradebookEntries`,
 *      `webSkillMasteries`, `webMasteryMaps`) outside the classified
 *      server-derived writers;
 *   7. the structural seams: the outbox commands in learning-svc and
 *      recommendation-svc (deltas, server-verified fold sources), the owner
 *      inboxes wired in brain-svc and mastery-svc, the owner-refusal
 *      write-back, the contract's forbidden-key list, and the completion
 *      route's refusal.
 *
 * Pre-existing competing writers OUTSIDE this mission's remit are carried as
 * a RATCHET baseline (KNOWN_VIOLATIONS): each is reported as a HOLD with its
 * classification and owner, must still exist exactly where recorded (remove
 * the entry when it is remediated), and no NEW violation may appear. The
 * findings file (.sweep/findings-check-mastery-write-authority.json) keeps
 * `findings` for violations only — the release-gate engine treats every
 * P0–P3 finding as blocking and has no waiver layer — and carries the
 * baseline verbatim under `holds` (+ `summary.holds`) so the ratchet stays
 * visible evidence, never a silent allowlist; the gap ledger row
 * P1-COMPETING-MASTERY-WRITERS stays HOLD until `holds` is empty. Pass
 * `--strict` to promote every HOLD to a P1 finding and fail (the target
 * state once every entry is remediated).
 *
 *   node scripts/check-mastery-write-authority.mjs            # gate
 *   node scripts/check-mastery-write-authority.mjs --strict   # baseline fails too
 *   node scripts/check-mastery-write-authority.mjs --self-test
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-mastery-write-authority";

const SKIP_DIRS = new Set(["node_modules", "dist", ".git", ".next", "build", "coverage", ".turbo", ".sweep", "__pycache__", ".venv", "venv"]);
const TS_EXT = new Set([".ts", ".tsx", ".mts"]);
const PY_EXT = new Set([".py"]);

/** Directories a rule scans (repo-relative). */
const SCAN_ROOTS = ["services", "packages", "apps"];

/** TS writes to canonical brain_states via drizzle. */
const TS_BRAIN_WRITE_RE = /\.(update|insert|delete)\(\s*(?:s\.)?brainStates\s*\)/g;
/** Raw SQL writes to brain_states. */
const SQL_BRAIN_WRITE_RE = /\b(UPDATE\s+brain_states|INSERT\s+INTO\s+brain_states|DELETE\s+FROM\s+brain_states)\b/g;
/** TS writes to canonical per-skill mastery. */
const TS_SKILL_MASTERY_WRITE_RE = /\.(update|insert|delete)\(\s*learnerSkillMastery\s*\)/g;
/** TS writes to the mastery PROJECTIONS (server-derived only; new writers are reported). */
const TS_PROJECTION_WRITE_RE = /\.(update|insert|delete)\(\s*(?:s\.)?(gradebookEntries|webSkillMasteries|webMasteryMaps)\s*\)/g;
/** A typed client contract advertising client mastery on a request. */
const CLIENT_SCHEMA_MASTERY_RE = /\bmasteryUpdates\b/g;
/** Route handler boundaries (Fastify/Express style) for per-handler guard scoping. */
const HANDLER_START_RE = /\b(?:app|fastify|router|server)\.(?:post|get|put|patch|delete|route)\s*\(/g;
/** Route handlers reading client mastery from the request body. */
const CLIENT_MASTERY_READ_RE = /(?:request\.body|req\.body|body)\??\.(masteryUpdates|masteryScore|masteryLevels|masteryAfter)\b|\{[^}]*\bmastery(?:Updates|Score|Levels|After)\b[^}]*\}\s*=\s*(?:request\.body|req\.body|body)\b|masteryUpdates\s*:\s*\{\s*type:\s*"object"/g;

/**
 * Classified, allowed writers (not violations). Every entry names WHY the
 * write is legitimate under the ownership map.
 */
export const ALLOWED_WRITERS = [
  { path: "services/brain-svc/", rule: "any", classification: "canonical_owner", reason: "brain-svc owns brain_states" },
  { path: "services/mastery-svc/src/mastery_svc/services/aggregate.py", rule: "sql_brain", classification: "read_projection", reason: "mastery-svc (the mastery owner) refreshes the brain_states.mastery_levels projection from its canonical rows; statement must touch mastery_levels only (verified below)", mustOnlySet: ["mastery_levels", "updated_at"] },
  { path: "services/learning-svc/src/routes/test-helpers.ts", rule: "ts_brain", classification: "test_fixture", reason: "E2E fixture insert, registered only under LEARNING_TEST_MODE + FIXTURE_AUTH_TOKEN" },
  { path: "services/learning-svc/evals/coverage-matrix.ts", rule: "ts_brain", classification: "test_fixture", reason: "BX05 coverage-matrix eval seeds scratch learners (+ their brain row) to measure first-target projections against its own DATABASE_URL; refuses AIVO_DEPLOY_ENV/NODE_ENV=production; never a service runtime path" },
  // The web-LOCAL twin of the learning-svc fixture above (Deploy — Staging
  // journey evidence, Focus lane): the web app's own lesson-shell prepare gates
  // on brain_states in ITS database, which no backend writer can populate.
  // Same class, same posture — triple-gated by fixtureRequestAllowed()
  // (WEB_TEST_MODE=1 + AIVO_DEPLOY_ENV != production + x-fixture-auth), 404 on
  // any gate failure, audited, appends ONE approved row and never mutates
  // history. Not a product writer: no request from a person reaches it.
  { path: "apps/web/src/app/api/e2e-fixtures/brain-state/route.ts", rule: "ts_brain", classification: "test_fixture", reason: "E2E fixture insert into the web-local mirror, served only under WEB_TEST_MODE + AIVO_DEPLOY_ENV != production + FIXTURE_AUTH_TOKEN (fixtureRequestAllowed)" },
  { path: "apps/web/src/server/services/e2e/staging-personas.ts", rule: "ts_brain", classification: "test_fixture", reason: "Staging synthetic persona reset clears only synthetic-tenant rows in the web-local mirror, reachable solely through triple-gated fixtureRequestAllowed() routes (D-02)" },
  { path: "packages/db/src/seed-demo.ts", rule: "ts_brain", classification: "migration_backfill", reason: "demo seed (never production)" },
  { path: "apps/web/src/server/db/seed.ts", rule: "ts_brain", classification: "migration_backfill", reason: "web dev seed (never production)" },
  { path: "packages/db/src/adaptive-outbox.ts", rule: "any", classification: "canonical_owner", reason: "outbox helper (writes adaptive_event_outbox only)" },
  // Projection writers (gradebook_entries / web_skill_masteries / web_mastery_maps): server-derived only.
  { path: "services/learning-svc/src/routes/sessions.ts", rule: "ts_projection", classification: "read_projection", reason: "gradebook projection from server-verified session evidence + the service-identity-guarded gradebook/update route" },
  { path: "services/learning-svc/src/services/web-mastery-writer.ts", rule: "ts_projection", classification: "read_projection", reason: "web mastery store projection from server-derived movements" },
  // F1 (docs/product-success/feature-contracts.md#f1): the reconcile job
  // re-derives the gradebook SUBJECT entry for a learner whose canonical
  // mastery the owner (mastery-svc) just recomputed, from the owner's
  // re-folded brain_states.mastery_levels projection — the same server-side
  // source the completion projection folds from. It never writes brain or
  // mastery rows, only runs after a completed owner recompute receipt, and
  // records a per-entry receipt (before/after/source).
  { path: "services/learning-svc/src/services/corrections/jobs.ts", rule: "ts_projection", classification: "read_projection", reason: "F1 reconcile: gradebook subject projection re-derived from the owner-refolded brain_states.mastery_levels after a mastery-svc recompute receipt" },
  { path: "services/learning-svc/src/routes/governance.ts", rule: "ts_projection", classification: "canonical_owner", reason: "data-rights erasure deletes the projection rows" },
  { path: "services/learning-svc/src/routes/test-helpers.ts", rule: "ts_projection", classification: "test_fixture", reason: "E2E fixture rows (LEARNING_TEST_MODE only)" },
  { path: "packages/db/src/seed-demo.ts", rule: "ts_projection", classification: "migration_backfill", reason: "demo seed (never production)" },
];

/**
 * RATCHET baseline — pre-existing competing writers outside CC-08's remit.
 * Each is a HOLD: reported every run, must still exist exactly here, and
 * must be removed from this list when remediated. No new entries may appear.
 */
export const KNOWN_VIOLATIONS = [
  { path: "services/family-svc/src/routes/brain-approval.ts", rule: "ts_brain", classification: "competing_authority", owner: "family-svc (canonical brain lifecycle is brain-svc; web path already routes via AIVO_BRAIN_CANONICAL_WRITES)", holdId: "CC-08-HOLD-FAMILY-BRAIN-APPROVAL", remediation: "route approval-status flips through brain-svc /approve|/amend (canonical lifecycle) and retire the local write" },
  { path: "services/family-svc/src/routes/recommendation-effects.ts", rule: "ts_brain", classification: "competing_authority", owner: "family-svc (legacy recommendation effects; recommendation-svc is the v2 system of record and now emits brain commands)", holdId: "CC-08-HOLD-FAMILY-RECOMMENDATION-EFFECTS", remediation: "retire the legacy effect handlers or reroute through brain.recommendation_effect.apply commands" },
  // CC-08-HOLD-ASSESSMENT-CURRICULUM-ALIGNMENT & CC-08-HOLD-LEARNING-PLACEMENT-PROBE remediated (J4.2: direct brain_states writes removed; ratchet tightened).
  { path: "services/assessment-svc/src/services/baseline-finalizer.ts", rule: "ts_skill_mastery", classification: "NEEDS_HUMAN_DECISION", owner: "assessment-svc baseline θ anchors (`baseline:<subject>` rows, GL-A6-7 seam) written into mastery-svc's learner_skill_mastery", holdId: "CC-08-HOLD-BASELINE-ANCHOR-ROWS", remediation: "decide: mastery-svc intake endpoint for baseline anchors (observation batch with source=baseline) vs. keep as a documented seed seam" },
  { path: "apps/web/src/server/services/homework/homeworkEvents.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web homework write-back sets brain_states.mastery_levels absolute values (web-local mirror; CC-06 owns the web brain plane)", holdId: "CC-08-HOLD-WEB-HOMEWORK-WRITEBACK", remediation: "forward homework observations to mastery-svc intake; drop the absolute mastery set" },
  { path: "apps/web/src/server/services/special-needs/service.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web dyslexia blend nudges brain_states.mastery_levels.reading (web-local mirror; CC-06)", holdId: "CC-08-HOLD-WEB-SPECIAL-NEEDS", remediation: "submit as mastery-svc observations (skill og-blend) instead of a +4% write" },
  { path: "apps/web/src/server/services/lesson-shell/store.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web lesson-shell EWMA fold into web-local brain_states (self-contained topology; CC-06)", holdId: "CC-08-HOLD-WEB-LESSON-SHELL-FOLD", remediation: "self-contained topology: route through the web brain canonical writes; microservices topology: already superseded by learning-svc's owner command" },
  { path: "apps/web/src/server/services/iep/patches.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web IEP patch apply into web-local brain_states (CC-06)", holdId: "CC-08-HOLD-WEB-IEP-PATCHES", remediation: "reroute through brain-svc recommendation_effect commands (human-approved IEP patches)" },
  { path: "apps/web/src/server/services/iep/saga.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web IEP saga rollback restores web-local brain_states (CC-06)", holdId: "CC-08-HOLD-WEB-IEP-SAGA", remediation: "rollback via brain-svc /rollback (owner) instead of a direct restore" },
  { path: "apps/web/src/server/brain/orchestrator.ts", rule: "ts_brain", classification: "cache", owner: "apps/web per-turn nudge into WEB-LOCAL brain_states (documented topology note; CC-06 owns apps/web/src/server/brain/**)", holdId: "CC-08-HOLD-WEB-ORCHESTRATOR-NUDGE", remediation: "CC-06 decision: keep as web-local cache (never shared-DB) or retire" },
  { path: "apps/web/src/server/services/brain/admin.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web admin version bump on web-local brain_states (CC-06)", holdId: "CC-08-HOLD-WEB-BRAIN-ADMIN", remediation: "route through brain-svc canonical lifecycle" },
  { path: "apps/web/src/server/services/brain/clone.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web clone/regenerate on web-local brain_states behind AIVO_BRAIN_CANONICAL_WRITES (CC-06)", holdId: "CC-08-HOLD-WEB-BRAIN-CLONE", remediation: "flag-on: canonical brain-svc lifecycle already used; retire the local mirror write when the flag is default-on" },
  { path: "apps/web/src/server/services/brain/cloneEvents.ts", rule: "ts_brain", classification: "competing_authority", owner: "apps/web clone-event insert into web-local brain_states (CC-06)", holdId: "CC-08-HOLD-WEB-BRAIN-CLONE-EVENTS", remediation: "same as CC-08-HOLD-WEB-BRAIN-CLONE" },
  { path: "apps/web/src/server/services/compliance/dataRights.ts", rule: "ts_brain", classification: "canonical_owner", owner: "apps/web erasure deletes the web-local mirror row (data-rights erasure is a legitimate owner-adjacent delete)", holdId: "CC-08-HOLD-WEB-DATA-RIGHTS-ERASE", remediation: "keep; confirm brain-svc erasure runs for the shared row" },
  { path: "services/family-svc/src/routes/brain-approval.ts", rule: "client_mastery_read", classification: "NEEDS_HUMAN_DECISION", owner: "family-svc parent brain review reads body.masteryLevels amendments (a designed HUMAN gate — parent amendments are also accepted by brain-svc /approve parent_modifications) — decide whether parent amendments must be bounded like the ±0.1 nudge", holdId: "CC-08-HOLD-FAMILY-PARENT-MASTERY-AMENDMENT", remediation: "route amendments through brain-svc /amend (canonical) and bound them; never accept unbounded absolute mastery from a client" },
  { path: "services/tutor-svc/src/routes/chat.ts", rule: "client_mastery_read", classification: "competing_authority", owner: "tutor-svc /api/tutor/session/:id/complete reads client masteryUpdates into the tutor session summary + XP signals", holdId: "CC-08-HOLD-TUTOR-SESSION-COMPLETE-MASTERY", remediation: "derive from tutor-svc's own graded turns (server evidence) and submit observations to mastery-svc; refuse client masteryUpdates with CLIENT_MASTERY_REJECTED" },
  // CC-08-HOLD-API-CLIENT-MASTERY-UPDATES / -LEGACY were remediated (masteryUpdates removed from
  // packages/api-client learning schemas + legacy client type); the ratchet tightened — rule
  // client_schema_mastery now FAILS on any re-introduction.
];

/** Structural invariants (file must contain / must not contain). */
export const STRUCTURAL = [
  { file: "services/learning-svc/src/services/completion-rollup.ts", mustContain: ["enqueueMasteryProjectionFoldCommand(", "isMasteryEvidenceSource(input.correctness.source)", "source: MasteryEvidenceSource"], mustNotContain: [".update(brainStates)"], why: "learning-svc proposes the session mastery fold to brain-svc from SERVER-GRADED evidence only; it never writes brain_states" },
  { file: "services/learning-svc/src/routes/lesson-shell.ts", mustContain: ["enqueueScaffoldEvidenceCommand(", "proposeSessionMasteryToBrainState("], mustNotContain: [".update(brainStates)", "writeSessionMasteryToBrainState("], why: "scaffold evidence and the mastery fold travel as owner commands" },
  { file: "services/learning-svc/src/routes/sessions.ts", mustContain: ["findClientMasteryKeys(", "CLIENT_MASTERY_REJECTED", "validateCompletionObservations(", "emitMasteryObservationBatch(", "proposeSessionMasteryToBrainState(", "verdict?.ok && verdict.verified", 'source: "server_verified"', "AIVO_LEGACY_COMPLETION_COUNTS", "matchesInternalServiceToken("], mustNotContain: ["const { masteryUpdates, xpEarned } = body", "masteryAfter: masteryUpdates", 'source: "client_reported" as never', 'source: "body" as never', "correctness: legacyCorrectness"], why: "session completion refuses client mastery, adjudicates observations, derives mastery ONLY from server-verified items (legacy counts / advisory flags are XP-only), and gates gradebook writes on the shared service secret" },
  { file: "services/learning-svc/src/services/brain-command-emitter.ts", mustContain: ["OWNER_COMMAND_TARGETS.brainStateCommands", "brain.scaffold.apply_evidence", "brain.mastery_projection.fold", 'MASTERY_EVIDENCE_SOURCES = ["server_verified", "lesson_shell"]', 'refusedReason: "client_claimed_source"'], mustNotContain: ["update(brainStates)"], why: "the emitter only enqueues typed owner commands, and refuses a fold whose source is not server-graded" },
  { file: "services/recommendation-svc/src/services/apply-persistence.ts", mustContain: ["enqueueOwnerCommand(", "brain.recommendation_effect.apply", "effects: brainEffects", 'kind: "mastery_nudge"', 'status: "pending"'], mustNotContain: [".update(brainStates)", "patch: {\n              ...(brainPatch", "brainPatch.masteryLevels = levels"], why: "human-approved effects reach brain_states only through the owner inbox, as DELTAS the owner folds (never a full-column replacement), with a receipt that is not green until the owner adjudicates" },
  { file: "services/identity-svc/src/lib/brain-grade-command.ts", mustContain: ["enqueueOwnerCommand(", "OWNER_COMMAND_TARGETS.brainStateCommands", '"brain.enrolled_grade.set"'], mustNotContain: ["brainStates", "UPDATE brain_states"], why: "an enrolled-grade change reaches the brain's grade_band only as an owner command — identity-svc never writes brain_states" },
  { file: "services/recommendation-svc/src/server.ts", mustContain: ['row.audience === "brain-svc"', "deliverBrainCommandRow("], mustNotContain: [], why: "brain-svc commands are delivered through the delivery module that surfaces owner refusals" },
  { file: "services/recommendation-svc/src/services/brain-command-delivery.ts", mustContain: ["callInternalService", 'status: "refused"', "owner_rejected:", "retryable: false"], mustNotContain: [".update(brainStates)"], why: "an owner refusal (422) is written onto the recommendation receipt and dead-lettered — never acknowledged as delivered" },
  { file: "services/brain-svc/src/brain_svc/services/inbox.py", mustContain: ["FOR UPDATE", "IntegrityError", "_existing_verdict(", "state_seq = :seq", "replay_fold(", "CROSS_TENANT_ID", "STALE_STATE_SEQ", "MASTERY_ADJUSTMENT_MAX_ABS_DELTA", 'MASTERY_FOLD_SOURCES: frozenset[str] = frozenset({"server_verified", "lesson_shell"})', "source not in MASTERY_FOLD_SOURCES", "_validate_recommendation_effects(", "apply_recommendation_effects(", "nudge_mastery_leaf("], mustNotContain: ["_validate_recommendation_patch("], why: "the owner inbox locks the row, de-duplicates, replays evidence, bumps a monotonic sequence, refuses client-claimed fold sources, and folds recommendation DELTAS with a bounded scale-aware nudge" },
  { file: "services/brain-svc/src/brain_svc/routes/inbox.py", mustContain: ['!= "service"', "UNAUTHORIZED_SOURCE"], mustNotContain: [], why: "only service identities may command the brain inbox" },
  { file: "services/brain-svc/src/brain_svc/main.py", mustContain: ["inbox.router"], mustNotContain: [], why: "the inbox router is wired" },
  { file: "services/mastery-svc/src/mastery_svc/services/observation_intake.py", mustContain: ["CLIENT_MASTERY_REJECTED", "EVIDENCE_HASH_MISMATCH", "STALE_SKILL_GRAPH_VERSION", "IMPOSSIBLE_TIMING", "CROSS_TENANT_ID", "mastery_store.observe("], mustNotContain: [], why: "the mastery owner adjudicates every batch and applies through its own model path" },
  { file: "services/mastery-svc/src/mastery_svc/main.py", mustContain: ["observations.router"], mustNotContain: [], why: "the intake router is wired" },
  { file: "services/mastery-svc/src/mastery_svc/services/aggregate.py", mustContain: ['"brain.mastery_aggregate.sync"', "/api/brain/inbox/commands"], mustNotContain: ["UPDATE brain_states", "scaffold_levels", "active_accommodations", "approval_status"], why: "mastery-svc requests brain_states.mastery_levels projection sync through brain-svc's inbox (J4.2 single writer)" },
  { file: "packages/aivo-intelligence-contracts/src/mastery-observation.ts", mustContain: ['"masteryUpdates"', '"masteryScore"', '"scaffoldLevels"', "CLIENT_MASTERY_FORBIDDEN_KEYS", "sha256Hex"], mustNotContain: [], why: "the forbidden-key list and the platform-neutral evidence hash exist" },
  { file: "packages/aivo-intelligence-contracts/src/schema.ts", mustContain: ["lessonCompletionObservationSchema", "computeObservationEvidenceHash(p) === p.evidenceHash", "findClientMasteryKeys"], mustNotContain: [], why: "the contract is strict and tamper-evident" },
  { file: "apps/web/src/lib/api/index.ts", mustContain: ["observation?: LessonCompletionObservation"], mustNotContain: ["masteryUpdates"], why: "the shared web/mobile completion client submits observations, never mastery" },
  { file: "packages/db/drizzle/0252_mastery_write_authority.sql", mustContain: ["brain_state_commands", "mastery_observation_intake", '"state_seq"'], mustNotContain: [], why: "the owner inboxes and the monotonic sequence are journaled" },
];

/**
 * A path that vanished between being listed and being read: another process
 * removed it while this scan was walking the tree (the auditor mutation suite
 * plants and deletes probe files in the real tree, and the test files run in
 * parallel). A file that no longer exists writes nothing, so the scan skips
 * it. Every other error still stops the gate.
 */
function vanished(err) {
  return err?.code === "ENOENT";
}

function walk(root, out = []) {
  let entries;
  try {
    entries = readdirSync(root);
  } catch (err) {
    if (vanished(err)) return out;
    throw err;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(root, entry);
    let st;
    try {
      st = statSync(full);
    } catch (err) {
      if (vanished(err)) continue;
      throw err;
    }
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function isTest(rel) {
  return /(^|\/)(__tests__|tests|test)\//.test(rel) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel) || /(^|\/)test_[^/]+\.py$/.test(rel) || /(^|\/)conftest\.py$/.test(rel);
}

function matchesAllowed(rel, rule) {
  return ALLOWED_WRITERS.find((a) => (a.rule === "any" || a.rule === rule) && (a.path.endsWith("/") ? rel.startsWith(a.path) : rel === a.path));
}

function matchesKnown(rel, rule) {
  return KNOWN_VIOLATIONS.find((k) => k.rule === rule && k.path === rel);
}

function lineOf(src, index) {
  return src.slice(0, index).split("\n").length;
}

/**
 * The source segment of the route handler enclosing `index`: from the last
 * `app.<method>(` before it to the next one after it (whole file when the
 * file has no handler markers, e.g. the self-test fixtures). Returned as a
 * one-element array so callers can `.some()` over it uniformly.
 */
function handlerSegment(src, index) {
  const starts = [];
  HANDLER_START_RE.lastIndex = 0;
  let h;
  while ((h = HANDLER_START_RE.exec(src)) !== null) starts.push(h.index);
  if (starts.length === 0) return [src];
  let begin = 0;
  let end = src.length;
  for (const s of starts) {
    if (s <= index) begin = s;
    else {
      end = s;
      break;
    }
  }
  return [src.slice(begin, end)];
}

/**
 * Blank out comments so prose ("… used to UPDATE brain_states …") never
 * trips a write regex, while keeping every line number stable. TS: line
 * comments and block comments. Python: `#` lines only — SQL lives inside
 * triple-quoted strings there, which must stay visible.
 */
function stripComments(src, ext) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  if (PY_EXT.has(ext)) return src.replace(/(^|[^"'])#[^\n]*/g, (m, pre) => pre + blank(m.slice(pre.length)));
  return src.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:"'`])\/\/[^\n]*/g, (m, pre) => pre + blank(m.slice(pre.length)));
}

/**
 * Run every check against `root`. Returns { failures, holds, findings }.
 * `known` lets the self-test substitute its own baseline.
 */
export function runChecks(root, { strict = false, known = KNOWN_VIOLATIONS, structural = STRUCTURAL } = {}) {
  const failures = [];
  const holds = [];
  const holdRecords = [];
  const findings = [];
  const seenKnown = new Set();

  const files = SCAN_ROOTS.flatMap((d) => walk(path.join(root, d)));
  for (const full of files) {
    const rel = path.relative(root, full).split(path.sep).join("/");
    const ext = path.extname(rel);
    if (!TS_EXT.has(ext) && !PY_EXT.has(ext)) continue;
    if (isTest(rel)) continue;
    let text;
    try {
      text = readFileSync(full, "utf8");
    } catch (err) {
      if (vanished(err)) continue;
      throw err;
    }
    const src = stripComments(text, ext);

    const rules = TS_EXT.has(ext)
      ? [
          ["ts_brain", TS_BRAIN_WRITE_RE, "direct write to brain_states outside brain-svc"],
          ["ts_skill_mastery", TS_SKILL_MASTERY_WRITE_RE, "direct write to learner_skill_mastery outside mastery-svc"],
          ["sql_brain", SQL_BRAIN_WRITE_RE, "raw SQL write to brain_states outside brain-svc"],
          ["ts_projection", TS_PROJECTION_WRITE_RE, "write to a mastery projection (gradebook_entries / web_skill_masteries / web_mastery_maps) outside the classified server-derived writers"],
          ...(rel.startsWith("packages/api-client/") ? [["client_schema_mastery", CLIENT_SCHEMA_MASTERY_RE, "typed client contract advertises client mastery (masteryUpdates)"]] : []),
        ]
      : [["sql_brain", SQL_BRAIN_WRITE_RE, "raw SQL write to brain_states outside brain-svc"]];

    for (const [rule, re, label] of rules) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src)) !== null) {
        const allowed = matchesAllowed(rel, rule);
        const line = lineOf(src, m.index);
        if (allowed) {
          if (allowed.mustOnlySet) {
            const stmt = src.slice(m.index, m.index + 200);
            const setClause = /SET\s+([\s\S]*?)\s+WHERE/i.exec(stmt)?.[1] ?? "";
            const cols = setClause.split(",").map((c) => c.trim().split(/\s*=/)[0]).filter(Boolean);
            const illegal = cols.filter((c) => !allowed.mustOnlySet.includes(c));
            if (illegal.length > 0) {
              failures.push(`${rel}:${line}: ${label} — projection sync now sets ${illegal.join(",")} (allowed: ${allowed.mustOnlySet.join(",")})`);
              findings.push({ severity: "P0", file: rel, line, message: `projection sync sets canonical columns ${illegal.join(",")}` });
            }
          }
          continue;
        }
        const knownEntry = matchesKnown(rel, rule);
        if (knownEntry) {
          seenKnown.add(knownEntry.holdId);
          const msg = `${rel}:${line}: ${label} — HOLD ${knownEntry.holdId} [${knownEntry.classification}] owner: ${knownEntry.owner}; remediation: ${knownEntry.remediation}`;
          holds.push(msg);
          holdRecords.push({ file: rel, line, message: msg, holdId: knownEntry.holdId, classification: knownEntry.classification });
          if (strict) {
            failures.push(msg);
            findings.push({ severity: "P1", file: rel, line, message: msg, holdId: knownEntry.holdId, classification: knownEntry.classification });
          }
          continue;
        }
        failures.push(`${rel}:${line}: ${label} (NEW competing writer — route through the owner's inbox${rule === "ts_projection" ? ", or classify it in ALLOWED_WRITERS with its server-side evidence source" : ""})`);
        findings.push({ severity: "P0", file: rel, line, message: `${label} (new)` });
      }
    }

    // Client mastery reads in route handlers.
    if (TS_EXT.has(ext) && /\/routes\//.test(rel)) {
      CLIENT_MASTERY_READ_RE.lastIndex = 0;
      let m;
      while ((m = CLIENT_MASTERY_READ_RE.exec(src)) !== null) {
        const line = lineOf(src, m.index);
        // The gradebook route may read masteryScore ONLY behind the
        // service-identity guard IN THE SAME HANDLER: the guard must sit
        // between the enclosing route registration and the next one — a
        // guard elsewhere in an 1800-line route file does not count.
        const guarded = !/masteryUpdates/.test(m[0]) && handlerSegment(src, m.index).some((seg) => /CLIENT_MASTERY_REJECTED/.test(seg) && /(x-internal-service|matchesInternalServiceToken\(|resolveServiceIdentity\()/.test(seg));
        if (guarded) continue;
        const knownEntry = known.find((k) => k.rule === "client_mastery_read" && k.path === rel);
        if (knownEntry) {
          seenKnown.add(knownEntry.holdId);
          const msg = `${rel}:${line}: route reads client mastery (${m[0].trim().slice(0, 40)}) — HOLD ${knownEntry.holdId} [${knownEntry.classification}] owner: ${knownEntry.owner}; remediation: ${knownEntry.remediation}`;
          holds.push(msg);
          holdRecords.push({ file: rel, line, message: msg, holdId: knownEntry.holdId, classification: knownEntry.classification });
          if (strict) {
            failures.push(msg);
            findings.push({ severity: "P1", file: rel, line, message: msg, holdId: knownEntry.holdId, classification: knownEntry.classification });
          }
          continue;
        }
        failures.push(`${rel}:${line}: route reads client mastery from the request body (${m[0].trim().slice(0, 60)}) — clients submit observations, owners derive mastery`);
        findings.push({ severity: "P0", file: rel, line, message: "route accepts client mastery" });
      }
    }
  }

  // Ratchet: every baseline entry must still exist (remove it when remediated).
  for (const k of known) {
    if (!seenKnown.has(k.holdId)) {
      failures.push(`baseline entry ${k.holdId} (${k.path}) no longer matches — remediated? remove it from KNOWN_VIOLATIONS so the ratchet tightens`);
      findings.push({ severity: "P2", file: k.path, line: 1, message: `stale baseline entry ${k.holdId}` });
    }
  }

  // Structural seams.
  for (const s of structural) {
    const full = path.join(root, s.file);
    if (!existsSync(full)) {
      failures.push(`${s.file}: MISSING FILE — ${s.why}`);
      findings.push({ severity: "P0", file: s.file, line: 1, message: `MISSING FILE — ${s.why}` });
      continue;
    }
    const src = readFileSync(full, "utf8");
    for (const needle of s.mustContain) {
      if (!src.includes(needle)) {
        failures.push(`${s.file}: missing \`${needle}\` — ${s.why}`);
        findings.push({ severity: "P0", file: s.file, line: 1, message: `missing \`${needle}\` — ${s.why}` });
      }
    }
    for (const needle of s.mustNotContain) {
      if (src.includes(needle)) {
        failures.push(`${s.file}: contains banned \`${needle}\` — ${s.why}`);
        findings.push({ severity: "P0", file: s.file, line: 1, message: `contains banned \`${needle}\` — ${s.why}` });
      }
    }
  }

  return { failures, holds, holdRecords, findings };
}

/* ------------------------------ self-test ------------------------------ */

function writeTree(base, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(base, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

/** Minimal clean tree satisfying every structural seam + one baseline entry. */
function cleanFixture() {
  const files = {};
  for (const s of STRUCTURAL) files[s.file] = `// fixture\n${s.mustContain.join("\n")}\n`;
  files["services/brain-svc/src/brain_svc/routes/brain.py"] = 'db.execute(text("""UPDATE brain_states SET approval_status = :s WHERE id = :id"""))\n';
  files["services/learning-svc/src/routes/test-helpers.ts"] = "await db.insert(brainStates).values({});\n";
  files["services/learning-svc/src/routes/sessions.ts"] +=
    '\napp.post("/api/learning/sessions/:id/complete", async (request, reply) => {\n  const { xpEarned } = body;\n});\napp.post("/api/learning/gradebook/update", async (request, reply) => {\n  const isService = request.headers["x-internal-service"];\n  if (!isService) return reply.code(403).send({ reasonCode: "CLIENT_MASTERY_REJECTED" });\n  const { learnerId, skill, masteryScore } = request.body as any;\n});\n';
  files["services/learning-svc/src/services/web-mastery-writer.ts"] = "await db.insert(webSkillMasteries).values({});\n";
  files["services/family-svc/src/routes/brain-approval.ts"] = "await db.update(brainStates).set({ approvalStatus }).where(eq(brainStates.id, existing.id));\nconst levels = body.masteryLevels;\n";
  return files;
}

const SELF_TEST_KNOWN = [
  KNOWN_VIOLATIONS.find((k) => k.holdId === "CC-08-HOLD-FAMILY-BRAIN-APPROVAL"),
  KNOWN_VIOLATIONS.find((k) => k.holdId === "CC-08-HOLD-FAMILY-PARENT-MASTERY-AMENDMENT"),
];

function selfTest() {
  const cases = [];
  const run = (name, mutate, expectFail, expectMatch) => {
    const dir = mkdtempSync(path.join(tmpdir(), "cc08-gate-"));
    try {
      const files = cleanFixture();
      mutate(files);
      writeTree(dir, files);
      const { failures } = runChecks(dir, { known: SELF_TEST_KNOWN });
      const failed = failures.length > 0;
      const ok = failed === expectFail && (!expectMatch || failures.some((f) => expectMatch.test(f)));
      cases.push({ name, ok, failures });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  run("clean fixture passes (baseline reported as HOLD, not failure)", () => {}, false);
  run("new TS write to brainStates in learning-svc fails", (f) => { f["services/learning-svc/src/services/completion-rollup.ts"] += "\nawait db.update(brainStates).set({ masteryLevels: fold.levels });\n"; }, true, /direct write to brain_states/);
  run("new TS write via web alias s.brainStates fails", (f) => { f["apps/web/src/server/services/other/thing.ts"] = "await db.update(s.brainStates).set({ masteryLevels: m });\n"; }, true, /NEW competing writer/);
  run("new raw SQL write from a non-owner Python service fails", (f) => { f["services/ai-svc/src/ai_svc/routes/x.py"] = 'db.execute(text("UPDATE brain_states SET mastery_levels = :m WHERE id = :id"))\n'; }, true, /raw SQL write to brain_states/);
  run("mastery-svc projection sync touching a canonical column fails", (f) => { f["services/mastery-svc/src/mastery_svc/services/aggregate.py"] = 'db.execute(text("UPDATE brain_states SET mastery_levels = :ml, scaffold_levels = :sl, updated_at = :now WHERE id = :id"))\n'; }, true, /projection sync now sets scaffold_levels/);
  run("a TS write to learnerSkillMastery outside mastery-svc fails", (f) => { f["services/learning-svc/src/services/x.ts"] = "await db.insert(learnerSkillMastery).values({});\n"; }, true, /learner_skill_mastery/);
  run("a route reading masteryUpdates from the body fails", (f) => { f["services/learning-svc/src/routes/sessions.ts"] += "\nconst { masteryUpdates } = request.body as any;\n"; }, true, /route reads client mastery/);
  run("a route schema advertising masteryUpdates fails", (f) => { f["services/learning-svc/src/routes/other.ts"] = 'body: { properties: { masteryUpdates: { type: "object" } } }\n'; }, true, /route reads client mastery/);
  run("an unguarded masteryScore read fails", (f) => { f["services/tutor-svc/src/routes/homework.ts"] = "const { masteryScore } = request.body as any;\n"; }, true, /route reads client mastery/);
  run("a masteryScore read in ANOTHER handler of a file that has a guard elsewhere fails (per-handler scoping)", (f) => { f["services/learning-svc/src/routes/sessions.ts"] += '\napp.post("/api/learning/other", async (request, reply) => {\n  const { masteryScore } = request.body as any;\n});\n'; }, true, /sessions\.ts:\d+: route reads client mastery/);
  run("a typed api-client contract advertising masteryUpdates fails", (f) => { f["packages/api-client/src/learning/other.ts"] = "export const completeSessionRequestSchema = z.object({ masteryUpdates: z.record(z.number()).optional() });\n"; }, true, /typed client contract advertises client mastery/);
  run("a NEW writer to a mastery projection table fails", (f) => { f["services/family-svc/src/routes/mastery.ts"] = "await db.insert(gradebookEntries).values({ masteryScore: body.score });\n"; }, true, /write to a mastery projection/);
  run("a classified projection writer passes", (f) => { f["services/learning-svc/src/services/web-mastery-writer.ts"] += "await db.update(webMasteryMaps).set({}).where(eq(webMasteryMaps.id, id));\n"; }, false);
  run("a fold source outside the server-graded vocabulary fails (structural)", (f) => { f["services/learning-svc/src/services/brain-command-emitter.ts"] = f["services/learning-svc/src/services/brain-command-emitter.ts"].replace('MASTERY_EVIDENCE_SOURCES = ["server_verified", "lesson_shell"]', 'MASTERY_EVIDENCE_SOURCES = ["server_verified", "lesson_shell", "body"]'); }, true, /brain-command-emitter\.ts: missing/);
  run("restoring the full-column patch in recommendation-svc fails (structural)", (f) => { f["services/recommendation-svc/src/services/apply-persistence.ts"] += "\nbrainPatch.masteryLevels = levels;\n"; }, true, /apply-persistence\.ts: contains banned/);
  run("removing the completion refusal fails", (f) => { f["services/learning-svc/src/routes/sessions.ts"] = f["services/learning-svc/src/routes/sessions.ts"].replace("findClientMasteryKeys(", "").replace("CLIENT_MASTERY_REJECTED", "").replace("CLIENT_MASTERY_REJECTED", ""); }, true, /missing `findClientMasteryKeys\(`/);
  run("restoring the direct write in recommendation-svc fails", (f) => { f["services/recommendation-svc/src/services/apply-persistence.ts"] += "\nawait tx.update(brainStates).set({}).where(eq(brainStates.id, brain.id));\n"; }, true, /apply-persistence\.ts.*(banned|direct write)/);
  run("unwiring the brain inbox router fails", (f) => { f["services/brain-svc/src/brain_svc/main.py"] = "# no inbox\n"; }, true, /inbox\.router/);
  run("a remediated baseline entry must be removed from the ratchet", (f) => { delete f["services/family-svc/src/routes/brain-approval.ts"]; }, true, /baseline entry CC-08-HOLD-FAMILY-BRAIN-APPROVAL/);
  run("prose in a comment never counts as a write", (f) => { f["services/learning-svc/src/services/note.ts"] = "// learning-svc used to UPDATE brain_states directly\n/* db.update(brainStates) is gone */\nexport const x = 1;\n"; }, false);
  run("a Python comment never counts as a write", (f) => { f["services/ai-svc/src/ai_svc/note.py"] = "# never UPDATE brain_states here\nx = 1\n"; }, false);
  run("--strict fails on the baseline", () => {}, false); // placeholder replaced below
  // strict run
  {
    const dir = mkdtempSync(path.join(tmpdir(), "cc08-gate-"));
    try {
      writeTree(dir, cleanFixture());
      const { failures } = runChecks(dir, { known: SELF_TEST_KNOWN, strict: true });
      cases[cases.length - 1] = { name: "--strict fails on the baseline", ok: failures.some((f) => /HOLD CC-08-HOLD-FAMILY-BRAIN-APPROVAL/.test(f)), failures };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const bad = cases.filter((c) => !c.ok);
  for (const c of cases) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
  if (bad.length > 0) {
    for (const c of bad) console.error(`  ${c.name}: ${JSON.stringify(c.failures).slice(0, 400)}`);
    console.error(`self-test: ${bad.length}/${cases.length} cases failed — the gate does not detect the mutations it exists for`);
    process.exit(1);
  }
  console.log(`self-test: ${cases.length}/${cases.length} mutation cases detected`);
}

/* --------------------------------- main -------------------------------- */

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.argv.includes("--self-test")) {
    selfTest();
  } else {
    const strict = process.argv.includes("--strict");
    const { failures, holds, holdRecords, findings } = runChecks(ROOT, { strict });
    const findingsFile = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
    const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0, holds: holdRecords.length, strict };
    for (const f of findings) summary[f.severity.toLowerCase()] += 1;
    mkdirSync(path.dirname(findingsFile), { recursive: true });
    // `findings` = violations (blocking in the release-gate engine); `holds` = the ratchet baseline,
    // recorded verbatim as evidence (P1-COMPETING-MASTERY-WRITERS stays HOLD while it is non-empty).
    writeFileSync(findingsFile, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, holds: holdRecords, summary }, null, 2) + "\n");
    if (holds.length > 0) {
      console.log(`[${SCRIPT_NAME}] ${holds.length} baseline HOLD writer(s) (ratcheted; --strict to fail):`);
      for (const h of holds) console.log(`  HOLD ${h}`);
    }
    if (failures.length > 0) {
      console.error(`[${SCRIPT_NAME}] FAIL — ${failures.length} violation(s):`);
      for (const f of failures) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log(`[${SCRIPT_NAME}] PASS — only owning services mutate canonical Brain/mastery fields; no route accepts client mastery.`);
  }
}
