/**
 * Lesson journey contracts (docs/release/2026-12-05-lesson-journey-e2e-audit.md,
 * four-agent fix plan, Phase 0).
 *
 * The wire shapes four services share while closing the lesson journey:
 *
 *  - TeacherMaterialExcerpt / TeacherMaterialResponse: bounded excerpts of a
 *    teacher's (or, under D2, a home curriculum's) uploaded material for one
 *    unit and objective. family-svc serves them, learning-svc forwards them
 *    to ai-svc as `curriculum_context.teacher_material`, and ai-svc quotes
 *    them into the prompt as inert data (audit U1, U2).
 *  - InstructionalTargetResponse: the target the Lesson Shell planner would
 *    teach for a learner and subject today, for the web Today composer
 *    (audit S1).
 *  - LearnerHistoryForGeneration: what the next generation is told about how
 *    the learner has been doing (audit L2, L3).
 *  - CurriculumSourceHonesty: whether a resolved curriculum is real, a label,
 *    a stand-in or a fallback (audit R2, R5, R6, U7).
 *  - ObjectiveCoverageLearning: learning evidence beside a teacher coverage
 *    cell (audit I2).
 *  - Class objective and curriculum setup insight signals for
 *    recommendation-svc (audit I3).
 *
 * Every field these shapes add to existing payloads is optional, so older
 * readers keep working. Zero-dependency module; Zod validation lives in
 * `./schema`.
 */

import { type MasteryTrend } from "./learner-state.js";
import { sha256Hex, stableStringify } from "./mastery-observation.js";

/* ----------------------------- Teacher material ----------------------------- */

export const TEACHER_MATERIAL_KINDS = [
  "passage",
  "worked_example",
  "practice_item",
  "vocabulary",
  "method",
] as const;
export type TeacherMaterialKind = (typeof TEACHER_MATERIAL_KINDS)[number];

/** At most this many excerpts travel to generation for one lesson. */
export const TEACHER_MATERIAL_MAX_EXCERPTS = 6;
/** Per-excerpt cap, in characters, after sanitizing. */
export const TEACHER_MATERIAL_MAX_EXCERPT_CHARS = 1200;
/** Cap on the sum of excerpt text, in characters. */
export const TEACHER_MATERIAL_MAX_TOTAL_CHARS = 4000;

export interface TeacherMaterialAnchor {
  documentId: string;
  page: number | null;
  section: string | null;
}

export interface TeacherMaterialExcerpt {
  kind: TeacherMaterialKind;
  /** Sanitized, at most TEACHER_MATERIAL_MAX_EXCERPT_CHARS characters. */
  text: string;
  anchor: TeacherMaterialAnchor;
  unitId: string;
  /** Null when the excerpt belongs to the unit rather than one objective. */
  objectiveId: string | null;
  /** sha256 hex (no prefix) of `text`. */
  contentHash: string;
}

export const TEACHER_MATERIAL_DEGRADED_REASONS = [
  "no_published_version",
  "no_extracted_text",
  "no_anchors",
  "scan_pending",
  "unavailable",
] as const;
export type TeacherMaterialDegradedReason = (typeof TEACHER_MATERIAL_DEGRADED_REASONS)[number];

export interface TeacherMaterialResponse {
  unitId: string;
  objectiveId: string | null;
  /** At most TEACHER_MATERIAL_MAX_EXCERPTS, at most TEACHER_MATERIAL_MAX_TOTAL_CHARS in total. */
  excerpts: TeacherMaterialExcerpt[];
  /** The published curriculum version the excerpts were read from. */
  sourceVersionId: string | null;
  /** Why there is no (or less) material; null when the response is complete. */
  degradedReason: TeacherMaterialDegradedReason | null;
}

/** What ai-svc receives, inside `curriculum_context.teacher_material`. */
export interface TeacherMaterialWireItem {
  kind: TeacherMaterialKind;
  text: string;
  /** Human-readable pointer ("p. 4, Worked example 2"); never an id. */
  anchor_label: string;
}

// Control characters other than tab and newline never reach a prompt.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strip control characters, collapse runs of blank lines and trim. Pure. */
export function sanitizeTeacherMaterialText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_RE, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function teacherMaterialContentHash(text: string): string {
  return sha256Hex(text);
}

/**
 * Apply the contract caps: sanitize, truncate each excerpt, drop empty ones,
 * keep the first TEACHER_MATERIAL_MAX_EXCERPTS in the given order and stop
 * before the total cap is exceeded. Content hashes are recomputed over the
 * text that survives, so a hash always names what is actually sent.
 */
