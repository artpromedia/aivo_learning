/**
 * Teaching contract (`teaching-contract/1`).
 *
 * The ONE versioned object a teaching turn is composed from and validated
 * against: the lesson shell, tutor-agent open and turn, tutor chat/homework
 * and `POST /api/ai/generate` all resolve it before a cache key is composed
 * or a model is chosen, and the accepted output is checked against the same
 * object that built the prompt.
 *
 * It is a COMPANION, not a replacement:
 *   - `instructional-context/1` (this package) and
 *     `lesson-instruction-contract/1|2` (@aivo/pedagogy) are unchanged, byte
 *     for byte. Older clients keep sending and reading them; their
 *     fingerprints, receipts and caches stay valid. This contract links to
 *     them by digest (`links`) and adds what neither carries.
 *   - A consumer that receives no teaching contract keeps its legacy path
 *     and says so in its receipt (`gradeProvenance: "legacy_loose_field"`).
 *
 * What it adds:
 *   - the EXACT enrolled grade including Pre-K (`ExactGrade`). The
 *     operational band vocabulary is K–12 and floors Pre-K to K, so K and
 *     Pre-K were indistinguishable downstream;
 *   - ONE subject id. Reading and writing, and executive function and life
 *     skills, are separate subjects even though one tutor owns each pair;
 *   - the objective, its standard, pack version and source digest, and — for
 *     a prerequisite — both the prerequisite id and the target it returns to;
 *   - requested AND actual instruction/response language, kept apart from
 *     English proficiency and from achievement;
 *   - the approved plan revision, when it was resolved and how long that
 *     resolution may be reused;
 *   - every required support with the authority that requires it and how it
 *     can be verified (in text, or only by an acknowledged delivery);
 *   - whether this turn can produce scored evidence at all. An unresolved
 *     grade, subject placement or objective is `unavailable` or a
 *     `non_scored_probe` — never a silently defaulted grade.
 *
 * What it must never carry: names, raw IEP text, diagnoses, free-text notes,
 * goals unrelated to the task. Every string field is an opaque id, a closed
 * vocabulary value or a catalogue key; `teachingContractIssues` rejects the
 * rest by shape.
 *
 * Pure and zero-dependency. The Python twin is
 * `services/ai-svc/src/ai_svc/contracts/teaching_contract.py`; both are
 * pinned to the shared golden corpus `schemas/golden/teaching-contract.cases.json`.
 */

import type { AccessPlanResponseMode, AccessScaffoldTier, DeliveryBandSource, InstructionalAcademicState } from "./instructional-context.js";
import { sha256Hex, stableStringify } from "./mastery-observation.js";
import { OPERATIONAL_GRADE_BANDS, type EvidenceSufficiencyLevel, type OperationalGradeBand } from "./subject-measurement.js";
import { SUBJECT_IDS, TUTOR_SUBJECTS, canonicalizeSubject, type SubjectId, type TutorKey } from "./vocabulary.js";

/* ------------------------------ Versioning ----------------------------- */

export const TEACHING_CONTRACT_VERSION = "teaching-contract/1" as const;
export type TeachingContractVersion = typeof TEACHING_CONTRACT_VERSION;

/* ------------------------------ Exact grade ---------------------------- */

/**
 * The 14 individual grades instruction is planned and reported for. Unlike
 * `OPERATIONAL_GRADE_BANDS` this keeps Pre-K: a Pre-K learner is taught by
 * adult-facilitated play and observed, a kindergartner by a scored K lesson.
 */
export const EXACT_GRADES = ["PRE_K", ...OPERATIONAL_GRADE_BANDS] as const;
export type ExactGrade = (typeof EXACT_GRADES)[number];

const PRE_K_SPELLINGS: ReadonlySet<string> = new Set([
  "prek",
  "pre k",
  "pk",
  "preschool",
  "pre kindergarten",
  "prekindergarten",
  "pre school",
]);
const K_SPELLINGS: ReadonlySet<string> = new Set(["k", "0", "kindergarten", "kinder", "tk", "transitional kindergarten"]);
const ORDINAL_GRADES: Readonly<Record<string, ExactGrade>> = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10",
  eleventh: "11",
  twelfth: "12",
};

/**
 * Normalize ANY stored or client grade spelling to an exact grade, or null.
 *
 * Every Pre-K spelling found at a producer in this repository resolves to
 * `PRE_K` (`PRE_K`, `PreK`, `preK`, `prek`, `Pre-K`, `pre-k`, `PRE-K`,
 * `PK`, `pre k`, `preschool`), and none of them resolves to `K`. Returns
 * null — never a substituted constant — for empty, unknown or out-of-range
 * input, so the caller has to decide what an unknown grade means.
 */
export function normalizeExactGrade(input: unknown): ExactGrade | null {
  if (input === null || input === undefined) return null;
  if (typeof input !== "string" && typeof input !== "number") return null;
  const trimmed = String(input).trim().toLowerCase();
  // A signed or fractional number is not a grade spelling: "-1" must not
  // become grade 1 once separators are normalized, nor "5.5" grade 5.
  if (trimmed.length === 0 || /^[+\-_]/.test(trimmed) || /[.,]/.test(trimmed)) return null;
  const raw = trimmed.replace(/[_\-\s]+/g, " ").trim();
  if (raw.length === 0) return null;
  if (PRE_K_SPELLINGS.has(raw)) return "PRE_K";
  if (K_SPELLINGS.has(raw)) return "K";
  if (ORDINAL_GRADES[raw]) return ORDINAL_GRADES[raw];
  const m = raw.match(/^(?:grade|year|gr|g)?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s*grade)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  if (n === 0) return "K";
  return n >= 1 && n <= 12 ? (String(n) as ExactGrade) : null;
}

