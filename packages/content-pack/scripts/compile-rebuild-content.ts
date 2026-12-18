/**
 * compile-rebuild-content: the one-time content compiler for the rebuild
 * (docs/rebuild, repair R4, build plan step 0.4; PRD LSN-16, LSN-17, R-06, R-20).
 *
 * Reads the seed packs for math, ELA, writing, science, speech and SEL
 * (`src/seeds/{math,ela,writing,science,speech,sel}-*.ts`) and the
 * intervention packs other than transition (`src/seeds/interventions`),
 * validates every activity with the existing checks, maps it to skill-graph
 * node ids from `packages/skill-graphs`, and writes:
 *
 *   <out>/{math,english,science,speech,sel}/{prek,k,1..12}.json[.gz]
 *   <out>/hold-report.json[.gz]  every held item and held level variant, with the checks' text
 *   <out>/README.md       the file format, field by field
 *   <out>/COVERAGE.md     servable scored lessons, baseline items (LSN-17)
 *   <out>/HOLD-REPORT.md  a summary of the holds
 *
 * Checks used, all from this package and run unchanged:
 *   - `validateAuthoredPackFloor` (validate-floor.ts), which runs
 *     `validateContentPack` (validate.ts) and `neurodiversityLintIssues`
 *     (content-lint.ts), on a fixed clock so the output does not depend on
 *     the day it runs;
 *   - `levelVariantFindings` (validate-floor.ts), the R-06 level checks, on
 *     every NON_VERBAL and PRE_SYMBOLIC level an activity declares.
 *
 * Usage (from this folder; the tsconfig maps @aivo/skill-graphs to source):
 *   tsx --tsconfig tsconfig.json compile-rebuild-content.ts --out <dir>
 *   tsx --tsconfig tsconfig.json compile-rebuild-content.ts --out <dir> --check
 *   tsx --tsconfig tsconfig.json compile-rebuild-content.ts --measure
 * Options:
 *   --format pretty|compact|gzip
 *                             two-space JSON (pretty), no whitespace (compact), or
 *                             compact JSON compressed with zlib.gzipSync at level 9
 *                             in `.json.gz` files (gzip). Without the flag the
 *                             compiler uses pretty, and refuses to write when the
 *                             JSON would exceed 40 MB: it prints the size per
 *                             subject instead, so a person chooses the format.
 *   --measure                 print sizes and counts; write nothing.
 *   --check                   exit 1 if the files in --out differ from what the
 *                             compiler would write (missing, changed or extra
 *                             files). A .gz file is compared by its decompressed
 *                             text, since the gzip header's OS byte differs between
 *                             platforms. `science-probe/` belongs to another step
 *                             and is neither written nor checked.
 *
 * The output is deterministic: no timestamps, no random ids, keys of source
 * objects sorted, items in pack order then authored order.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

import { getSeedGraph, indexGraph, isServableGraph } from "@aivo/skill-graphs";
import type { Skill, SkillGraph } from "@aivo/skill-graphs";

import type { Activity, Asset, ContentPack, ContentPackIssue } from "../src/types.js";
import { FUNCTIONING_LEVELS, LEVEL_CLAIM_LIMITS, levelVariantFindings, validateAuthoredPackFloor } from "../src/validate-floor.js";
import type { LevelClaimFinding, LevelClaimLevel } from "../src/validate-floor.js";
import { ARTICULATION_INTERVENTIONS } from "../src/seeds/interventions/articulation.js";
import { COMMUNICATION_INTERVENTIONS } from "../src/seeds/interventions/communication.js";
import { LITERACY_INTERVENTIONS } from "../src/seeds/interventions/literacy.js";
import { NUMBER_SENSE_INTERVENTIONS } from "../src/seeds/interventions/number-sense.js";
import type { DraftIntervention } from "../src/seeds/interventions/build.js";
import { authoredItemCountsByBand, COVERAGE_GRADE_BANDS } from "../../item-bank/src/coverage-query.js";

// ───────────────────────────── constants ─────────────────────────────

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTENT_PACK_SRC = resolve(HERE, "../src");
const SEEDS_DIR = join(CONTENT_PACK_SRC, "seeds");
const REPO_ROOT = resolve(HERE, "../../..");

export const FORMAT_ID = "aivo-rebuild-content/1";
export const COMPILER_PATH = "packages/content-pack/scripts/compile-rebuild-content.ts";
/** The clock the floor's date checks run on. Fixed so a later run writes the same bytes. */
export const CHECK_CLOCK = "2026-12-18T00:00:00Z";
/** Above this many bytes of JSON the compiler stops unless --format is given. */
export const SIZE_LIMIT_BYTES = 40_000_000;
export const HOLD_LIST_FORMAT_ID = "aivo-rebuild-hold-list/1";
/** A folder under --out that another build step owns: never written, never checked. */
export const FOREIGN_DIRS: readonly string[] = ["science-probe"];

/** The seed files the PRD names (LSN-16): six subject prefixes, pre-K to grade 12. */
export const SEED_FILE_RE = /^(math|ela|writing|science|speech|sel)-.*\.ts$/;

export type OutSubject = "math" | "english" | "science" | "speech" | "sel";
export const OUT_SUBJECTS: readonly OutSubject[] = ["math", "english", "science", "speech", "sel"];
const OUT_SUBJECT_OF_PREFIX: Record<string, OutSubject> = {
  math: "math",
  ela: "english",
  writing: "english",
  science: "science",
  speech: "speech",
  sel: "sel",
};
/** English strand by seed file prefix: `ela-*` files are reading, `writing-*` files writing. */
const STRAND_OF_PREFIX: Record<string, string> = { ela: "reading", writing: "writing" };
/** Intervention packs carry a source subject; map it the same way. */
const OUT_SUBJECT_OF_PACK_SUBJECT: Record<string, OutSubject> = {
  math: "math",
  ela: "english",
  writing: "english",
  science: "science",
  speech: "speech",
  sel: "sel",
};

export const GRADES = ["prek", "k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type Grade = (typeof GRADES)[number];
const GRADE_OF_BAND: Record<string, Grade> = {
  PRE_K: "prek",
  K: "k",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  "10": "10",
  "11": "11",
  "12": "12",
};

export type AgeBand = "prek-2" | "3-5" | "6-8" | "9-12" | "unknown";
export const AGE_BANDS: readonly Exclude<AgeBand, "unknown">[] = ["prek-2", "3-5", "6-8", "9-12"];
/**
 * Age band of a pack grade. The groups are `GRADE_BAND_GROUPS` in
 * validate-floor.ts ("early childhood / primary PK-2, elementary 3-5,
 * middle 6-8, high 9-12"), which that file does not export.
 */
const AGE_BAND_OF_PACK_GRADE: Record<string, Exclude<AgeBand, "unknown">> = {
  PRE_K: "prek-2",
  K: "prek-2",
  "1": "prek-2",
  "2": "prek-2",
  "3": "3-5",
  "4": "3-5",
  "5": "3-5",
  "6": "6-8",
  "7": "6-8",
  "8": "6-8",
  "9": "9-12",
  "10": "9-12",
  "11": "9-12",
  "12": "9-12",
};
/**
 * Age band of a `band:` tag. The tag values are `BandGroupKey` in
 * seeds/remediation-shared.ts, whose `BAND_SUPPORTS` registers are
 * "kindergarten objects" (K), "early-elementary" (1-2),
 * "age-respectful upper-elementary" (3-5), "age-respectful middle-school"
 * (6-8) and "age-respectful young-adult" (9-12).
 */
const AGE_BAND_OF_TAG: Record<string, Exclude<AgeBand, "unknown">> = {
  "band:K": "prek-2",
  "band:1-2": "prek-2",
  "band:3-5": "3-5",
  "band:6-8": "6-8",
  "band:9-12": "9-12",
};

/** Phases that teach and collect no evidence (`UNSCORED_PHASES` in validate-floor.ts, not exported). */
const UNSCORED_PHASES = new Set(["instruction", "reteach"]);
/**
 * Activity types that ask for no response, and the scoring defaults, from
 * `NO_RESPONSE_TYPES`, `CONSTRUCTED_RESPONSE_TYPES`,
 * `OBSERVATIONAL_BY_DEFAULT_SUBJECTS` and `servedScoring` in
 * packages/tutor-runtime/src/index.ts (dropped in the rebuild, so copied here).
 */
const NO_RESPONSE_TYPES = new Set(["narration", "video", "audio"]);
const CONSTRUCTED_RESPONSE_TYPES = new Set(["voice", "draw"]);
const OBSERVATIONAL_BY_DEFAULT_SUBJECTS = new Set(["speech", "sel", "executive_function", "life_skills"]);

const R06_LEVELS: readonly LevelClaimLevel[] = ["NON_VERBAL", "PRE_SYMBOLIC"];
type Level = (typeof FUNCTIONING_LEVELS)[number];

// ───────────────────────────── source loading ─────────────────────────────

export interface SourcePack {
  /** Path from the repository root, e.g. packages/content-pack/src/seeds/math-1-fall-2026.ts. */
  file: string;
  kind: "lesson" | "intervention";
  /** Seed file prefix (math, ela, writing, ...) for lessons; the pack subject for interventions. */
  prefix: string;
  pack: ContentPack;
  intervention?: { flag: string; band: string; grades: readonly string[]; draftGraph: SkillGraph };
}

function repoPath(abs: string): string {
  return relative(REPO_ROOT, abs).split("\\").join("/");
}

export function includedSeedFiles(): string[] {
  return readdirSync(SEEDS_DIR)
    .filter((f) => SEED_FILE_RE.test(f))
    .sort();
}

/** Seed pack files left out, grouped by subject prefix, for the reports. */
export function excludedSeedSubjects(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of readdirSync(SEEDS_DIR).sort()) {
    if (!f.endsWith("-fall-2026.ts") || SEED_FILE_RE.test(f)) continue;
    const m = f.match(/^([a-z]+(?:-[a-z]+)*?)-(?:\d|g\d|k|prek|novice)/);
    const key = m ? m[1]! : f;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

function isPack(value: unknown): value is ContentPack {
  return !!value && typeof value === "object" && Array.isArray((value as ContentPack).activities);
}

export async function loadSeedPack(file: string): Promise<SourcePack> {
  const abs = join(SEEDS_DIR, file);
  const mod = (await import(pathToFileURL(abs).href)) as Record<string, unknown>;
  const packs = Object.keys(mod)
    .sort()
    .map((k) => mod[k])
    .filter(isPack);
  if (packs.length !== 1) throw new Error(`${file} exports ${packs.length} packs; expected exactly one`);
  const prefix = file.match(SEED_FILE_RE)![1]!;
  return { file: repoPath(abs), kind: "lesson", prefix, pack: packs[0]! };
}

export function loadInterventionPacks(): SourcePack[] {
  const modules: Array<[string, readonly DraftIntervention[]]> = [
    ["literacy.ts", LITERACY_INTERVENTIONS],
    ["number-sense.ts", NUMBER_SENSE_INTERVENTIONS],
    ["communication.ts", COMMUNICATION_INTERVENTIONS],
    ["articulation.ts", ARTICULATION_INTERVENTIONS],
  ];
  const out: SourcePack[] = [];
  for (const [file, drafts] of modules) {
    for (const d of drafts) {
      out.push({
        file: repoPath(join(SEEDS_DIR, "interventions", file)),
        kind: "intervention",
        prefix: String(d.pack.subject),
        pack: d.pack,
        intervention: { flag: d.flag, band: d.band, grades: [...d.grades], draftGraph: d.graph },
      });
    }
  }
  return out;
}

export async function loadAllSources(): Promise<SourcePack[]> {
  const seeds: SourcePack[] = [];
  for (const f of includedSeedFiles()) seeds.push(await loadSeedPack(f));
  return [...seeds, ...loadInterventionPacks()];
}

// ───────────────────────────── helpers ─────────────────────────────

/** Deep copy with object keys sorted; `undefined` members dropped. */
export function sortKeysDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => sortKeysDeep(v)) as unknown as T;
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(rec).sort()) {
      if (rec[k] === undefined) continue;
      out[k] = sortKeysDeep(rec[k]);
    }
    return out as T;
  }
  return value;
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.;])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function unique<T>(xs: Iterable<T>): T[] {
  return [...new Set(xs)];
}

