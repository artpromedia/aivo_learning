#!/usr/bin/env node
/**
 * Keeps the "Contracts" section of the special-needs coordination board
 * verbatim.
 *
 * docs/release/special-needs-fix/COORDINATION.md is the one channel the four
 * agents share, and its Contracts section promises the Phase 0 types
 * exactly as the source declares them. This script copies each named
 * declaration (with its doc comment) out of the source files and writes
 * them between the two markers in the board. Nothing in a copied block is
 * retyped by hand.
 *
 *   node scripts/special-needs/sync-coordination-contracts.mjs          rewrite the block
 *   node scripts/special-needs/sync-coordination-contracts.mjs --check  exit 1 when the board is stale
 *   node scripts/special-needs/sync-coordination-contracts.mjs --self-test
 *
 * The lead runs it after every contract change, before pushing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BOARD = "docs/release/special-needs-fix/COORDINATION.md";
const BEGIN = "<!-- contracts:generated:begin (scripts/special-needs/sync-coordination-contracts.mjs; do not edit by hand) -->";
const END = "<!-- contracts:generated:end -->";

/** What is copied, in the order it appears on the board. */
const SOURCES = [
  {
    heading: "Learner support profile",
    file: "packages/aivo-intelligence-contracts/src/learner-support.ts",
    names: [
      "LEARNER_SUPPORT_PROFILE_VERSION",
      "LEARNER_SUPPORT_RULES_VERSION",
      "COMMUNICATION_MODES",
      "RECEPTIVE_LEVELS",
      "LearnerAacSystem",
      "LearnerCommunicationSupport",
      "ACCESS_INPUTS",
      "LearnerAccessSupport",
      "VISION_STATUSES",
      "HEARING_STATUSES",
      "SENSORY_CHANNELS",
      "SENSORY_SENSITIVITY_LEVELS",
      "LearnerSensorySupport",
      "REGULATION_TRIGGERS",
      "REGULATION_SUPPORTS",
      "BREAK_PREFERENCES",
      "SESSION_MINUTES_SOURCES",
      "DEMAND_STYLES",
      "LearnerRegulationSupport",
      "LearnerEnergySupport",
      "LearnerHealthSafetyFlags",
      "EARLY_COMMUNICATION_STAGES",
      "EARLY_LEARNING_SOURCES",
      "LearnerEarlyLearning",
      "DomainPlacement",
      "CONTENT_TOPICS",
      "CONTENT_EXCLUSION_SOURCES",
      "LearnerContentExclusion",
      "REPORTED_CATEGORIES",
      "SUPPORT_TOKENS",
      "SUPPORT_PROVENANCE_SECTIONS",
      "SupportSectionProvenance",
      "SUPPORT_EVIDENCE_SOURCES",
      "HEALTH_SAFETY_FIELDS",
      "LearnerSupportProfile",
    ],
  },
  {
    heading: "Presentation and academic target",
    file: "packages/aivo-intelligence-contracts/src/learner-support.ts",
    names: [
      "SUPPORT_RESPONSE_MODES",
      "CHOICE_LOADS",
      "READING_LOADS",
      "LearnerPresentation",
      "AdultPresentationChoices",
      "EARLY_STAGE_CHOICE_LOAD",
      "EARLY_STAGE_READING_LOAD",
      "REDUCED_CHOICES_LOAD",
      "AcademicTarget",
    ],
  },
  {
    heading: "Generation wire block (`support_context`, snake case)",
    file: "packages/aivo-intelligence-contracts/src/learner-support.ts",
    names: ["SUPPORT_AGE_BANDS", "SupportContextWire", "SUPPORT_CONTEXT_KEYS"],
  },
  {
    heading: "Trial records",
    file: "packages/aivo-intelligence-contracts/src/learner-support.ts",
    names: ["PROMPT_LEVELS", "TRIAL_RESPONSES", "TRIAL_SETTINGS", "TRIAL_SOURCES", "TrialRecord", "TrialEvidenceKind"],
  },
  {
    heading: "Adult alerts",
    file: "packages/aivo-intelligence-contracts/src/learner-support.ts",
    names: [
      "ADULT_ALERT_REASONS",
      "ADULT_ALERT_URGENCIES",
      "ADULT_ALERT_CONTEXTS",
      "ADULT_ALERT_RECIPIENT_ROLES",
      "ADULT_ALERT_DELIVERY_STATUSES",
      "AdultAlert",
      "ADULT_ALERT_DEFAULT_URGENCY",
      "ABUSE_DISCLOSURE_EXCLUDED_ROLES",
    ],
  },
  {
    heading: "Learner safety screen (CC12)",
    file: "packages/aivo-intelligence-contracts/src/learner-safety.ts",
    names: [
      "LEARNER_SAFETY_ROUTE_VERSION",
      "LEARNER_SAFETY_CATEGORIES",
      "LEARNER_SAFETY_CATEGORY_PRECEDENCE",
      "LEARNER_SAFETY_LANGUAGES",
      "LearnerSafetyLexiconEntry",
      "CrisisResourceContact",
      "CrisisResource",
      "CRISIS_RESOURCE_MAX_AGE_DAYS",
      "LearnerSafetyScreenOptions",
      "LearnerSafetyScreen",
    ],
  },
  {
    heading: "Safety-record retention by place (CC17, D14 as amended 2026-12-06)",
    file: "packages/aivo-intelligence-contracts/src/safety-record-retention.ts",
    names: [
      "SAFETY_RECORD_RETENTION_VERSION",
      "SAFETY_SERVICE_CONTEXTS",
      "SAFETY_RECORD_READERS",
      "SAFETY_RECORD_CUSTODIANS",
      "SAFETY_RETENTION_TRIGGERS",
      "SAFETY_RETENTION_BASES",
      "SAFETY_RETENTION_EVERYWHERE",
      "LegalCitation",
      "SafetyRuleCheck",
      "SafetyRetentionPeriod",
      "SafetyRetentionSpan",
      "SafetyRetentionRule",
      "SafetyRetentionQuery",
      "SafetyRetentionUnruledReason",
      "SafetyRetentionDeadline",
      "SafetyRetentionDecision",
    ],
  },
  {
    heading: "Events (`@aivo/events`)",
    file: "packages/events/src/support-events.ts",
    names: [
      "SUPPORT_PROFILE_UPDATE_SOURCES",
      "LearnerSupportProfileUpdated",
      "PLAN_ACCOMMODATION_CHANGES",
      "IepPlanAccommodationsChanged",
      "LearnerAdultAlertRaised",
      "LearnerTrialRecorded",
      "CONTENT_EXCLUSION_CHANGES",
      "LearnerContentExclusionChanged",
      "SUPPORT_EVENT_FORBIDDEN_KEYS",
    ],
  },
  {
    heading: "Content pack: LevelVariant v2 and activity topics (`@aivo/content-pack`)",
    file: "packages/content-pack/src/types.ts",
    names: ["LevelVariant", "VARIANT_SCORING_MODES", "VARIANT_AUTHORSHIPS", "TEMPLATE_BY_DEFAULT_LEVELS"],
  },
  {
    heading: "Access support settings (`@aivo/accessibility-contract`)",
    file: "packages/accessibility-contract/src/support-settings.ts",
    names: [
      "AccessSupportSettings",
      "ACCESS_SUPPORT_FIELDS",
      "ACCESS_SUPPORT_DEFAULTS",
      "ACCESS_SUPPORT_PROTECTIVE_FIELDS",
      "AccessSupportFloor",
    ],
  },
];