/** Position on the Pre-K → 12 ladder (PRE_K = 0). */
export function exactGradeIndex(grade: ExactGrade): number {
  return EXACT_GRADES.indexOf(grade);
}

/**
 * The K–12 operational band an exact grade is DELIVERED at. Pre-K delivers
 * at K: an explicit, named projection at the point of use. The exact grade
 * is kept beside it, so the projection never erases that the learner is in
 * Pre-K.
 */
export function operationalBandForExactGrade(grade: ExactGrade): OperationalGradeBand {
  return grade === "PRE_K" ? "K" : grade;
}

/* ------------------------------ Vocabulary ----------------------------- */

/** Where the subject id came from. */
export const TEACHING_SUBJECT_SOURCES = ["objective", "request", "tutor_default"] as const;
export type TeachingSubjectSource = (typeof TEACHING_SUBJECT_SOURCES)[number];

export const ENROLLED_GRADE_SOURCES = ["governed_revision", "learner_record", "curriculum_alignment", "none"] as const;
export type EnrolledGradeSource = (typeof ENROLLED_GRADE_SOURCES)[number];

/**
 * What the turn teaches toward:
 * - `enrolled_curriculum`: the enrolled course's objective (the default goal).
 * - `approved_individualized`: an explicitly approved individualized
 *   objective, with the authority that approved it.
 * - `prerequisite_bridge`: an identified prerequisite, taught on the way
 *   back to a named target that does not change.
 * - `unbound_practice`: practice with no curriculum objective bound.
 * - `none`: nothing could be bound.
 */
export const TEACHING_OBJECTIVE_KINDS = [
  "enrolled_curriculum",
  "approved_individualized",
  "prerequisite_bridge",
  "unbound_practice",
  "none",
] as const;
export type TeachingObjectiveKind = (typeof TEACHING_OBJECTIVE_KINDS)[number];

/**
 * Whether the turn may produce scored instructional evidence:
 * - `scored`: grade, subject placement source and objective all resolved.
 * - `non_scored_probe`: a starting probe; nothing it records is mastery.
 * - `unavailable`: instruction can be offered, instructional proof cannot.
 */
export const TEACHING_SCORING_MODES = ["scored", "non_scored_probe", "unavailable"] as const;
export type TeachingScoringMode = (typeof TEACHING_SCORING_MODES)[number];

export const TEACHING_SCORING_REASONS = [
  "enrolled_grade_unresolved",
  "delivery_grade_unresolved",
  "objective_unbound",
  "objective_practice_only",
  "starting_probe",
] as const;
export type TeachingScoringReason = (typeof TEACHING_SCORING_REASONS)[number];

/** A contract exists only under a plannable profile outcome. */
export const TEACHING_PLAN_STATUSES = ["approved", "none_on_file"] as const;
export type TeachingPlanStatus = (typeof TEACHING_PLAN_STATUSES)[number];

/** Who requires a support (mirrors @aivo/db RequiredAccommodationAuthority). */
export const TEACHING_SUPPORT_AUTHORITIES = ["iep", "therapist", "parent", "teacher", "baseline", "system"] as const;
export type TeachingSupportAuthority = (typeof TEACHING_SUPPORT_AUTHORITIES)[number];

/**
 * How a required support can be VERIFIED:
 * - `text_checkable`: the output boundary can check it in the served text
 *   (maximum choices, language complexity, chunking, examples).
 * - `client_acknowledged`: only a frontend or service delivery report can
 *   establish it (read-aloud, visual presentation, switch/AAC input, timing,
 *   breaks). Text that mentions the support proves nothing.
 */
export const TEACHING_SUPPORT_ENFORCEMENTS = ["text_checkable", "client_acknowledged"] as const;
export type TeachingSupportEnforcement = (typeof TEACHING_SUPPORT_ENFORCEMENTS)[number];

/** Class of the learner's previous response on this objective. */
export const PRIOR_RESPONSE_CLASSES = [
  "correct_independent",
  "correct_supported",
  "misconception",
  "incorrect",
  "no_response",
  "inaccessible",
] as const;
export type PriorResponseClass = (typeof PRIOR_RESPONSE_CLASSES)[number];

export const COURSE_REVIEW_STATUSES = ["reviewed", "unreviewed"] as const;
export type CourseReviewStatus = (typeof COURSE_REVIEW_STATUSES)[number];

/** Required input supports and the response modes that can deliver them. */
const INPUT_SUPPORT_MODES: Readonly<Record<string, readonly AccessPlanResponseMode[]>> = {
  aac: ["aac", "switch", "eye_gaze", "partner_assisted"],
  switch_access: ["switch"],
};

/* ------------------------------- Shapes -------------------------------- */

export interface TeachingContractLinks {
  /** Fingerprint of the `instructional-context/1` this was resolved from. */
  instructionalContextFingerprint: string | null;
  /** Digest of the `lesson-instruction-contract` for a lesson-shell turn. */
  lessonInstructionContractDigest: string | null;
}

export interface TeachingSubject {
  id: SubjectId;
  /** The subject exactly as the channel asked for it. */
  requested: string;
  source: TeachingSubjectSource;
  /** The tutor delivering it — never the source of the subject id. */
  tutorKey: TutorKey | null;
}