// ───────────────────────────── provenance ─────────────────────────────

export type AuthoredBy = "agent" | "generated" | "unrecorded";

export interface PackProvenance {
  /** From the pack's release notes: "AI-authored"/"Agent-authored" is agent, "generated from" is generated. */
  authoredBy: AuthoredBy;
  /** The release-note sentence the value rests on, verbatim; null when unrecorded. */
  authoredByEvidence: string | null;
  /** Release-note sentences about review, approval or attestation, verbatim. */
  reviewStatements: string[];
  /** `owner-attested:<date>` tokens found in the release notes. */
  ownerAttestations: string[];
  /** No pack records a review by a named subject or special-education specialist. */
  specialistReview: "unrecorded";
}

const REVIEW_SENTENCE_RE = /\b(review|reviewed|approved|approval|attest|attestation|attested|red-team|self-asserted|specialist)\b/i;

export function packProvenance(pack: ContentPack): PackProvenance {
  const notes = pack.review?.releaseNotes ?? "";
  const sentences = sentencesOf(notes);
  const agent = sentences.find((s) => /\b(AI|Agent)-authored\b/.test(s));
  const generated = sentences.find((s) => /\bgenerated from\b/.test(s));
  const authoredBy: AuthoredBy = agent ? "agent" : generated ? "generated" : "unrecorded";
  return {
    authoredBy,
    authoredByEvidence: agent ?? generated ?? null,
    reviewStatements: sentences.filter((s) => REVIEW_SENTENCE_RE.test(s)),
    ownerAttestations: unique(notes.match(/owner-attested:\d{4}-\d{2}-\d{2}/g) ?? []).sort(),
    specialistReview: "unrecorded",
  };
}

// ───────────────────────────── skill mapping ─────────────────────────────

export interface SkillMapping {
  primary: Skill;
  graph: SkillGraph;
  /** Node ids. Only the activity's own skill: see `mapSkill`. */
  nodes: string[];
  /** The skill's framework references as "FRAMEWORK:code". */
  standards: string[];
}

/**
 * Map an activity to skill-graph nodes using only what the seed carries:
 * `activity.skillId`, looked up in the pack's own `skillGraphRefs` with
 * `getSeedGraph` and `indexGraph`, in a graph `isServableGraph` accepts.
 * The skill's framework codes are recorded as `standards` but not expanded
 * into more nodes with `findByFrameworkCode`: a sub-skill also references
 * its parent standard (ccss-math.HSF.IF.C.7e.logarithms carries HSF-IF.C.7
 * and HSF-IF.C.7e), and the parent code returns every sibling sub-skill, so
 * expanding would credit nodes the item does not teach. No text similarity.
 */
export function mapSkill(pack: ContentPack, activity: Activity): SkillMapping | { reason: string } {
  for (const ref of pack.skillGraphRefs ?? []) {
    const graph = getSeedGraph(ref);
    if (!graph) continue;
    const skill = indexGraph(graph).get(activity.skillId);
    if (!skill) continue;
    if (!isServableGraph(graph)) {
      return { reason: `skill "${activity.skillId}" is in graph "${graph.id}", which is a draft and not served` };
    }
    const standards = unique((skill.frameworkRefs ?? []).map((r) => `${r.framework}:${r.code}`)).sort();
    return { primary: skill, graph, nodes: [skill.id], standards };
  }
  const known = (pack.skillGraphRefs ?? []).filter((r) => getSeedGraph(r));
  return {
    reason:
      known.length === 0
        ? `skill "${activity.skillId}" cannot be mapped: none of the pack's skill graphs (${(pack.skillGraphRefs ?? []).join(", ")}) is in packages/skill-graphs`
        : `skill "${activity.skillId}" is not a node of the pack's skill graphs (${known.join(", ")}) in packages/skill-graphs`,
  };
}

// ───────────────────────────── scoring ─────────────────────────────

export function isScored(activity: Activity): boolean {
  return !UNSCORED_PHASES.has(activity.phase ?? "") && !NO_RESPONSE_TYPES.has(activity.type) && activity.freeForm !== true;
}

/** `servedScoring` from tutor-runtime, with "accuracy" for its `undefined`. */
export function scoringOf(activity: Activity, packSubject: string): "accuracy" | "observational" | "prompt_level" {
  if (activity.scoring) return activity.scoring;
  if (activity.tags?.includes("score:observational")) return "observational";
  if (!OBSERVATIONAL_BY_DEFAULT_SUBJECTS.has(packSubject)) return "accuracy";
  const keyed = (activity.choices ?? []).some((c) => c.correct === true);
  if (keyed && !CONSTRUCTED_RESPONSE_TYPES.has(activity.type)) return "accuracy";
  return "observational";
}

/** Paths of the answer-key fields present in the written activity (the server strips these). */
export function answerKeyFields(activity: Activity): string[] {
  const out: string[] = [];
  const choiceKeys = (prefix: string, choices: Activity["choices"]) => {
    if (!choices) return;
    if (choices.some((c) => c.correct !== undefined)) out.push(`${prefix}choices[].correct`);
    if (choices.some((c) => c.value !== undefined)) out.push(`${prefix}choices[].value`);
  };
  choiceKeys("", activity.choices);
  if (activity.expectedAnswer !== undefined) out.push("expectedAnswer");
  if (activity.rubric !== undefined) out.push("rubric");
  for (const level of FUNCTIONING_LEVELS) {
    choiceKeys(`adaptations.variants.${level}.`, activity.adaptations?.variants?.[level]?.choices);
  }
  return out;
}

// ───────────────────────────── compile ─────────────────────────────

export interface HeldItem {
  file: string;
  packId: string;
  itemId: string;
  reasons: Array<{ code: string; detail: string }>;
}

export interface HeldLevel {
  file: string;
  packId: string;
  itemId: string;
  level: LevelClaimLevel;
  findings: LevelClaimFinding[];
}

