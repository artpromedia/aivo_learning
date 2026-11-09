#!/usr/bin/env node
/**
 * check-iep-canonical-plane.mjs
 *
 * Blocking gates for the canonical IEP platform
 * (docs/iep-platform/CANONICAL_OWNERSHIP.md). One data plane, one writer,
 * measurement-grade progress, no fabricated money, no engagement-as-progress,
 * no hidden chain-of-thought.
 *
 * Rules:
 *   (A) ONE CANONICAL WRITER — P0
 *       No file outside services/iep-svc/ and packages/db/ may import the
 *       sped-iep-* schema modules or reference sped_* tables in SQL/drizzle
 *       calls. Evidence producers integrate via iep-svc APIs or the event
 *       spine, never by direct table access.
 *   (B) NO SUBSTRING GOAL MAPPING — P0 (new code) / P2 (legacy burn-down)
 *       `.includes(` / `.indexOf(` / `startsWith(` over goal/subject/domain
 *       strings in goal-matching code. Exact skill/goal-id links are the only
 *       sanctioned mapping (services/iep-svc/src/domain/progress/linkage.ts).
 *   (C) NO ENGAGEMENT-AS-PROGRESS — P0 (new code) / P2 (legacy burn-down)
 *       XP / streak / session-duration / message-count / login identifiers
 *       may not appear in code that writes goal observations or progress.
 *   (D) NO FIXED REIMBURSEMENT — P0
 *       No numeric dollar-per-minute/session literal multiplied into a
 *       claim/reimbursement/medicaid value. Claim math requires a configured
 *       fee schedule (billing subsystem), never a constant.
 *   (E) NO UNIVERSAL PROGRESS THRESHOLDS — P0 (new code) / P2 (legacy)
 *       Goal-status functions banding every goal at fixed percents
 *       (statusForPct / statusFromPct shapes). Thresholds live only inside a
 *       team-approved measurement plan's decision rule.
 *   (F) NO HIDDEN CHAIN-OF-THOUGHT — P0
 *       Agent turn storage and ai-svc turn routes must not persist
 *       scratchpad / chain-of-thought / raw reasoning columns or fields.
 *   (G) NO IEP TRAINING-DATA PATH — P0
 *       ml/, research-svc, and model-training code may not import IEP tables
 *       or contracts. IEP data is excluded from training by default.
 *
 * Legacy burn-down: the pre-cutover web Living IEP engine keeps its known
 * defects until per-tenant cutover retires it (DATA_MIGRATION_PLAN.md §7).
 * Those exact file paths are listed in LEGACY_BURNDOWN with the gate that
 * retires them; anything NOT on the list fails at P0.
 *
 * Exit non-zero on any P0. Output: "[P0] path:line  message".
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();

/** Known legacy defects awaiting cutover retirement — never extend this list. */
const LEGACY_BURNDOWN = new Set([
  "apps/web/src/server/services/iep/progressSync.ts", // substring matching + thresholds + mastery blend
  "apps/web/src/server/services/iep/service.ts", // statusForPct duplicate
  "apps/web/src/server/services/iep/recommendations.ts", // domain-equality matching
  "apps/web/src/server/services/iep/drafter.ts", // grounded-fallback domain cuts
  "services/brain-svc/src/brain_svc/jobs/iep_progress_sync.py", // global mastery→goal sync
  "services/family-svc/src/routes/iep.ts", // mastery-derived progress reads
  "packages/scoring/src/dape.ts", // keyword goal-text categorization
]);

/**
 * Rule H — legacy IEP-shaped writers must be allowlisted with a retirement
 * gate (design handoff S6/S8). The list is machine-readable so docs, CI and
 * this check share ONE source of truth.
 */
const LEGACY_WRITERS_ALLOWLIST = JSON.parse(
  readFileSync(join(ROOT, "scripts", "iep-legacy-writers.allowlist.json"), "utf8"),
);
const LEGACY_IEP_TABLE_RE = new RegExp(
  "\\b(" +
    LEGACY_WRITERS_ALLOWLIST.legacyTables.join("|") +
    "|" +
    LEGACY_WRITERS_ALLOWLIST.legacyTables.map((t) => t.replace(/_([a-z])/g, (_, c) => c.toUpperCase())).join("|") +
    ")\\b",
);
function legacyWriterAllowed(rel) {
  return LEGACY_WRITERS_ALLOWLIST.writers.some((w) => rel === w.path || rel.startsWith(w.path));
}

const SCAN_ROOTS = ["services", "apps", "packages", "ml", "scripts"];
const CODE_EXT = /\.(ts|tsx|mjs|cjs|js|py)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", ".next", "build", "coverage", ".turbo", "__pycache__", ".workspace-extras"]);