const OPEN = new Set(["{", "[", "("]);
const CLOSE = new Set(["}", "]", ")"]);

/**
 * The text of one exported const, type or interface, from its doc comment
 * (when one sits directly above it) to the line that closes it. Throws when
 * the name is not declared exactly once: a silent miss would leave the
 * board short without anyone noticing.
 */
export function extractDeclaration(source, name) {
  const lines = source.split("\n");
  const pattern = new RegExp(`^export (?:const|type|interface) ${name}\\b`);
  const starts = lines.flatMap((line, index) => (pattern.test(line) ? [index] : []));
  if (starts.length !== 1) {
    throw new Error(`expected exactly one declaration of ${name}, found ${starts.length}`);
  }
  const start = starts[0];

  let first = start;
  if (start > 0 && lines[start - 1].trim().endsWith("*/")) {
    let cursor = start - 1;
    while (cursor >= 0 && !/^\s*\/\*/.test(lines[cursor])) cursor -= 1;
    if (cursor >= 0) first = cursor;
  }

  let depth = 0;
  let inBlockComment = false;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    let inString = null;
    for (let column = 0; column < line.length; column += 1) {
      const char = line[column];
      const next = line[column + 1];
      if (inBlockComment) {
        if (char === "*" && next === "/") {
          inBlockComment = false;
          column += 1;
        }
        continue;
      }
      if (inString) {
        if (char === "\\") column += 1;
        else if (char === inString) inString = null;
        continue;
      }
      if (char === "/" && next === "/") break;
      if (char === "/" && next === "*") {
        inBlockComment = true;
        column += 1;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") inString = char;
      else if (OPEN.has(char)) depth += 1;
      else if (CLOSE.has(char)) depth -= 1;
    }
    if (inBlockComment) continue;
    const trimmed = line.trimEnd();
    const closesInterface = /^export interface /.test(lines[start]) && depth === 0 && trimmed.endsWith("}");
    const closesStatement = depth === 0 && trimmed.endsWith(";");
    if (index >= start && (closesInterface || closesStatement)) {
      return lines.slice(first, index + 1).join("\n");
    }
  }
  throw new Error(`declaration of ${name} never closes`);
}