export function capTeacherMaterial(excerpts: readonly TeacherMaterialExcerpt[]): TeacherMaterialExcerpt[] {
  const out: TeacherMaterialExcerpt[] = [];
  let total = 0;
  for (const excerpt of excerpts) {
    if (out.length >= TEACHER_MATERIAL_MAX_EXCERPTS) break;
    if (!(TEACHER_MATERIAL_KINDS as readonly string[]).includes(excerpt.kind)) continue;
    let text = sanitizeTeacherMaterialText(excerpt.text);
    if (text.length > TEACHER_MATERIAL_MAX_EXCERPT_CHARS) text = text.slice(0, TEACHER_MATERIAL_MAX_EXCERPT_CHARS).trimEnd();
    if (!text) continue;
    if (total + text.length > TEACHER_MATERIAL_MAX_TOTAL_CHARS) break;
    total += text.length;
    out.push({ ...excerpt, text, contentHash: teacherMaterialContentHash(text) });
  }
  return out;
}

export function teacherMaterialAnchorLabel(anchor: TeacherMaterialAnchor): string {
  const parts: string[] = [];
  if (typeof anchor.page === "number" && Number.isFinite(anchor.page)) parts.push(`p. ${anchor.page}`);
  const section = anchor.section ? sanitizeTeacherMaterialText(anchor.section).replace(/\s+/g, " ").slice(0, 80) : "";
  if (section) parts.push(section);
  return parts.join(", ");
}

export function teacherMaterialWire(excerpts: readonly TeacherMaterialExcerpt[]): TeacherMaterialWireItem[] {
  return capTeacherMaterial(excerpts).map((e) => ({ kind: e.kind, text: e.text, anchor_label: teacherMaterialAnchorLabel(e.anchor) }));
}

/**
 * The part of a generated-script cache key that binds teacher material:
 * the ordered (kind, contentHash) pairs. Null when there is no material, so
 * keys of lessons without material do not change.
 */
export function teacherMaterialKeyPart(excerpts: readonly TeacherMaterialExcerpt[] | null | undefined): string | null {
  const capped = capTeacherMaterial(excerpts ?? []);
  if (capped.length === 0) return null;
  return `sha256:${sha256Hex(stableStringify(capped.map((e) => [e.kind, e.contentHash])))}`;
}

/* ------------------------- Instructional target route ------------------------ */

export const INSTRUCTIONAL_TARGET_BINDINGS = ["bound", "bridge", "unbound", "none"] as const;
export type InstructionalTargetBinding = (typeof INSTRUCTIONAL_TARGET_BINDINGS)[number];

/** GET /internal/learning/instructional-target?learnerId=&subject= (learning-svc). */
export interface InstructionalTargetResponse {
  learnerId: string;
  subject: string;
  /** Resolver source kind (CURRICULUM_TARGET_SOURCES), or null when nothing resolved. */
  source: string | null;
  /** True when the planner steers by this target (an authoritative class or home source). */
  steers: boolean;
  objectiveId: string | null;
  objectiveText: string | null;
  unitId: string | null;
  unitTitle: string | null;
  skillIds: string[];
  binding: InstructionalTargetBinding;
  /** Learner-facing copy may name the class goal only when true. */
  classClaimAllowed: boolean;
  /** Monday (YYYY-MM-DD) of the pacing week the target falls in, when paced. */
  pacingWeekStart: string | null;
  /** Why the target is missing or weaker than a published plan; null when it is not. */
  degradedReason: string | null;
}

/* ------------------------ Learner history for generation --------------------- */

export const MASTERY_BANDS = ["low", "mid", "high"] as const;
export type MasteryBand = (typeof MASTERY_BANDS)[number];

export const LEARNER_HISTORY_MAX_MISCONCEPTIONS = 2;
/** Misconception codes are closed-vocabulary identifiers, never learner text. */
export const LEARNER_HISTORY_MISCONCEPTION_CODE_RE = /^[a-z][a-z0-9_.-]{1,95}$/;

export interface LearnerHistoryForGeneration {
  masteryBand: MasteryBand;
  /** learner-state MASTERY_TRENDS: rising | stable | declining. */
  masteryTrend: MasteryTrend;
  /** At most LEARNER_HISTORY_MAX_MISCONCEPTIONS codes, most recent first. */
  recentMisconceptions: string[];
}

/** Three coarse bands over a 0-1 mastery estimate (D5 cache granularity). */
export function masteryBandOf(estimate: number | null | undefined): MasteryBand | null {
  if (typeof estimate !== "number" || !Number.isFinite(estimate)) return null;
  if (estimate < 0.4) return "low";
  if (estimate < 0.7) return "mid";
  return "high";
}

/** mastery-svc emits rising | stable | declining | volatile | unknown; only the first three steer guidance. */
export function normalizeMasteryTrend(trend: string | null | undefined): MasteryTrend {
  const t = String(trend ?? "").trim().toLowerCase();
  if (t === "rising" || t === "improving") return "rising";
  return t === "declining" ? "declining" : "stable";
}

/** Keep valid, distinct codes, in order, up to the cap. */
export function capMisconceptionCodes(codes: readonly unknown[]): string[] {
  const out: string[] = [];
  for (const code of codes) {
    if (typeof code !== "string" || !LEARNER_HISTORY_MISCONCEPTION_CODE_RE.test(code) || out.includes(code)) continue;
    out.push(code);
    if (out.length >= LEARNER_HISTORY_MAX_MISCONCEPTIONS) break;
  }
  return out;
}

