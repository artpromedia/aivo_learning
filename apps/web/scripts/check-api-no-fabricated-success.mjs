#!/usr/bin/env node
/**
 * Honest-write guardrail for the shared frontend API layer (web + mobile).
 *
 * src/lib/api/index.ts routes writes through viaServiceWrite(svc, path, init,
 * adapt, fallback). The fallback runs only in fixture/demo mode
 * (NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK), but a fallback that returns ok(...)
 * FABRICATES a successful write: the learner sees "purchased!", "+12 XP", or a
 * READY homework assignment for a request that never happened — and NEXT_PUBLIC_*
 * is inlined at build time, so one bad build config would ship the lie (same
 * failure mode check-platform-admin-no-fixtures.mjs closes for the control plane).
 *
 * Rule: a viaServiceWrite fallback must be an honest typed error (unavailable(...)
 * / serviceError) or a REAL local write (a named local()/call() route) — never an
 * inline ok(...).
 *
 * ALLOWLIST below is a RATCHET over the pre-existing parent/teacher/admin-surface
 * offenders: entries may only be removed (fix the fallback, delete the entry).
 * Adding a new name — or a new inline ok(...) fallback anywhere in the file —
 * fails CI. A stale entry (function no longer fabricates, or was renamed) also
 * fails, so the list cannot rot.
 *
 * Usage: node scripts/check-api-no-fabricated-success.mjs   (exit 1 on finding)
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const TARGET_REL = "src/lib/api/index.ts";
const TARGET = join(here, "..", TARGET_REL);

// Pre-existing fabricated-success fallbacks on parent/teacher/admin surfaces
// (inventoried 2026-07-11; every LEARNER-reachable write already fails honestly).
// Ratchet: remove entries as they are fixed; never add.
const ALLOWLIST = new Map([
  ["updateLearner", "parent — learner profile edit"],
  ["provisionLearner", "org admin — provisioning wizard"],
  ["sendMessage", "parent/teacher — comms thread"],
  ["requestReport", "parent — report request"],
  ["respondToRecommendation", "parent — recommendation approve/decline"],
  ["sendInvite", "parent — care-team invite"],
  ["remindTeamMember", "parent — care-team reminder"],
  ["revokeTeamMember", "parent — care-team revoke"],
  ["respondToInvite", "invitee — care-team invite response"],
  ["markNotificationRead", "any role — notification mark-read echo"],
  ["uploadSyllabus", "teacher — syllabus upload"],
  ["inviteParent", "teacher — guardian invite"],
  ["enrollLearner", "teacher — roster enrollment"],
  ["createQuiz", "teacher — quiz authoring"],
  ["updateQuiz", "teacher — quiz authoring"],
  ["deleteQuiz", "teacher — quiz authoring"],
  ["addQuizQuestion", "teacher — quiz authoring"],
  ["deleteQuizQuestion", "teacher — quiz authoring"],
  ["createGradeCategory", "teacher — gradebook"],
  ["deleteGradeCategory", "teacher — gradebook"],
  ["createGradeAssignment", "teacher — gradebook"],
  ["deleteGradeAssignment", "teacher — gradebook"],
  ["saveAssignmentScores", "teacher — gradebook"],
  ["acceptInvite", "invitee — collaboration invite"],
  ["declineInvite", "invitee — collaboration invite"],
  ["createObservation", "care team — observation log"],
  ["contributeToIep", "care team — IEP contribution"],
  ["createCalendarEvent", "parent — family calendar"],
  ["sendContextToAivo", "parent — onboarding brain review"],
  ["submitChangeRequest", "parent — onboarding brain review"],
]);

// Guard self-check: index.ts had ~89 viaServiceWrite call sites when this was
// written. Far fewer means the transport was renamed/moved and this guard went
// blind — fail loud instead of green.
const MIN_CALL_SITES = 40;

let src;
try {
  src = readFileSync(TARGET, "utf8");
} catch {
  console.error(`check-api-no-fabricated-success: FAIL — ${TARGET_REL} missing (moved/renamed? update this guard)`);
  process.exit(1);
}

// Strip line comments so prose parens/`ok(` mentions don't confuse matching.
// `//` is treated as a comment only at line start or after whitespace, which
// leaves protocol-relative strings ("https://…") intact.
const lines = src.split("\n");
const stripped = lines.map((l) => l.replace(/(^|\s)\/\/.*$/, "$1"));
const text = stripped.join("\n");

/** Line number (1-based) for a character offset into `text`. */
const lineOf = (idx) => text.slice(0, idx).split("\n").length;