export interface CompiledItem {
  id: string;
  packId: string;
  kind: "lesson" | "intervention";
  subject: OutSubject;
  strand: string | null;
  grade: Grade;
  skillNodes: string[];
  skillGraph: string;
  standards: string[];
  ageBand: AgeBand;
  ageBandSource: "band-tag" | "pack-grade" | "conflict" | "none";
  youngChildFraming: boolean | "unknown";
  presentationLevels: Level[];
  heldLevels: LevelClaimLevel[];
  scored: boolean;
  scoring: "accuracy" | "observational" | "prompt_level" | null;
  answerKeyFields: string[];
  authoredBy: AuthoredBy;
  check: {
    floor: "passed";
    levelChecks: Partial<Record<LevelClaimLevel, "passed">>;
    ownerAttestations: string[];
    agentCheckedEdit: string | null;
    specialistReview: "unrecorded";
  };
  activity: Activity;
}

export interface CompiledPackMeta {
  id: string;
  title: string;
  version: string;
  kind: "lesson" | "intervention";
  seedFile: string;
  sourceSubject: string;
  gradeBand: string;
  skillGraphRefs: string[];
  publisher: ContentPack["publisher"];
  license: string;
  publishedAt: string;
  provenance: PackProvenance;
  review: ContentPack["review"] | null;
  levelAdaptations: ContentPack["levelAdaptations"] | null;
  unclaimedLevels: ContentPack["unclaimedLevels"] | null;
  defaultAdaptations: ContentPack["defaultAdaptations"] | null;
  assets: Asset[];
}

export interface PackResult {
  source: SourcePack;
  provenance: PackProvenance;
  items: CompiledItem[];
  heldItems: HeldItem[];
  heldLevels: HeldLevel[];
  floorIssueCount: number;
  /** Interventions only: floor issue codes when the pack's own draft graph is supplied to the floor. */
  floorCodesWithDraftGraph: string[] | null;
}

function ageBandFor(pack: ContentPack, activity: Activity): Pick<CompiledItem, "ageBand" | "ageBandSource"> {
  const tags = (activity.tags ?? []).filter((t) => t.startsWith("band:"));
  const fromPack = AGE_BAND_OF_PACK_GRADE[String(pack.gradeBand)];
  if (tags.length > 0) {
    const fromTags = unique(tags.map((t) => AGE_BAND_OF_TAG[t] ?? "unknown"));
    if (fromTags.length !== 1 || fromTags[0] === "unknown") return { ageBand: "unknown", ageBandSource: "conflict" };
    if (fromPack && fromPack !== fromTags[0]) return { ageBand: "unknown", ageBandSource: "conflict" };
    return { ageBand: fromTags[0] as AgeBand, ageBandSource: "band-tag" };
  }
  if (fromPack) return { ageBand: fromPack, ageBandSource: "pack-grade" };
  return { ageBand: "unknown", ageBandSource: "none" };
}

/** Compile one source pack: floor, mapping, level checks, wrapper. */
export function compilePack(source: SourcePack): PackResult {
  const { pack } = source;
  const provenance = packProvenance(pack);
  const issues: ContentPackIssue[] = validateAuthoredPackFloor(pack, { now: Date.parse(CHECK_CLOCK) });
  const activityIds = new Set(pack.activities.map((a) => a.id));
  const packIssues = issues.filter((i) => !i.refId || !activityIds.has(i.refId));
  const itemIssues = new Map<string, ContentPackIssue[]>();
  for (const i of issues) {
    if (i.refId && activityIds.has(i.refId)) itemIssues.set(i.refId, [...(itemIssues.get(i.refId) ?? []), i]);
  }

  const items: CompiledItem[] = [];
  const heldItems: HeldItem[] = [];
  const heldLevels: HeldLevel[] = [];
  const packSubject = String(pack.subject);

  for (const activity of pack.activities) {
    const reasons: HeldItem["reasons"] = [
      ...packIssues.map((i) => ({ code: `floor:${i.code}`, detail: i.detail })),
      ...(itemIssues.get(activity.id) ?? []).map((i) => ({ code: `floor:${i.code}`, detail: i.detail })),
    ];
    const mapping = mapSkill(pack, activity);
    if ("reason" in mapping) reasons.push({ code: "skill_unmapped", detail: mapping.reason });
    if (reasons.length > 0 || "reason" in mapping) {
      heldItems.push({ file: source.file, packId: pack.id, itemId: activity.id, reasons });
      continue;
    }

    // R-06: every declared NON_VERBAL or PRE_SYMBOLIC level must pass the level checks.
    const declared = new Set(activity.adaptations?.functioningLevels ?? []);
    const kept: Level[] = [];
    const failed: LevelClaimLevel[] = [];
    for (const level of FUNCTIONING_LEVELS) {
      if (!declared.has(level)) continue;
      if ((R06_LEVELS as readonly string[]).includes(level)) {
        const findings = levelVariantFindings(activity, level as LevelClaimLevel, packSubject);
        if (findings.length > 0) {
          failed.push(level as LevelClaimLevel);
          heldLevels.push({ file: source.file, packId: pack.id, itemId: activity.id, level: level as LevelClaimLevel, findings });
          continue;
        }
      }
      kept.push(level);
    }
    if (kept.length === 0) {
      heldItems.push({
        file: source.file,
        packId: pack.id,
        itemId: activity.id,
        reasons: [
          {
            code: "no_presentation_level",
            detail: `every level the activity declares (${[...declared].join(", ") || "none"}) is held by the level checks, so no presentation level is left`,
          },
        ],
      });
      continue;
    }

    // The written activity: the source activity, minus NON_VERBAL and
    // PRE_SYMBOLIC variants that are held or not declared, with
    // functioningLevels narrowed to the levels kept.
    const written = sortKeysDeep(structuredClone(activity)) as Activity;
    if (written.adaptations) {
      written.adaptations.functioningLevels = [...kept];
      const variants = written.adaptations.variants;
      if (variants) {
        for (const level of R06_LEVELS) if (!kept.includes(level)) delete variants[level];
        written.adaptations = sortKeysDeep(written.adaptations);
      }
    }

    const { ageBand, ageBandSource } = ageBandFor(pack, activity);
    const grade = GRADE_OF_BAND[String(mapping.primary.gradeBand)];
    if (!grade) throw new Error(`${activity.id}: skill ${mapping.primary.id} has grade band ${mapping.primary.gradeBand}`);
    const scored = isScored(activity);
    const levelChecks: CompiledItem["check"]["levelChecks"] = {};
    for (const level of R06_LEVELS) if (kept.includes(level)) levelChecks[level] = "passed";
    const edit = (activity.tags ?? []).find((t) => t.startsWith("agent-checked-edit:"));

    items.push({
      id: activity.id,
      packId: pack.id,
      kind: source.kind,
      subject:
        source.kind === "lesson" ? OUT_SUBJECT_OF_PREFIX[source.prefix]! : OUT_SUBJECT_OF_PACK_SUBJECT[packSubject]!,
      strand: source.kind === "lesson" ? (STRAND_OF_PREFIX[source.prefix] ?? null) : packSubject === "ela" ? "reading" : null,
      grade,
      skillNodes: mapping.nodes,
      skillGraph: mapping.graph.id,
      standards: mapping.standards,
      ageBand,
      ageBandSource,
      youngChildFraming: ageBand === "unknown" ? "unknown" : ageBand === "prek-2",
      presentationLevels: kept,
      heldLevels: failed,
      scored,
      scoring: scored ? scoringOf(activity, packSubject) : null,
      answerKeyFields: answerKeyFields(written),
      authoredBy: provenance.authoredBy,
      check: {
        floor: "passed",
        levelChecks,
        ownerAttestations: provenance.ownerAttestations,
        agentCheckedEdit: edit ? edit.slice("agent-checked-edit:".length) : null,
        specialistReview: "unrecorded",
      },
      activity: written,
    });
  }

  const draftGraph = source.intervention?.draftGraph;
  const floorCodesWithDraftGraph = draftGraph
    ? unique(
        validateAuthoredPackFloor(pack, {
          now: Date.parse(CHECK_CLOCK),
          resolveGraph: (id) => (id === draftGraph.id ? draftGraph : undefined),
        }).map((i) => i.code),
      ).sort()
    : null;
  return { source, provenance, items, heldItems, heldLevels, floorIssueCount: issues.length, floorCodesWithDraftGraph };
}

function packMeta(result: PackResult, assetIds: Set<string>): CompiledPackMeta {
  const { pack } = result.source;
  return {
    id: pack.id,
    title: pack.title,
    version: pack.version,
    kind: result.source.kind,
    seedFile: result.source.file,
    sourceSubject: String(pack.subject),
    gradeBand: String(pack.gradeBand),
    skillGraphRefs: [...pack.skillGraphRefs],
    publisher: sortKeysDeep(pack.publisher),
    license: pack.license,
    publishedAt: pack.publishedAt,
    provenance: result.provenance,
    review: pack.review ? sortKeysDeep(pack.review) : null,
    levelAdaptations: pack.levelAdaptations ? sortKeysDeep(pack.levelAdaptations) : null,
    unclaimedLevels: pack.unclaimedLevels ? sortKeysDeep(pack.unclaimedLevels) : null,
    defaultAdaptations: pack.defaultAdaptations ? sortKeysDeep(pack.defaultAdaptations) : null,
    assets: (pack.assets ?? [])
      .filter((a) => assetIds.has(a.id))
      .map((a) => sortKeysDeep(a))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  };
}