export interface TeachingGrade {
  /** Exact enrolled grade, Pre-K preserved. Null = unknown, never defaulted. */
  enrolled: ExactGrade | null;
  enrolledSource: EnrolledGradeSource;
  /** Band THIS subject is delivered at. Null = unresolved. */
  delivery: OperationalGradeBand | null;
  deliverySource: DeliveryBandSource;
  /** Band the reading load must not exceed (independent of the objective). */
  readingDemand: OperationalGradeBand | null;
  /**
   * The age register examples and styling are written for. Always the
   * enrolled grade: a grade 11 learner working on a grade 5 prerequisite is
   * still addressed as a grade 11 learner.
   */
  presentation: ExactGrade | null;
}

export interface TeachingCourse {
  id: string;
  version: string | null;
  reviewStatus: CourseReviewStatus;
}

export interface TeachingObjective {
  kind: TeachingObjectiveKind;
  /** The objective the learner is working toward. Unchanged by a bridge. */
  targetObjectiveId: string | null;
  standardCode: string | null;
  framework: string | null;
  jurisdiction: string | null;
  packId: string | null;
  packVersion: string | null;
  /** Content digest of the reviewed source the turn must be grounded in. */
  sourceDigest: string | null;
  /** Set only for `prerequisite_bridge`: the skill being taught now. */
  prerequisiteId: string | null;
  /** Set only for `prerequisite_bridge`: equals `targetObjectiveId`. */
  returnToTargetId: string | null;
  /** Set only for `approved_individualized`. */
  individualizedAuthority: TeachingSupportAuthority | null;
}

export interface TeachingPlacement {
  state: InstructionalAcademicState;
  independentBand: OperationalGradeBand | null;
  supportedBand: OperationalGradeBand | null;
  sufficiency: EvidenceSufficiencyLevel | null;
  assessedAt: string | null;
}

export interface TeachingPriorResponse {
  class: PriorResponseClass;
  misconceptionId: string | null;
}

export interface TeachingLanguage {
  requestedInstruction: string | null;
  actualInstruction: string;
  requestedResponse: string | null;
  actualResponse: string;
  /** Required whenever a requested language was not the one served. */
  fallbackReason: string | null;
  /**
   * English proficiency band, when one is on file. Carried so language
   * support is planned from it — never read as an achievement level.
   */
  englishProficiency: string | null;
}

export interface TeachingCommunication {
  /** How the learner communicates. Access method never implies ability. */
  method: string | null;
  allowedResponseModes: AccessPlanResponseMode[];
}

export interface TeachingPlan {
  status: TeachingPlanStatus;
  revisionId: string | null;
  profileVersion: number | null;
  /** ISO timestamp the authority was resolved at. */
  resolvedAt: string;
  /** Seconds this resolution may be reused before it must be re-read. */
  maxAgeSeconds: number;
}

export interface TeachingRequiredSupport {
  /** Support catalogue key (`read_aloud`, `aac`, `reduced_choices`, …). */
  key: string;
  authorities: TeachingSupportAuthority[];
  enforcement: TeachingSupportEnforcement;
}

/** Text-checkable limits the served output must respect. */
export interface TeachingSupportFloor {
  maxChoices: number | null;
  languageComplexity: OperationalGradeBand | null;
  examplesRequired: number | null;
  scaffold: AccessScaffoldTier | null;
}

export interface TeachingSupports {
  /** Sorted by key, unique. */
  required: TeachingRequiredSupport[];
  /** Required tokens with no catalogue meaning: unknown, never assumed met. */
  unmappedRequired: string[];
  floor: TeachingSupportFloor;
  /** `sha256:<hex64>` over `required`, `unmappedRequired` and `floor`. */
  fingerprint: string;
}

export interface TeachingScoring {
  mode: TeachingScoringMode;
  /** Null exactly when `mode` is `scored`. */
  reason: TeachingScoringReason | null;
}

export interface TeachingContract {
  contractVersion: TeachingContractVersion;
  /** `sha256:<hex64>` over every other field (canonical JSON). */
  digest: string;
  links: TeachingContractLinks;
  subject: TeachingSubject;
  grade: TeachingGrade;
  course: TeachingCourse | null;
  objective: TeachingObjective;
  placement: TeachingPlacement;
  priorResponse: TeachingPriorResponse | null;
  language: TeachingLanguage;
  communication: TeachingCommunication;
  plan: TeachingPlan;
  supports: TeachingSupports;
  scoring: TeachingScoring;
}

/* ------------------------------- Digests ------------------------------- */