/** Nearest preceding exported symbol — attributes a call site to its function. */
function enclosingExport(idx) {
  const head = text.slice(0, idx);
  const re = /export\s+(?:const|(?:async\s+)?function)\s+([A-Za-z0-9_]+)/g;
  let name = "(unknown)";
  let m;
  while ((m = re.exec(head)) !== null) name = m[1];
  return name;
}

const findings = [];
const fabricators = new Map(); // name → line
let callSites = 0;

let cursor = 0;
for (;;) {
  const at = text.indexOf("viaServiceWrite", cursor);
  if (at === -1) break;
  cursor = at + "viaServiceWrite".length;

  // Skip the import of the helper itself.
  const lineStart = text.lastIndexOf("\n", at) + 1;
  if (text.slice(lineStart, at).includes("import")) continue;

  // Match the generic parameter list: viaServiceWrite<...>(  — `=>` inside
  // generics must not close the angle depth.
  let i = cursor;
  while (i < text.length && /\s/.test(text[i])) i++;
  if (text[i] === "<") {
    let depth = 0;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === "<") depth++;
      else if (c === ">" && text[i - 1] !== "=") {
        depth--;
        if (depth === 0) { i++; break; }
      }
    }
  }
  while (i < text.length && /\s/.test(text[i])) i++;
  if (text[i] !== "(") {
    findings.push({ line: lineOf(at), name: enclosingExport(at), why: "could not parse call site (guard needs updating — do not merge around it)" });
    continue;
  }

  // Slice the full call by paren depth.
  let depth = 0;
  const start = i;
  for (; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") {
      depth--;
      if (depth === 0) { i++; break; }
    }
  }
  if (depth !== 0) {
    findings.push({ line: lineOf(at), name: enclosingExport(at), why: "unbalanced parens at call site (guard needs updating — do not merge around it)" });
    continue;
  }

  callSites++;
  const call = text.slice(start, i);
  if (/\bok\s*[<(]/.test(call)) {
    const name = enclosingExport(at);
    if (!fabricators.has(name)) fabricators.set(name, lineOf(at));
  }
}

if (callSites < MIN_CALL_SITES) {
  findings.push({ line: 0, name: "(structure)", why: `only ${callSites} viaServiceWrite call sites found (expected ≥ ${MIN_CALL_SITES}) — transport renamed? Guard is blind.` });
}

for (const [name, line] of fabricators) {
  if (!ALLOWLIST.has(name)) {
    findings.push({ line, name, why: "viaServiceWrite fallback fabricates success with ok(...) — return unavailable(...)/a typed error, or perform a REAL local write" });
  }
}
for (const [name, surface] of ALLOWLIST) {
  if (!fabricators.has(name)) {
    findings.push({ line: 0, name, why: `stale allowlist entry (${surface}) — no longer fabricates (or renamed). Remove it from ALLOWLIST; the ratchet only tightens.` });
  }
}

if (findings.length === 0) {
  console.log(`✓ check-api-no-fabricated-success: PASS — ${callSites} write call sites, 0 new fabricated-success fallbacks (${ALLOWLIST.size} ratcheted legacy entries)`);
  process.exit(0);
}
console.error(`✗ check-api-no-fabricated-success: FAIL — ${findings.length} finding(s) in ${TARGET_REL}\n`);
for (const f of findings.sort((a, b) => a.line - b.line)) {
  console.error(`  [P1] ${TARGET_REL}${f.line ? ":" + f.line : ""}  ${f.name}`);
  console.error(`       ${f.why}`);
}
console.error(
  "\nA fixture fallback that returns ok(...) invents a successful write the backend never\n" +
    "performed. Learners/parents cannot tell an invented confirmation from a real one.\n" +
    "Fail honestly instead: () => unavailable<T>(\"<SVC>_SERVICE_UNCONFIGURED\", \"...\", \"AIVO-<SVC>-503\").",
);
process.exit(1);