function assetRefsOf(activity: Activity): string[] {
  const refs = [...(activity.assetRefs ?? [])];
  for (const level of FUNCTIONING_LEVELS) refs.push(...(activity.adaptations?.variants?.[level]?.assetRefs ?? []));
  return refs;
}

export interface Compilation {
  results: PackResult[];
  /** One JSON value per subject and grade, keyed "{subject}/{grade}" (no extension). */
  jsonFiles: Map<string, unknown>;
  /** The full hold list, written as hold-report.json[.gz]. */
  holdList: unknown;
}

export function compileAll(sources: SourcePack[]): Compilation {
  const results = sources.map(compilePack);

  // Ids must be unique across everything written.
  const seen = new Map<string, string>();
  for (const r of results) {
    for (const item of r.items) {
      const prev = seen.get(item.id);
      if (prev) throw new Error(`duplicate item id "${item.id}" in ${prev} and ${r.source.file}`);
      seen.set(item.id, r.source.file);
    }
  }

  const byFile = new Map<string, { subject: OutSubject; grade: Grade; results: Map<string, { result: PackResult; items: CompiledItem[] }> }>();
  for (const r of [...results].sort((a, b) => (a.source.pack.id < b.source.pack.id ? -1 : 1))) {
    for (const item of r.items) {
      const key = `${item.subject}/${item.grade}`;
      if (!byFile.has(key)) byFile.set(key, { subject: item.subject, grade: item.grade, results: new Map() });
      const entry = byFile.get(key)!;
      if (!entry.results.has(r.source.pack.id)) entry.results.set(r.source.pack.id, { result: r, items: [] });
      entry.results.get(r.source.pack.id)!.items.push(item);
    }
  }

  const jsonFiles = new Map<string, unknown>();
  for (const subject of OUT_SUBJECTS) {
    for (const grade of GRADES) {
      const key = `${subject}/${grade}`;
      const entry = byFile.get(key);
      const packs: CompiledPackMeta[] = [];
      const items: CompiledItem[] = [];
      for (const { result, items: packItems } of entry ? entry.results.values() : []) {
        const assetIds = new Set(packItems.flatMap((i) => assetRefsOf(i.activity)));
        packs.push(packMeta(result, assetIds));
        items.push(...packItems);
      }
      jsonFiles.set(key, {
        format: FORMAT_ID,
        compiledBy: COMPILER_PATH,
        checkClock: CHECK_CLOCK,
        subject,
        grade,
        packs,
        items,
      });
    }
  }

  const holdList = {
    format: HOLD_LIST_FORMAT_ID,
    compiledBy: COMPILER_PATH,
    checkClock: CHECK_CLOCK,
    heldItems: results.flatMap((r) =>
      r.heldItems.map((h) => ({ seedFile: h.file, packId: h.packId, itemId: h.itemId, reasons: h.reasons })),
    ),
    heldLevels: results.flatMap((r) =>
      r.heldLevels.map((h) => ({
        seedFile: h.file,
        packId: h.packId,
        itemId: h.itemId,
        level: h.level,
        findings: h.findings.map((f) => ({ code: f.code, detail: f.detail })),
      })),
    ),
  };

  return { results, jsonFiles, holdList };
}

// ───────────────────────────── serialisation ─────────────────────────────

export type JsonFormat = "pretty" | "compact" | "gzip";

/** The JSON text of a value: two-space for pretty, no whitespace for compact and gzip. */
export function serialise(value: unknown, format: JsonFormat): string {
  return `${JSON.stringify(value, null, format === "pretty" ? 2 : undefined)}\n`;
}

export function jsonExt(format: JsonFormat): string {
  return format === "gzip" ? ".json.gz" : ".json";
}

/** gzip at level 9. Node writes mtime 0, so equal text gives equal bytes on one platform. */
export function gzip(text: string): Buffer {
  return gzipSync(Buffer.from(text, "utf8"), { level: 9 });
}

export interface OutputFile {
  /** The text the file holds, decompressed. `--check` compares this. */
  text: string;
  /** The bytes written to disk. */
  data: Buffer;
}

export interface SubjectSize {
  /** Bytes of JSON text. */
  text: number;
  /** Bytes on disk (equal to `text` unless gzip). */
  disk: number;
}

function encode(text: string, format: JsonFormat): OutputFile {
  return { text, data: format === "gzip" ? gzip(text) : Buffer.from(text, "utf8") };
}

/** Every file the compiler writes for `format`, keyed by path relative to --out, sorted. */
/** One grade of the science probe file (`science-probe/items.json`), for COVERAGE.md. */
export interface ProbeGradeRow {
  grade: string;
  ageBand: string;
  target: number;
  items: number;
  /** Items a separate agent run passed: check status `agent_checked` or `agent_checked_with_corrections`. */
  checked: number;
  byCheckStatus: Record<string, number>;
}