/** `sha256:<hex64>` over the supports block WITHOUT its fingerprint. */
export function computeTeachingSupportsFingerprint(
  supports: Omit<TeachingSupports, "fingerprint"> & { fingerprint?: string },
): string {
  const { fingerprint: _ignored, ...body } = supports;
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

/**
 * `sha256:<hex64>` over the canonical JSON (sorted keys, no whitespace) of
 * the contract WITHOUT its `digest` — the same formula as
 * `computeInstructionalContextFingerprint`, so the Python twin reproduces it
 * with `json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)`.
 */
export function computeTeachingContractDigest(contract: Omit<TeachingContract, "digest"> & { digest?: string }): string {
  const { digest: _ignored, ...body } = contract;
  return `sha256:${sha256Hex(stableStringify(body))}`;
}

/**
 * The cross-learner cache scope of a contract: every field that changes the
 * WORDS a turn may be written with, and nothing that identifies a learner.
 * The plan revision id, timestamps and prior response are deliberately
 * absent, so two learners with the same effective policy share a key and no
 * learner identifier enters a shared key.
 */
export function teachingContractCacheScope(contract: TeachingContract): string {
  const scope = {
    contractVersion: contract.contractVersion,
    subject: contract.subject.id,
    enrolled: contract.grade.enrolled,
    delivery: contract.grade.delivery,
    readingDemand: contract.grade.readingDemand,
    objectiveKind: contract.objective.kind,
    targetObjectiveId: contract.objective.targetObjectiveId,
    prerequisiteId: contract.objective.prerequisiteId,
    packId: contract.objective.packId,
    packVersion: contract.objective.packVersion,
    sourceDigest: contract.objective.sourceDigest,
    framework: contract.objective.framework,
    jurisdiction: contract.objective.jurisdiction,
    instructionLanguage: contract.language.actualInstruction,
    responseLanguage: contract.language.actualResponse,
    responseModes: [...contract.communication.allowedResponseModes].sort(),
    supportsFingerprint: contract.supports.fingerprint,
    scoringMode: contract.scoring.mode,
  };
  return `sha256:${sha256Hex(stableStringify(scope))}`;
}

/* --------------------------- Cross-field rules -------------------------- */

export const TEACHING_CONTRACT_ISSUE_CODES = [
  "structure_invalid",
  "subject_not_owned_by_tutor",
  "presentation_not_enrolled_grade",
  "plan_pin_mismatch",
  "required_support_without_approved_plan",
  "supports_not_canonical",
  "supports_fingerprint_mismatch",
  "required_mode_unsupported",
  "bridge_target_inconsistent",
  "individualized_objective_unauthorized",
  "objective_fields_inconsistent",
  "language_fallback_unexplained",
  "scoring_mode_inconsistent",
  "digest_mismatch",
] as const;
export type TeachingContractIssueCode = (typeof TEACHING_CONTRACT_ISSUE_CODES)[number];

export interface TeachingContractIssue {
  code: TeachingContractIssueCode;
  path: string;
  detail: string;
}

const DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
/** Opaque ids, catalogue keys and codes: no spaces, bounded, no free text. */
const TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9._:\-/~@+]{0,159}$/;
const LANGUAGE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

const BAND_SET: ReadonlySet<string> = new Set(OPERATIONAL_GRADE_BANDS);
const GRADE_SET: ReadonlySet<string> = new Set(EXACT_GRADES);
const SUBJECT_SET: ReadonlySet<string> = new Set(SUBJECT_IDS);
const RESPONSE_MODES: ReadonlySet<string> = new Set(["typing", "speech", "touch", "switch", "eye_gaze", "aac", "partner_assisted"]);
const SCAFFOLDS: ReadonlySet<string> = new Set(["high", "moderate", "light", "independent"]);
const ACADEMIC_STATES: ReadonlySet<string> = new Set(["measured", "provisional", "legacy_uncalibrated", "not_assessed", "not_applicable"]);
const SUFFICIENCY: ReadonlySet<string> = new Set(["sufficient", "provisional", "insufficient", "not_assessed"]);
const DELIVERY_SOURCES: ReadonlySet<string> = new Set([
  "subject_placement",
  "ela_evidenced_minimum",
  "aggregate_policy",
  "enrolled_grade_policy",
  "none",
]);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const inSet = (set: ReadonlySet<string>, v: unknown): boolean => typeof v === "string" && set.has(v);
const nullOr = (v: unknown, ok: (x: unknown) => boolean): boolean => v === null || ok(v);
const isToken = (v: unknown): boolean => typeof v === "string" && TOKEN_RE.test(v);
const isDigest = (v: unknown): boolean => typeof v === "string" && DIGEST_RE.test(v);
const isLanguage = (v: unknown): boolean => typeof v === "string" && LANGUAGE_RE.test(v);
const isCount = (v: unknown): boolean => typeof v === "number" && Number.isInteger(v) && v >= 0;

function exactKeys(value: unknown, keys: readonly string[]): boolean {
  if (!isRecord(value)) return false;
  const have = Object.keys(value).sort();
  const want = [...keys].sort();
  return have.length === want.length && have.every((k, i) => k === want[i]);
}

/**
 * Structural problems, as dotted paths. A contract with any is rejected as
 * `structure_invalid` before the cross-field rules run. Every object is
 * closed (no extra keys) and every string is an id, a closed value or a
 * catalogue key — which is what keeps names, IEP text and notes out.
 */
