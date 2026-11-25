#!/usr/bin/env node
/**
 * Education-context non-duplication release gate (CTX program).
 *
 * The correction's core mandate — "Parent Assessment owns initial
 * education-context capture; ONE canonical store; runtime services
 * consume the resolver, never raw answers" — erodes quietly the day
 * someone adds a second schooling-mode question, re-grows an onboarding
 * school station, registers a context-writing assistant tool, reads raw
 * assessment answers from a runtime service, or lets a submit succeed
 * while the canonical projection failed. This gate makes each of those a
 * CI failure. Checks are structural (source invariants); behavior is
 * pinned by the DB-backed suites (identity affiliation, family
 * education-context/planning-assistant, web submit-projection, mobile
 * assessment-gate).
 *
 * The structural requirements:
 *   1. ONE surface asks the schooling mode: the assessment's
 *      educationContext section (EDU-MODE) — the web and mobile
 *      onboarding sequences have no school station, and the embedded
 *      school forms never render a second mode selector (mode is
 *      supplied via fixedMode in collect variant);
 *   2. no street-address capture exists in either school form (ZIP is
 *      the privacy ceiling);
 *   3. assistants can never create/modify/confirm foundational context:
 *      the three context ops stay in PROHIBITED_OPERATIONS in both
 *      planes, and the system prompt keeps rules 15–16 (use confirmed
 *      context, never collect it in chat);
 *   4. ONE canonical store: learners.schooling_mode is authoritative;
 *      the only other schema columns are the two read-only provenance
 *      snapshots that predate the program (session provenance, adaptive
 *      profile snapshot) — a new schooling_mode column anywhere else is
 *      a duplicate store;
 *   5. runtime services resolve context through the canonical resolver
 *      and NEVER read raw parent-assessment answers;
 *   6. the submit → projection seam is atomic: projection runs BEFORE
 *      markSubmitted and a projection failure is a typed 502
 *      (CONTEXT_PROJECTION_FAILED), so "submitted but not projected"
 *      cannot exist;
 *   7. context history is append-only: the affiliation command end-dates
 *      subject-program rows and inserts history — it never deletes
 *      either table.
 */
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-education-context-non-duplication";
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
    fail(file, "MISSING FILE — a canonical context plane file was removed");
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

// ---------------------------------------------------------------------------
// 1. Single mode-ask surface
// ---------------------------------------------------------------------------
// The construct definitions moved into the shared @aivo/prelearner package
// (pre-learner preparation, 9d4f595c) so web, mobile and assessment-svc render
// the SAME native instrument; apps/web/src/lib/assessment/constructs.ts is now
// a re-export shim over it. The one mode-ask surface therefore lives in the
// package source, and the shim must keep delegating to it rather than
// re-growing a second section of its own.
const CONSTRUCTS = "packages/prelearner/src/constructs.ts";
mustContain(
  CONSTRUCTS,
  ['id: "EDU-MODE"', "educationContextSection", "EDUCATION_SCHOOLING_MODES"],
  "the assessment's educationContext section is THE schooling-mode question",
);
mustContain(
  "apps/web/src/lib/assessment/constructs.ts",
  ['export * from "@aivo/prelearner/constructs";'],
  "the web assessment constructs module must stay a re-export of the shared @aivo/prelearner instrument, never a second definition site",
);
mustNotMatch(
  "apps/web/src/lib/assessment/constructs.ts",
  [/EDU-MODE/, /EDUCATION_SCHOOLING_MODES\s*=/],
  "a second schooling-mode construct must never re-grow in the web shim",
);