const PROBE_GRADE_ORDER = ["prek", "k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

/**
 * Counts the science probe items per grade against each grade's target and by
 * check status. The probe file is written by build plan step 0.9, not by this
 * compiler; COVERAGE.md reports it because the step's acceptance names it.
 */
export function summariseProbe(json: unknown): ProbeGradeRow[] {
  if (!json || typeof json !== "object") throw new Error("science-probe/items.json is not an object");
  const byGrade = json as Record<string, { ageBand?: unknown; targetCount?: unknown; items?: unknown }>;
  const extra = Object.keys(byGrade).filter((g) => !PROBE_GRADE_ORDER.includes(g));
  if (extra.length) throw new Error(`science-probe/items.json has unknown grade keys: ${extra.join(", ")}`);
  return PROBE_GRADE_ORDER.filter((g) => g in byGrade).map((g) => {
    const entry = byGrade[g]!;
    const items = Array.isArray(entry.items) ? (entry.items as Array<{ checkStatus?: unknown }>) : [];
    const byCheckStatus: Record<string, number> = {};
    for (const it of items) {
      const status = typeof it.checkStatus === "string" ? it.checkStatus : "missing";
      byCheckStatus[status] = (byCheckStatus[status] ?? 0) + 1;
    }
    return {
      grade: g,
      ageBand: typeof entry.ageBand === "string" ? entry.ageBand : "",
      target: typeof entry.targetCount === "number" ? entry.targetCount : 0,
      items: items.length,
      checked: Object.entries(byCheckStatus).reduce((n, [k, v]) => (k.startsWith("agent_checked") ? n + v : n), 0),
      byCheckStatus,
    };
  });
}

export function renderFiles(c: Compilation, format: JsonFormat, probe: ProbeGradeRow[] | null = null): Map<string, OutputFile> {
  const out = new Map<string, OutputFile>();
  const sizes = new Map<string, SubjectSize>();
  for (const [base, value] of c.jsonFiles) {
    const file = encode(serialise(value, format), format);
    out.set(`${base}${jsonExt(format)}`, file);
    sizes.set(base, { text: Buffer.byteLength(file.text), disk: file.data.length });
  }
  const holdName = `hold-report${jsonExt(format)}`;
  const hold = encode(serialise(c.holdList, format), format);
  out.set(holdName, hold);
  out.set("README.md", encode(readme(c, format, sizes, { text: Buffer.byteLength(hold.text), disk: hold.data.length }), "compact"));
  out.set("COVERAGE.md", encode(coverageReport(c, probe), "compact"));
  out.set("HOLD-REPORT.md", encode(holdReport(c, holdName), "compact"));
  return new Map([...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** JSON text bytes per subject in a format; gzip sizes compress every file. */
export function sizesBySubject(c: Compilation, format: JsonFormat): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of c.jsonFiles) {
    const subject = k.split("/")[0]!;
    const text = serialise(v, format);
    out[subject] = (out[subject] ?? 0) + (format === "gzip" ? gzip(text).length : Buffer.byteLength(text));
  }
  return out;
}

// ───────────────────────────── reports ─────────────────────────────

function table(header: string[], rows: Array<Array<string | number>>): string {
  const line = (cells: Array<string | number>) => `| ${cells.map(String).join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

function count<T>(xs: T[], pred: (x: T) => boolean): number {
  let n = 0;
  for (const x of xs) if (pred(x)) n += 1;
  return n;
}

function allItems(c: Compilation): CompiledItem[] {
  return c.results.flatMap((r) => r.items);
}

function readme(c: Compilation, format: JsonFormat, sizes: Map<string, SubjectSize>, hold: SubjectSize): string {
  const ext = jsonExt(format);
  const gz = format === "gzip";
  const bySubject = OUT_SUBJECTS.map((s) => {
    const xs = [...sizes.entries()].filter(([k]) => k.startsWith(`${s}/`)).map(([, v]) => v);
    return { s, text: xs.reduce((n, v) => n + v.text, 0), disk: xs.reduce((n, v) => n + v.disk, 0) };
  });
  const total = { text: bySubject.reduce((n, v) => n + v.text, 0), disk: bySubject.reduce((n, v) => n + v.disk, 0) };
  const [largestName, largest] = [...sizes.entries()].reduce((a, b) => (b[1].text > a[1].text ? b : a));
  // Compressed sizes are rounded to 0.1 MB: another zlib build may compress a few bytes differently.
  const mbText = (n: number) => (n / 1_000_000).toFixed(2);
  const mbDisk = (n: number) => (gz ? (n / 1_000_000).toFixed(1) : mbText(n));
  const sizeTable = table(
    ["Subject", "JSON text (MB)", gz ? "Compressed on disk, about (MB)" : "On disk (MB)"],
    [...bySubject.map((v) => [v.s, mbText(v.text), mbDisk(v.disk)]), ["total", mbText(total.text), mbDisk(total.disk)]],
  );
  const readSnippet = gz
    ? `import fs from "node:fs";
import zlib from "node:zlib";

const file = JSON.parse(zlib.gunzipSync(fs.readFileSync("content/math/3.json.gz")).toString("utf8"));`
    : `import fs from "node:fs";

const file = JSON.parse(fs.readFileSync("content/math/3.json", "utf8"));`;
  const lessons = c.results.filter((r) => r.source.kind === "lesson");
  const interventions = c.results.filter((r) => r.source.kind === "intervention");
  const excluded = Object.entries(excludedSeedSubjects())
    .map(([k, n]) => `${k} (${n})`)
    .join(", ");
  return `# content/

Compiled lesson content for the five subjects, pre-K to grade 12. Generated by \`${COMPILER_PATH}\` in the aivo_learning repository from the seed packs in \`packages/content-pack/src/seeds\` there. Do not edit these files by hand: change the seed and run the compiler again.

## Files

| Path | What it holds |
| --- | --- |
| \`{subject}/{grade}${ext}\` | The servable items whose skill node is taught at that grade${gz ? ", as compact JSON compressed with gzip" : ""}. Subjects: \`math\`, \`english\`, \`science\`, \`speech\`, \`sel\`. Grades: \`prek\`, \`k\`, \`1\` to \`12\`. Every subject has all 14 files (70 in all); a file with no items is a gap. |
| \`hold-report${ext}\` | Every item and every level variant that was not written, with the seed file, the item id and the checks' exact text${gz ? ", compressed with gzip" : ""}. |
| \`HOLD-REPORT.md\` | A summary of the holds, and how to read \`hold-report${ext}\`. |
| \`COVERAGE.md\` | Servable scored lessons per subject, grade, presentation level and age band, and the baseline item counts (PRD LSN-17). |
| \`science-probe/\` | Not written by this compiler. Another step of the build plan owns it; the compiler's \`--check\` ignores it. |

## Reading the files

${gz ? "Each `.json.gz` file is the compact JSON text (UTF-8, no whitespace, one newline at the end) compressed with `zlib.gzipSync` at level 9. Read one with:" : "Each `.json` file is UTF-8 JSON. Read one with:"}

\`\`\`js
${readSnippet}
\`\`\`

Sizes per subject (MB are millions of bytes):

${sizeTable}

\`hold-report${ext}\` is ${mbText(hold.text)} MB of JSON text${gz ? `, about ${mbDisk(hold.disk)} MB compressed` : ""}. The largest file is \`${largestName}${ext}\`, ${mbText(largest.text)} MB of JSON text.

On the server, load one subject and grade when a lesson needs it and keep it in a cache keyed by subject and grade; do not load every file at start. Measured with Node 22.23 on this output: parsing all 70 files kept about 106 MB on the V8 heap and raised the process's peak memory by about 160 MB.

To check that the files match the seeds, run the compiler with \`--check\` and the same \`--format\`.${gz ? " It compares the decompressed text, not the compressed bytes, because the gzip header records the operating system that wrote it." : ""}

## Inputs

- ${lessons.length} seed files in \`packages/content-pack/src/seeds\` whose names start with \`math-\`, \`ela-\`, \`writing-\`, \`science-\`, \`speech-\` or \`sel-\`, one pack each.
- ${interventions.length} intervention packs from \`seeds/interventions\`: \`literacy.ts\`, \`number-sense.ts\`, \`communication.ts\` and \`articulation.ts\`. \`transition.ts\` is left out.
- Left out: the seed files of other subjects, by file prefix with the number of files: ${excluded}. Also \`seeds/early-learning.ts\`, \`seeds/superseded\` and \`src/leveled-variants\`, which are not among these seed files.

## How an item gets here

1. The compiler loads each seed pack and runs the publish floor on it: \`validateAuthoredPackFloor\` in \`packages/content-pack/src/validate-floor.ts\`, which also runs \`validateContentPack\` (\`validate.ts\`) and the neurodiversity lint (\`content-lint.ts\`). The date checks run on the fixed clock in \`checkClock\`. A floor issue on the pack, or on the item, holds the item.
2. It maps the item to skill-graph nodes (see \`skillNodes\`). An item it cannot map is held.
3. It runs the R-06 level checks (\`levelVariantFindings\` in \`validate-floor.ts\`) on every NON_VERBAL and PRE_SYMBOLIC level the item declares, whoever wrote the variant. A level with any finding is removed from the item and listed in the hold report. An item left with no level is held.
4. Everything left is written.

## JSON file

Top-level fields:

| Field | Meaning |
| --- | --- |
| \`format\` | \`${FORMAT_ID}\`. Changes when a field changes meaning. |
| \`compiledBy\` | Path of the compiler in the source repository. |
| \`checkClock\` | The time the floor's date checks ran against. Fixed, so output does not depend on the day of the run. |
| \`subject\`, \`grade\` | The file's subject and grade. |
| \`packs\` | One entry per source pack with items in this file, sorted by pack id. |
| \`items\` | The items, in pack order, then in the order the pack authored them. |

### \`packs[]\`

| Field | Meaning |
| --- | --- |
| \`id\`, \`title\`, \`version\`, \`publisher\`, \`license\`, \`publishedAt\`, \`skillGraphRefs\` | Copied from the source \`ContentPack\` (\`packages/content-pack/src/types.ts\`). |
| \`kind\` | \`lesson\` for the seed packs, \`intervention\` for the intervention packs. |
| \`seedFile\` | The source file, from the repository root. |
| \`sourceSubject\` | \`ContentPack.subject\` as authored (\`ela\`, \`writing\`, \`math\`, ...). Two writing files, \`writing-g9-lessons\` and \`writing-g11-lessons\`, say \`ela\`. |
| \`gradeBand\` | \`ContentPack.gradeBand\`: the grade the pack was written for. Band packs (for example \`math-9-12\`) record the band's first grade. |
| \`provenance.authoredBy\` | \`agent\` when the release notes say "AI-authored" or "Agent-authored", \`generated\` when they say the pack was "generated from" a named source, otherwise \`unrecorded\`. |
| \`provenance.authoredByEvidence\` | The release-note sentence that value rests on, verbatim, or null. |
| \`provenance.reviewStatements\` | Release-note sentences about review, approval or attestation, verbatim. |
| \`provenance.ownerAttestations\` | The \`owner-attested:<date>\` records in the release notes. |
| \`provenance.specialistReview\` | Always \`unrecorded\`: no compiled pack records a review by a named subject or special-education specialist (their review blocks name a team or a queue, not a person). Nothing here may be shown as specialist-reviewed. |
| \`review\` | The source \`PackReview\` block, unchanged. Its \`contentDigest\` covers the whole source pack, not the items written here, so do not verify it against this file. |
| \`levelAdaptations\`, \`unclaimedLevels\`, \`defaultAdaptations\` | Copied from the source pack; null when absent. \`levelAdaptations\` is the pack's own teacher-facing text and may describe a level whose variants were held. |
| \`assets\` | The source \`Asset\` entries that the items in this file reference, sorted by id. |

### \`items[]\`

| Field | Meaning |
| --- | --- |
| \`id\` | \`Activity.id\` from the seed. Unique across all files. Never generated. |
| \`packId\` | The source pack; its entry is in \`packs\`. |
| \`kind\` | \`lesson\` or \`intervention\`. |
| \`subject\` | \`math\`, \`english\`, \`science\`, \`speech\` or \`sel\`. ELA and writing seeds are \`english\`. |
| \`strand\` | For \`english\`: \`reading\` for items from \`ela-*\` seed files, \`writing\` for items from \`writing-*\` seed files. Null for other subjects. |
| \`grade\` | The grade of the item's primary skill node (\`Skill.gradeBand\`), which is the file's grade. It can differ from the pack's \`gradeBand\`: a grade-2 pack that probes a grade-1 skill puts that item in \`1.json\`. |
| \`skillNodes\` | Skill-graph node ids from \`packages/skill-graphs\`, unchanged. Today one id: \`Activity.skillId\`, found in one of the pack's \`skillGraphRefs\` graphs, which is not a draft. Framework codes are not expanded into more nodes, because a sub-skill also carries its parent standard's code and that code matches every sibling sub-skill. Nothing is matched by text. |
| \`skillGraph\` | The graph that holds the node. |
| \`standards\` | The skill node's \`frameworkRefs\` as \`FRAMEWORK:code\`, sorted. |
| \`ageBand\` | The age the item is framed for: \`prek-2\`, \`3-5\`, \`6-8\`, \`9-12\` or \`unknown\`. From the activity's \`band:\` tag when it has one (the registers in \`seeds/remediation-shared.ts\`), otherwise from the pack's \`gradeBand\`. \`unknown\` when the tag and the pack disagree or neither says. |
| \`ageBandSource\` | \`band-tag\`, \`pack-grade\`, \`conflict\` or \`none\`. |
| \`youngChildFraming\` | True when \`ageBand\` is \`prek-2\`: the item was written for children in pre-K to grade 2. PRD R-20: never serve such an item to a learner enrolled in grade 6 or above. \`unknown\` when the age band is unknown; treat that as true. The planner also prefers the learner's own age band where one exists (LSN-18); that is a planner rule, not this flag. |
| \`presentationLevels\` | The levels the item may be served at, in the order STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC. NON_VERBAL and PRE_SYMBOLIC appear only when their variant passed the R-06 level checks. STANDARD, SUPPORTED and LOW_VERBAL appear as the seed declares them; R-06 sets no checks for them. |
| \`heldLevels\` | Levels the seed declared that failed the level checks and were removed. At such a level, show another item for the skill or "not adapted yet" (R-06). |
| \`scored\` | True when the item collects evidence: its phase is not \`instruction\` or \`reteach\`, its type asks for a response (not \`narration\`, \`video\` or \`audio\`), and it is not \`freeForm\`. |
| \`scoring\` | For scored items: \`accuracy\`, \`observational\` or \`prompt_level\`, by the rule of \`servedScoring\` in \`packages/tutor-runtime\`: the authored \`scoring\` if set, \`observational\` if tagged \`score:observational\`, and otherwise \`accuracy\`, except that a speech or SEL item is \`observational\` unless it has a choice marked correct and is not a \`voice\` or \`draw\` item. Null for unscored items. A served level variant's own \`scoring\` overrides it. |
| \`answerKeyFields\` | The paths in \`activity\` that hold the answer key: \`choices[].correct\`, \`choices[].value\`, \`expectedAnswer\`, \`rubric\`, and the same choice fields inside \`adaptations.variants.<LEVEL>\`. They are kept here; the server strips them before a step reaches the learner. |
| \`authoredBy\` | The pack's \`provenance.authoredBy\`. |
| \`check.floor\` | \`passed\`: the publish floor ran on the source pack with no issue for this item or its pack. |
| \`check.levelChecks\` | \`passed\` for each of NON_VERBAL and PRE_SYMBOLIC that is in \`presentationLevels\`. |
| \`check.ownerAttestations\` | As in the pack's provenance. |
| \`check.agentCheckedEdit\` | The batch id when the item carries an \`agent-checked-edit:<batch>\` tag (\`seeds/agent-checked-edits.ts\`, applied by \`seeds/seal-seed.ts\`): text an agent wrote and a separate agent run checked, with no person's review. Otherwise null. |
| \`check.specialistReview\` | Always \`unrecorded\`. |
| \`activity\` | The source \`Activity\` (\`packages/content-pack/src/types.ts\`), keys sorted. Two changes: \`adaptations.functioningLevels\` is narrowed to \`presentationLevels\`, and the NON_VERBAL or PRE_SYMBOLIC variants that were held or not declared are removed. Each remaining variant keeps its \`authoredBy\` and \`agentReview\`; a variant without \`authoredBy\` has no authorship record in the seed. |

## Using it

In the source, \`planSession\` in \`packages/tutor-runtime\` composed a session from one \`ContentPack\` and read its \`activities\`, \`defaultAdaptations\`, \`id\`, \`subject\` and \`version\`, and matched the learner's \`MasteryRecord.skillId\` (\`packages/pedagogy\`) to \`Activity.skillId\`. To rebuild that input, take a pack entry and the items with its \`packId\` from every file of the subject, and use \`activity\` from each. \`packages/lesson-shell\` composes from its own templates and scene specs and reads no \`Activity\`. Do not run the pack floor again on a rebuilt pack: held items and levels are missing, so its per-level counts and digest no longer match the source.
`;
}

function coverageReport(c: Compilation, probe: ProbeGradeRow[] | null = null): string {
  const items = allItems(c);
  const scored = items.filter((i) => i.scored);
  const lines: string[] = [];
  lines.push("# Coverage");
  lines.push("");
  lines.push(
    `Generated by \`${COMPILER_PATH}\` from the files in this folder. Counts are measured, not estimated. "Servable" means written to this folder: the item passed the publish floor (clock ${CHECK_CLOCK}), mapped to a skill node, and is listed at the level after the R-06 level checks. "Scored" is the \`scored\` field in README.md.`,
  );
  lines.push("");
  lines.push(
    'A cell reads "skills / items": the number of skill nodes with at least one servable scored item, then the number of servable scored items. A lesson is composed for a skill, so the first number is the number of servable scored lessons. "gap" means zero: show the adult "not available yet" for that grade (LSN-17), never filler.',
  );
  lines.push("");

  const cell = (xs: CompiledItem[]) => {
    if (xs.length === 0) return "gap";
    return `${new Set(xs.map((x) => x.skillNodes[0])).size} / ${xs.length}`;
  };

  lines.push("## Totals");
  lines.push("");
  lines.push(
    table(
      ["Subject", ...GRADES],
      OUT_SUBJECTS.map((s) => [s, ...GRADES.map((g) => cell(scored.filter((i) => i.subject === s && i.grade === g)))]),
    ),
  );
  lines.push("");
  lines.push(
    `Items written: ${items.length} (${scored.length} scored, ${items.length - scored.length} unscored). The \`scoring\` of the scored items, by the rule in README.md:`,
  );
  lines.push("");
  lines.push(
    table(
      ["Subject", "Written", "Scored", "Accuracy", "Observational", "Prompt level"],
      OUT_SUBJECTS.map((s) => {
        const xs = items.filter((i) => i.subject === s);
        const ys = xs.filter((i) => i.scored);
        return [
          s,
          xs.length,
          ys.length,
          count(ys, (i) => i.scoring === "accuracy"),
          count(ys, (i) => i.scoring === "observational"),
          count(ys, (i) => i.scoring === "prompt_level"),
        ];
      }),
    ),
  );
  lines.push("");

  lines.push("## Servable scored lessons by presentation level and age band");
  lines.push("");
  lines.push(
    "One table per subject and level. Rows are grades (the grade of the skill), columns are the age band the item is framed for. A learner enrolled in grade 6 or above who is placed at a lower grade must not get an item framed for pre-K to grade 2 (R-20), and the planner prefers the learner's own age band for every learner (LSN-18). A gap off the diagonal means no item for that grade is framed for that age band.",
  );
  for (const s of OUT_SUBJECTS) {
    lines.push("");
    lines.push(`### ${s}`);
    for (const level of FUNCTIONING_LEVELS) {
      const xs = scored.filter((i) => i.subject === s && i.presentationLevels.includes(level));
      lines.push("");
      lines.push(`#### ${s}, ${level}`);
      lines.push("");
      const unknown = xs.filter((i) => i.ageBand === "unknown");
      lines.push(
        table(
          ["Grade", ...AGE_BANDS, ...(unknown.length > 0 ? ["unknown"] : [])],
          GRADES.map((g) => [
            g,
            ...AGE_BANDS.map((b) => cell(xs.filter((i) => i.grade === g && i.ageBand === b))),
            ...(unknown.length > 0 ? [cell(unknown.filter((i) => i.grade === g))] : []),
          ]),
        ),
      );
    }
  }
  lines.push("");

  lines.push("## Authorship and check status");
  lines.push("");
  lines.push(
    "Items written, by the pack's recorded authorship (README.md, `provenance.authoredBy`). No item has a recorded specialist review.",
  );
  lines.push("");
  lines.push(
    table(
      ["Subject", "Grade", "Written", "agent", "generated", "unrecorded", "Agent-checked edits"],
      OUT_SUBJECTS.flatMap((s) =>
        GRADES.map((g) => {
          const xs = items.filter((i) => i.subject === s && i.grade === g);
          return [
            s,
            g,
            xs.length,
            count(xs, (i) => i.authoredBy === "agent"),
            count(xs, (i) => i.authoredBy === "generated"),
            count(xs, (i) => i.authoredBy === "unrecorded"),
            count(xs, (i) => i.check.agentCheckedEdit !== null),
          ];
        }),
      ),
    ),
  );
  lines.push("");
  const lv = (level: LevelClaimLevel) => items.filter((i) => i.presentationLevels.includes(level));
  const byVariantAuthor = (level: LevelClaimLevel) => {
    const xs = lv(level);
    const m = new Map<string, number>();
    for (const i of xs) {
      const a = i.activity.adaptations?.variants?.[level]?.authoredBy ?? "undeclared";
      m.set(a, (m.get(a) ?? 0) + 1);
    }
    return [...m.entries()].sort().map(([k, v]) => `${k} ${v}`).join(", ") || "none";
  };
  lines.push(
    `Level variants that passed the R-06 checks, by the variant's own \`authoredBy\`: NON_VERBAL ${lv("NON_VERBAL").length} (${byVariantAuthor("NON_VERBAL")}); PRE_SYMBOLIC ${lv("PRE_SYMBOLIC").length} (${byVariantAuthor("PRE_SYMBOLIC")}). An \`agent_checked\` variant was written by an agent and checked by a separate agent run; no person reviewed it.`,
  );
  lines.push("");

  lines.push("## Age band records");
  lines.push("");
  lines.push(
    table(
      ["Source of the age band", "Items"],
      (["band-tag", "pack-grade", "conflict", "none"] as const).map((k) => [k, count(items, (i) => i.ageBandSource === k)]),
    ),
  );
  lines.push("");
  lines.push(
    `Items with age band \`unknown\`: ${count(items, (i) => i.ageBand === "unknown")}. Items with \`youngChildFraming\` true: ${count(items, (i) => i.youngChildFraming === true)}.`,
  );
  lines.push("");

  lines.push("## Baseline items");
  lines.push("");
  lines.push(
    "Active production items per subject and grade in `packages/item-bank` (`authoredItemCountsByBand` in `src/coverage-query.ts`: items with at least one active variant, grade decoded from the skill id). The item bank keeps ELA and writing apart; `english` is their sum. These items are not compiled into this folder.",
  );
  lines.push("");
  const bank: Record<string, Record<string, number>> = {};
  for (const s of ["math", "ela", "writing", "science", "speech", "sel"] as const) {
    bank[s] = authoredItemCountsByBand(s) as Record<string, number>;
  }
  const bankGrades = COVERAGE_GRADE_BANDS.map(String);
  const bankRow = (label: string, counts: (g: string) => number) => {
    const xs = bankGrades.map(counts);
    return [label, ...xs.map((n) => (n === 0 ? "gap" : n)), xs.reduce((a, b) => a + b, 0)];
  };
  lines.push(
    table(
      ["Subject", ...bankGrades.map((g) => GRADE_OF_BAND[g] ?? g), "Total"],
      [
        bankRow("math", (g) => bank.math![g] ?? 0),
        bankRow("english (ela + writing)", (g) => (bank.ela![g] ?? 0) + (bank.writing![g] ?? 0)),
        bankRow("of which ela", (g) => bank.ela![g] ?? 0),
        bankRow("of which writing", (g) => bank.writing![g] ?? 0),
        bankRow("science", (g) => bank.science![g] ?? 0),
        bankRow("speech", (g) => bank.speech![g] ?? 0),
        bankRow("sel", (g) => bank.sel![g] ?? 0),
      ],
    ),
  );
  lines.push("");

  lines.push("## Science probe items");
  lines.push("");
  if (!probe) {
    lines.push("No `science-probe/items.json` was found in the output folder. Build plan step 0.9 writes it; this compiler only reports it.");
    lines.push("");
    return lines.join("\n");
  }
  const statuses = [...new Set(probe.flatMap((r) => Object.keys(r.byCheckStatus)))].sort();
  const sum = (f: (r: ProbeGradeRow) => number) => probe.reduce((n, r) => n + f(r), 0);
  lines.push(
    "Build plan step 0.9 writes `science-probe/items.json`; this compiler does not write or check it and only counts it here. Every probe item is field-test only: it never counts toward placement and is not calibrated. Checked items are those a separate agent run passed (`agent_checked` or `agent_checked_with_corrections`); only they may be served, so the target is compared with them. None has been reviewed by a person.",
  );
  lines.push("");
  lines.push(
    table(
      ["Grade", "Age band", "Target", "Items", "Checked", "Checked short of target", ...statuses.map((s) => `\`${s}\``)],
      [
        ...probe.map((r) => [
          r.grade,
          r.ageBand,
          r.target,
          r.items,
          r.checked,
          Math.max(0, r.target - r.checked),
          ...statuses.map((s) => r.byCheckStatus[s] ?? 0),
        ]),
        ["Total", "", sum((r) => r.target), sum((r) => r.items), sum((r) => r.checked), sum((r) => Math.max(0, r.target - r.checked)), ...statuses.map((s) => sum((r) => r.byCheckStatus[s] ?? 0))],
      ],
    ),
  );
  lines.push("");
  return lines.join("\n");
}

/** What each level-check finding means, from `levelVariantFindings` and `LEVEL_CLAIM_LIMITS`. */
function findingMeaning(code: string): string {
  const nv = LEVEL_CLAIM_LIMITS.NON_VERBAL;
  const ps = LEVEL_CLAIM_LIMITS.PRE_SYMBOLIC;
  switch (code) {
    case "level_variant_missing":
      return "The level is declared but has no variant prompt.";
    case "level_variant_authorship_undeclared":
      return "The variant does not declare `authoredBy`, so it reads as a template.";
    case "level_variant_template":
      return "The variant declares `authoredBy: template`: made by a generator from the STANDARD activity and not reviewed for that level.";
    case "agent_checked_without_review":
      return "The variant is `agent_checked` without a complete review by a separate agent run.";
    case "agent_batch_withdrawn":
      return "The variant's agent batch was withdrawn after its sample audit.";
    case "level_variant_repeats_standard_prompt":
      return "The variant prompt contains the STANDARD prompt.";
    case "level_variant_reading_load":
      return `The variant prompt has more words than the level allows (NON_VERBAL ${nv.maxPromptWords}, PRE_SYMBOLIC ${ps.maxPromptWords}).`;
    case "level_variant_choice_count":
      return `The item offers more choices than the level allows (NON_VERBAL ${nv.maxChoices}, PRE_SYMBOLIC ${ps.maxChoices}).`;
    case "level_variant_label_length":
      return `A choice label has more words than the level allows (NON_VERBAL ${nv.maxChoiceLabelWords}, PRE_SYMBOLIC ${ps.maxChoiceLabelWords}).`;
    case "pre_symbolic_literacy_claim_unobserved":
      return "PRE_SYMBOLIC is claimed on a decoding, encoding or writing item outside the instruction and reteach phases, without observational scoring and an evidence claim.";
    default:
      return "See the detail text in the full list.";
  }
}

function holdReport(c: Compilation, holdName: string): string {
  const heldItems = c.results.flatMap((r) => r.heldItems);
  const heldLevels = c.results.flatMap((r) => r.heldLevels);
  const items = allItems(c);
  const seedHeld = c.results.filter((r) => r.source.kind === "lesson").reduce((n, r) => n + r.heldItems.length, 0);
  const lines: string[] = [];
  lines.push("# Hold report");
  lines.push("");
  lines.push(
    `Generated by \`${COMPILER_PATH}\`. This page is a summary. The full list, one entry per held item and per held level variant with the checks' exact text, is \`${holdName}\` (see "Reading the full list" below).`,
  );
  lines.push("");
  lines.push(
    `An item is held, and not written, when the publish floor finds an issue on it or on its pack (clock ${CHECK_CLOCK}), when it cannot be mapped to a skill-graph node, or when no presentation level is left after the level checks. A level variant is held when the R-06 level checks (\`levelVariantFindings\`) return any finding for a NON_VERBAL or PRE_SYMBOLIC level the item declares; the item is still written, without that level, and lists the level in \`heldLevels\`.`,
  );
  lines.push("");

  lines.push("## Held items");
  lines.push("");
  lines.push(
    `${heldItems.length} items held: ${heldItems.length - seedHeld} from intervention packs and ${seedHeld} from seed packs. An item with several reasons is counted under each.`,
  );
  lines.push("");
  const itemCodes = new Map<string, number>();
  for (const h of heldItems) for (const code of unique(h.reasons.map((r) => r.code))) itemCodes.set(code, (itemCodes.get(code) ?? 0) + 1);
  lines.push(table(["Reason", "Items"], [...itemCodes.entries()].sort().map(([k, v]) => [`\`${k}\``, v])));
  lines.push("");

  lines.push("## Held level variants");
  lines.push("");
  const lvlCount = (level: LevelClaimLevel, pred: (h: HeldLevel) => boolean = () => true) =>
    count(heldLevels, (h) => h.level === level && pred(h));
  const served = (level: LevelClaimLevel) => count(items, (i) => i.presentationLevels.includes(level));
  lines.push(
    `${heldLevels.length} level variants held. A variant with several findings is counted under each finding, so the finding rows add up to more than the held total.`,
  );
  lines.push("");
  const codes = unique(heldLevels.flatMap((h) => h.findings.map((f) => f.code))).sort();
  lines.push(
    table(
      ["Finding", "NON_VERBAL", "PRE_SYMBOLIC", "Meaning"],
      [
        ...codes.map((code) => [
          `\`${code}\``,
          lvlCount("NON_VERBAL", (h) => h.findings.some((f) => f.code === code)),
          lvlCount("PRE_SYMBOLIC", (h) => h.findings.some((f) => f.code === code)),
          findingMeaning(code),
        ]),
        ["Variants held", lvlCount("NON_VERBAL"), lvlCount("PRE_SYMBOLIC"), "Removed from the written item."],
        ["Variants passed", served("NON_VERBAL"), served("PRE_SYMBOLIC"), "Written; listed in `presentationLevels`."],
      ],
    ),
  );
  lines.push("");

  const interventions = c.results.filter((r) => r.source.kind === "intervention");
  lines.push(`## Intervention packs held whole (${interventions.length})`);
  lines.push("");
  lines.push(
    "Each intervention pack's skills are in its own draft graph, built by `buildIntervention` in `seeds/interventions/build.ts`, not in `packages/skill-graphs`, and no pack has a review block. The last column is the floor's result when that draft graph is supplied to it.",
  );
  lines.push("");
  lines.push(
    table(
      ["Pack", "Source file", "Subject", "Grades", "Items held", "Reasons", "Floor issues with its own draft graph"],
      interventions.map((r) => [
        `\`${r.source.pack.id}\``,
        r.source.file.replace("packages/content-pack/src/seeds/", ""),
        String(r.source.pack.subject),
        (r.source.intervention?.grades ?? []).join(", "),
        r.heldItems.length,
        unique(r.heldItems.flatMap((h) => h.reasons.map((x) => `\`${x.code}\``))).sort().join(", "),
        (r.floorCodesWithDraftGraph ?? []).map((x) => `\`${x}\``).join(", ") || "none",
      ]),
    ),
  );
  lines.push("");

  const seeds = c.results.filter((r) => r.source.kind === "lesson");
  lines.push(`## Per seed pack (${seeds.length})`);
  lines.push("");
  lines.push(
    'Items written and held, and NON_VERBAL and PRE_SYMBOLIC variants held and passed, per seed file (in `packages/content-pack/src/seeds`). "Held" counts declared levels that failed; a level the item never declared is in neither column.',
  );
  lines.push("");
  lines.push(
    table(
      ["Seed file", "Items written", "Items held", "NON_VERBAL held", "NON_VERBAL passed", "PRE_SYMBOLIC held", "PRE_SYMBOLIC passed"],
      seeds.map((r) => [
        r.source.file.replace("packages/content-pack/src/seeds/", ""),
        r.items.length,
        r.heldItems.length,
        count(r.heldLevels, (h) => h.level === "NON_VERBAL"),
        count(r.items, (i) => i.presentationLevels.includes("NON_VERBAL")),
        count(r.heldLevels, (h) => h.level === "PRE_SYMBOLIC"),
        count(r.items, (i) => i.presentationLevels.includes("PRE_SYMBOLIC")),
      ]),
    ),
  );
  lines.push("");

  lines.push("## Reading the full list");
  lines.push("");
  lines.push(
    holdName.endsWith(".gz")
      ? `\`${holdName}\` is compact JSON compressed with gzip. Read it with \`JSON.parse(zlib.gunzipSync(fs.readFileSync(path)).toString("utf8"))\`. Its fields:`
      : `\`${holdName}\` is JSON. Read it with \`JSON.parse(fs.readFileSync(path, "utf8"))\`. Its fields:`,
  );
  lines.push("");
  lines.push(
    table(
      ["Field", "Meaning"],
      [
        ["`format`", `\`${HOLD_LIST_FORMAT_ID}\`.`],
        ["`compiledBy`, `checkClock`", "As in the content files."],
        ["`heldItems[]`", "One entry per item not written: `seedFile`, `packId`, `itemId`, and `reasons[]` with `code` and `detail`."],
        [
          "`heldLevels[]`",
          "One entry per level variant removed: `seedFile`, `packId`, `itemId`, `level`, and `findings[]` with `code` and `detail`.",
        ],
        [
          "`code`",
          "A floor issue as `floor:<ContentPackIssueCode>`, `skill_unmapped`, `no_presentation_level`, or a `LevelClaimFindingCode` from `validate-floor.ts`.",
        ],
        ["`detail`", "The check's own text, unchanged, including the item id and per-item numbers such as word and choice counts."],
      ],
    ),
  );
  lines.push("");
  lines.push("Entries are in source order: the seed files by name, then the intervention packs, and within a pack in the order it authored its items.");
  lines.push("");
  return lines.join("\n");
}

// ───────────────────────────── command line ─────────────────────────────

interface Args {
  out: string | null;
  check: boolean;
  measure: boolean;
  format: JsonFormat | null;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { out: null, check: false, measure: false, format: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") args.out = argv[++i] ?? null;
    else if (a === "--check") args.check = true;
    else if (a === "--measure") args.measure = true;
    else if (a === "--format") {
      const f = argv[++i];
      if (f !== "pretty" && f !== "compact" && f !== "gzip") throw new Error(`--format must be pretty, compact or gzip, not ${f}`);
      args.format = f;
    } else throw new Error(`unknown argument ${a}`);
  }
  if (!args.out && !args.measure) throw new Error("give --out <dir> (or --measure)");
  return args;
}

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}

/** Files under `dir`, relative, skipping the top-level folders other steps own. */
function listFiles(dir: string, prefix = ""): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (!prefix && FOREIGN_DIRS.includes(name)) continue;
    const abs = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) out.push(...listFiles(abs, rel));
    else out.push(rel);
  }
  return out;
}