function structuralProblems(c: unknown): string[] {
  const bad: string[] = [];
  const check = (ok: boolean, path: string) => {
    if (!ok) bad.push(path);
  };
  if (
    !exactKeys(c, [
      "contractVersion",
      "digest",
      "links",
      "subject",
      "grade",
      "course",
      "objective",
      "placement",
      "priorResponse",
      "language",
      "communication",
      "plan",
      "supports",
      "scoring",
    ])
  ) {
    return ["$"];
  }
  const r = c as Record<string, unknown>;
  check(r.contractVersion === TEACHING_CONTRACT_VERSION, "contractVersion");
  check(isDigest(r.digest), "digest");

  if (exactKeys(r.links, ["instructionalContextFingerprint", "lessonInstructionContractDigest"])) {
    const l = r.links as Record<string, unknown>;
    check(nullOr(l.instructionalContextFingerprint, isDigest), "links.instructionalContextFingerprint");
    check(nullOr(l.lessonInstructionContractDigest, isDigest), "links.lessonInstructionContractDigest");
  } else bad.push("links");

  if (exactKeys(r.subject, ["id", "requested", "source", "tutorKey"])) {
    const s = r.subject as Record<string, unknown>;
    check(inSet(SUBJECT_SET, s.id), "subject.id");
    check(typeof s.requested === "string" && s.requested.length >= 1 && s.requested.length <= 128, "subject.requested");
    check(inSet(new Set(TEACHING_SUBJECT_SOURCES), s.source), "subject.source");
    check(nullOr(s.tutorKey, (v) => typeof v === "string" && v in TUTOR_SUBJECTS), "subject.tutorKey");
  } else bad.push("subject");

  if (exactKeys(r.grade, ["enrolled", "enrolledSource", "delivery", "deliverySource", "readingDemand", "presentation"])) {
    const g = r.grade as Record<string, unknown>;
    check(nullOr(g.enrolled, (v) => inSet(GRADE_SET, v)), "grade.enrolled");
    check(inSet(new Set(ENROLLED_GRADE_SOURCES), g.enrolledSource), "grade.enrolledSource");
    check(nullOr(g.delivery, (v) => inSet(BAND_SET, v)), "grade.delivery");
    check(inSet(DELIVERY_SOURCES, g.deliverySource), "grade.deliverySource");
    check(nullOr(g.readingDemand, (v) => inSet(BAND_SET, v)), "grade.readingDemand");
    check(nullOr(g.presentation, (v) => inSet(GRADE_SET, v)), "grade.presentation");
  } else bad.push("grade");

  if (r.course !== null) {
    if (exactKeys(r.course, ["id", "version", "reviewStatus"])) {
      const co = r.course as Record<string, unknown>;
      check(isToken(co.id), "course.id");
      check(nullOr(co.version, isToken), "course.version");
      check(inSet(new Set(COURSE_REVIEW_STATUSES), co.reviewStatus), "course.reviewStatus");
    } else bad.push("course");
  }

  if (
    exactKeys(r.objective, [
      "kind",
      "targetObjectiveId",
      "standardCode",
      "framework",
      "jurisdiction",
      "packId",
      "packVersion",
      "sourceDigest",
      "prerequisiteId",
      "returnToTargetId",
      "individualizedAuthority",
    ])
  ) {
    const o = r.objective as Record<string, unknown>;
    check(inSet(new Set(TEACHING_OBJECTIVE_KINDS), o.kind), "objective.kind");
    for (const k of ["targetObjectiveId", "standardCode", "framework", "jurisdiction", "packId", "packVersion", "prerequisiteId", "returnToTargetId"]) {
      check(nullOr(o[k], isToken), `objective.${k}`);
    }
    check(nullOr(o.sourceDigest, isDigest), "objective.sourceDigest");
    check(nullOr(o.individualizedAuthority, (v) => inSet(new Set(TEACHING_SUPPORT_AUTHORITIES), v)), "objective.individualizedAuthority");
  } else bad.push("objective");

  if (exactKeys(r.placement, ["state", "independentBand", "supportedBand", "sufficiency", "assessedAt"])) {
    const p = r.placement as Record<string, unknown>;
    check(inSet(ACADEMIC_STATES, p.state), "placement.state");
    check(nullOr(p.independentBand, (v) => inSet(BAND_SET, v)), "placement.independentBand");
    check(nullOr(p.supportedBand, (v) => inSet(BAND_SET, v)), "placement.supportedBand");
    check(nullOr(p.sufficiency, (v) => inSet(SUFFICIENCY, v)), "placement.sufficiency");
    check(nullOr(p.assessedAt, (v) => typeof v === "string" && ISO_INSTANT_RE.test(v)), "placement.assessedAt");
  } else bad.push("placement");

  if (r.priorResponse !== null) {
    if (exactKeys(r.priorResponse, ["class", "misconceptionId"])) {
      const pr = r.priorResponse as Record<string, unknown>;
      check(inSet(new Set(PRIOR_RESPONSE_CLASSES), pr.class), "priorResponse.class");
      check(nullOr(pr.misconceptionId, isToken), "priorResponse.misconceptionId");
    } else bad.push("priorResponse");
  }

  if (
    exactKeys(r.language, [
      "requestedInstruction",
      "actualInstruction",
      "requestedResponse",
      "actualResponse",
      "fallbackReason",
      "englishProficiency",
    ])
  ) {
    const l = r.language as Record<string, unknown>;
    check(nullOr(l.requestedInstruction, isLanguage), "language.requestedInstruction");
    check(isLanguage(l.actualInstruction), "language.actualInstruction");
    check(nullOr(l.requestedResponse, isLanguage), "language.requestedResponse");
    check(isLanguage(l.actualResponse), "language.actualResponse");
    check(nullOr(l.fallbackReason, isToken), "language.fallbackReason");
    check(nullOr(l.englishProficiency, isToken), "language.englishProficiency");
  } else bad.push("language");

  if (exactKeys(r.communication, ["method", "allowedResponseModes"])) {
    const cm = r.communication as Record<string, unknown>;
    check(nullOr(cm.method, isToken), "communication.method");
    check(Array.isArray(cm.allowedResponseModes) && cm.allowedResponseModes.every((m) => inSet(RESPONSE_MODES, m)), "communication.allowedResponseModes");
  } else bad.push("communication");

  if (exactKeys(r.plan, ["status", "revisionId", "profileVersion", "resolvedAt", "maxAgeSeconds"])) {
    const p = r.plan as Record<string, unknown>;
    check(inSet(new Set(TEACHING_PLAN_STATUSES), p.status), "plan.status");
    check(nullOr(p.revisionId, isToken), "plan.revisionId");
    check(nullOr(p.profileVersion, isCount), "plan.profileVersion");
    check(typeof p.resolvedAt === "string" && ISO_INSTANT_RE.test(p.resolvedAt), "plan.resolvedAt");
    check(isCount(p.maxAgeSeconds), "plan.maxAgeSeconds");
  } else bad.push("plan");

  if (exactKeys(r.supports, ["required", "unmappedRequired", "floor", "fingerprint"])) {
    const s = r.supports as Record<string, unknown>;
    const requiredOk =
      Array.isArray(s.required) &&
      s.required.every(
        (e) =>
          exactKeys(e, ["key", "authorities", "enforcement"]) &&
          isToken((e as Record<string, unknown>).key) &&
          Array.isArray((e as Record<string, unknown>).authorities) &&
          ((e as Record<string, unknown>).authorities as unknown[]).length > 0 &&
          ((e as Record<string, unknown>).authorities as unknown[]).every((a) => inSet(new Set(TEACHING_SUPPORT_AUTHORITIES), a)) &&
          inSet(new Set(TEACHING_SUPPORT_ENFORCEMENTS), (e as Record<string, unknown>).enforcement),
      );
    check(requiredOk, "supports.required");
    check(Array.isArray(s.unmappedRequired) && s.unmappedRequired.every(isToken), "supports.unmappedRequired");
    if (exactKeys(s.floor, ["maxChoices", "languageComplexity", "examplesRequired", "scaffold"])) {
      const f = s.floor as Record<string, unknown>;
      check(nullOr(f.maxChoices, (v) => isCount(v) && (v as number) >= 1), "supports.floor.maxChoices");
      check(nullOr(f.languageComplexity, (v) => inSet(BAND_SET, v)), "supports.floor.languageComplexity");
      check(nullOr(f.examplesRequired, isCount), "supports.floor.examplesRequired");
      check(nullOr(f.scaffold, (v) => inSet(SCAFFOLDS, v)), "supports.floor.scaffold");
    } else bad.push("supports.floor");
    check(isDigest(s.fingerprint), "supports.fingerprint");
  } else bad.push("supports");

  if (exactKeys(r.scoring, ["mode", "reason"])) {
    const sc = r.scoring as Record<string, unknown>;
    check(inSet(new Set(TEACHING_SCORING_MODES), sc.mode), "scoring.mode");
    check(nullOr(sc.reason, (v) => inSet(new Set(TEACHING_SCORING_REASONS), v)), "scoring.reason");
  } else bad.push("scoring");

  return bad;
}