// The onboarding sequences must stay school-station-free (assessment owns it).
mustNotMatch(
  "apps/web/src/app/onboarding/learner/new/page.tsx",
  [/SchoolAffiliationForm/, /schoolingMode/, /"school"/],
  "the web onboarding sequence must not re-grow a school step",
);
const MOBILE_ONBOARDING = "apps/mobile/src/screens/Onboarding.tsx";
mustNotMatch(
  MOBILE_ONBOARDING,
  [/"school"\s*\|/, /\|\s*"school"/, /<SchoolStep\b/],
  "the mobile onboarding phase sequence must not re-grow a school station",
);
{
  // The step VOCABULARY must stay school-free (the "school"→"plan" cursor
  // migration elsewhere in the file is allowed — it retires the station).
  const PROGRESS = "apps/mobile/src/components/onboarding/onboardingProgress.ts";
  const src = read(PROGRESS);
  const arr = src.match(/ONBOARDING_STEPS\s*=\s*\[([^\]]*)\]/);
  if (!arr) fail(PROGRESS, "ONBOARDING_STEPS array literal not found — the step vocabulary moved");
  else if (arr[1].includes('"school"')) {
    fail(PROGRESS, 'ONBOARDING_STEPS contains "school" — the onboarding school station must stay retired');
  }
}

