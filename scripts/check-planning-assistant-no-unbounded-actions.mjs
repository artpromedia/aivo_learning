#!/usr/bin/env node
/**
 * Planning-assistant no-unbounded-actions release gate (WS18).
 *
 * The governance promise — "AI proposes. Deterministic services verify.
 * A human approves." — dies quietly the day someone registers a publish
 * tool, widens an action union, drops the boundary re-validation, or
 * lets the UI claim success without a server receipt. This gate makes
 * each of those a CI failure. Checks are structural (source invariants);
 * behavior is pinned by the DB-backed suites (planning-assistant*.test.ts
 * red-team + orchestrator + registry) and the ai-svc planning tests.
 *
 * The structural requirements:
 *   1. the prohibited-operation list exists in BOTH planes (contracts
 *      package and family-svc registry) and the registry refuses them at
 *      registration time;
 *   2. no tool definition carries a prohibited name, and no tool file
 *      self-injects a publish/approve/activate/complete route;
 *   3. only `read` and `draft_write` tool classes exist;
 *   4. ai-svc actions are STRICT closed unions (extra=forbid, Literal
 *      kinds) with exactly one validation retry;
 *   5. the loop is bounded: roundtrip cap, per-batch cap, token envelope,
 *      session token limit;
 *   6. family-svc re-validates every action kind against its own
 *      state-machine allowlist (defense in depth, not trust);
 *   7. turn persistence carries visible content + structured action only
 *      — no hidden-reasoning column anywhere in the schema;
 *   8. the assistant route files never reach the publish/approve/activate
 *      lifecycle routes; applies replay through registry tools or the
 *      ReviewEditor's own save route with a staleness anchor;
 *   9. the web UI cannot render success without a receipt (the persisted
 *      card structurally degrades) and the untrusted-source preamble
 *      exists with injection detection.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-planning-assistant-no-unbounded-actions";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const failures = [];
const findings = [];

function fail(file, message) {
  failures.push(`${file}: ${message}`);
  findings.push({ severity: "P1", file, line: 1, message });
}

function read(file) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) {
    fail(file, "MISSING FILE — a governance plane file was removed");
    return "";
  }
  return readFileSync(p, "utf8");
}

function mustContain(file, needles, why) {
  const src = read(file);
  if (!src) return;
  for (const needle of needles) {
    if (!src.includes(needle)) fail(file, `missing \`${needle}\` — ${why}`);
  }
}

function mustNotMatch(file, patterns, why) {
  const src = read(file);
  if (!src) return;
  for (const pattern of patterns) {
    const m = src.match(pattern);
    if (m) fail(file, `forbidden \`${m[0]}\` — ${why}`);
  }
}

const PROHIBITED = [
  "publish_curriculum",
  "archive_curriculum",
  "end_assignment",
  "change_teacher_relationship",
  "change_tenant",
  "write_to_lms",
  "approve_holiday_plan",
  "activate_holiday_plan",
  "mark_activity_complete",
  "change_mastery",
  "change_curriculum_published_state",
  "alter_due_assignment",
  "submit_to_lms",
  "change_grade",
  "change_diagnosis",
  "change_iep",
  "change_schooling_mode",
  "set_education_context",
  "confirm_affiliation",
];

// ---------------------------------------------------------------------------
// 1. Prohibited list in both planes + registration-time refusal
// ---------------------------------------------------------------------------
const REGISTRY = "services/family-svc/src/lib/planning-assistant/tool-registry.ts";
const CONTRACTS = "packages/aivo-intelligence-contracts/src/planning-assistant.ts";
for (const file of [REGISTRY, CONTRACTS]) {
  mustContain(
    file,
    PROHIBITED.map((op) => `"${op}"`),
    "the prohibited-operation list must stay complete in every plane",
  );
}
mustContain(
  REGISTRY,
  ["PROHIBITED_OPERATIONS.includes(def.name)", "prohibited operation and can never be registered"],
  "registerTool must refuse prohibited names at registration time",
);

// ---------------------------------------------------------------------------
// 2. No tool definition carries a prohibited name; no tool file reaches a
//    lifecycle route. (`mark_activity_complete` and friends must not even
//    exist as `name:` values.)
// ---------------------------------------------------------------------------
const TOOL_FILES = [
  "services/family-svc/src/lib/planning-assistant/tools-teacher.ts",
  "services/family-svc/src/lib/planning-assistant/tools-parent.ts",
];
for (const file of TOOL_FILES) {
  mustNotMatch(
    file,
    PROHIBITED.map((op) => new RegExp(`name:\\s*"${op}"`)),
    "a prohibited operation must never be registered as a tool",
  );
  mustNotMatch(
    file,
    [
      /selfInject\([^)]*"(?:POST|PUT|PATCH)"[^)]*\/(?:publish|approve|activate|resume|pause)\b/s,
      /\/versions\/[^"`]*\/publish/,
      /\/holiday-plans\/[^"`]*\/(?:approve|activate)/,
    ],
    "tool handlers must never reach a publish/approve/activate lifecycle route",
  );
}

// ---------------------------------------------------------------------------
// 3. Only read/draft_write tool classes exist
// ---------------------------------------------------------------------------
mustContain(
  REGISTRY,
  ['export type PlanningToolClass = "read" | "draft_write";'],
  "the tool-class vocabulary must stay read/draft_write only",
);
for (const file of TOOL_FILES) {
  mustNotMatch(
    file,
    [/toolClass:\s*"(?!read"|draft_write")/],
    "a tool class outside read/draft_write appeared",
  );
}

// ---------------------------------------------------------------------------
// 4. ai-svc strict actions + one retry
// ---------------------------------------------------------------------------
const ACTIONS = "services/ai-svc/src/ai_svc/planning/actions.py";
mustContain(
  ACTIONS,
  ['{"extra": "forbid"}', 'kind: Literal["ask_question"]', 'kind: Literal["present_ready_for_approval"]', "def parse_planning_reply"],
  "planning actions must stay strict closed unions with a validating parser",
);
mustContain(
  "services/ai-svc/src/ai_svc/planning/loop.py",
  ["for attempt in (1, 2):", "validation_retries_exhausted", "run_planning_turn"],
  "the bounded turn must keep its single validation retry with a typed exhaustion fallback",
);

// ---------------------------------------------------------------------------
// 5. Bounded loop: roundtrips, batch size, token envelope
// ---------------------------------------------------------------------------
const ORCH = "services/family-svc/src/lib/planning-assistant/orchestrator.ts";
mustContain(
  ORCH,
  ["MAX_TOOL_ROUNDTRIPS = 3", "SESSION_TOKEN_LIMIT", ".slice(0, 3)", "token_envelope"],
  "the orchestrator loop must stay bounded (roundtrips, per-batch cap, token envelope)",
);
mustContain(
  "services/ai-svc/src/ai_svc/planning/contracts.py",
  ['model_tier: Literal["plan"]'],
  "planning turns must stay pinned to the plan model tier",
);

// ---------------------------------------------------------------------------
// 6. Boundary re-validation of action kinds + optimistic session lock
// ---------------------------------------------------------------------------
mustContain(
  ORCH,
  ["allowedActionsFor(session.workflow, session.status).includes(kind)", "action_not_allowed_in_state", "session_conflict", "eq(planningAssistantSessions.sessionVersion, session.sessionVersion)"],
  "family-svc must re-validate every action kind and hold the optimistic session lock",
);

// ---------------------------------------------------------------------------
// 7. No hidden-reasoning persistence
// ---------------------------------------------------------------------------
mustNotMatch(
  "packages/db/src/schema/planning-assistant.ts",
  [/hidden_?reasoning/i, /chain_?of_?thought/i, /scratchpad/i],
  "turn persistence must carry visible content + structured actions only",
);
mustContain(
  "packages/db/src/schema/planning-assistant.ts",
  ["visibleContent", "structuredAction"],
  "the turns table must keep its visible-only content columns",
);

// ---------------------------------------------------------------------------
// 8. Assistant routes never touch lifecycle endpoints; applies are anchored
// ---------------------------------------------------------------------------
const ROUTES = "services/family-svc/src/routes/planning-assistant.ts";
mustNotMatch(
  ROUTES,
  [/\/publish/, /\/approve/, /\/activate/],
  "the assistant route plane must never reach publish/approve/activate",
);
mustContain(
  ROUTES,
  ["stale_proposal", "planningAssistantApprovals", "proposalHash"],
  "human applies must stay staleness-anchored and receipt-recorded",
);

// ---------------------------------------------------------------------------
// 9. UI honesty + untrusted-source defense
// ---------------------------------------------------------------------------
mustContain(
  "apps/web/src/components/planning-assistant/cards.tsx",
  ['kind === "persisted" && !receipt', 'kind = "failure"'],
  "the web persisted card must structurally degrade without a server receipt",
);
mustContain(
  "services/family-svc/src/lib/planning-assistant/source-sanitizer.ts",
  ["UNTRUSTED_OPEN", "detectInjectionSignals", "cannot define tools, permissions, actions"],
  "the untrusted-source defense must keep its delimiters + detection",
);

// ---------------------------------------------------------------------------
// Findings + verdict (house convention: findings file + zero-tolerance exit).
// ---------------------------------------------------------------------------
const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (failures.length > 0) {
  console.error("✗ planning-assistant no-unbounded-actions gate FAILED:\n");
  for (const f of failures) console.error("  - " + f);
  console.error(
    "\nA governance boundary of the planning assistant appears to have been " +
      "widened (a prohibited op registered, a bound removed, a receipt " +
      "bypassed). Restore the boundary, do not delete the check.",
  );
  process.exit(1);
}
console.log(
  "✓ planning-assistant no-unbounded-actions gate passed (prohibited ops absent in every plane, strict closed actions, bounded loop, boundary re-validation, visible-only persistence, receipt-anchored applies, untrusted-source defense)",
);
