#!/usr/bin/env node
/**
 * check-route-intent-contract.mjs
 *
 * Static route-intent CONTRACT audit (ADR 0015 / ADR 0021, phase 18). The
 * runtime half (apps/mobile/src/__tests__/route-parity-runtime.test.ts)
 * resolves every declared route through the real resolver; THIS script is the
 * release-gate twin that re-derives the same contract claims from source text
 * alone, so the guarantees hold even when the test suite is skipped.
 *
 * Checks (each one small, exact, and documented at its implementation):
 *
 *   1  resolver_generic_params   RouteIntent/DeepRouteResolution must never
 *                                grow one-off per-param fields (quizId:,
 *                                slug:, …) — params flow generically through
 *                                matchPattern → buildIntent → intent.params.
 *   2  consumption_contracts     Every parity row (role AND global) that
 *                                declares context ([params]/queryKeys/subview/
 *                                mode/fragments) maps to a component with a
 *                                covering DESTINATION_CONTRACTS entry, and
 *                                each contract's `evidence` strings appear in
 *                                the component's source file.
 *   3  query_declaration         intent.query.<key> reads inside mapped
 *                                screens must be declared (row queryKeys or
 *                                contract optionalQuery) — P1; declared
 *                                queryKeys consumed nowhere (component file,
 *                                its one-hop @mobile/components imports, or —
 *                                for the pre-auth global routes — the deep-link
 *                                interception layer) are P2 declaration rot.
 *   4  global_routes             GLOBAL_ROUTE_PARITY carries at least
 *                                quiz/[id], accept-invite, welcome/[token],
 *                                reset-password; every global row's component
 *                                exists.
 *   5  aliases_resolve           Every ROUTE_ALIASES key's TARGET (minus role
 *                                prefix) must match a parity-table pattern.
 *   6  duplicate_generic_mapping Two rows in one role table with different
 *                                patterns (>=1 dynamic) mapping to the same
 *                                mobileScreen+component with nothing left to
 *                                tell their intents apart (same param-name
 *                                set, same subview, same mode) — the "distinct
 *                                web workflows collapsed into one generic
 *                                screen" failure mode. `// parity-collapse-ok:
 *                                <reason>` on the row line suppresses with
 *                                documentation.
 *   7  cta_route_targets         Every navIntent( canonicalPath template in a
 *                                screen/component file must target a declared
 *                                parity/global pattern prefix — a CTA must not
 *                                mint intents for routes no table declares.
 *   8  mutating_api_parity       CAPABILITY_EQUIVALENCE: the write
 *                                capabilities the web teacher/learner/parent
 *                                pages have must exist in the mobile screen
 *                                files (capability equivalence via declared
 *                                evidence substrings, not api-name identity).
 *                                Declared-but-missing evidence on either side
 *                                is P1. Capabilities documented as web-absent
 *                                must carry a substantive reason and are
 *                                re-scanned so the note can't rot once the web
 *                                gains the call. Routes under a declared
 *                                platform exception (nav-registry `exception`
 *                                or docs/product/admin-platform-scope.json)
 *                                are exempt — said out loud as an
 *                                informational P3 note.
 *   9  write_success_semantics   Every mobile screen file performing one of
 *                                the table's mutating api.* calls must guard
 *                                on `status === "success"` (or `res.ok`) in
 *                                the same file — a write with no success check
 *                                is fake-success risk.
 *  10  nav_context_persistence   navState.ts must carry `intent` on NavEntry
 *                                and serializeNav must write v: 2 — the intent
 *                                carriage must not regress.
 *  11  web_route_false_label     Role web pages carrying unfinished-work
 *                                markers (PHASE-n / TODO…parity / "for Phase 1
 *                                we") are flagged P2 — mobile "parity" with an
 *                                unfinished web page copies the hole.
 *
 * Informational P3 notes (platform-exception exemptions in check 8) are
 * printed with the findings and recorded in the report's `info` array — NOT
 * in `findings` — because the release-gate engine (scripts/release-gate/
 * core.mjs) treats every findings[] entry of every severity as blocking, and
 * the exemption note is required to be visible AND non-blocking.
 *
 * Flags / output / exit semantics match check-admin-platform-scope.mjs:
 *   --json, --quiet, exit 1 on P0/P1, writes
 *   .sweep/findings-check-route-intent-contract.json.
 * A --repo <dir> flag points the audit at a copied tree (used by the mutation
 * tests in scripts/__tests__/route-intent-contract-audit.test.mjs, which plant
 * defects in temp copies — never in the real files).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const argv = process.argv.slice(2);
const args = new Set(argv);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const repoIdx = argv.indexOf("--repo");
const ROOT = repoIdx !== -1 && argv[repoIdx + 1]
  ? path.resolve(argv[repoIdx + 1])
  : DEFAULT_ROOT;

const SCRIPT_NAME = "check-route-intent-contract";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const ROLES = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Paths (all under ROOT so --repo audits a planted copy).
// ---------------------------------------------------------------------------
const PARITY_PATH = path.join(ROOT, "apps", "mobile", "src", "routeParity.ts");
const CONTRACTS_PATH = path.join(ROOT, "apps", "mobile", "src", "navigation", "destinationContracts.ts");
const NAV_STATE_PATH = path.join(ROOT, "apps", "mobile", "src", "navigation", "navState.ts");
const SCREENS_DIR = path.join(ROOT, "apps", "mobile", "src", "screens");
const COMPONENTS_DIR = path.join(ROOT, "apps", "mobile", "src", "components");
const REGISTRY_PATH = path.join(ROOT, "packages", "nav-registry", "src", "registry.ts");
const ADMIN_SCOPE_PATH = path.join(ROOT, "docs", "product", "admin-platform-scope.json");
const WEB_APP_DIR = path.join(ROOT, "apps", "web", "src", "app");
const WEB_COMPONENTS_DIR = path.join(ROOT, "apps", "web", "src", "components");
// Pre-auth deep-link interception layer: the global accept-invite /
// welcome/[token] / reset-password tokens are consumed HERE (ahead of the
// router — see the GLOBAL_ROUTE_PARITY doc comment), not in the screen files.
const PREAUTH_FILES = [
  path.join(ROOT, "apps", "mobile", "App.tsx"),
  path.join(ROOT, "apps", "mobile", "src", "linking.ts"),
];
const PREAUTH_PATTERNS = new Set(["accept-invite", "welcome/[token]", "reset-password"]);

// ---------------------------------------------------------------------------
// Check 8 declaration — CAPABILITY_EQUIVALENCE.
//
// Capability equivalence, not name identity: each row states WHERE each
// platform hosts the write and a literal source substring proving it. The
// audit fails (P1) when a declared side's file or substring is gone — a lost
// capability or a rotted table, either way a human must look.
//
// `web: null` entries document capabilities the web pages do NOT host today
// (mobile-first writes). They still assert the mobile side, MUST carry a
// substantive `webAbsent` reason (>= 40 chars, P1 otherwise), and the web
// tree is re-scanned for the api call so the note cannot outlive reality:
// once the web gains the call the entry must be promoted to two-sided (P2).
//
// `route` names the web route hosting the capability, checked against the
// declared platform exceptions (nav-registry `exception` rows and the admin
// platform-scope matrix): an exempt route skips enforcement and says so in an
// informational P3 note.
// ---------------------------------------------------------------------------
const CAPABILITY_EQUIVALENCE = [
  // — Teacher quiz workspace (mobile TeacherQuizzes.tsx) —
  { id: "quiz-create", route: "teacher/quizzes",
    web: ["apps/web/src/app/teacher/quizzes/page.tsx", "api.createQuiz("],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", "api.createQuiz("] },
  { id: "quiz-update", route: "teacher/quizzes",
    web: ["apps/web/src/app/teacher/quizzes/[id]/page.tsx", "api.updateQuiz("],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", "api.updateQuiz("] },
  { id: "quiz-question-add", route: "teacher/quizzes",
    web: ["apps/web/src/app/teacher/quizzes/[id]/page.tsx", "api.addQuizQuestion("],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", "api.addQuizQuestion("] },
  { id: "quiz-question-delete", route: "teacher/quizzes",
    web: ["apps/web/src/app/teacher/quizzes/[id]/page.tsx", "api.deleteQuizQuestion("],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", "api.deleteQuizQuestion("] },
  { id: "quiz-delete", route: "teacher/quizzes",
    // Promoted to two-sided (WS5): web deletion lives in the shared
    // QuizDeleteFlow (impact read → gated confirm → DELETE with If-Match),
    // mounted by both the quiz list's overflow menu and the workspace page.
    web: ["apps/web/src/components/teacher/QuizDeleteFlow.tsx", "api.deleteQuiz("],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", "api.deleteQuiz("] },
  { id: "quiz-publish", route: "teacher/quizzes",
    // Equivalence, not name identity: both platforms publish via the
    // status-flip through api.updateQuiz, each guarded by the same
    // zero-question block before the call.
    web: ["apps/web/src/app/teacher/quizzes/[id]/page.tsx", 'status === "published" ? "draft" : "published"'],
    mobile: ["apps/mobile/src/screens/TeacherQuizzes.tsx", 'next === "published" && questions.length === 0'] },

  // — Teacher gradebook writes (mobile TeacherAssignments.tsx) —
  { id: "grade-category-create", route: "teacher/assignments",
    web: ["apps/web/src/app/teacher/assignments/page.tsx", "api.createGradeCategory("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.createGradeCategory("] },
  { id: "grade-category-update", route: "teacher/assignments",
    // Promoted to two-sided (WS5): the assignments page renders
    // CategoryEditorRow, whose inline form PATCHes with If-Match and
    // resolves 412s via the yours/theirs ConflictResolver.
    web: ["apps/web/src/components/teacher/CategoryEditorRow.tsx", "api.updateGradeCategory("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.updateGradeCategory("] },
  { id: "grade-category-delete", route: "teacher/assignments",
    // WS5: the delete moved off the page into CategoryEditorRow's two-stage
    // inline confirm (reassignment sentence + Cancel/Confirm).
    web: ["apps/web/src/components/teacher/CategoryEditorRow.tsx", "api.deleteGradeCategory("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.deleteGradeCategory("] },
  { id: "grade-assignment-create", route: "teacher/assignments",
    web: ["apps/web/src/app/teacher/assignments/page.tsx", "api.createGradeAssignment("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.createGradeAssignment("] },
  { id: "grade-assignment-update", route: "teacher/assignments",
    // Promoted to two-sided (WS5): the assignments page opens
    // AssignmentEditModal (Edit per row), which PATCHes with If-Match,
    // max-points ack, and 412 ConflictResolver — no delete-and-recreate path.
    web: ["apps/web/src/components/teacher/AssignmentEditModal.tsx", "api.updateGradeAssignment("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.updateGradeAssignment("] },
  { id: "grade-assignment-delete", route: "teacher/assignments",
    web: ["apps/web/src/app/teacher/assignments/page.tsx", "api.deleteGradeAssignment("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.deleteGradeAssignment("] },
  { id: "grade-scores-save", route: "teacher/assignments",
    web: ["apps/web/src/app/teacher/assignments/page.tsx", "api.saveAssignmentScores("],
    mobile: ["apps/mobile/src/screens/TeacherAssignments.tsx", "api.saveAssignmentScores("] },

  // — GEN-ED curriculum workspace (mobile TeacherSyllabus.tsx; the web page is
  //   a thin tab shell — its writes live in the curriculum components) —
  { id: "curriculum-units-save", route: "teacher/syllabus",
    web: ["apps/web/src/components/teacher/curriculum/ReviewEditor.tsx", "api.saveCurriculumVersionUnits("],
    mobile: ["apps/mobile/src/screens/TeacherSyllabus.tsx", "api.saveCurriculumVersionUnits("] },
  { id: "curriculum-meta-update", route: "teacher/syllabus",
    web: ["apps/web/src/components/teacher/curriculum/ReviewEditor.tsx", "api.updateCurriculumVersionMeta("],
    mobile: ["apps/mobile/src/screens/TeacherSyllabus.tsx", "api.updateCurriculumVersionMeta("] },
  { id: "curriculum-publish", route: "teacher/syllabus",
    // The publish sheet now publishes ONE saved revision (CONTRACT.md §1) via
    // the revision-bound teacher-curriculum client, same POST …/publish
    // route; mobile's revision-bound path still falls back to the catalog call.
    web: ["apps/web/src/components/teacher/curriculum/PublishSheet.tsx", "publishCurriculumRevision(versionId"],
    mobile: ["apps/mobile/src/screens/TeacherSyllabus.tsx", "api.publishCurriculumVersion("] },
  { id: "curriculum-archive", route: "teacher/syllabus",
    web: ["apps/web/src/components/teacher/curriculum/PublishedTab.tsx", "api.archiveCurriculumVersion("],
    mobile: ["apps/mobile/src/screens/TeacherSyllabus.tsx", "api.archiveCurriculumVersion("] },

  // — Learner take/session writes —
  { id: "learner-quiz-submit", route: "quiz/[id]",
    // Promoted to two-sided (learner redesign D11): the route page is now a
    // thin server-auth wrapper (the client-root idiom every learner surface
    // uses); the submit write lives in QuizRunnerClient, mounted by that page.
    web: ["apps/web/src/components/learner/work/QuizRunnerClient.tsx", "api.submitQuiz("],
    mobile: ["apps/mobile/src/screens/Quizzes.tsx", "api.submitQuiz("] },
  { id: "homework-session-start", route: "learner/homework/[assignmentId]",
    web: ["apps/web/src/components/learner/HomeworkSessionClient.tsx", "api.startHomeworkSession("],
    mobile: ["apps/mobile/src/screens/HomeworkSession.tsx", "api.startHomeworkSession("] },
  // The W3 workspace (Aivo redesign) hosts the chat + completion writes:
  // HomeworkSessionClient starts the session and renders homework/
  // HomeworkWorkspace.tsx, where sendHomeworkMessage ("check my thinking" +
  // contextual chat) and completeHomeworkSession live on web.
  { id: "homework-session-send", route: "learner/homework/[assignmentId]",
    web: ["apps/web/src/components/learner/homework/HomeworkWorkspace.tsx", "api.sendHomeworkMessage("],
    mobile: ["apps/mobile/src/screens/HomeworkSession.tsx", "api.sendHomeworkMessage("] },
  { id: "homework-session-complete", route: "learner/homework/[assignmentId]",
    web: ["apps/web/src/components/learner/homework/HomeworkWorkspace.tsx", "api.completeHomeworkSession("],
    mobile: ["apps/mobile/src/screens/HomeworkSession.tsx", "api.completeHomeworkSession("] },

  // — Parent learner-profile write —
  { id: "learner-update", route: "parent/learners/[learnerId]/edit",
    web: ["apps/web/src/app/parent/learners/[learnerId]/edit/page.tsx", "api.updateLearner("],
    mobile: ["apps/mobile/src/screens/EditLearner.tsx", "api.updateLearner("] },
];

// Check 4: the global table must at minimum declare these patterns.
const REQUIRED_GLOBAL_PATTERNS = ["quiz/[id]", "accept-invite", "welcome/[token]", "reset-password"];

// ---------------------------------------------------------------------------
// Utilities.
// ---------------------------------------------------------------------------
const fileCache = new Map();
function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function relativize(file) {
  if (!path.isAbsolute(file)) return file.split(path.sep).join("/");
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

function walkFiles(dir, matcher) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(full, matcher));
    else if (e.isFile() && matcher(e.name)) out.push(full);
  }
  return out;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Named [param] captures of a route pattern, in order. */