// Embedded school forms: collect variant NEVER renders a mode selector —
// the mode arrives via fixedMode from the assessment section.
const WEB_FORM = "apps/web/src/components/parent/curriculum/SchoolAffiliationForm.tsx";
const MOBILE_FORM = "apps/mobile/src/components/onboarding/SchoolStep.tsx";
for (const file of [WEB_FORM, MOBILE_FORM]) {
  mustContain(
    file,
    [
      'variant?: "editor" | "collect";',
      "fixedMode",
      'const mode = collect ? (fixedMode ?? "") : modeState;',
    ],
    "the embedded collect variant must take the schooling mode as input, never re-ask it",
  );
  // 2. Privacy ceiling: ZIP only, never a street address.
  mustContain(
    file,
    ["ZIP is enough — no street-address field exists"],
    "the no-street-address privacy invariant must stay documented and enforced",
  );
  mustNotMatch(
    file,
    [/name=["'](?:street|address_?line|address1)["']/i, /streetAddress/],
    "a street-address field must never exist in a school form",
  );
}

// ---------------------------------------------------------------------------
// 3. Assistants can never create/modify/confirm foundational context
// ---------------------------------------------------------------------------
const CONTEXT_OPS = ["change_schooling_mode", "set_education_context", "confirm_affiliation"];
for (const file of [
  "services/family-svc/src/lib/planning-assistant/tool-registry.ts",
  "packages/aivo-intelligence-contracts/src/planning-assistant.ts",
]) {
  mustContain(
    file,
    CONTEXT_OPS.map((op) => `"${op}"`),
    "the context-writing operations must stay prohibited in every plane",
  );
}
mustContain(
  "services/ai-svc/src/ai_svc/planning/prompts.py",
  [
    "foundational context. Never re-ask for schooling mode",
    "No tool can",
    "direct the adult to the learning-context editor",
  ],
  "system-prompt rules 15–16 (use confirmed context; never collect it in chat) must survive",
);

// ---------------------------------------------------------------------------
// 4. ONE canonical store — no new schooling_mode column may appear
// ---------------------------------------------------------------------------
const SCHEMA_DIR = path.join(ROOT, "packages/db/src/schema");
// learners.ts is THE canonical store. learning.ts (session provenance
// snapshot) and adaptive.ts (adaptive-profile snapshot) are pre-existing
// read-side provenance copies, not authoritative stores.
const ALLOWED_SCHOOLING_MODE_FILES = new Set(["learners.ts", "learning.ts", "adaptive.ts"]);
for (const entry of readdirSync(SCHEMA_DIR)) {
  if (!entry.endsWith(".ts")) continue;
  const src = readFileSync(path.join(SCHEMA_DIR, entry), "utf8");
  if (src.includes("schooling_mode") && !ALLOWED_SCHOOLING_MODE_FILES.has(entry)) {
    fail(
      `packages/db/src/schema/${entry}`,
      "a NEW schooling_mode column appeared — learners.schooling_mode is the one canonical store",
    );
  }
}
mustContain(
  "packages/db/src/schema/learners.ts",
  ["schoolingMode", "subjectSourcePolicies", "curriculumAlignment"],
  "the canonical learner context columns must stay on the learners table",
);

// ---------------------------------------------------------------------------
// 5. Runtime services use the resolver, never raw assessment answers
// ---------------------------------------------------------------------------
const RESOLVER = "services/family-svc/src/lib/education-context.ts";
mustContain(
  RESOLVER,
  ["export async function resolveEducationContext", "answers are NEVER consulted"],
  "the canonical resolver (and its raw-answers prohibition) must survive",
);
for (const file of [
  RESOLVER,
  "services/family-svc/src/routes/planning-assistant.ts",
  "services/family-svc/src/routes/education-context.ts",
  "services/family-svc/src/routes/holiday-plans.ts",
]) {
  mustNotMatch(
    file,
    [
      /learner_?assessments/i,
      // parent_assessments / parentAssessments is the OTHER raw-answers
      // table family-svc can reach (it reads it legitimately elsewhere for
      // engagement reporting) — the context planes must never touch it.
      /parent_?assessments/i,
      /assessmentResponses/,
      /\bresponses\s*:\s*.*assessment/i,
    ],
    "runtime services must never re-parse raw parent-assessment answers",
  );
}
mustContain(
  "services/family-svc/src/routes/planning-assistant.ts",
  ["resolveEducationContext", "educationContextSummaryLine"],
  "assistant sessions must pin the RESOLVED canonical context",
);

// ---------------------------------------------------------------------------
// 6. Submit → projection atomicity (no submitted-but-not-projected state)
// ---------------------------------------------------------------------------
const SUBMIT_ROUTE = "apps/web/src/app/api/assessments/[learnerId]/submit/route.ts";
mustContain(
  SUBMIT_ROUTE,
  ["projectEducationContext", '"CONTEXT_PROJECTION_FAILED"', "502", "markSubmitted"],
  "the submit route must project into the canonical plane with a typed 502 failure",
);
{
  const src = read(SUBMIT_ROUTE);
  const project = src.indexOf("await projectEducationContext");
  const submitted = src.indexOf("await markSubmitted");
  if (project !== -1 && submitted !== -1 && project > submitted) {
    fail(
      SUBMIT_ROUTE,
      "projection must run BEFORE markSubmitted — the ordering is what makes " +
        "submitted-but-not-projected structurally impossible",
    );
  }
}

// ---------------------------------------------------------------------------
// 7. Append-only history in the canonical command
// ---------------------------------------------------------------------------
const AFFILIATION = "services/identity-svc/src/routes/affiliation.ts";
mustNotMatch(
  AFFILIATION,
  [/\.delete\(\s*learnerAffiliationHistory/, /\.delete\(\s*learnerSubjectPrograms/],
  "context history and subject-program rows are append-only/end-dated, never deleted",
);
mustContain(
  AFFILIATION,
  [".insert(learnerAffiliationHistory)", "effectiveTo: startDate"],
  "the affiliation command must record history and end-date replaced subject programs",
);

// ---------------------------------------------------------------------------
// Findings + verdict (house convention: findings file + zero-tolerance exit).
// ---------------------------------------------------------------------------
const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (failures.length > 0) {
  console.error("✗ education-context non-duplication gate FAILED:\n");
  for (const f of failures) console.error("  - " + f);
  console.error(
    "\nThe single-capture / single-store education-context boundary appears " +
      "to have been widened (a second mode question, a duplicate store, a " +
      "context-writing tool, a raw-answer read, or a submit that outruns its " +
      "projection). Restore the boundary, do not delete the check.",
  );
  process.exit(1);
}
console.log(
  "✓ education-context non-duplication gate passed (one mode-ask surface, no second selector, no street address, context ops prohibited in every plane, one canonical store, resolver-only reads, projection-before-submit, append-only history)",
);
