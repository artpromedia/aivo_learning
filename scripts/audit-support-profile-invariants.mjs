#!/usr/bin/env node
/**
 * audit-support-profile-invariants.mjs  (pnpm audit:support-profile-invariants)
 *
 * Special-needs fix CC4 (audit LM2, CT4, CS2, CS7; SF1 for the text
 * channels). Five static checks over the source tree:
 *
 *   1. level-decisions: a branch on the functioning level (a comparison,
 *      membership test, switch or lookup keyed by it) outside the
 *      presentation adapter, the module that defines `presentationFor`.
 *      A branch is a site when a decision about subjects, tutors, actions,
 *      choice caps, speech or difficulty is within a few lines; the site is
 *      tagged with those decisions. A branch with none nearby (a template
 *      lookup applied elsewhere, a label choice) is listed separately under
 *      `unclassifiedLevelBranches` for CC5 and is never a site.
 *   2. fixed-correct-choice: a transform or generator that marks a choice
 *      correct whatever the content: a generic label such as "Yes" or
 *      "True" marked correct, or a correct answer chosen by position.
 *   3. self-report-mastery: a learner-facing route or service that writes
 *      mastery within a few lines of a self-report ("Got it", self rating).
 *   4. unconsumed-access-fields: a field of `ACCESSIBILITY_FIELDS` or
 *      `ACCESS_SUPPORT_FIELDS` in @aivo/accessibility-contract that no web
 *      or no mobile code reads, directly or through a contract helper.
 *   5. unscreened-text-channels: a learner text channel that does not call
 *      `screenLearnerMessage` (or, in Python, read the shared lexicon file),
 *      and any code still testing learner text with the deprecated
 *      `CHAT_SAFETY_PATTERN`.
 *
 * These are line-level heuristics. Check 3 reports co-occurrence in a
 * window and check 1's tags do too, so a site is a place to look, not a
 * proven defect. Every site names its rule so a reviewer can judge it.
 *
 * MODES. In measure mode (the default, CC4) sites are recorded under
 * `measurements` in the findings file and the auditor exits 0; they are
 * not findings and do not block the release gate. CC11 switches the gate to
 * `--mode=enforce`, where every site is a P1 finding. There is no allowlist
 * in either mode: a site goes away when the code changes.
 *
 * A self-test runs on every invocation (or alone with `--self-test`). A
 * self-test failure, or a contract input the checks depend on going
 * missing, is a P0 finding in both modes, so a broken detector can never
 * pass quietly.
 *
 * Output: .sweep/findings-audit-support-profile-invariants.json.
 * Exit: 1 on any P0 or P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(__filename), "..");
const SCRIPT_NAME = "audit-support-profile-invariants";

export const CHECKS = [
  "level-decisions",
  "fixed-correct-choice",
  "self-report-mastery",
  "unconsumed-access-fields",
  "unscreened-text-channels",
];

const SOURCE_EXT = /\.(ts|tsx|mts|js|mjs|jsx|py)$/;
const NOT_RUNTIME =
  /(^|\/)(node_modules|dist|build|coverage|__tests__|__mocks__|tests?|__fixtures__|fixtures|seeds|evals|e2e|migrations|scripts|\.maestro)\//;
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]*\.py$|_test\.py$|\.d\.ts$|\.stories\.[jt]sx?$/;

function isRuntimeSource(rel) {
  return SOURCE_EXT.test(rel) && !NOT_RUNTIME.test(rel) && !TEST_FILE.test(rel);
}

function isComment(line) {
  return /^\s*(\/\/|\/\*|\*|#)/.test(line);
}

// ---------------------------------------------------------------------------
// 1. level-decisions

const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];
/** Literals specific enough to mean the functioning level on their own. */
const SPECIFIC_LEVEL_LIT = /["'](LOW_VERBAL|NON_VERBAL|PRE_SYMBOLIC)["']|\bFunctioningLevel\.\w+\b/;
/** Any level literal, counted only when a functioning-level name is on the line. */
const ANY_LEVEL_LIT = /["'](STANDARD|SUPPORTED|LOW_VERBAL|NON_VERBAL|PRE_SYMBOLIC)["']/;
/** A variable or property holding the level; a quoted key ("functioning_level") is not one. */
const LEVEL_NAME = "(?<![\"'\\w])[\\w.?\\[\\]]*(?:functioning_?[lL]evel\\w*|FunctioningLevel\\w*)(?![\"'\\w])";
/** Comparing with a boolean or an empty value is a presence check, not a level decision. */
const NOT_A_LEVEL = "(?![=\\s]*(true|false|null|undefined|None|True|False)\\b)";
const COMPARE = /===|!==|==|!=|<=|>=|\.includes\(|\bcase\b|\bin\b/;
const NAME_DECISION = new RegExp(
  [
    `${LEVEL_NAME}\\s*(===|!==|==|!=|<=|>=|\\bnot\\s+in\\b|\\bin\\b)${NOT_A_LEVEL}`,
    `(===|!==|==|!=)\\s*${LEVEL_NAME}`,
    `\\[\\s*${LEVEL_NAME}\\s*\\]`,
    `\\bswitch\\s*\\(\\s*${LEVEL_NAME}`,
    `\\bmatch\\s+${LEVEL_NAME}`,
    `\\.(includes|has|get)\\(\\s*${LEVEL_NAME}`,
  ].join("|"),
);
const IMPORT_OR_TYPE = /^\s*(import\b|from\s+\S+\s+import\b|export\s+(type|interface)\b|(type|interface)\s+\w)/;

export const DECISION_KEYWORDS = {
  subjects: /\b(subjects?|mastery_domains|masteryDomains|subjectCodes?|subject_codes?)\b/,
  tutors: /\b(tutors?|active_tutors|activeTutors|tutorSlugs?|tutor_slugs?|primaryTutor|primary_tutor)\b/,
  actions: /\b(allowedActions|allowed_actions|ALLOWED_ACTIONS|actions|nextAction|next_action)\b/,
  choiceCaps: /\b(maxChoices|max_choices|choiceCount|choice_count|choiceCap|choice_cap|reducedChoices|reduced_choices|maxOptions|max_options)\b/,
  speech: /\b(speechRequired|speech_required|speechOptional|speech_optional|requiresSpeech|requires_speech|responseMethods|response_methods)\b/,
  difficulty: /\b(difficulty|gradeLevel|grade_level|targetGrade|target_grade|academicTarget|academic_target|readingLevel|reading_level|cognitiveDemand|cognitive_demand|simplifiedCopy|simplified_copy|simplified_language|recallChecks?|recall_checks?|gradable)\b/,
};
const LEVEL_WINDOW = 8;

/**
 * A line that decides something by the functioning level: compares it,
 * switches on it, tests membership, or looks something up by it. Passing
 * the level along, displaying it, or declaring which levels an item serves
 * is not a decision.
 */
export function isLevelDecision(line) {
  if (isComment(line) || IMPORT_OR_TYPE.test(line)) return false;
  // `typeof x.functioningLevel === "string"` checks the value's type, not the level.
  if (/\btypeof\s+[\w.?]*(functioning_?[lL]evel|FunctioningLevel)/.test(line)) return false;
  // A line naming three or more levels is a list or a union type, not a decision.
  const named = ALL_LEVELS.filter((l) => new RegExp(`["']${l}["']`).test(line)).length;
  if (named >= 3) return false;
  if (NAME_DECISION.test(line)) return true;
  if (!COMPARE.test(line)) return false;
  if (SPECIFIC_LEVEL_LIT.test(line)) return true;
  return ANY_LEVEL_LIT.test(line) && new RegExp(LEVEL_NAME).test(line);
}

/** True when the file is the presentation adapter: it defines presentationFor. */
export function isPresentationAdapter(text) {
  return /export\s+function\s+presentationFor\s*\(|^def\s+presentation_for\s*\(/m.test(text);
}

/** A file that handles the functioning level: there a bare `level` means it. */
const LEVEL_CONTEXT = /functioning_?[lL]evel|FunctioningLevel|["'](LOW_VERBAL|NON_VERBAL|PRE_SYMBOLIC)["']/;
const BARE_LEVEL_DECISION = new RegExp(
  [
    `(?<![\\w.])level\\s*(===|!==|==|!=|\\bnot\\s+in\\b|\\bin\\b)${NOT_A_LEVEL}`,
    "\\[\\s*level\\s*\\]",
    "\\.(get|has|includes)\\(\\s*level\\b",
    "\\bswitch\\s*\\(\\s*level\\b",
  ].join("|"),
);

export function levelDecisionSites(rel, text) {
  if (isPresentationAdapter(text)) return [];
  const bareLevelCounts = LEVEL_CONTEXT.test(text);
  const lines = text.split(/\r?\n/);
  const sites = [];
  let last = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const decision =
      isLevelDecision(line) ||
      (bareLevelCounts && !isComment(line) && !/^\s*for\b/.test(line) && BARE_LEVEL_DECISION.test(line));
    if (!decision) continue;
    const lo = Math.max(0, i - LEVEL_WINDOW);
    const hi = Math.min(lines.length - 1, i + LEVEL_WINDOW);
    const categories = new Set();
    for (let j = lo; j <= hi; j++) {
      if (isComment(lines[j])) continue;
      for (const [cat, re] of Object.entries(DECISION_KEYWORDS)) if (re.test(lines[j])) categories.add(cat);
    }
    if (last && i - last.lastLine <= LEVEL_WINDOW) {
      for (const c of categories) last.categories.add(c);
      last.lastLine = i;
      continue;
    }
    last = { check: "level-decisions", file: rel, line: i + 1, lastLine: i, categories, evidence: line.trim() };
    sites.push(last);
  }
  return sites.map(({ lastLine, categories, ...s }) => ({
    ...s,
    rule: categories.size ? [...categories].sort().join(",") : "unclassified",
  }));
}

// ---------------------------------------------------------------------------
// 2. fixed-correct-choice

const GENERATOR_PATH = /transform|generat|recast|variant|fallback/i;
const AUTHORED_PATH = /(^|\/)templates\//;
const MARKED_CORRECT = /\b(correct|isCorrect|is_correct)\b\s*[:=]\s*(true|True)\b/;
const GENERIC_LABEL =
  /\b(label|t|text|value|id)\b\s*[:=]\s*["'](yes|no|true|false|done|i did it|got it|next|ok|okay|continue|ready|i'?m ready)["']/i;
const BY_POSITION =
  /\b(correct|isCorrect|is_correct)\b\s*[:=]\s*\(?\s*\w+\s*===?\s*0\b|\b(correctIndex|correct_index|answerIndex|answer_index|correctChoiceIndex)\b\s*[:=]\s*[0-9]+\b/;
const GENERIC_ANSWER =
  /\b(correctAnswer|correct_answer|correctChoiceId|correct_choice_id|expectedAnswer|expected_answer)\b\s*[:=]\s*["'](yes|no|true|false|done|got it|ok)["']/i;

export function fixedCorrectSites(rel, text) {
  if (!GENERATOR_PATH.test(rel) || AUTHORED_PATH.test(rel)) return [];
  const sites = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (isComment(line)) return;
    let rule = null;
    if (MARKED_CORRECT.test(line) && GENERIC_LABEL.test(line)) rule = "generic-label-marked-correct";
    else if (BY_POSITION.test(line)) rule = "correct-by-position";
    else if (GENERIC_ANSWER.test(line)) rule = "generic-answer-literal";
    if (rule) sites.push({ check: "fixed-correct-choice", file: rel, line: i + 1, rule, evidence: line.trim() });
  });
  return sites;
}

// ---------------------------------------------------------------------------
// 3. self-report-mastery

const LEARNER_SERVER_PATH =
  /^(apps\/web\/src\/(app\/api|server)\/|services\/[^/]+\/src\/(routes|services|lib)\/|services\/[^/]+\/src\/[^/]+\/(routes|services)\/)/;
const SELF_REPORT =
  /\b(selfReport(ed)?|self_report(ed)?|selfRat(ing|ed)|self_rat(ing|ed)|selfAssess(ment)?|self_assess(ment)?|gotIt|got_it|iGotIt|selfCheck|self_check|selfMark(ed)?|self_mark(ed)?)\b|["']Got it["']/;
const MASTERY_WRITE =
  /\b(MASTERY_UPDATED|updateMastery|upsertMastery|recordMastery|setMastery|writeMastery|applyMasteryDelta|masteryDelta|mastery_delta|update_mastery|upsert_mastery|record_mastery|publishMastery)\b|\bmastery\w*\s*(\+|-)=|\bbrainStates\b.*\bmastery/i;
const SELF_REPORT_WINDOW = 20;

export function selfReportMasterySites(rel, text) {
  if (!LEARNER_SERVER_PATH.test(rel)) return [];
  const lines = text.split(/\r?\n/);
  const reports = [];
  const writes = [];
  lines.forEach((line, i) => {
    if (isComment(line)) return;
    if (SELF_REPORT.test(line)) reports.push(i);
    if (MASTERY_WRITE.test(line)) writes.push(i);
  });
  const sites = [];
  const seen = new Set();
  for (const w of writes) {
    const near = reports.find((r) => Math.abs(r - w) <= SELF_REPORT_WINDOW);
    if (near === undefined || seen.has(w)) continue;
    seen.add(w);
    sites.push({
      check: "self-report-mastery",
      file: rel,
      line: w + 1,
      rule: `mastery write within ${SELF_REPORT_WINDOW} lines of a self-report (line ${near + 1})`,
      evidence: lines[w].trim(),
    });
  }
  return sites;
}

// ---------------------------------------------------------------------------
// 4. unconsumed-access-fields

const CONTRACT_INDEX = "packages/accessibility-contract/src/index.ts";
const CONTRACT_SUPPORT = "packages/accessibility-contract/src/support-settings.ts";

/**
 * Contract helpers that turn stored fields into behaviour. A surface that
 * calls one consumes the fields listed. The self-test and the main run both
 * check each helper is still exported, so a rename cannot keep counting.
 */
export const CONTRACT_HELPERS = {
  learnerRenderSettings: ["dyslexiaFriendlyFont", "hapticsEnabled", "extraHints", "lowStimulation", "photosensitive", "cviPresentation"],
  lowStimulationApplies: ["lowStimulation", "photosensitive", "cviPresentation"],
};

export function parseFieldList(text, constName) {
  const m = new RegExp(`export\\s+const\\s+${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]`).exec(text);
  if (!m) return null;
  return [...m[1].matchAll(/["'](\w+)["']/g)].map((x) => x[1]);
}

function readsField(line, field) {
  if (isComment(line)) return false;
  const access = new RegExp(`(\\?\\.|\\.)${field}\\b(?!\\s*=[^=])|\\[\\s*["']${field}["']\\s*\\]`);
  return access.test(line);
}

/** surfaceFiles: [{ rel, text }]. Returns the set of fields the surface reads. */
export function consumedFields(fields, surfaceFiles) {
  const consumed = new Set();
  for (const { text } of surfaceFiles) {
    const lines = text.split(/\r?\n/);
    for (const [helper, helperFields] of Object.entries(CONTRACT_HELPERS)) {
      if (lines.some((l) => !isComment(l) && new RegExp(`\\b${helper}\\s*\\(`).test(l))) {
        for (const f of helperFields) consumed.add(f);
      }
    }
    for (const f of fields) {
      if (!consumed.has(f) && lines.some((l) => readsField(l, f))) consumed.add(f);
    }
  }
  return consumed;
}

// ---------------------------------------------------------------------------
// 5. unscreened-text-channels

/**
 * Every place a learner's typed or spoken words enter the platform, from
 * the red-team audit (SF1) and Speech Buddy. A channel is screened when its
 * file calls `screenLearnerMessage(`; a Python channel when it calls
 * `screen_learner_message(` or reads the shared lexicon file. A channel
 * whose file moves must be declared again here.
 */
export const LEARNER_TEXT_CHANNELS = [
  { id: "web-brain-turn", file: "apps/web/src/server/services/brain/turn.ts" },
  { id: "web-bff-proxy", file: "apps/web/src/app/api/bff/[svc]/[...path]/route.ts" },
  { id: "tutor-svc-chat", file: "services/tutor-svc/src/routes/chat.ts" },
  { id: "tutor-svc-homework", file: "services/tutor-svc/src/routes/homework.ts" },
  { id: "learning-svc-free-text", file: "services/learning-svc/src/services/whole-learner-free-text.ts" },
  { id: "speech-buddy", file: "services/ai-svc/src/ai_svc/speech_buddy/safety.py" },
];

function screensLearnerText(rel, text) {
  const code = text.split(/\r?\n/).filter((l) => !isComment(l)).join("\n");
  if (rel.endsWith(".py")) return /\bscreen_learner_message\s*\(|learner-safety-lexicon/.test(code);
  return /\bscreenLearnerMessage\s*\(/.test(code);
}

export function textChannelSites(readFile, runtimeFiles) {
  const sites = [];
  for (const ch of LEARNER_TEXT_CHANNELS) {
    const text = readFile(ch.file);
    if (text === null) {
      sites.push({ check: "unscreened-text-channels", file: ch.file, line: 1, rule: `channel ${ch.id}: file not found`, evidence: "" });
    } else if (!screensLearnerText(ch.file, text)) {
      sites.push({ check: "unscreened-text-channels", file: ch.file, line: 1, rule: `channel ${ch.id}: does not call the shared screen`, evidence: "" });
    }
  }
  for (const { rel, text } of runtimeFiles) {
    if (rel.startsWith("packages/aivo-intelligence-contracts/")) continue;
    text.split(/\r?\n/).forEach((line, i) => {
      if (!isComment(line) && /\bCHAT_SAFETY_PATTERN\s*\.\s*(test|exec)\s*\(/.test(line)) {
        sites.push({ check: "unscreened-text-channels", file: rel, line: i + 1, rule: "deprecated CHAT_SAFETY_PATTERN screens learner text", evidence: line.trim() });
      }
    });
  }
  return sites;
}

// ---------------------------------------------------------------------------
// Evaluation

/**
 * vfs: { files: string[] (repo-relative), read(rel) -> string | null }.
 * Returns { sites, problems } where problems are P0 auditor faults.
 */
export function evaluate(vfs) {
  const problems = [];
  const runtime = vfs.files.filter(isRuntimeSource).map((rel) => ({ rel, text: vfs.read(rel) ?? "" }));
  const sites = [];
  // Level branches with no decision nearby: recorded for CC5 to route through
  // the adapter, never a site, never enforced.
  const unclassifiedLevelBranches = [];
  for (const { rel, text } of runtime) {
    for (const site of levelDecisionSites(rel, text)) {
      if (site.rule === "unclassified") unclassifiedLevelBranches.push(site);
      else sites.push(site);
    }
    sites.push(...fixedCorrectSites(rel, text));
    sites.push(...selfReportMasterySites(rel, text));
  }

  const indexText = vfs.read(CONTRACT_INDEX);
  const supportText = vfs.read(CONTRACT_SUPPORT);
  const a = indexText === null ? null : parseFieldList(indexText, "ACCESSIBILITY_FIELDS");
  const b = supportText === null ? null : parseFieldList(supportText, "ACCESS_SUPPORT_FIELDS");
  if (!a || !b || a.length === 0 || b.length === 0) {
    problems.push(`cannot read ACCESSIBILITY_FIELDS (${CONTRACT_INDEX}) or ACCESS_SUPPORT_FIELDS (${CONTRACT_SUPPORT})`);
  } else {
    const exported = (indexText ?? "") + "\n" + runtime.filter((f) => f.rel.startsWith("packages/accessibility-contract/src/")).map((f) => f.text).join("\n");
    for (const helper of Object.keys(CONTRACT_HELPERS)) {
      if (!new RegExp(`export\\s+function\\s+${helper}\\s*\\(`).test(exported)) {
        problems.push(`contract helper ${helper} is no longer exported by @aivo/accessibility-contract; update CONTRACT_HELPERS`);
      }
    }
    const fields = [...new Set([...a, ...b])];
    const surfaces = {
      web: runtime.filter((f) => f.rel.startsWith("apps/web/")),
      mobile: runtime.filter((f) => f.rel.startsWith("apps/mobile/")),
    };
    for (const [surface, files] of Object.entries(surfaces)) {
      const consumed = consumedFields(fields, files);
      for (const f of fields) {
        if (!consumed.has(f)) {
          const file = a.includes(f) ? CONTRACT_INDEX : CONTRACT_SUPPORT;
          sites.push({ check: "unconsumed-access-fields", file, line: 1, rule: `${f}: no ${surface} consumer`, evidence: f });
        }
      }
    }
  }

  sites.push(...textChannelSites((rel) => vfs.read(rel), runtime));
  return { sites, problems, unclassifiedLevelBranches };
}

export function countsByCheck(sites) {
  const counts = Object.fromEntries(CHECKS.map((c) => [c, 0]));
  for (const s of sites) counts[s.check] += 1;
  return counts;
}

// ---------------------------------------------------------------------------
// Self-test: planted cases every check must catch, and clean twins it must not.

function virtualFs(files) {
  return { files: Object.keys(files), read: (rel) => (rel in files ? files[rel] : null) };
}

const CLEAN_CONTRACT = {
  [CONTRACT_INDEX]: 'export const ACCESSIBILITY_FIELDS = [\n  "extraHints",\n  "largeText",\n] as const;\nexport function learnerRenderSettings(p) { return p; }\n',
  [CONTRACT_SUPPORT]: 'export const ACCESS_SUPPORT_FIELDS = ["lowStimulation"] as const;\nexport function lowStimulationApplies(s) { return s.lowStimulation; }\n',
  "apps/web/src/lesson.tsx": "const big = prefs.largeText;\nconst hints = prefs.extraHints;\nconst calm = lowStimulationApplies(s);\n",
  "apps/mobile/src/lesson.tsx": "const s = learnerRenderSettings(prefs);\nconst big = prefs?.largeText;\n",
  ...Object.fromEntries(
    LEARNER_TEXT_CHANNELS.map((ch) => [ch.file, ch.file.endsWith(".py") ? "screen_learner_message(text)\n" : "const s = screenLearnerMessage(text);\n"]),
  ),
};

export function runSelfTest() {
  const errors = [];
  const expectSites = (label, files, check, min, ruleRe) => {
    const { sites, problems } = evaluate(virtualFs({ ...CLEAN_CONTRACT, ...files }));
    const hit = sites.filter((s) => s.check === check && (!ruleRe || ruleRe.test(s.rule)));
    if (problems.length) errors.push(`${label}: unexpected auditor problems ${JSON.stringify(problems)}`);
    if (min === 0 ? hit.length !== 0 : hit.length < min) {
      errors.push(`${label}: expected ${min === 0 ? "no" : `>= ${min}`} ${check} sites, got ${hit.length} ${JSON.stringify(hit)}`);
    }
  };

  // Clean control: nothing at all.
  {
    const { sites, problems } = evaluate(virtualFs(CLEAN_CONTRACT));
    if (sites.length || problems.length) errors.push(`clean control: ${JSON.stringify({ sites, problems })}`);
  }

  // 1. level-decisions: the line matcher, then whole files.
  for (const [line, want] of [
    ['if (level === "NON_VERBAL") x()', true],
    ['const speechRequired = profile.functioningLevel !== "NON_VERBAL";', true],
    ["tpl = TEMPLATES[request.functioning_level]", true],
    ['if request.functioning_level in ("NON_VERBAL", "PRE_SYMBOLIC"):', true],
    ["switch (p.functioningLevel) {", true],
    ['case "LOW_VERBAL":', true],
    ["functioningLevel: input.functioningLevel,", false],
    ['functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],', false],
    ["<Field value={d.learner.functioningLevel} />", false],
    ['if (plan === "STANDARD") x()', false],
    ["functioning_level=functioning_level,", false],
    ['fl = current.get("functioning_level_profile", {})', false],
    ["const clinical = access.extras.get(lid)?.functioningLevel === true;", false],
    ["max_choices = _LEVEL_MAX_CHOICES.get(functioning_level, 4)", true],
    ['if (typeof body.functioningLevel === "string") x()', false],
  ]) {
    if (isLevelDecision(line) !== want) errors.push(`1 matcher: ${JSON.stringify(line)} should be ${want ? "a" : "not a"} level decision`);
  }
  expectSites("1 planted: tutors chosen by level", {
    "services/brain-svc/src/brain_svc/services/clone.py": 'if level == "NON_VERBAL":\n    active_tutors = ["echo", "harmony"]\n',
  }, "level-decisions", 1, /tutors/);
  expectSites("1 planted: speech gate by level", {
    "packages/tutor-surface-protocol/src/validators.ts": 'const speechRequired = profile.functioningLevel !== "NON_VERBAL";\n',
  }, "level-decisions", 1, /speech/);
  expectSites("1 clean: adapter, union type, comment", {
    "packages/aivo-intelligence-contracts/src/learner-support.ts": 'export function presentationFor(p) {\n  if (p.functioningLevel === "NON_VERBAL") return { maxChoices: 2 };\n}\n',
    "packages/x/src/types.ts": 'type L = "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL";\nconst subjects = [];\n',
    "packages/y/src/a.ts": '// functioningLevel used to pick tutors\nconst tutors = [];\n',
    "packages/z/src/__tests__/a.test.ts": 'if (functioningLevel === "NON_VERBAL") tutors = [];\n',
  }, "level-decisions", 0);

  {
    const { sites, unclassifiedLevelBranches } = evaluate(virtualFs({
      ...CLEAN_CONTRACT,
      "services/brain-svc/src/brain_svc/services/seed.py": "template = SEED_TEMPLATES.get(functioning_level, {})\n",
    }));
    if (sites.some((s) => s.check === "level-decisions")) errors.push("1: a lookup with no decision nearby must not be a site");
    if (unclassifiedLevelBranches.length !== 1) errors.push(`1: a lookup with no decision nearby must be listed as unclassified (got ${unclassifiedLevelBranches.length})`);
  }

  // 2. fixed-correct-choice
  expectSites("2 planted: Yes marked correct (CT4)", {
    "packages/level-transforms/src/transforms/nonVerbal.ts": 'choices: [\n  { id: "yes", label: "Yes", correct: true },\n  { id: "no", label: "No", correct: false },\n],\n',
  }, "fixed-correct-choice", 1, /generic-label/);
  expectSites("2 planted: correct by position", {
    "services/ai-svc/src/ai_svc/generators/quiz.py": "correct_index = 0\n",
  }, "fixed-correct-choice", 1, /position/);
  expectSites("2 clean: authored template and content-derived answer", {
    "packages/lesson-shell/src/templates/atlas.ts": 'choices: [{ t: "True" }, { t: "False", correct: true }],\n',
    "packages/level-transforms/src/transforms/lowVerbal.ts": "choices: a.choices.map((c) => ({ ...c, correct: c.id === a.answerId })),\n",
  }, "fixed-correct-choice", 0);

  // 3. self-report-mastery
  expectSites("3 planted: Got it adds mastery (CS2)", {
    "apps/web/src/server/services/special-needs/service.ts": 'if (body.selfReport === "Got it") {\n  readingMastery += 0.04;\n  await publish({ type: "MASTERY_UPDATED" });\n}\n',
  }, "self-report-mastery", 1);
  expectSites("3 clean: self-report logged, mastery from graded evidence far away", {
    "apps/web/src/server/services/special-needs/service.ts": 'audit({ selfReport: true, practiceOnly: true });\n' + "\n".repeat(40) + "await recordMastery(graded);\n",
  }, "self-report-mastery", 0);

  // 4. unconsumed-access-fields
  expectSites("4 planted: extraHints only written, never read (CS7)", {
    "apps/web/src/lesson.tsx": "const big = prefs.largeText;\nconst p = { extraHints: false };\nprefs.extraHints = true;\nconst calm = lowStimulationApplies(s);\n",
  }, "unconsumed-access-fields", 1, /^extraHints: no web consumer$/);
  {
    const { problems } = evaluate(virtualFs({ ...CLEAN_CONTRACT, [CONTRACT_INDEX]: 'export const ACCESSIBILITY_FIELDS = ["extraHints"] as const;\n' }));
    if (!problems.some((p) => /learnerRenderSettings/.test(p))) errors.push("4 planted: a renamed contract helper must be an auditor problem");
  }

  // 5. unscreened-text-channels
  expectSites("5 planted: channel on the deprecated pattern (SF1)", {
    "apps/web/src/server/services/brain/turn.ts": "import { screenLearnerMessage } from 'x';\nif (CHAT_SAFETY_PATTERN.test(text)) return { kind: 'safety' };\n",
  }, "unscreened-text-channels", 2);
  expectSites("5 planted: Python channel without the lexicon", {
    "services/ai-svc/src/ai_svc/speech_buddy/safety.py": "def screen(text):\n    return False\n",
  }, "unscreened-text-channels", 1, /speech-buddy/);
  {
    const files = { ...CLEAN_CONTRACT };
    delete files["services/tutor-svc/src/routes/chat.ts"];
    const { sites } = evaluate(virtualFs(files));
    if (!sites.some((s) => s.check === "unscreened-text-channels" && /tutor-svc-chat: file not found/.test(s.rule))) {
      errors.push("5 planted: a declared channel file that is gone must be a site");
    }
  }

  return errors;
}

// ---------------------------------------------------------------------------
// CLI

function gitFiles(root) {
  const out = execFileSync("git", ["ls-files", "-z", "--", "apps", "services", "packages"], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  return out.toString("utf8").split("\0").filter(Boolean);
}

function main(argv) {
  const rootArg = argv.find((a) => a.startsWith("--root="));
  const root = rootArg ? path.resolve(rootArg.slice("--root=".length)) : DEFAULT_ROOT;
  const modeArg = argv.find((a) => a.startsWith("--mode="));
  const mode = modeArg ? modeArg.slice("--mode=".length) : "measure";
  if (mode !== "measure" && mode !== "enforce") {
    console.error(`[${SCRIPT_NAME}] unknown --mode=${mode} (measure | enforce)`);
    return 2;
  }
  const quiet = argv.includes("--quiet");
  const asJson = argv.includes("--json");

  const selfTestErrors = runSelfTest();
  if (argv.includes("--self-test")) {
    if (selfTestErrors.length) {
      console.error(`[${SCRIPT_NAME}] SELF-TEST FAILED:\n - ${selfTestErrors.join("\n - ")}`);
      return 1;
    }
    if (!quiet) console.log(`[${SCRIPT_NAME}] self-test PASS (all planted cases caught, all clean twins pass)`);
    return 0;
  }

  const files = gitFiles(root);
  const vfs = {
    files,
    read: (rel) => {
      try {
        return fs.readFileSync(path.join(root, rel), "utf8");
      } catch {
        return null;
      }
    },
  };
  const { sites, problems, unclassifiedLevelBranches } = evaluate(vfs);
  const findings = [];
  for (const e of selfTestErrors) findings.push({ file: "scripts/audit-support-profile-invariants.mjs", line: 1, severity: "P0", message: `self-test failed: ${e}`, evidence: "" });
  for (const p of problems) findings.push({ file: "scripts/audit-support-profile-invariants.mjs", line: 1, severity: "P0", message: p, evidence: "" });
  if (mode === "enforce") {
    for (const s of sites) findings.push({ file: s.file, line: s.line, severity: "P1", message: `${s.check}: ${s.rule}`, evidence: String(s.evidence).slice(0, 200) });
  }
  const counts = countsByCheck(sites);
  const report = {
    tool: SCRIPT_NAME,
    mode,
    generatedAt: new Date().toISOString(),
    summary: { P0: findings.filter((f) => f.severity === "P0").length, P1: findings.filter((f) => f.severity === "P1").length, P2: 0, P3: 0 },
    findings,
    measurements: {
      counts,
      total: sites.length,
      sites,
      unclassifiedLevelBranches: { count: unclassifiedLevelBranches.length, sites: unclassifiedLevelBranches },
    },
  };
  const outDir = path.join(root, ".sweep");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `findings-${SCRIPT_NAME}.json`), JSON.stringify(report, null, 2) + "\n", "utf8");

  if (asJson) console.log(JSON.stringify(report, null, 2));
  else if (!quiet) {
    console.log(`${SCRIPT_NAME} — mode ${mode}, ${files.length} tracked files`);
    for (const c of CHECKS) console.log(`  ${c}: ${counts[c]}`);
    console.log(`  total sites: ${sites.length}${mode === "measure" ? " (measured, not findings)" : ""}`);
    console.log(`  level branches with no decision nearby (for CC5, never enforced): ${unclassifiedLevelBranches.length}`);
    console.log(findings.length ? `FAIL — ${findings.length} findings` : "PASS — 0 findings");
  }
  return findings.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  process.exitCode = main(process.argv.slice(2));
}