function paramNames(pattern) {
  if (!pattern) return [];
  return pattern.split("/")
    .filter((p) => p.startsWith("[") && p.endsWith("]"))
    .map((p) => p.slice(1, -1));
}

/** Extract a brace-balanced block starting at the FIRST "{" at/after idx.
 *  String literals and comments are skipped so an apostrophe or brace inside
 *  them can't skew the depth count. Returns { body, start, end } or null. */
function braceBlock(text, idx) {
  let i = text.indexOf("{", idx);
  if (i === -1) return null;
  const start = i;
  let depth = 0;
  let inStr = null;
  for (; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (ch === "/" && text[i + 1] === "*") { i += 2; while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++; i++; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return { body: text.slice(start, i + 1), start, end: i + 1 };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Findings + informational notes.
// ---------------------------------------------------------------------------
const findings = [];
function push(severity, file, line, message, evidence = "") {
  findings.push({
    severity,
    file: relativize(file),
    line: line || 1,
    message,
    evidence: String(evidence).replace(/\s+/g, " ").trim().slice(0, 240),
  });
}
// Visible but NON-blocking (release-gate zero-tolerance would block any
// findings[] entry, P3 included — see the header note).
const info = [];
function pushInfo(file, message, evidence = "") {
  info.push({ severity: "P3", file: relativize(file), line: 1, message, evidence });
}

// ---------------------------------------------------------------------------
// Parse routeParity.ts — role tables + global table, with the ADR 0021
// context fields (subview / mode / queryKeys / fragments). Every row in the
// file is a one-line object; a row-shaped line that fails the full parse is
// flagged (P2) instead of being silently skipped, so this parser can never
// quietly stop seeing rows.
// ---------------------------------------------------------------------------
function parseRowBody(body) {
  const str = (name) => {
    const m = body.match(new RegExp(`\\b${name}:\\s*"([^"]+)"`));
    return m ? m[1] : null;
  };
  const arr = (name) => {
    const m = body.match(new RegExp(`\\b${name}:\\s*\\[([^\\]]*)\\]`));
    if (!m) return [];
    return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  };
  return {
    mobileScreen: str("mobileScreen"),
    component: str("component"),
    subview: str("subview"),
    mode: str("mode"),
    queryKeys: arr("queryKeys"),
    fragments: arr("fragments"),
  };
}

const ROW_KEY = String.raw`(?:"([^"]*)"|([A-Za-z0-9_/\[\]-]+))`;

function parseRoleTables(text) {
  const rows = [];
  const tableStart = text.indexOf("export const WEB_TO_MOBILE_ROUTE_PARITY");
  if (tableStart === -1) return null;
  const block = braceBlock(text, tableStart);
  if (!block) return null;
  for (const role of ROLES) {
    const roleRe = new RegExp(`^\\s{2}${role}:\\s*\\{`, "m");
    const rm = roleRe.exec(block.body);
    if (!rm) continue;
    const roleBlock = braceBlock(block.body, rm.index + rm[0].length - 1);
    if (!roleBlock) continue;
    const rowRe = new RegExp(`^\\s{4}${ROW_KEY}:\\s*\\{(.*)$`, "gm");
    let m;
    while ((m = rowRe.exec(roleBlock.body)) !== null) {
      const pattern = m[1] ?? m[2];
      const rawLine = m[0] + "";
      // Absolute index: block.body starts at block.start in `text`, and
      // roleBlock.body starts at roleBlock.start in block.body.
      const line = lineOf(text, block.start + roleBlock.start + m.index);
      const fields = parseRowBody(m[3] ?? "");
      // A trailing `// …` comment is part of a well-formed one-line row: the
      // collapse suppression below is DOCUMENTED as an inline
      // `// parity-collapse-ok: <reason>` on the row line, so rejecting a row
      // that carries one would make the documented escape hatch unusable.
      if (!fields.mobileScreen || !fields.component || !/\}\s*,?\s*(?:\/\/.*)?$/.test(rawLine)) {
        push("P2", PARITY_PATH, line,
          `unparseable parity row for ${role}/"${pattern}" — rows must stay one-line { mobileScreen, component, … } objects the static audit can read`,
          rawLine.slice(0, 160));
        continue;
      }
      rows.push({ scope: "role", role, pattern, line, rawLine, ...fields });
    }
  }
  return rows;
}

function parseGlobalTable(text) {
  const rows = [];
  const patterns = [];
  const tableStart = text.indexOf("export const GLOBAL_ROUTE_PARITY");
  if (tableStart === -1) return null;
  const block = braceBlock(text, tableStart);
  if (!block) return null;
  const patRe = new RegExp(`^\\s{2}${ROW_KEY}:\\s*\\{\\s*$`, "gm");
  let pm;
  while ((pm = patRe.exec(block.body)) !== null) {
    const pattern = pm[1] ?? pm[2];
    patterns.push(pattern);
    const patBlock = braceBlock(block.body, pm.index + pm[0].length - 1);
    if (!patBlock) continue;
    const roleRe = new RegExp(`^\\s{4}(${ROLES.join("|")}):\\s*\\{(.*)$`, "gm");
    let rm;
    while ((rm = roleRe.exec(patBlock.body)) !== null) {
      const line = lineOf(text, block.start + patBlock.start + rm.index);
      const fields = parseRowBody(rm[2]);
      if (!fields.mobileScreen || !fields.component) {
        push("P2", PARITY_PATH, line,
          `unparseable GLOBAL_ROUTE_PARITY row for ${rm[1]} under "${pattern}"`, rm[0].slice(0, 160));
        continue;
      }
      rows.push({ scope: "global", role: rm[1], pattern, line, rawLine: rm[0], ...fields });
    }
  }
  return { rows, patterns };
}

// ---------------------------------------------------------------------------
// Parse destinationContracts.ts.
// ---------------------------------------------------------------------------
function parseContracts(text) {
  const out = new Map();
  const arrStart = text.indexOf("export const DESTINATION_CONTRACTS");
  if (arrStart === -1) return null;
  const compRe = /component:\s*"([^"]+)"/g;
  compRe.lastIndex = arrStart;
  let m;
  while ((m = compRe.exec(text)) !== null) {
    // Each contract object spans from its component: field to the next one (or
    // the array end); field arrays never nest, so a bounded slice is exact.
    const next = text.indexOf('component: "', m.index + 1);
    const slice = text.slice(m.index, next === -1 ? text.indexOf("];", arrStart) : next);
    const arr = (name) => {
      const am = slice.match(new RegExp(`\\b${name}:\\s*\\[([^\\]]*)\\]`));
      if (!am) return null;
      return [...am[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\"/g, '"'));
    };
    out.set(m[1], {
      component: m[1],
      line: lineOf(text, m.index),
      consumes: arr("consumes") ?? [],
      optionalQuery: arr("optionalQuery") ?? [],
      fragments: arr("fragments") ?? [],
      subviews: arr("subviews") ?? [],
      evidence: arr("evidence") ?? [],
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Component name → file (screens + components, recursive), same export shapes
// as check-mobile-parity-strict.mjs.
// ---------------------------------------------------------------------------
const componentToFile = new Map();
function indexExports(dir) {
  for (const full of walkFiles(dir, (n) => /\.(tsx|ts)$/.test(n))) {
    const text = readFile(full);
    for (const m of text.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Z][\w$]*)\b/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*[:=]/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+\{\s*([^}]+)\s*\}/g)) {
      for (const piece of m[1].split(",")) {
        const name = piece.trim().split(/\s+as\s+/).pop();
        if (/^[A-Z][\w$]*$/.test(name ?? "") && !componentToFile.has(name)) componentToFile.set(name, full);
      }
    }
  }
}

// ===========================================================================
// Run.
// ===========================================================================
const parityText = readFile(PARITY_PATH);
if (!parityText) push("P0", PARITY_PATH, 1, "routeParity.ts is missing or unreadable — the route-intent contract cannot be audited");
const contractsText = readFile(CONTRACTS_PATH);
if (!contractsText) push("P0", CONTRACTS_PATH, 1, "destinationContracts.ts is missing or unreadable — consumption contracts cannot be audited");

indexExports(SCREENS_DIR);
indexExports(COMPONENTS_DIR);

const roleRows = parityText ? parseRoleTables(parityText) : [];
if (parityText && roleRows === null) push("P0", PARITY_PATH, 1, "WEB_TO_MOBILE_ROUTE_PARITY table not found — parser drift");
const globalParsed = parityText ? parseGlobalTable(parityText) : { rows: [], patterns: [] };
if (parityText && globalParsed === null) push("P0", PARITY_PATH, 1, "GLOBAL_ROUTE_PARITY table not found — parser drift");
const globalRows = globalParsed?.rows ?? [];
const globalPatterns = globalParsed?.patterns ?? [];
const allRows = [...(roleRows ?? []), ...globalRows];

const contracts = contractsText ? parseContracts(contractsText) : new Map();
if (contractsText && contracts === null) push("P0", CONTRACTS_PATH, 1, "DESTINATION_CONTRACTS array not found — parser drift");

// ---------------------------------------------------------------------------
// Check 1 — resolver preserves params GENERICALLY.
//
// (a) The resolution/intent types must not carry one-off per-param fields.
//     Forbidden property names: every [param] name any pattern declares, plus
//     any property whose name ends in Id/Slug/Token (the historical P-01
//     shapes: quizId, assignmentId, resourceSlug, …). The legit RouteIntent
//     fields (params, query, learnerContext, …) carry none of those shapes.
// (b) matchPattern must exist and capture generically (params[<name>] = …).
// (c) resolveDeepRoute must resolve THROUGH matchPattern.
// (d) buildIntent must pass the captured `params` through unchanged.
// ---------------------------------------------------------------------------
if (parityText) {
  const declaredParams = new Set(allRows.flatMap((r) => paramNames(r.pattern)));
  const typeBlocks = [];
  const intentIdx = parityText.indexOf("export interface RouteIntent");
  if (intentIdx === -1) {
    push("P1", PARITY_PATH, 1, "RouteIntent interface not found — the canonical route-intent contract type is gone");
  } else {
    const b = braceBlock(parityText, intentIdx);
    if (b) typeBlocks.push({ name: "RouteIntent", body: b.body, start: b.start });
  }
  for (const typeName of ["DeepRouteResolution", "ResolvedDeepRoute", "DeepRouteResolutionResult"]) {
    const tIdx = parityText.indexOf(`type ${typeName}`);
    if (tIdx !== -1) {
      const semi = parityText.indexOf(";", tIdx);
      typeBlocks.push({ name: typeName, body: parityText.slice(tIdx, semi === -1 ? parityText.length : semi + 1), start: tIdx });
    }
    const iIdx = parityText.indexOf(`interface ${typeName}`);
    if (iIdx !== -1) {
      const b = braceBlock(parityText, iIdx);
      if (b) typeBlocks.push({ name: typeName, body: b.body, start: b.start });
    }
  }
  for (const tb of typeBlocks) {
    const propRe = /(^|[{;\n])\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*\??:/g;
    let pm;
    while ((pm = propRe.exec(tb.body)) !== null) {
      const prop = pm[2];
      const oneOff = declaredParams.has(prop) || /(?:Id|Slug|Token)$/.test(prop);
      if (oneOff) {
        push("P1", PARITY_PATH, lineOf(parityText, tb.start + pm.index),
          `one-off param field "${prop}" declared on ${tb.name} — dynamic params must stay generic in intent.params (P-01 failure mode)`,
          pm[0].trim());
      }
    }
  }
  if (!/function matchPattern\(/.test(parityText)) {
    push("P1", PARITY_PATH, 1, "matchPattern is gone — generic [param] capture has no implementation path");
  } else {
    const mpIdx = parityText.indexOf("function matchPattern(");
    const mpBody = braceBlock(parityText, parityText.indexOf(")", mpIdx))?.body ?? "";
    if (!/params\[[^\]]+\]\s*=/.test(mpBody)) {
      push("P1", PARITY_PATH, lineOf(parityText, mpIdx),
        "matchPattern no longer captures named [param] segments generically (params[<name>] = … missing)");
    }
  }
  const rdIdx = parityText.indexOf("export function resolveDeepRoute(");
  if (rdIdx === -1) {
    push("P1", PARITY_PATH, 1, "resolveDeepRoute is gone — declared routes have no runtime resolution");
  } else {
    const rdBody = braceBlock(parityText, parityText.indexOf(")", rdIdx))?.body ?? "";
    if (!/\bmatchPattern\(\s*pattern/.test(rdBody)) {
      push("P1", PARITY_PATH, lineOf(parityText, rdIdx),
        "resolveDeepRoute no longer resolves through matchPattern — params would not be captured generically");
    }
  }
  const biIdx = parityText.indexOf("function buildIntent(");
  if (biIdx === -1) {
    push("P1", PARITY_PATH, 1, "buildIntent is gone — resolution no longer assembles the RouteIntent");
  } else {
    const biBody = braceBlock(parityText, parityText.indexOf(")", biIdx))?.body ?? "";
    if (!/(^|\n)\s*(?:\.\.\.)?params\s*[,}]/.test(biBody) && !/params:\s*params\b/.test(biBody)) {
      push("P1", PARITY_PATH, lineOf(parityText, biIdx),
        'buildIntent no longer passes the captured `params` through to the intent ("params," spread/shorthand missing)');
    }
  }
}

// ---------------------------------------------------------------------------
// Check 2 — consumption contracts + evidence (static twin of the runtime
// test, so the guarantee holds when tests are skipped).
// ---------------------------------------------------------------------------
const componentRows = new Map(); // component -> rows mapped to it (role+global)
for (const row of allRows) {
  if (!componentRows.has(row.component)) componentRows.set(row.component, []);
  componentRows.get(row.component).push(row);
}

for (const row of allRows) {
  const where = row.scope === "global" ? `global(${row.role})/"${row.pattern}"` : `${row.role}/"${row.pattern}"`;
  const params = paramNames(row.pattern);
  const needsContract = params.length > 0 || row.queryKeys.length > 0 || row.fragments.length > 0 || row.subview || row.mode;
  if (!needsContract) continue;
  const contract = contracts.get(row.component);
  if (!contract) {
    push("P1", PARITY_PATH, row.line,
      `${where} declares route context but component "${row.component}" has no DESTINATION_CONTRACTS entry — a declared param/query/subview nobody promises to consume`,
      `params=[${params.join(",")}] queryKeys=[${row.queryKeys.join(",")}] subview=${row.subview ?? "-"} mode=${row.mode ?? "-"}`);
    continue;
  }
  for (const p of params) {
    if (!contract.consumes.includes(p)) {
      push("P1", CONTRACTS_PATH, contract.line,
        `${where}: dynamic param [${p}] is not in ${row.component}'s consumes list — the route would land with its record identity ignored`);
    }
  }
  for (const q of row.queryKeys) {
    if (!contract.optionalQuery.includes(q)) {
      push("P1", CONTRACTS_PATH, contract.line,
        `${where}: declared query key ?${q} is not in ${row.component}'s optionalQuery list`);
    }
  }
  if (row.subview && !contract.subviews.includes(row.subview)) {
    push("P1", CONTRACTS_PATH, contract.line,
      `${where}: declared subview "${row.subview}" is not a subview ${row.component} promises to enter deterministically`);
  }
  for (const f of row.fragments) {
    if (!contract.fragments.includes(f)) {
      push("P1", CONTRACTS_PATH, contract.line,
        `${where}: declared fragment "#${f}" is not a fragment ${row.component} declares it honors`);
    }
  }
}

// Contract evidence must appear in the component source — a contract is a
// checked claim, not an annotation. Components resolve through the full
// export index (so ResetPassword in AuthScreens.tsx is audited too, which the
// filename-keyed runtime test skips).
for (const contract of contracts.values()) {
  const file = componentToFile.get(contract.component);
  if (!file) {
    push("P1", CONTRACTS_PATH, contract.line,
      `destination contract for "${contract.component}" points at a component no screens/components file exports`);
    continue;
  }
  const src = readFile(file);
  for (const ev of contract.evidence) {
    if (!src.includes(ev)) {
      push("P1", file, 1,
        `${contract.component}: consumption evidence "${ev}" is missing from its source — the contract claims consumption the code no longer shows`,
        `expected literal substring: ${ev}`);
    }
  }
  if (contract.evidence.length === 0) {
    push("P1", CONTRACTS_PATH, contract.line,
      `destination contract for "${contract.component}" declares no evidence strings — an uncheckable consumption claim`);
  }
}

// ---------------------------------------------------------------------------
// Check 3 — query keys: declared ⇄ consumed.
//
// Direction 1 (P1): a keyed query read (intent.query.<key> / query["<key>"] /
// a destructured query.<key>) inside a mapped component file must be declared
// by some row mapped to that component OR by the contract's optionalQuery —
// otherwise the screen depends on context no declaration admits to.
//
// Direction 2 (P2, declaration rot): a row-declared queryKey must be consumed
// SOMEWHERE the pipeline actually reads it:
//   • a keyed query read in the component file or its one-hop
//     @mobile/components/* imports;
//   • intent.mode for the "mode" key (buildIntent hoists ?mode= into
//     intent.mode, so screens legitimately read it there);
//   • a keyed query read in the pre-auth interception layer (App.tsx /
//     linking.ts) for the pre-auth global patterns, whose tokens are consumed
//     ahead of the router by design;
//   • a same-named prop in the component's signature (the pre-auth surfaces
//     receive the key as a prop from that interception layer).
// ---------------------------------------------------------------------------
function keyedQueryReads(text) {
  const keys = new Map(); // key -> first index
  for (const m of text.matchAll(/\bquery\??\.\s*([A-Za-z_$][\w$]*)/g)) {
    // Matches intent.query.<k>, intent?.query.<k>, link.query.<k> and a
    // destructured `query.<k>` — the property-KEY form (`query:`) does not
    // match because it has no dot after `query`.
    if (!keys.has(m[1])) keys.set(m[1], m.index);
  }
  for (const m of text.matchAll(/\bquery\[\s*["']([^"']+)["']\s*\]/g)) {
    if (!keys.has(m[1])) keys.set(m[1], m.index);
  }
  return keys;
}

function oneHopComponentImports(file) {
  const out = [];
  for (const m of readFile(file).matchAll(/from\s+["']@mobile\/components\/([^"']+)["']/g)) {
    const base = path.join(COMPONENTS_DIR, m[1]);
    for (const cand of [base + ".tsx", base + ".ts", path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
      if (fs.existsSync(cand)) { out.push(cand); break; }
    }
  }
  return out;
}

/** Does the exported component's parameter list destructure `key` as a prop? */
function componentPropNamed(file, component, key) {
  const text = readFile(file);
  const m = new RegExp(`\\bfunction\\s+${component}\\s*\\(`).exec(text);
  if (!m) return false;
  let i = m.index + m[0].length - 1;
  let depth = 0;
  const start = i;
  for (; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") { depth--; if (depth === 0) break; }
  }
  const paramsText = text.slice(start, i);
  return new RegExp(`[{,\\s]${escapeRe(key)}\\s*[,}:=]`).test(paramsText);
}

for (const [component, rows] of componentRows) {
  const file = componentToFile.get(component);
  if (!file) continue; // component existence is checked elsewhere (checks 2/4 + strict audit)
  const contract = contracts.get(component);
  const declared = new Set([
    ...rows.flatMap((r) => r.queryKeys),
    ...(contract?.optionalQuery ?? []),
  ]);

  // Direction 1: undeclared consumption.
  const src = readFile(file);
  for (const [key, idx] of keyedQueryReads(src)) {
    if (!declared.has(key)) {
      push("P1", file, lineOf(src, idx),
        `${component} reads query key "${key}" but no parity row mapped to it declares ?${key} (queryKeys) and its contract's optionalQuery doesn't carry it — undeclared consumption the audits can't see`,
        `declare ?${key} on the consuming row(s) in routeParity.ts + optionalQuery in destinationContracts.ts`);
    }
  }

  // Direction 2: declared but consumed nowhere.
  const hopFiles = [file, ...oneHopComponentImports(file)];
  const reported = new Set();
  for (const row of rows) {
    for (const key of row.queryKeys) {
      const dedupe = `${component}:${row.pattern}:${key}`;
      if (reported.has(dedupe)) continue;
      let consumed = hopFiles.some((f) => keyedQueryReads(readFile(f)).has(key));
      if (!consumed && key === "mode") {
        consumed = hopFiles.some((f) => /\bintent\??\.\s*mode\b/.test(readFile(f)));
      }
      if (!consumed && PREAUTH_PATTERNS.has(row.pattern)) {
        consumed = PREAUTH_FILES.some((f) => keyedQueryReads(readFile(f)).has(key));
      }
      if (!consumed) consumed = componentPropNamed(file, component, key);
      if (!consumed) {
        reported.add(dedupe);
        push("P2", PARITY_PATH, row.line,
          `route "${row.pattern}" declares query key ?${key} but ${component} (and its one-hop @mobile/components imports${PREAUTH_PATTERNS.has(row.pattern) ? " and the pre-auth interception layer" : ""}) never reads it — a declared key nobody consumes is contract rot`,
          `remove ?${key} from the row/contract or wire the read`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Check 4 — global routes present + their components exist.
// ---------------------------------------------------------------------------
for (const required of REQUIRED_GLOBAL_PATTERNS) {
  if (!globalPatterns.includes(required)) {
    push("P1", PARITY_PATH, 1,
      `GLOBAL_ROUTE_PARITY is missing the required global route "${required}" — a first-party link every install must resolve`);
  }
}
for (const row of globalRows) {
  if (!componentToFile.has(row.component)) {
    push("P1", PARITY_PATH, row.line,
      `global route "${row.pattern}" (${row.role}) maps to component "${row.component}" but no screens/components file exports it`);
  }
}

// ---------------------------------------------------------------------------
// Check 5 — nav-registry ROUTE_ALIASES targets must land on parity patterns.
// ---------------------------------------------------------------------------
const registryText = readFile(REGISTRY_PATH);
if (!registryText) {
  push("P1", REGISTRY_PATH, 1, "packages/nav-registry/src/registry.ts is missing or unreadable — aliases and platform exceptions cannot be audited");
} else {
  const aliasesBlockM = /export const ROUTE_ALIASES[^=]*=\s*\{([\s\S]*?)\}/.exec(registryText);
  if (!aliasesBlockM) {
    push("P1", REGISTRY_PATH, 1, "ROUTE_ALIASES not found in nav-registry — alias resolution cannot be audited");
  } else {
    const roleRowsByRole = new Map(ROLES.map((r) => [r, (roleRows ?? []).filter((row) => row.role === r)]));
    const matchesPattern = (pattern, segments) => {
      const parts = pattern === "" ? [] : pattern.split("/");
      if (parts.length !== segments.length) return false;
      return parts.every((p, i) => (p.startsWith("[") && p.endsWith("]")) || p === segments[i]);
    };
    for (const m of aliasesBlockM[1].matchAll(/"([^"]+)":\s*"([^"]+)"/g)) {
      const [, aliasKey, target] = m;
      const segs = target.replace(/^\//, "").split("/").filter(Boolean);
      const role = ROLES.includes(segs[0]) ? segs[0] : null;
      const rest = role ? segs.slice(1) : segs;
      const candidates = role
        ? (roleRowsByRole.get(role) ?? []).map((r) => r.pattern)
        : [...new Set([...(roleRows ?? []).map((r) => r.pattern), ...globalPatterns])];
      const resolves = candidates.some((p) => matchesPattern(p, rest));
      if (!resolves) {
        push("P1", REGISTRY_PATH, lineOf(registryText, aliasesBlockM.index + m.index),
          `ROUTE_ALIASES "${aliasKey}" → "${target}" does not resolve: "${rest.join("/")}" matches no ${role ? role + "-table" : "parity/global"} pattern — the alias preserves a link that now dead-ends`,
          `target must be a declared parity pattern`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Check 6 — duplicate generic mappings.
//
// Flag (P1) two rows in ONE role table with DIFFERENT patterns, at least one
// dynamic, mapping to the SAME mobileScreen+component, where NOTHING declared
// tells their intents apart:
//   • identical param-name sets (params ride the intent and routeIntentKey —
//     "quizzes" vs "quizzes/[id]" ARE distinguished, by the presence of the
//     id param, and check 2 forces the shared component to consume it), AND
//   • identical subview AND mode.
// Such a pair produces intents that differ only in canonicalPath, which the
// destination has no declared handle for — distinct web workflows collapsed
// into one generic screen. All-param-less duplicates (privacy/consent|delete|
// export → Privacy) are the accepted single-surface pattern and never flag.
// An inline `// parity-collapse-ok: <reason>` on either row line suppresses
// with documentation.
// ---------------------------------------------------------------------------
{
  const byRoleTarget = new Map();
  for (const row of roleRows ?? []) {
    const key = `${row.role}\u0000${row.mobileScreen}\u0000${row.component}`;
    if (!byRoleTarget.has(key)) byRoleTarget.set(key, []);
    byRoleTarget.get(key).push(row);
  }
  for (const rows of byRoleTarget.values()) {
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i], b = rows[j];
        if (a.pattern === b.pattern) continue;
        const aParams = paramNames(a.pattern), bParams = paramNames(b.pattern);
        if (aParams.length === 0 && bParams.length === 0) continue; // accepted single-surface pattern
        if ([...aParams].sort().join(",") !== [...bParams].sort().join(",")) continue; // params distinguish
        if ((a.subview ?? null) !== (b.subview ?? null)) continue;
        if ((a.mode ?? null) !== (b.mode ?? null)) continue;
        if (/\/\/\s*parity-collapse-ok:\s*\S/.test(a.rawLine) || /\/\/\s*parity-collapse-ok:\s*\S/.test(b.rawLine)) continue;
        push("P1", PARITY_PATH, a.line,
          `${a.role}: routes "${a.pattern}" and "${b.pattern}" both open ${a.mobileScreen}/${a.component} with identical params and no distinguishing subview/mode — two distinct web workflows collapsed into one generic screen entry`,
          'declare a subview/mode on one row, or document with "// parity-collapse-ok: <reason>"');
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Check 7 — CTA route targets: navIntent canonicalPath templates must target
// declared routes. The first path segment (after an optional role prefix)
// must be the first segment of some declared parity/global pattern.
// canonicalPath given as an identifier is resolved to same-file template
// literals ("/…") assigned to or passed as that identifier; an unresolvable
// identifier is P2 (the CTA's target can't be statically audited).
// ---------------------------------------------------------------------------
{
  const roleFirstSegs = new Map(ROLES.map((r) => [r, new Set()]));
  for (const row of roleRows ?? []) {
    if (row.pattern) roleFirstSegs.get(row.role).add(row.pattern.split("/")[0]);
  }
  const globalFirstSegs = new Set(globalPatterns.map((p) => p.split("/")[0]));
  const anyFirstSegs = new Set([...globalFirstSegs, ...[...roleFirstSegs.values()].flatMap((s) => [...s])]);

  const analyzeTemplate = (file, atLine, tpl) => {
    const segs = tpl.replace(/^\//, "").split("/").filter(Boolean);
    if (segs.length === 0) return;
    let role = null, first = segs[0];
    if (ROLES.includes(segs[0])) { role = segs[0]; first = segs[1] ?? ""; }
    if (first.includes("${")) return; // dynamic first segment: any [param]-first pattern could host it; none exist today, and a literal-first CTA is the audited norm
    const pool = role ? roleFirstSegs.get(role) : anyFirstSegs;
    if (!pool.has(first)) {
      push("P1", file, atLine,
        `navIntent CTA mints canonicalPath "${tpl}" but ${role ? `the ${role} parity table` : "no parity/global table"} declares a pattern starting with "${first}" — an in-app CTA targeting an undeclared route`,
        "CTAs and deep links share one pipeline; the target must be a declared row");
    }
  };

  const ctaFiles = [
    ...walkFiles(SCREENS_DIR, (n) => /\.(tsx|ts)$/.test(n)),
    ...walkFiles(COMPONENTS_DIR, (n) => /\.(tsx|ts)$/.test(n)),
  ];
  for (const file of ctaFiles) {
    const text = readFile(file);
    if (!text.includes("navIntent(")) continue;
    for (const m of text.matchAll(/navIntent\(\s*\{/g)) {
      const slice = text.slice(m.index, m.index + 500);
      const cp = /canonicalPath:\s*(?:`([^`]*)`|"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))/.exec(slice);
      if (!cp) continue;
      const atLine = lineOf(text, m.index);
      const literal = cp[1] ?? cp[2] ?? cp[3];
      if (literal !== undefined) {
        analyzeTemplate(file, atLine, literal);
        continue;
      }
      const ident = cp[4];
      // Resolve the identifier to same-file "/…" template/string literals:
      // const X = `/*…*/`  |  X = `…`  |  <Jsx X={`…`}>  |  X: `…`.
      const assignRe = new RegExp(`\\b${escapeRe(ident)}\\s*[:=]\\s*\\{?\\s*(?:\`(\\/[^\`]*)\`|"(\\/[^"]+)"|'(\\/[^']+)')`, "g");
      let resolvedAny = false;
      for (const am of text.matchAll(assignRe)) {
        resolvedAny = true;
        analyzeTemplate(file, lineOf(text, am.index), am[1] ?? am[2] ?? am[3]);
      }
      if (!resolvedAny) {
        push("P2", file, atLine,
          `navIntent canonicalPath is the identifier "${ident}" with no same-file "/…" template to audit — use a literal path template so the CTA target stays statically checkable`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Check 8 — mutating API parity via CAPABILITY_EQUIVALENCE (see the table's
// doc block). Platform-exception exemptions are collected first.
// ---------------------------------------------------------------------------
const exceptionRoutes = new Map(); // route (no leading /) -> reason
if (registryText) {
  // A registry row with BOTH route: "/x/y" and an exception: declares that
  // route's platform asymmetry. Rows are parsed chunk-wise between object
  // opens at 2-space indent, so one row's exception can't leak onto another's
  // route.
  for (const chunk of registryText.split(/\n\s{2}\{\n/).slice(1)) {
    const routeM = /route:\s*"([^"]*)"/.exec(chunk);
    const excM = /exception:\s*"([^"]+)"/.exec(chunk);
    if (routeM && routeM[1] && excM) exceptionRoutes.set(routeM[1].replace(/^\//, ""), excM[1]);
  }
}
let adminScope = null;
try { adminScope = JSON.parse(readFile(ADMIN_SCOPE_PATH) || "null"); } catch { adminScope = null; }
if (!adminScope) {
  push("P2", ADMIN_SCOPE_PATH, 1, "admin-platform-scope.json missing/unparseable — platform-exception exemptions cannot be checked (capability enforcement proceeds without exemptions)");
}
const adminScopeRoutes = (adminScope?.capabilities ?? [])
  .filter((c) => c.platform && c.platform !== "both")
  .flatMap((c) => (c.routes ?? []).map((r) => ({ prefix: String(r).replace(/\/+$/, ""), id: c.id, exception: c.exception })));

function capabilityExemption(route) {
  if (exceptionRoutes.has(route)) {
    return { source: "nav-registry", reason: exceptionRoutes.get(route) };
  }
  for (const { prefix, id, exception } of adminScopeRoutes) {
    if (route === prefix || route.startsWith(prefix + "/")) {
      return { source: `admin-platform-scope:${id}`, reason: exception ?? id };
    }
  }
  return null;
}

const mobileWriteFiles = new Map(); // abs file -> capability ids (for check 9)
for (const cap of CAPABILITY_EQUIVALENCE) {
  const exemption = capabilityExemption(cap.route);
  if (exemption) {
    pushInfo(REGISTRY_PATH,
      `capability "${cap.id}" (/${cap.route}) is exempt from mutating-api parity: declared platform exception via ${exemption.source}`,
      exemption.reason);
    continue;
  }
  const sides = [["web", cap.web], ["mobile", cap.mobile]];
  for (const [side, decl] of sides) {
    if (decl === null) continue;
    const [relFile, substring] = decl;
    const abs = path.join(ROOT, ...relFile.split("/"));
    const text = readFile(abs);
    if (!text) {
      push("P1", abs, 1,
        `capability "${cap.id}": declared ${side} evidence file is missing — the ${side} side of this write surface is gone or the table rotted`,
        `expected file: ${relFile}`);
      continue;
    }
    if (!text.includes(substring)) {
      push("P1", abs, 1,
        `capability "${cap.id}": ${side} side no longer shows "${substring}" — the ${side === "web" ? "web page lost a write capability the mobile screen mirrors" : "mobile screen lost a write capability the web page has"}`,
        `expected literal substring: ${substring}`);
    }
  }
  if (cap.web === null) {
    if (typeof cap.webAbsent !== "string" || cap.webAbsent.trim().length < 40) {
      push("P1", path.join(ROOT, "scripts", `${SCRIPT_NAME}.mjs`), 1,
        `capability "${cap.id}" declares no web side and no substantive webAbsent reason (>= 40 chars) — one-sided writes must be documented, not silent`);
    }
    // Promotion scan: the moment ANY web app/components source calls the api
    // method, the one-sided note is stale and the entry must become two-sided.
    if (cap.apiCall) {
      const webFiles = [
        ...walkFiles(WEB_APP_DIR, (n) => /\.(tsx|ts)$/.test(n) && !/\.test\./.test(n)),
        ...walkFiles(WEB_COMPONENTS_DIR, (n) => /\.(tsx|ts)$/.test(n) && !/\.test\./.test(n)),
      ];
      for (const f of webFiles) {
        if (readFile(f).includes(cap.apiCall)) {
          push("P2", f, 1,
            `capability "${cap.id}": the web now calls ${cap.apiCall.replace(/\($/, "")} — promote the CAPABILITY_EQUIVALENCE entry from webAbsent to two-sided evidence`);
          break;
        }
      }
    }
  }
  const [mobFileRel] = cap.mobile;
  const mobAbs = path.join(ROOT, ...mobFileRel.split("/"));
  if (!mobileWriteFiles.has(mobAbs)) mobileWriteFiles.set(mobAbs, []);
  mobileWriteFiles.get(mobAbs).push(cap.id);
}

// ---------------------------------------------------------------------------
// Check 9 — write success semantics: every mobile screen file that hosts one
// of the table's mutating writes must gate success on `status === "success"`
// (the shared api wrapper's contract) or `res.ok` in the SAME file. A write
// whose result is never checked can render fake success.
// ---------------------------------------------------------------------------
for (const [file, capIds] of mobileWriteFiles) {
  const text = readFile(file);
  if (!text) continue; // already reported as missing evidence in check 8
  if (!/status\s*===\s*"success"/.test(text) && !/\bres\.ok\b/.test(text)) {
    push("P1", file, 1,
      `mobile screen performs mutating writes (${capIds.join(", ")}) but contains no 'status === "success"' (or res.ok) guard — write results are never checked (fake-success risk)`);
  }
}

// ---------------------------------------------------------------------------
// Check 10 — nav context persistence: NavEntry carries the intent and
// serializeNav writes persistence v2 (the intent carriage).
// ---------------------------------------------------------------------------
const navStateText = readFile(NAV_STATE_PATH);
if (!navStateText) {
  push("P1", NAV_STATE_PATH, 1, "navState.ts is missing or unreadable — intent carriage/persistence cannot be audited");
} else {
  const navEntryIdx = navStateText.indexOf("export interface NavEntry");
  const navEntryBody = navEntryIdx === -1 ? "" : (braceBlock(navStateText, navEntryIdx)?.body ?? "");
  if (!/^\s*intent\s*:/m.test(navEntryBody)) {
    push("P1", NAV_STATE_PATH, navEntryIdx === -1 ? 1 : lineOf(navStateText, navEntryIdx),
      "NavEntry no longer carries `intent:` — Back/restore would drop the full route context (ADR 0021 regression)");
  }
  const serIdx = navStateText.indexOf("function serializeNav");
  const serBody = serIdx === -1 ? "" : (braceBlock(navStateText, serIdx)?.body ?? "");
  if (!/v:\s*2\b/.test(serBody)) {
    push("P1", NAV_STATE_PATH, serIdx === -1 ? 1 : lineOf(navStateText, serIdx),
      "serializeNav no longer writes persistence v: 2 — persisted nav entries would stop carrying validated intents");
  }
}

// ---------------------------------------------------------------------------
// Check 11 — role web pages carrying unfinished-work markers. Mobile parity
// declared against such a page copies the hole and wears the badge anyway.
// ---------------------------------------------------------------------------
const FALSE_LABEL_RE = /PHASE-\d|TODO.*[Pp]arity|for Phase 1 we/;
for (const role of ROLES) {
  for (const file of walkFiles(path.join(WEB_APP_DIR, role), (n) => n === "page.tsx")) {
    const text = readFile(file);
    const m = FALSE_LABEL_RE.exec(text);
    if (m) {
      push("P2", file, lineOf(text, m.index),
        `web page under /${role} carries an unfinished-work marker ("${m[0].slice(0, 40)}") — a mobile parity claim against this page would copy an unfinished surface`,
        m[0]);
    }
  }
}

// ===========================================================================
// Report.
// ===========================================================================
const seen = new Set();
const deduped = [];
for (const f of findings) {
  const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
  if (seen.has(key)) continue;
  seen.add(key);
  deduped.push(f);
}
deduped.sort((a, b) =>
  a.severity !== b.severity ? a.severity.localeCompare(b.severity)
    : a.file !== b.file ? a.file.localeCompare(b.file)
      : a.line - b.line);

const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of deduped) summary[f.severity.toLowerCase()]++;
const report = { script: SCRIPT_NAME, ran_at: null, findings: deduped, summary, info };

fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
  if (!QUIET) {
    console.log(`${SCRIPT_NAME} — ${(roleRows ?? []).length} role rows + ${globalRows.length} global rows × ${contracts?.size ?? 0} contracts × ${CAPABILITY_EQUIVALENCE.length} write capabilities`);
  }
  for (const f of deduped) {
    console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
    if (f.evidence) console.log(`    > ${f.evidence}`);
  }
  for (const n of info) {
    console.log(`[P3][info] ${n.file}  ${n.message}`);
    if (n.evidence) console.log(`    > ${n.evidence}`);
  }
  const fail = summary.p0 + summary.p1 > 0;
  console.log(`${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3} info=${info.length}`);
}
process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