/**
 * Every rule of a teaching contract. Empty for a valid contract. Accepts
 * `unknown`: a structurally invalid value yields `structure_invalid` issues
 * (one per offending path) and the cross-field rules are skipped.
 */
export function teachingContractIssues(value: unknown): TeachingContractIssue[] {
  const structural = structuralProblems(value);
  if (structural.length > 0) {
    return structural.map((path) => ({ code: "structure_invalid" as const, path, detail: "field is missing, extra or outside its closed shape" }));
  }
  const c = value as TeachingContract;
  const issues: TeachingContractIssue[] = [];
  const add = (code: TeachingContractIssueCode, path: string, detail: string) => issues.push({ code, path, detail });

  // The tutor delivers a subject it owns; the subject is never derived from it.
  if (c.subject.tutorKey !== null && !(TUTOR_SUBJECTS[c.subject.tutorKey] as readonly string[]).includes(c.subject.id)) {
    add("subject_not_owned_by_tutor", "subject.tutorKey", `tutor ${c.subject.tutorKey} does not teach ${c.subject.id}`);
  }
  // When the REQUEST chose the subject, its spelling resolves to exactly the
  // contract's subject. An objective-chosen or tutor-default subject is
  // decided by that source (an `ela` request can carry a writing objective).
  if (c.subject.source === "request" && canonicalizeSubject(c.subject.requested) !== c.subject.id) {
    add("subject_not_owned_by_tutor", "subject.requested", `a request-sourced subject must resolve to ${c.subject.id}`);
  }

  // Age-appropriate presentation survives a lower delivery band.
  if (c.grade.presentation !== c.grade.enrolled) {
    add("presentation_not_enrolled_grade", "grade.presentation", "presentation is always the enrolled grade");
  }
  if ((c.grade.enrolled === null) !== (c.grade.enrolledSource === "none")) {
    add("presentation_not_enrolled_grade", "grade.enrolledSource", "an enrolled grade has a source; none has no grade");
  }
  if ((c.grade.delivery === null) !== (c.grade.deliverySource === "none")) {
    add("scoring_mode_inconsistent", "grade.deliverySource", "a delivery band has a source; none has no band");
  }

  // Plan authority.
  const approved = c.plan.status === "approved";
  if (approved !== (c.plan.revisionId !== null) || approved !== (c.plan.profileVersion !== null)) {
    add("plan_pin_mismatch", "plan", "an approved plan pins a revision id and version; none on file pins neither");
  }
  const confirmedWithoutPlanAuthorities = new Set<TeachingSupportAuthority>(["iep", "parent"]);
  const hasUnapprovedRequiredAuthority =
    c.supports.unmappedRequired.length > 0 ||
    c.supports.required.some((s) => s.authorities.some((a) => !confirmedWithoutPlanAuthorities.has(a)));
  if (!approved && (c.plan.status !== "none_on_file" || hasUnapprovedRequiredAuthority)) {
    add("required_support_without_approved_plan", "supports.required", "a required support needs an approved plan revision as its authority");
  }

  // Supports: canonical order, honest fingerprint, deliverable input modes.
  const keys = c.supports.required.map((s) => s.key);
  const sortedKeys = [...new Set(keys)].sort();
  const unmapped = c.supports.unmappedRequired;
  const sortedUnmapped = [...new Set(unmapped)].sort();
  const authoritiesCanonical = c.supports.required.every((s) => {
    const sorted = [...new Set(s.authorities)].sort();
    return sorted.length === s.authorities.length && sorted.every((a, i) => a === s.authorities[i]);
  });
  if (
    keys.length !== sortedKeys.length ||
    keys.some((k, i) => k !== sortedKeys[i]) ||
    unmapped.length !== sortedUnmapped.length ||
    unmapped.some((k, i) => k !== sortedUnmapped[i]) ||
    !authoritiesCanonical
  ) {
    add("supports_not_canonical", "supports", "required supports, their authorities and unmapped tokens are unique and sorted");
  }
  if (c.supports.fingerprint !== computeTeachingSupportsFingerprint(c.supports)) {
    add("supports_fingerprint_mismatch", "supports.fingerprint", "fingerprint must be the canonical digest of the supports block");
  }
  const modes = c.communication.allowedResponseModes;
  if (new Set(modes).size !== modes.length) {
    add("supports_not_canonical", "communication.allowedResponseModes", "response modes are unique");
  }
  for (const support of c.supports.required) {
    const compatible = INPUT_SUPPORT_MODES[support.key];
    if (compatible && !modes.some((m) => compatible.includes(m))) {
      add("required_mode_unsupported", "communication.allowedResponseModes", `required ${support.key} has no allowed response mode that can deliver it`);
    }
  }

  // Objective: a bridge names its prerequisite AND the unchanged target.
  const o = c.objective;
  if (o.kind === "prerequisite_bridge") {
    if (o.targetObjectiveId === null || o.prerequisiteId === null || o.returnToTargetId !== o.targetObjectiveId || o.prerequisiteId === o.targetObjectiveId) {
      add("bridge_target_inconsistent", "objective", "a bridge names a prerequisite distinct from the target and returns to that same target");
    }
  } else if (o.prerequisiteId !== null || o.returnToTargetId !== null) {
    add("bridge_target_inconsistent", "objective", "only a prerequisite bridge carries a prerequisite and a return target");
  }
  if (o.kind === "approved_individualized") {
    if (!approved || o.individualizedAuthority === null || o.targetObjectiveId === null) {
      add("individualized_objective_unauthorized", "objective.individualizedAuthority", "an individualized objective needs an approved plan and a named authority");
    }
  } else if (o.individualizedAuthority !== null) {
    add("individualized_objective_unauthorized", "objective.individualizedAuthority", "only an approved individualized objective names an authority");
  }
  if ((o.kind === "none" || o.kind === "unbound_practice") && o.targetObjectiveId !== null) {
    add("objective_fields_inconsistent", "objective.targetObjectiveId", `${o.kind} binds no target objective`);
  }
  if ((o.kind === "enrolled_curriculum" || o.kind === "approved_individualized") && o.targetObjectiveId === null) {
    add("objective_fields_inconsistent", "objective.targetObjectiveId", `${o.kind} names its target objective`);
  }
  if ((o.packId === null) !== (o.packVersion === null)) {
    add("objective_fields_inconsistent", "objective.packVersion", "a pack is pinned with its version");
  }

  // Language: a requested language that was not served says why.
  const l = c.language;
  const instructionFellBack = l.requestedInstruction !== null && l.requestedInstruction.toLowerCase() !== l.actualInstruction.toLowerCase();
  const responseFellBack = l.requestedResponse !== null && l.requestedResponse.toLowerCase() !== l.actualResponse.toLowerCase();
  if ((instructionFellBack || responseFellBack) !== (l.fallbackReason !== null)) {
    add("language_fallback_unexplained", "language.fallbackReason", "a fallback reason is present exactly when a requested language was not served");
  }

  // Scoring: no instructional proof on an unresolved grade or objective.
  const expected: TeachingScoringReason | null =
    c.grade.enrolled === null
      ? "enrolled_grade_unresolved"
      : c.grade.delivery === null
        ? "delivery_grade_unresolved"
        : o.kind === "none"
          ? "objective_unbound"
          : o.kind === "unbound_practice"
            ? "objective_practice_only"
            : null;
  const s = c.scoring;
  if (s.mode === "scored") {
    if (expected !== null || s.reason !== null) {
      add("scoring_mode_inconsistent", "scoring", `scored evidence needs a resolved grade and bound objective (${expected ?? "reason must be null"})`);
    }
  } else if (s.reason === null) {
    add("scoring_mode_inconsistent", "scoring.reason", "a non-scored turn names its reason");
  } else if (s.mode === "non_scored_probe") {
    if (s.reason !== "starting_probe") add("scoring_mode_inconsistent", "scoring.reason", "a probe's reason is starting_probe");
  } else if (s.reason === "starting_probe") {
    add("scoring_mode_inconsistent", "scoring.reason", "starting_probe belongs to non_scored_probe");
  } else if (expected !== null && s.reason !== expected) {
    add("scoring_mode_inconsistent", "scoring.reason", `the first unresolved input is ${expected}`);
  } else if (expected === null) {
    add("scoring_mode_inconsistent", "scoring", "unavailable needs an unresolved grade or objective");
  }

  if (c.digest !== computeTeachingContractDigest(c)) {
    add("digest_mismatch", "digest", "digest must be the canonical digest of the contract");
  }
  return issues;
}