/** The text a file on disk holds: decompressed for .gz, null if it cannot be read. */
function diskText(abs: string): string | null {
  try {
    const data = readFileSync(abs);
    return (abs.endsWith(".gz") ? gunzipSync(data) : data).toString("utf8");
  } catch {
    return null;
  }
}

function summary(c: Compilation): string {
  const items = allItems(c);
  const lines = [
    `seed files: ${includedSeedFiles().length}; intervention packs: ${c.results.filter((r) => r.source.kind === "intervention").length}`,
    `excluded seed files by subject prefix: ${Object.entries(excludedSeedSubjects()).map(([k, n]) => `${k} ${n}`).join(", ")}`,
    `items written: ${items.length}; items held: ${c.results.reduce((n, r) => n + r.heldItems.length, 0)}; level variants held: ${c.results.reduce((n, r) => n + r.heldLevels.length, 0)}`,
  ];
  return lines.join("\n");
}

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const c = compileAll(await loadAllSources());
  console.log(summary(c));

  const total = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);
  const pretty = sizesBySubject(c, "pretty");
  if (args.measure || (!args.format && total(pretty) > SIZE_LIMIT_BYTES)) {
    const compact = sizesBySubject(c, "compact");
    const gz = sizesBySubject(c, "gzip");
    const row = (label: string, a: number, b: number, g: number) =>
      `  ${label.padEnd(8)} pretty ${mb(a).padStart(10)}   compact ${mb(b).padStart(10)}   gzip ${mb(g).padStart(10)}`;
    console.log(
      [
        "JSON size per subject (pretty = two-space indentation, compact = no whitespace, gzip = compact at level 9):",
        ...OUT_SUBJECTS.map((s) => row(s, pretty[s] ?? 0, compact[s] ?? 0, gz[s] ?? 0)),
        row("total", total(pretty), total(compact), total(gz)),
      ].join("\n"),
    );
  }
  if (args.measure) return 0;

  const format: JsonFormat = args.format ?? "pretty";
  if (!args.format && total(pretty) > SIZE_LIMIT_BYTES) {
    console.error(
      `The pretty JSON would be ${mb(total(pretty))}, over the ${mb(SIZE_LIMIT_BYTES)} limit. Nothing was written. Choose a format and pass --format pretty, compact or gzip.`,
    );
    return 3;
  }

  const outDir = resolve(args.out!);
  const probePath = join(outDir, "science-probe", "items.json");
  const probe = existsSync(probePath) ? summariseProbe(JSON.parse(readFileSync(probePath, "utf8"))) : null;
  const files = renderFiles(c, format, probe);
  if (args.check) {
    const problems: string[] = [];
    for (const [rel, file] of files) {
      const abs = join(outDir, rel);
      if (!existsSync(abs)) problems.push(`missing ${rel}`);
      else if (diskText(abs) !== file.text) problems.push(`differs ${rel}`);
    }
    for (const rel of listFiles(outDir)) if (!files.has(rel)) problems.push(`extra ${rel}`);
    if (problems.length > 0) {
      console.error(`--check: ${problems.length} file(s) differ from what the compiler would write:`);
      for (const p of problems.slice(0, 50)) console.error(`  ${p}`);
      return 1;
    }
    console.log(`--check: all ${files.size} files in ${outDir} match (format ${format}).`);
    return 0;
  }

  for (const [rel, file] of files) {
    const abs = join(outDir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, file.data);
  }
  const written = [...files.values()].reduce((n, f) => n + f.data.length, 0);
  const lines = OUT_SUBJECTS.map((s) => {
    const xs = [...files.entries()].filter(([k]) => k.startsWith(`${s}/`)).map(([, f]) => f);
    return `  ${s.padEnd(8)} text ${mb(xs.reduce((n, f) => n + Buffer.byteLength(f.text), 0)).padStart(10)}   on disk ${mb(xs.reduce((n, f) => n + f.data.length, 0)).padStart(10)}`;
  });
  console.log(lines.join("\n"));
  console.log(`wrote ${files.size} files to ${outDir} (format ${format}, ${mb(written)} in all)`);
  return 0;
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.stack ?? err.message : err);
      process.exit(2);
    },
  );
}