export function buildBlock(read) {
  const parts = [BEGIN, ""];
  for (const { heading, file, names } of SOURCES) {
    const source = read(file);
    parts.push(`#### ${heading}`, "", `Source: \`${file}\`.`, "", "```ts");
    parts.push(names.map((name) => extractDeclaration(source, name)).join("\n\n"));
    parts.push("```", "");
  }
  parts.push(END);
  return parts.join("\n");
}

export function replaceBlock(board, block) {
  const begin = board.indexOf(BEGIN);
  const end = board.indexOf(END);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error(`${BOARD} is missing the contracts markers`);
  }
  return board.slice(0, begin) + block + board.slice(end + END.length);
}

function selfTest() {
  const sample = [
    "/** A list. */",
    'export const THINGS = ["a", "b; c", "}"] as const;',
    "export type Thing = (typeof THINGS)[number];",
    "",
    "/**",
    " * A shape.",
    " */",
    "export interface Shape {",
    "  /** nested { brace in a comment */",
    "  inner: { value: string } | null;",
    "  list: Array<{ id: string }>;",
    "}",
    "",
    "export type Union =",
    '  | { kind: "a"; value: string }',
    '  | { kind: "b" };',
    "export const TABLE: Record<string, number> = {",
    "  a: 1,",
    "};",
  ].join("\n");
  const cases = [
    ["THINGS", '/** A list. */\nexport const THINGS = ["a", "b; c", "}"] as const;'],
    ["Thing", "export type Thing = (typeof THINGS)[number];"],
    [
      "Shape",
      "/**\n * A shape.\n */\nexport interface Shape {\n  /** nested { brace in a comment */\n  inner: { value: string } | null;\n  list: Array<{ id: string }>;\n}",
    ],
    ["Union", 'export type Union =\n  | { kind: "a"; value: string }\n  | { kind: "b" };'],
    ["TABLE", "export const TABLE: Record<string, number> = {\n  a: 1,\n};"],
  ];
  let failed = 0;
  for (const [name, expected] of cases) {
    const actual = extractDeclaration(sample, name);
    if (actual !== expected) {
      failed += 1;
      console.error(`self-test: ${name} extracted wrongly:\n${actual}`);
    }
  }
  for (const missing of ["Nope", "Thin"]) {
    try {
      extractDeclaration(sample, missing);
      failed += 1;
      console.error(`self-test: ${missing} should not be found`);
    } catch {
      // expected
    }
  }
  const board = `intro\n${BEGIN}\nold\n${END}\noutro\n`;
  if (replaceBlock(board, `${BEGIN}\nnew\n${END}`) !== `intro\n${BEGIN}\nnew\n${END}\noutro\n`) {
    failed += 1;
    console.error("self-test: replaceBlock did not replace between the markers");
  }
  try {
    replaceBlock("no markers", "x");
    failed += 1;
    console.error("self-test: a board without markers should be refused");
  } catch {
    // expected
  }
  if (failed > 0) process.exit(1);
  console.log(`sync-coordination-contracts self-test: ${cases.length + 4} checks passed.`);
}

function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has("--self-test")) return selfTest();
  const read = (file) => readFileSync(join(repoRoot, file), "utf8");
  const board = read(BOARD);
  const next = replaceBlock(board, buildBlock(read));
  if (args.has("--check")) {
    if (next !== board) {
      console.error(`${BOARD}: the Contracts block is stale. Run: node scripts/special-needs/sync-coordination-contracts.mjs`);
      process.exit(1);
    }
    console.log(`${BOARD}: the Contracts block matches the source.`);
    return;
  }
  if (next === board) {
    console.log(`${BOARD}: the Contracts block already matches the source.`);
    return;
  }
  writeFileSync(join(repoRoot, BOARD), next);
  console.log(`${BOARD}: Contracts block rewritten from source.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