/** True when `value` is a valid teaching contract. */
export function isTeachingContract(value: unknown): value is TeachingContract {
  return teachingContractIssues(value).length === 0;
}

/* ----------------------------- Model view ------------------------------ */

/**
 * The task-relevant slice placed in a model request. Deliberately omits the
 * plan revision id, profile version, timestamps, assessment dates, support
 * authorities and the linked digests: the model needs to know WHAT to
 * honour, not who decided it or which record says so.
 */
export interface TeachingContractModelView {
  contractDigest: string;
  subject: SubjectId;
  enrolledGrade: ExactGrade | null;
  deliveryGrade: OperationalGradeBand | null;
  readingDemand: OperationalGradeBand | null;
  objectiveKind: TeachingObjectiveKind;
  targetObjectiveId: string | null;
  standardCode: string | null;
  prerequisiteId: string | null;
  returnToTargetId: string | null;
  priorResponseClass: PriorResponseClass | null;
  misconceptionId: string | null;
  instructionLanguage: string;
  responseLanguage: string;
  allowedResponseModes: AccessPlanResponseMode[];
  requiredSupports: string[];
  supportFloor: TeachingSupportFloor;
  scoringMode: TeachingScoringMode;
}

export function teachingContractModelView(contract: TeachingContract): TeachingContractModelView {
  return {
    contractDigest: contract.digest,
    subject: contract.subject.id,
    enrolledGrade: contract.grade.enrolled,
    deliveryGrade: contract.grade.delivery,
    readingDemand: contract.grade.readingDemand,
    objectiveKind: contract.objective.kind,
    targetObjectiveId: contract.objective.targetObjectiveId,
    standardCode: contract.objective.standardCode,
    prerequisiteId: contract.objective.prerequisiteId,
    returnToTargetId: contract.objective.returnToTargetId,
    priorResponseClass: contract.priorResponse?.class ?? null,
    misconceptionId: contract.priorResponse?.misconceptionId ?? null,
    instructionLanguage: contract.language.actualInstruction,
    responseLanguage: contract.language.actualResponse,
    allowedResponseModes: [...contract.communication.allowedResponseModes],
    requiredSupports: contract.supports.required.map((s) => s.key),
    supportFloor: { ...contract.supports.floor },
    scoringMode: contract.scoring.mode,
  };
}