/* --------------------------- Curriculum source honesty ------------------------ */

/**
 * Carried beside a resolved curriculum. `aligned` is the only state that may
 * be reported to an adult as standards-aligned.
 */
export const CURRICULUM_HONESTY_STATES = ["aligned", "label_only", "stand_in", "fallback"] as const;
export type CurriculumHonestyState = (typeof CURRICULUM_HONESTY_STATES)[number];

export interface CurriculumSourceHonesty {
  state: CurriculumHonestyState;
  /** True for every state but `aligned`. */
  fallbackUsed: boolean;
  /** Set when another framework's standards stand in for the labelled one (e.g. CCSS for TEKS). */
  standardsStandIn: { framework: string; reason: string } | null;
  /** Codes the source names that failed validation: shown to the teacher, never steer. */
  unverifiedStandards: string[];
}

export function curriculumHonestyAllowsAlignedClaim(h: CurriculumSourceHonesty | null | undefined): boolean {
  return h?.state === "aligned" && h.fallbackUsed === false && h.standardsStandIn === null;
}

/* ---------------------------- Coverage learning ------------------------------- */

export const OBJECTIVE_LEARNING_STATUSES = ["secure", "developing", "insufficient_evidence"] as const;
export type ObjectiveLearningStatus = (typeof OBJECTIVE_LEARNING_STATUSES)[number];

/** Mirrors PROGRESSION_POLICY masteryMinObservations / masteryScoreThreshold (70%). */
export const OBJECTIVE_LEARNING_MIN_GRADED = 2;
export const OBJECTIVE_LEARNING_SECURE_RATIO = 0.7;

export interface ObjectiveCoverageLearning {
  gradedAttempts: number;
  /** Graded attempts answered correctly without a hint, reveal or repeat. */
  independentCorrect: number;
  learningStatus: ObjectiveLearningStatus;
}

export function objectiveLearningOf(gradedAttempts: number, independentCorrect: number): ObjectiveCoverageLearning {
  const graded = Math.max(0, Math.floor(gradedAttempts));
  const correct = Math.min(graded, Math.max(0, Math.floor(independentCorrect)));
  const learningStatus: ObjectiveLearningStatus =
    graded < OBJECTIVE_LEARNING_MIN_GRADED
      ? "insufficient_evidence"
      : correct / graded >= OBJECTIVE_LEARNING_SECURE_RATIO
        ? "secure"
        : "developing";
  return { gradedAttempts: graded, independentCorrect: correct, learningStatus };
}

/* ------------------------------ Insight signals ------------------------------- */

/** Informational recommendation types (no apply effect). */
export const CLASS_OBJECTIVE_UPDATE = "class_objective_update" as const;
export const CURRICULUM_SETUP_NEEDED = "curriculum_setup_needed" as const;

export const CLASS_OBJECTIVE_STATUS_METRIC = "class_objective_status" as const;
export const CURRICULUM_SOURCE_FALLBACK_METRIC = "curriculum_source_fallback" as const;

export const CLASS_OBJECTIVE_COVERAGE_STATES = ["taught", "building_toward", "practice_only", "not_started"] as const;
export type ClassObjectiveCoverageState = (typeof CLASS_OBJECTIVE_COVERAGE_STATES)[number];

/** metadata of a `class_objective_status` signal (one learner, one objective, one week). */
export interface ClassObjectiveStatusSignalMetadata {
  subjectKey: string;
  objectiveId: string;
  /** Plain-language objective text, learner-safe; never a code or file name. */
  objectiveText: string;
  /** Monday (YYYY-MM-DD) of the class week. */
  weekOf: string;
  coverageState: ClassObjectiveCoverageState;
  learningStatus: ObjectiveLearningStatus;
  /** weekly_plan | syllabus_unit */
  coverageSource: string;
}

export const CURRICULUM_FALLBACK_KINDS = ["grade_level_fallback", "label_only", "stand_in", "unmapped_objectives"] as const;
export type CurriculumFallbackKind = (typeof CURRICULUM_FALLBACK_KINDS)[number];

/** metadata of a `curriculum_source_fallback` signal (one learner, one subject). */
export interface CurriculumSourceFallbackSignalMetadata {
  subjectKey: string;
  fallbackKind: CurriculumFallbackKind;
  /** Count of teacher objectives waiting for a mapping, for `unmapped_objectives`. */
  unmappedObjectiveCount: number | null;
  /** Whether the learner has a school enrollment (decides the action offered). */
  schoolEnrolled: boolean;
}

/* ------------------------------- Gate refusal --------------------------------- */

/**
 * Reason code the served-lesson gate records when a generated lesson names an
 * objective whose concept differs from the instruction contract's (audit V1).
 */
export const OBJECTIVE_DRIFT_REASON = "objective_drift" as const;