/** @type {{sev:string,file:string,line:number,msg:string}[]} */
const findings = [];

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* walk(full);
    else if (CODE_EXT.test(name)) yield full;
  }
}

function report(sev, file, line, msg) {
  findings.push({ sev, file, line, msg });
}

const isTest = (rel) =>
  /(\.|_)test\.|\.spec\.|__tests__|\/tests?\/|test-helpers|fixtures\.ts$|seed/.test(rel);

for (const rootDir of SCAN_ROOTS) {
  for (const file of walk(join(ROOT, rootDir))) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    if (rel === "scripts/check-iep-canonical-plane.mjs") continue;
    const inIepSvc = rel.startsWith("services/iep-svc/");
    const inDbPkg = rel.startsWith("packages/db/");
    const legacy = LEGACY_BURNDOWN.has(rel);
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const lines = text.split("\n");

    // The Scratch Pad drawing-canvas product legitimately persists strokes;
    // rule F targets AI reasoning persistence, not that product's name.
    const scratchPadProduct =
      rel.startsWith("packages/scratch-pad/") ||
      rel.endsWith("scratch-pad-events.ts") ||
      rel.includes("/scratch_pad");
    // AI/agent surfaces where reasoning persistence could actually occur.
    const aiSurface =
      inIepSvc ||
      rel.startsWith("services/ai-svc/") ||
      rel.startsWith("packages/iep-contracts/") ||
      /sped-iep-agent/.test(rel);

    lines.forEach((lineText, i) => {
      const n = i + 1;
      const trimmed = lineText.trim();
      if (
        trimmed.startsWith("//") ||
        trimmed.startsWith("*") ||
        trimmed.startsWith("/*") ||
        trimmed.startsWith("#")
      ) {
        return;
      }

      // (A) one canonical writer. Matches actual table stems only —
      // `sped_lead`, `sped_teacher`, `sped_workspace` are roles/surfaces.
      if (!inIepSvc && !inDbPkg && !rel.startsWith("scripts/")) {
        const tableRef =
          /from\s+["'].*schema\/sped-iep|spedIep[A-Z]\w*\b|\bsped_(idea_events|iep_plans|iep_versions|present_levels|goals|objectives|measurement_plans|goal_observations|progress_snapshots|progress_reports|accommodations|modifications|supplementary_aids|assistive_technology|service_prescriptions|service_deliveries|assessment_participation|placements|transition_plans|behavior_supports|esy_decisions|transportation|special_factors|meetings|meeting_participants|excusals|parent_participation_attempts|notices|prior_written_notices|consents|signatures|team_memberships|implementation_responsibilities|recommendations|recommendation_decisions|apply_sagas|compliance_packs|compliance_results|tasks|source_documents|document_extractions|migration_runs|migration_conflicts|migration_receipts|id_mappings|agent_sessions|agent_turns|agent_drafts|outbox|event_consumers)\b/;
        if (tableRef.test(lineText) && !isTest(rel)) {
          report("P0", rel, n, "sped_* canonical IEP table referenced outside services/iep-svc — one writer only (rule A)");
        }
      }

      // (H) one LEGAL-PLAN writer, legacy side (design handoff S6/S8;
      // red-team P0-06/P0-09): a write (insert/update/delete/upsert) that
      // touches a legacy IEP table outside the machine-readable allowlist
      // (scripts/iep-legacy-writers.allowlist.json) is a NEW unauthorized
      // writer. Listed paths must name the cutover gate that retires them.
      if (!inIepSvc && !inDbPkg && !rel.startsWith("scripts/") && !isTest(rel)) {
        const legacyTableRef = LEGACY_IEP_TABLE_RE.test(lineText);
        const writeVerb = /\.(insert|update|delete)\s*\(|\bINSERT\s+INTO\b|\bUPDATE\s+["'`]?iep_|\bDELETE\s+FROM\b|onConflictDoUpdate/i.test(lineText);
        if (legacyTableRef && writeVerb && !legacyWriterAllowed(rel)) {
          report("P0", rel, n, "legacy IEP table written outside scripts/iep-legacy-writers.allowlist.json — one legal-plan writer (rule H)");
        }
      }

      // (D) fixed reimbursement math
      if (/(medicaid|reimburs|claim(?:able|ed)?\b|billable)/i.test(lineText) && /\*\s*\d+(\.\d+)?\b|\d+(\.\d+)?\s*\*/.test(lineText) && /\$|dollar|amount|rate/i.test(lineText) && !isTest(rel)) {
        report("P0", rel, n, "constant reimbursement math near a claim/medicaid value — fee schedules only (rule D)");
      }

      // (F) hidden chain-of-thought persistence — scoped to AI/agent surfaces.
      if (
        aiSurface &&
        !scratchPadProduct &&
        /(scratchpad|chain[_-]?of[_-]?thought|raw[_-]?reasoning|hidden[_-]?thoughts)/i.test(lineText) &&
        /(column|text\(|jsonb|varchar|persist|insert|\.save|store\()/i.test(lineText) &&
        !isTest(rel)
      ) {
        report("P0", rel, n, "chain-of-thought/scratchpad persistence is structurally forbidden (rule F)");
      }
    });

    // File-scope heuristics -------------------------------------------------

    // (B) substring goal mapping: goal-matching code using string inclusion
    const goalMatchy = /(goal|iep)/i.test(rel) || /findGoalForSubject|goalForSubject|matchGoal/i.test(text);
    if (goalMatchy && !isTest(rel)) {
      lines.forEach((lineText, i) => {
        // Goal-identity strings only: `name`/`title` alone over-match UI
        // affordances (e.g. a fictional-pack banner testing pack.name).
        if (/(domain|subject|subj)\w*\s*(\.toLowerCase\(\))?\s*\.(includes|indexOf|startsWith)\(/.test(lineText) || /\.(includes)\(\s*(subj|domain)/.test(lineText)) {
          report(legacy ? "P2" : "P0", rel, i + 1, `substring goal matching${legacy ? " (legacy burn-down: retires at cutover)" : " — use exact goal-skill links (rule B)"}`);
        }
      });
    }

    // (C) engagement-as-progress: engagement identifiers in progress WRITERS.
    // Scoped to server-side code — clients render XP and goals side by side
    // legitimately; the invariant binds where observations are written. The
    // events registry and generated API clients catalog both vocabularies.
    const serverSide =
      (rel.startsWith("services/") || rel.startsWith("apps/web/src/server/")) &&
      !rel.startsWith("packages/");
    const writesProgress = /(iep_goal_progress|iepGoalProgress|GoalObservation|goal_observation|sped_goal_observations|current_progress)/i.test(text);
    if (serverSide && writesProgress && !isTest(rel) && !inDbPkg) {
      lines.forEach((lineText, i) => {
        if (/\b(xp|streak|badge|session[_-]?duration|message[_-]?count|login[_-]?count|time[_-]?in[_-]?product|engagement)\b/i.test(lineText)) {
          report(legacy ? "P2" : "P0", rel, i + 1, `engagement proxy in goal-progress code${legacy ? " (legacy burn-down)" : " — never IEP progress (rule C)"}`);
        }
        if (/MASTERY_UPDATED/.test(lineText) && /(insert|values|update|set)\b/i.test(text) && /iep/i.test(rel)) {
          report(legacy ? "P2" : "P0", rel, i + 1, `raw mastery events written as goal progress${legacy ? " (legacy burn-down)" : " — observations require explicit goal-skill links + measurement plans (rule C)"}`);
        }
      });
    }

    // (E) universal thresholds: fixed-percent goal-status banding
    if (/(statusForPct|statusFromPct)/.test(text) && !isTest(rel)) {
      lines.forEach((lineText, i) => {
        if (/(statusForPct|statusFromPct)/.test(lineText) && /(function|const|def)\s/.test(lineText)) {
          report(legacy ? "P2" : "P0", rel, i + 1, `universal percent-band goal status${legacy ? " (legacy burn-down)" : " — decision rules live in measurement plans (rule E)"}`);
        }
      });
    }

    // (G) training-data isolation
    if ((rel.startsWith("ml/") || rel.startsWith("services/research-svc/") || /training/i.test(rel)) && !isTest(rel)) {
      if (/(sped_[a-z_]+|iep_profiles|iep_goals|iep_documents|iep_evaluations|@aivo\/iep-contracts)/.test(text)) {
        const i = lines.findIndex((l) => /(sped_[a-z_]+|iep_profiles|iep_goals|iep_documents|iep_evaluations|@aivo\/iep-contracts)/.test(l));
        report("P0", rel, i + 1, "IEP data referenced in a training/research path — excluded from training by default (rule G)");
      }
    }
  }
}

const p0 = findings.filter((f) => f.sev === "P0");
const rest = findings.filter((f) => f.sev !== "P0");
for (const f of [...p0, ...rest]) {
  console.log(`[${f.sev}] ${f.file}:${f.line}  ${f.msg}`);
}
console.log(`\niep-canonical-plane: ${p0.length} P0, ${rest.length} legacy burn-down finding(s).`);
if (p0.length > 0) {
  console.error("FAIL: canonical-plane violations present.");
  process.exit(1);
}