/**
 * Content-free provenance for a receipt: which contract a turn used, at
 * which exact grade, subject and locale, under which supports.
 */
export interface TeachingContractReceiptView {
  contractVersion: TeachingContractVersion;
  digest: string;
  cacheScope: string;
  subject: SubjectId;
  enrolledGrade: ExactGrade | null;
  deliveryGrade: OperationalGradeBand | null;
  instructionLanguage: string;
  responseLanguage: string;
  objectiveKind: TeachingObjectiveKind;
  targetObjectiveId: string | null;
  prerequisiteId: string | null;
  planStatus: TeachingPlanStatus;
  planRevisionId: string | null;
  supportsFingerprint: string;
  requiredSupports: string[];
  scoringMode: TeachingScoringMode;
}

export function teachingContractReceiptView(contract: TeachingContract): TeachingContractReceiptView {
  return {
    contractVersion: contract.contractVersion,
    digest: contract.digest,
    cacheScope: teachingContractCacheScope(contract),
    subject: contract.subject.id,
    enrolledGrade: contract.grade.enrolled,
    deliveryGrade: contract.grade.delivery,
    instructionLanguage: contract.language.actualInstruction,
    responseLanguage: contract.language.actualResponse,
    objectiveKind: contract.objective.kind,
    targetObjectiveId: contract.objective.targetObjectiveId,
    prerequisiteId: contract.objective.prerequisiteId,
    planStatus: contract.plan.status,
    planRevisionId: contract.plan.revisionId,
    supportsFingerprint: contract.supports.fingerprint,
    requiredSupports: contract.supports.required.map((s) => s.key),
    scoringMode: contract.scoring.mode,
  };
}

/* ------------------------------ Freshness ------------------------------ */

/**
 * Whether a held contract may still be used at `now` without re-reading the
 * authority. A malformed or future timestamp is stale: uncertain freshness
 * is never treated as fresh.
 */
export function isTeachingContractFresh(contract: Pick<TeachingContract, "plan">, now: Date): boolean {
  const resolved = Date.parse(contract.plan.resolvedAt);
  if (!Number.isFinite(resolved)) return false;
  const age = (now.getTime() - resolved) / 1000;
  return age >= 0 && age <= contract.plan.maxAgeSeconds;
}

/**
 * What changed between the contract a session holds and a fresh resolution.
 * `none` means an identical retry may reuse the settled result; anything
 * else means the next NEW turn must run under the fresh contract.
 */
export type TeachingContractChange = "none" | "plan_revision" | "required_supports" | "subject_or_grade" | "objective" | "language";

export function teachingContractChanges(held: TeachingContract, fresh: TeachingContract): TeachingContractChange[] {
  const changes: TeachingContractChange[] = [];
  if (held.plan.status !== fresh.plan.status || held.plan.revisionId !== fresh.plan.revisionId || held.plan.profileVersion !== fresh.plan.profileVersion) {
    changes.push("plan_revision");
  }
  if (held.supports.fingerprint !== fresh.supports.fingerprint) changes.push("required_supports");
  if (stableStringify([held.subject.id, held.grade]) !== stableStringify([fresh.subject.id, fresh.grade])) changes.push("subject_or_grade");
  if (stableStringify(held.objective) !== stableStringify(fresh.objective)) changes.push("objective");
  if (stableStringify(held.language) !== stableStringify(fresh.language)) changes.push("language");
  return changes.length > 0 ? changes : ["none"];
}
