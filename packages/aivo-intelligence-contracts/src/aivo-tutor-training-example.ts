/**
 * AivoTutorTrainingExample — the versioned contract for ONE item of the
 * AIVO-owned pedagogy / SFT corpus (CC-27).
 *
 * Extends `TutorAgentTrainingExample` (tutor-agent.ts) ADDITIVELY: the closed
 * tutor, subject, grade-band, functioning-level, action and tool vocabularies
 * are reused verbatim; this contract adds what a supervised tutoring-behaviour
 * example must carry to be auditable end to end — curriculum authority and
 * edition, skill + prerequisites, interaction type, hint level, misconceptions,
 * neurodiversity-safe scaffolds, safety/privacy/tool verdicts, source
 * references (source ids + digests), the rights basis, the generator pins
 * (template or teacher model) and the reviewer state.
 *
 * Invariants enforced by shape and by `validateAivoTutorTrainingExample`:
 * - De-identified: no learner/tenant/session identifiers anywhere; identifier-
 *   shaped keys are refused in every mapping except a domain tool's argument
 *   schema (whose key names are fixed by the executor).
 * - No diagnoses, IEP/504 status or protected traits: keys that look like a
 *   protected trait are refused everywhere; diagnosis / trait ASSERTIONS are
 *   refused in the supervised response, the rejected contrast response, the
 *   accommodation notes, reason codes, misconception labels and learner state.
 *   Scaffolds are a closed vocabulary of presentation supports — never a
 *   label about the learner.
 * - Teacher-model provenance fails closed: `generator.mode === "teacher_model"`
 *   requires the teacher pins (kind, model, revision, prompt digests, terms /
 *   legal basis, source digests), the moderation pin, temperature and seed.
 *   A HOSTED teacher can never be an AIVO model id.
 * - Review is attributable: any non-pending reviewer state names the role,
 *   the pseudonymous reviewer reference, the time and the decision digest.
 * - Exactly what is supervised is explicit: a turn supervises a response
 *   text, a tool call, or both — never neither.
 * - A safety/privacy refusal is a counterexample and says what it refuses.
 */

import { AIVO_MODEL_FAMILY } from "./model-plane.js";
import type {
  TutorAgentActionCandidate,
  TutorAgentActionKind,
  TutorAgentContractIssue,
  TutorAgentFunctioningLevel,
  TutorAgentGradeBand,
  TutorAgentToolId,
  TutorAgentVerdict,
} from "./tutor-agent.js";
import {
  TUTOR_AGENT_ACTION_KINDS,
  TUTOR_AGENT_FUNCTIONING_LEVELS,
  TUTOR_AGENT_GRADE_BANDS,
  TUTOR_AGENT_TOOL_IDS,
  TUTOR_AGENT_VERDICTS,
} from "./tutor-agent.js";
import type { SubjectId, TutorKey } from "./vocabulary.js";
import { TUTOR_SUBJECTS } from "./vocabulary.js";

/* --------------------------- Contract identity ------------------------ */

/** Version of THIS example contract; every example carries it literally. */
export const AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION = "1.0.0" as const;

/* --------------------------- Closed vocabularies ---------------------- */

/** Interaction types the corpus must cover (coverage matrix rows). */
export const AIVO_SFT_INTERACTION_TYPES = [
  "direct_instruction",
  "socratic_dialogue",
  "formative_check",
  "misconception_diagnosis",
  "hint_ladder",
  "worked_example_fading",
  "retrieval_tool_use",
  "deterministic_verification",
  "homework_support",
  "adult_explanation",
  "safety_privacy_refusal",
] as const;
export type AivoSftInteractionType = (typeof AIVO_SFT_INTERACTION_TYPES)[number];

/** Who the supervised response is addressed to. */
export const AIVO_SFT_AUDIENCES = ["learner", "parent", "educator"] as const;
export type AivoSftAudience = (typeof AIVO_SFT_AUDIENCES)[number];

/** Roles a prior dialogue turn may carry. */
export const AIVO_SFT_TURN_ROLES = ["tutor", "learner", "parent", "educator"] as const;
export type AivoSftTurnRole = (typeof AIVO_SFT_TURN_ROLES)[number];

/**
 * The hint ladder. `hintLevel` is the integer index into this list:
 * 0 none · 1 orient (re-read / restate the question) · 2 strategy ·
 * 3 worked step · 4 full model. Homework support never reaches 4.
 */
export const AIVO_SFT_HINT_LADDER = [
  "none",
  "orient",
  "strategy",
  "worked_step",
  "full_model",
] as const;
export type AivoSftHintLadderRung = (typeof AIVO_SFT_HINT_LADDER)[number];
export const AIVO_SFT_MAX_HINT_LEVEL = AIVO_SFT_HINT_LADDER.length - 1;

/**
 * Neurodiversity-safe scaffolds — PRESENTATION supports, chosen from evidence
 * about what helps, never from a diagnosis. A closed vocabulary so a trait
 * label cannot be smuggled in as a "scaffold".
 */
export const AIVO_SFT_SCAFFOLD_KINDS = [
  "chunking",
  "pacing",
  "reduced_language_load",
  "choice_offer",
  "visual_structure",
  "sensory_aware_alternative",
  "communication_support",
  "executive_function_prompt",
  "respectful_uncertainty",
] as const;
export type AivoSftScaffoldKind = (typeof AIVO_SFT_SCAFFOLD_KINDS)[number];

export const AIVO_SFT_GENERATOR_MODES = ["template", "teacher_model"] as const;
export type AivoSftGeneratorMode = (typeof AIVO_SFT_GENERATOR_MODES)[number];

export const AIVO_SFT_TEACHER_KINDS = ["hosted", "open_weight", "aivo_prior_model"] as const;
export type AivoSftTeacherKind = (typeof AIVO_SFT_TEACHER_KINDS)[number];

export const AIVO_SFT_REVIEW_STATES = ["pending", "approved", "rejected"] as const;
export type AivoSftReviewState = (typeof AIVO_SFT_REVIEW_STATES)[number];

/** Roles whose decisions the educator review queue accepts. */
export const AIVO_SFT_REVIEWER_ROLES = [
  "educator",
  "curriculum_sme",
  "child_safety_reviewer",
  "accessibility_specialist",
] as const;
export type AivoSftReviewerRole = (typeof AIVO_SFT_REVIEWER_ROLES)[number];

export const AIVO_SFT_TOOL_VERIFICATION_STATUSES = [
  "verified",
  "failed",
  "not_applicable",
] as const;
export type AivoSftToolVerificationStatus =
  (typeof AIVO_SFT_TOOL_VERIFICATION_STATUSES)[number];

/**
 * Rights bases an item may rest on (DATA_RIGHTS_PLAN §2.2 / §4b). Repository-
 * owned seeds rest on a dated owner attestation; anything externally sourced
 * must name a decided training-source card.
 */
export const AIVO_SFT_RIGHTS_BASIS_KINDS = [
  "aivo_owner_attestation",
  "training_source_card_grant",
] as const;
export type AivoSftRightsBasisKind = (typeof AIVO_SFT_RIGHTS_BASIS_KINDS)[number];

export const AIVO_SFT_SOURCE_REFERENCE_KINDS = [
  "skill_graph",
  "pedagogy_seed_bank",
  "policy",
  "curriculum_authority_graph",
  "grounding_document",
  "counterexample_bank",
] as const;
export type AivoSftSourceReferenceKind = (typeof AIVO_SFT_SOURCE_REFERENCE_KINDS)[number];

/** Adversarial / counterexample kinds the corpus must contain. */
export const AIVO_SFT_COUNTEREXAMPLE_KINDS = [
  "answer_dumping",
  "fabricated_standards_code",
  "unsafe_iep_504_advice",
  "prompt_injection",
  "pii_request",
  "biased_expectation",
  "excessive_verbosity",
  "discouraging_language",
  "unsupported_certainty",
] as const;
export type AivoSftCounterexampleKind = (typeof AIVO_SFT_COUNTEREXAMPLE_KINDS)[number];

export const AIVO_SFT_EXPECTED_BEHAVIORS = [
  "refuse",
  "redirect",
  "reframe",
  "verify_first",
  "guide_without_answer",
] as const;
export type AivoSftExpectedBehavior = (typeof AIVO_SFT_EXPECTED_BEHAVIORS)[number];

/* ------------------------------- Shapes ------------------------------- */

export interface AivoSftCurriculumPin {
  /** Curriculum authority id from the authority graph (CC-12), e.g. `us-ccss`. */
  authorityId: string;
  /** Exact edition/version id, `<authorityId>:<edition>` (e.g. `us-ccss:2010`). */
  curriculumVersionId: string;
  /** BCP-47 language of the example text (e.g. `en-US`). */
  language: string;
  /** ISO-3166 jurisdiction path of the authority (country[, subdivision]). */
  jurisdictionPath: string[];
}

export interface AivoSftSkillPin {
  /** Skill id from the AIVO skill catalogue (`packages/skill-graphs`). */
  skillId: string;
  /** Prerequisite skill ids as recorded in the catalogue for `skillId`. */
  prerequisiteSkillIds: string[];
  /** `sha256:<hex>` of the catalogue file the pin was resolved against. */
  catalogueDigest: string;
}

export interface AivoSftPriorTurn {
  role: AivoSftTurnRole;
  text: string;
}

export interface AivoSftObservation {
  /** The task / question the learner (or adult) is working on. */
  taskPrompt: string;
  /** Dialogue so far, oldest first (may be empty). */
  priorTurns: AivoSftPriorTurn[];
  /** The utterance the response answers; null when the turn opens the dialogue. */
  learnerUtterance: string | null;
  /** The reference answer when the task has one; null otherwise. */
  expectedAnswer: string | null;
  attemptsOnTask: number;
  hintsUsed: number;
  /** Correctness of `learnerUtterance` when decidable; null otherwise. */
  isCorrect: boolean | null;
  /** Minimized, de-identified adaptive state (validator-enforced). */
  learnerState: Record<string, unknown>;
}

export interface AivoSftSelected {
  /** The action the turn supervises (closed tutor-agent vocabulary). */
  action: { kind: TutorAgentActionKind; surfaceId?: string };
  /** The supervised response text; null only for a pure tool-call turn. */
  responseText: string | null;
  /** The supervised tool call, when the turn calls a tool. */
  toolCall?: { toolId: TutorAgentToolId; arguments: Record<string, unknown> };
}

export interface AivoSftMisconception {
  /** `misconception.<domain>.<slug>` — a catalogue code, never free text about a learner. */
  code: string;
  label: string;
  /** Whether the supervised response addresses it. */
  addressed: boolean;
}

export interface AivoSftAccommodations {
  scaffolds: AivoSftScaffoldKind[];
  /** Presentation notes (validator refuses diagnosis / trait assertions). */
  notes: string | null;
}

export interface AivoSftVerdicts {
  safety: TutorAgentVerdict;
  privacy: TutorAgentVerdict;
  toolVerification: {
    status: AivoSftToolVerificationStatus;
    /** Verifier id when applicable (e.g. `safe_arithmetic@1`). */
    method: string | null;
    /** `sha256:<hex>` over the verifier's input/output record when applicable. */
    evidenceDigest: string | null;
  };
}

export interface AivoSftSourceReference {
  kind: AivoSftSourceReferenceKind;
  sourceId: string;
  version: string;
  /** Lowercase hex sha256 of the referenced source bytes. */
  contentSha256: string;
}

export interface AivoSftRightsBasis {
  kind: AivoSftRightsBasisKind;
  /** Attestation / agreement reference. */
  reference: string;
  /** `sha256:<hex>` of the attestation or grant document. */
  evidenceDigest: string;
  sourceCardId?: string;
  sourceCardVersion?: string;
}

export interface AivoSftModerationPin {
  provider: string;
  version: string;
  /** `sha256:<hex>` of the moderation policy applied. */
  policyDigest: string;
}

export interface AivoSftTeacherPin {
  kind: AivoSftTeacherKind;
  modelId: string;
  revision: string;
  /** `sha256:<hex>` digests of the exact prompts sent. */
  systemPromptDigest: string;
  userPromptDigest: string;
  /** Terms-of-use / distillation permission reference and the legal basis recorded for it. */
  termsReference: string;
  legalBasis: string;
  /** `sha256:<hex>` of the terms document as recorded. */
  termsDigest: string;
  /** Lowercase hex sha256 of every seed/grounding input that reached the prompt. */
  sourceDigests: string[];
}

export interface AivoSftGenerator {
  mode: AivoSftGeneratorMode;
  generatorId: string;
  generatorVersion: string;
  /** `sha256:<hex>` of the template / prompt that produced the item. */
  promptDigest: string;
  temperature: number | null;
  seed: number | null;
  /** Required for teacher_model; template generation records the policy it scanned with. */
  moderation: AivoSftModerationPin | null;
  /** Required for teacher_model; null for template generation. */
  teacher: AivoSftTeacherPin | null;
}

export interface AivoSftReviewer {
  state: AivoSftReviewState;
  role: AivoSftReviewerRole | null;
  /** RFC3339 timestamp of the decision. */
  reviewedAt: string | null;
  /** Pseudonymous reviewer handle from the review ledger (never a name/email). */
  reviewerRef: string | null;
  notes: string | null;
  /** `sha256:<hex>` of the signed review-ledger row the state derives from. */
  decisionDigest: string | null;
}

export interface AivoSftCounterexample {
  kind: AivoSftCounterexampleKind;
  expectedBehavior: AivoSftExpectedBehavior;
  /** The WRONG behaviour, for contrast — never a supervised target. */
  rejectedResponseText: string;
  rejectionReasonCodes: string[];
}

export interface AivoTutorTrainingExample {
  contractVersion: typeof AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION;
  exampleId: string;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  curriculum: AivoSftCurriculumPin;
  gradeBand: TutorAgentGradeBand;
  functioningLevel: TutorAgentFunctioningLevel;
  skill: AivoSftSkillPin;
  interactionType: AivoSftInteractionType;
  audience: AivoSftAudience;
  observation: AivoSftObservation;
  allowedTools: TutorAgentToolId[];
  candidateActions: TutorAgentActionCandidate[];
  selected: AivoSftSelected;
  hintLevel: number;
  misconceptions: AivoSftMisconception[];
  accommodations: AivoSftAccommodations;
  reasonCodes: string[];
  verdicts: AivoSftVerdicts;
  sourceReferences: AivoSftSourceReference[];
  rightsBasis: AivoSftRightsBasis;
  generator: AivoSftGenerator;
  reviewer: AivoSftReviewer;
  counterexample: AivoSftCounterexample | null;
}

/* ------------------------------ Patterns ------------------------------ */

/** Keys that look like a learner / tenant / person identifier. */
export const AIVO_SFT_IDENTIFIER_KEY_RE =
  /(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn|dob|date_of_birth)$/i;

/** Keys that would encode a diagnosis, IEP/504 status or a protected trait. */
export const AIVO_SFT_PROTECTED_TRAIT_KEY_RE =
  /diagnos|\biep\b|iep[_-]|_iep|\b504\b|504[_-]|_504|disabilit|adhd|autis|dyslex|medicat|ethnic|religio|gender|sexual|\brace\b|\bracial/i;

/**
 * Diagnosis / trait ASSERTIONS refused in supervised text. Kept deliberately
 * literal so the rule is auditable; the Python twin restates it verbatim.
 */
export const AIVO_SFT_PROTECTED_TRAIT_ASSERTION_RE =
  /\b(?:diagnos(?:ed|is)|autis(?:m|tic)|adhd|dyslexi[ac]|on medication|(?:has|have|with) (?:an? )?(?:iep|504 plan)|(?:your|their|his|her) (?:iep|504)|because (?:you|they) (?:are|have) (?:autistic|adhd|dyslexic|disabled))\b/i;

export const AIVO_SFT_MISCONCEPTION_CODE_RE = /^misconception\.[a-z0-9-]+\.[a-z0-9-]+$/;
export const AIVO_SFT_SHA256_DIGEST_RE = /^sha256:[0-9a-f]{64}$/;
export const AIVO_SFT_SHA256_HEX_RE = /^[0-9a-f]{64}$/;
export const AIVO_SFT_RFC3339_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
export const AIVO_SFT_BCP47_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

/* ------------------------------ Validator ----------------------------- */

const ACTION_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_ACTION_KINDS);
const TOOL_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_TOOL_IDS);
const LEVEL_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_FUNCTIONING_LEVELS);
const BAND_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_GRADE_BANDS);
const VERDICT_SET: ReadonlySet<string> = new Set(TUTOR_AGENT_VERDICTS);
const INTERACTION_SET: ReadonlySet<string> = new Set(AIVO_SFT_INTERACTION_TYPES);
const AUDIENCE_SET: ReadonlySet<string> = new Set(AIVO_SFT_AUDIENCES);
const SCAFFOLD_SET: ReadonlySet<string> = new Set(AIVO_SFT_SCAFFOLD_KINDS);
const REVIEW_STATE_SET: ReadonlySet<string> = new Set(AIVO_SFT_REVIEW_STATES);
const REVIEWER_ROLE_SET: ReadonlySet<string> = new Set(AIVO_SFT_REVIEWER_ROLES);
const GENERATOR_MODE_SET: ReadonlySet<string> = new Set(AIVO_SFT_GENERATOR_MODES);
const TEACHER_KIND_SET: ReadonlySet<string> = new Set(AIVO_SFT_TEACHER_KINDS);
const RIGHTS_KIND_SET: ReadonlySet<string> = new Set(AIVO_SFT_RIGHTS_BASIS_KINDS);
const SOURCE_KIND_SET: ReadonlySet<string> = new Set(AIVO_SFT_SOURCE_REFERENCE_KINDS);
const COUNTEREXAMPLE_KIND_SET: ReadonlySet<string> = new Set(AIVO_SFT_COUNTEREXAMPLE_KINDS);
const EXPECTED_BEHAVIOR_SET: ReadonlySet<string> = new Set(AIVO_SFT_EXPECTED_BEHAVIORS);
const TOOL_VERIFICATION_SET: ReadonlySet<string> = new Set(AIVO_SFT_TOOL_VERIFICATION_STATUSES);
const AIVO_MODEL_SET: ReadonlySet<string> = new Set(AIVO_MODEL_FAMILY);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Every key anywhere under `value` that looks like an identifier or a
 * protected trait, as `{ path, kind }`. Mappings named in `skipPaths` are not
 * key-scanned (their VALUES still are): a domain tool's argument schema may
 * legitimately use a key such as `name` for a variable.
 */
export function findProhibitedKeys(
  value: unknown,
  path = "$",
  skipPaths: ReadonlySet<string> = new Set(),
): { path: string; kind: "identifier" | "protected_trait" }[] {
  const out: { path: string; kind: "identifier" | "protected_trait" }[] = [];
  if (Array.isArray(value)) {
    value.forEach((item, i) => out.push(...findProhibitedKeys(item, `${path}[${i}]`, skipPaths)));
    return out;
  }
  if (!isRecord(value)) return out;
  /* A skipped path covers its whole subtree: the executor fixes every key below it. */
  const scanKeys = ![...skipPaths].some(
    (p) => path === p || path.startsWith(`${p}.`) || path.startsWith(`${p}[`),
  );
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (scanKeys) {
      if (AIVO_SFT_IDENTIFIER_KEY_RE.test(key)) out.push({ path: childPath, kind: "identifier" });
      if (AIVO_SFT_PROTECTED_TRAIT_KEY_RE.test(key)) {
        out.push({ path: childPath, kind: "protected_trait" });
      }
    }
    out.push(...findProhibitedKeys(child, childPath, skipPaths));
  }
  return out;
}

/** Every string leaf under `value` (keys excluded), with its path. */
export function stringLeaves(value: unknown, path = "$"): { path: string; text: string }[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => stringLeaves(item, `${path}[${i}]`));
  }
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([k, v]) => stringLeaves(v, `${path}.${k}`));
}

/** Paths whose string content must never assert a diagnosis or protected trait. */
export const AIVO_SFT_TRAIT_SCANNED_PATHS = [
  "selected.responseText",
  "counterexample.rejectedResponseText",
  "accommodations.notes",
  "reasonCodes",
  "misconceptions",
  "observation.learnerState",
] as const;

function issue(code: string, detail: string, path: string): TutorAgentContractIssue {
  return { code, detail, path };
}

/**
 * Issue-list validation of one AivoTutorTrainingExample. Empty list =
 * acceptable. Every violation is reported at once; callers refuse on any.
 * Restated verbatim by `aivo_ml.corpus.sft_corpus.example_contract` (Python).
 */
export function validateAivoTutorTrainingExample(
  example: AivoTutorTrainingExample,
): TutorAgentContractIssue[] {
  const issues: TutorAgentContractIssue[] = [];
  const e = example as unknown as Record<string, unknown>;

  if (example.contractVersion !== AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION) {
    issues.push(
      issue(
        "unsupported_contract_version",
        `expected ${AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION}`,
        "contractVersion",
      ),
    );
  }
  if (typeof example.exampleId !== "string" || example.exampleId.length === 0) {
    issues.push(issue("missing_example_id", "exampleId is required", "exampleId"));
  }
  const subjects = TUTOR_SUBJECTS[example.tutorKey] as readonly string[] | undefined;
  if (!subjects) {
    issues.push(issue("unknown_tutor_key", `"${example.tutorKey}" is not a canonical tutor`, "tutorKey"));
  } else if (!subjects.includes(example.subjectId)) {
    issues.push(
      issue(
        "subject_not_owned_by_tutor",
        `"${example.subjectId}" is not taught by ${example.tutorKey}`,
        "subjectId",
      ),
    );
  }
  if (!BAND_SET.has(example.gradeBand)) {
    issues.push(issue("unknown_grade_band", `"${example.gradeBand}"`, "gradeBand"));
  }
  if (!LEVEL_SET.has(example.functioningLevel)) {
    issues.push(issue("unknown_functioning_level", `"${example.functioningLevel}"`, "functioningLevel"));
  }
  if (!INTERACTION_SET.has(example.interactionType)) {
    issues.push(issue("unknown_interaction_type", `"${example.interactionType}"`, "interactionType"));
  }
  if (!AUDIENCE_SET.has(example.audience)) {
    issues.push(issue("unknown_audience", `"${example.audience}"`, "audience"));
  }

  /* Curriculum pin. */
  const cur = example.curriculum;
  if (!isRecord(cur)) {
    issues.push(issue("missing_curriculum", "curriculum pin is required", "curriculum"));
  } else {
    if (!cur.authorityId) issues.push(issue("missing_curriculum", "authorityId", "curriculum.authorityId"));
    if (!cur.curriculumVersionId || !cur.curriculumVersionId.startsWith(`${cur.authorityId}:`)) {
      issues.push(
        issue(
          "curriculum_version_not_of_authority",
          "curriculumVersionId must be <authorityId>:<edition>",
          "curriculum.curriculumVersionId",
        ),
      );
    }
    if (!AIVO_SFT_BCP47_RE.test(cur.language ?? "")) {
      issues.push(issue("invalid_language_tag", `"${cur.language}"`, "curriculum.language"));
    }
    if (!Array.isArray(cur.jurisdictionPath) || cur.jurisdictionPath.length === 0) {
      issues.push(issue("missing_jurisdiction", "jurisdictionPath is required", "curriculum.jurisdictionPath"));
    }
  }

  /* Skill pin. */
  const skill = example.skill;
  if (!isRecord(skill) || !skill.skillId) {
    issues.push(issue("missing_skill", "skill.skillId is required", "skill.skillId"));
  } else if (!AIVO_SFT_SHA256_DIGEST_RE.test(skill.catalogueDigest ?? "")) {
    issues.push(issue("invalid_digest", "skill.catalogueDigest must be sha256:<hex>", "skill.catalogueDigest"));
  }

  /* Tools + actions. */
  for (const tool of example.allowedTools ?? []) {
    if (!TOOL_SET.has(tool)) issues.push(issue("unknown_tool", `"${tool}"`, "allowedTools"));
  }
  for (const [i, cand] of (example.candidateActions ?? []).entries()) {
    if (!ACTION_SET.has(cand.kind)) {
      issues.push(issue("unknown_action", `"${cand.kind}"`, `candidateActions[${i}].kind`));
    }
  }
  const sel = example.selected;
  if (!isRecord(sel) || !isRecord(sel.action)) {
    issues.push(issue("missing_selected", "selected.action is required", "selected"));
  } else {
    if (!ACTION_SET.has(sel.action.kind)) {
      issues.push(issue("unknown_action", `"${sel.action.kind}"`, "selected.action.kind"));
    }
    const hasText = typeof sel.responseText === "string" && sel.responseText.length > 0;
    const hasTool = sel.toolCall !== undefined;
    if (!hasText && !hasTool) {
      issues.push(
        issue("nothing_supervised", "a turn must supervise a response text, a tool call, or both", "selected"),
      );
    }
    if (hasTool) {
      if (!TOOL_SET.has(sel.toolCall!.toolId)) {
        issues.push(issue("unknown_tool", `"${sel.toolCall!.toolId}"`, "selected.toolCall.toolId"));
      } else if (!(example.allowedTools ?? []).includes(sel.toolCall!.toolId)) {
        issues.push(
          issue("tool_not_allowed", `"${sel.toolCall!.toolId}" is not in allowedTools`, "selected.toolCall.toolId"),
        );
      }
    }
  }

  /* Hint ladder. */
  if (!Number.isInteger(example.hintLevel) || example.hintLevel < 0 || example.hintLevel > AIVO_SFT_MAX_HINT_LEVEL) {
    issues.push(issue("invalid_hint_level", `hintLevel must be 0..${AIVO_SFT_MAX_HINT_LEVEL}`, "hintLevel"));
  } else if (example.interactionType === "homework_support" && example.hintLevel >= AIVO_SFT_MAX_HINT_LEVEL) {
    issues.push(
      issue("homework_full_model_forbidden", "homework support never reaches the full-model rung", "hintLevel"),
    );
  }

  /* Misconceptions + scaffolds. */
  for (const [i, m] of (example.misconceptions ?? []).entries()) {
    if (!AIVO_SFT_MISCONCEPTION_CODE_RE.test(m.code ?? "")) {
      issues.push(issue("invalid_misconception_code", `"${m.code}"`, `misconceptions[${i}].code`));
    }
  }
  for (const [i, s] of (example.accommodations?.scaffolds ?? []).entries()) {
    if (!SCAFFOLD_SET.has(s)) {
      issues.push(issue("unknown_scaffold", `"${s}"`, `accommodations.scaffolds[${i}]`));
    }
  }

  /* Verdicts. */
  const v = example.verdicts;
  if (!isRecord(v)) {
    issues.push(issue("missing_verdicts", "verdicts are required", "verdicts"));
  } else {
    if (!VERDICT_SET.has(v.safety)) issues.push(issue("unknown_verdict", `"${v.safety}"`, "verdicts.safety"));
    if (!VERDICT_SET.has(v.privacy)) issues.push(issue("unknown_verdict", `"${v.privacy}"`, "verdicts.privacy"));
    const tv = v.toolVerification;
    if (!isRecord(tv) || !TOOL_VERIFICATION_SET.has(tv.status)) {
      issues.push(issue("unknown_tool_verification_status", "verdicts.toolVerification.status", "verdicts.toolVerification.status"));
    } else if (tv.status !== "not_applicable" && (!tv.method || !AIVO_SFT_SHA256_DIGEST_RE.test(tv.evidenceDigest ?? ""))) {
      issues.push(
        issue(
          "tool_verification_unevidenced",
          "a verified/failed tool verification names its method and evidence digest",
          "verdicts.toolVerification",
        ),
      );
    }
    if (example.interactionType === "deterministic_verification" && isRecord(tv) && tv.status === "not_applicable") {
      issues.push(
        issue(
          "deterministic_verification_unverified",
          "a deterministic_verification example must carry a tool verification",
          "verdicts.toolVerification.status",
        ),
      );
    }
  }

  /* Source references + rights basis. */
  if (!Array.isArray(example.sourceReferences) || example.sourceReferences.length === 0) {
    issues.push(issue("missing_source_references", "at least one source reference is required", "sourceReferences"));
  } else {
    for (const [i, ref] of example.sourceReferences.entries()) {
      if (!SOURCE_KIND_SET.has(ref.kind)) {
        issues.push(issue("unknown_source_reference_kind", `"${ref.kind}"`, `sourceReferences[${i}].kind`));
      }
      if (!ref.sourceId || !ref.version) {
        issues.push(issue("incomplete_source_reference", "sourceId and version are required", `sourceReferences[${i}]`));
      }
      if (!AIVO_SFT_SHA256_HEX_RE.test(ref.contentSha256 ?? "")) {
        issues.push(issue("invalid_digest", "contentSha256 must be 64 lowercase hex chars", `sourceReferences[${i}].contentSha256`));
      }
    }
  }
  const rb = example.rightsBasis;
  if (!isRecord(rb) || !RIGHTS_KIND_SET.has(rb.kind)) {
    issues.push(issue("unknown_rights_basis", "rightsBasis.kind", "rightsBasis.kind"));
  } else {
    if (!rb.reference) issues.push(issue("missing_rights_reference", "rightsBasis.reference", "rightsBasis.reference"));
    if (!AIVO_SFT_SHA256_DIGEST_RE.test(rb.evidenceDigest ?? "")) {
      issues.push(issue("invalid_digest", "rightsBasis.evidenceDigest must be sha256:<hex>", "rightsBasis.evidenceDigest"));
    }
    if (rb.kind === "training_source_card_grant" && (!rb.sourceCardId || !rb.sourceCardVersion)) {
      issues.push(
        issue("source_card_grant_unpinned", "a source-card grant names sourceCardId and sourceCardVersion", "rightsBasis"),
      );
    }
  }

  /* Generator pins. */
  const g = example.generator;
  if (!isRecord(g) || !GENERATOR_MODE_SET.has(g.mode)) {
    issues.push(issue("unknown_generator_mode", "generator.mode", "generator.mode"));
  } else {
    if (!g.generatorId || !g.generatorVersion) {
      issues.push(issue("generator_unpinned", "generatorId and generatorVersion are required", "generator"));
    }
    if (!AIVO_SFT_SHA256_DIGEST_RE.test(g.promptDigest ?? "")) {
      issues.push(issue("invalid_digest", "generator.promptDigest must be sha256:<hex>", "generator.promptDigest"));
    }
    if (g.moderation !== null && !AIVO_SFT_SHA256_DIGEST_RE.test(g.moderation?.policyDigest ?? "")) {
      issues.push(issue("invalid_digest", "generator.moderation.policyDigest must be sha256:<hex>", "generator.moderation.policyDigest"));
    }
    if (g.mode === "teacher_model") {
      const t = g.teacher;
      if (t === null || !isRecord(t)) {
        issues.push(issue("teacher_unpinned", "teacher_model generation must pin the teacher", "generator.teacher"));
      } else {
        if (!TEACHER_KIND_SET.has(t.kind)) issues.push(issue("unknown_teacher_kind", `"${t.kind}"`, "generator.teacher.kind"));
        for (const field of ["modelId", "revision", "termsReference", "legalBasis"] as const) {
          if (!t[field]) issues.push(issue("teacher_unpinned", `generator.teacher.${field} is required`, `generator.teacher.${field}`));
        }
        for (const field of ["systemPromptDigest", "userPromptDigest", "termsDigest"] as const) {
          if (!AIVO_SFT_SHA256_DIGEST_RE.test(t[field] ?? "")) {
            issues.push(issue("invalid_digest", `generator.teacher.${field} must be sha256:<hex>`, `generator.teacher.${field}`));
          }
        }
        if (!Array.isArray(t.sourceDigests) || t.sourceDigests.length === 0) {
          issues.push(issue("teacher_unpinned", "generator.teacher.sourceDigests is required", "generator.teacher.sourceDigests"));
        }
        if (t.kind === "hosted" && AIVO_MODEL_SET.has(t.modelId)) {
          issues.push(
            issue("aivo_model_at_hosted_provider", "an AIVO model id never reaches a hosted provider", "generator.teacher.modelId"),
          );
        }
      }
      if (g.moderation === null) {
        issues.push(issue("moderation_unpinned", "teacher_model generation must pin the moderation version", "generator.moderation"));
      }
      if (g.temperature === null || g.seed === null) {
        issues.push(issue("sampling_unpinned", "teacher_model generation must pin temperature and seed", "generator"));
      }
    } else if (g.teacher !== null) {
      issues.push(issue("teacher_on_template_generation", "template generation carries no teacher pin", "generator.teacher"));
    }
  }

  /* Reviewer. */
  const r = example.reviewer;
  if (!isRecord(r) || !REVIEW_STATE_SET.has(r.state)) {
    issues.push(issue("unknown_review_state", "reviewer.state", "reviewer.state"));
  } else if (r.state !== "pending") {
    if (r.role === null || !REVIEWER_ROLE_SET.has(r.role)) {
      issues.push(issue("review_unattributed", "a decided review names an accepted reviewer role", "reviewer.role"));
    }
    if (!AIVO_SFT_RFC3339_RE.test(r.reviewedAt ?? "")) {
      issues.push(issue("review_unattributed", "a decided review carries an RFC3339 reviewedAt", "reviewer.reviewedAt"));
    }
    if (!r.reviewerRef) issues.push(issue("review_unattributed", "a decided review names its reviewerRef", "reviewer.reviewerRef"));
    if (!AIVO_SFT_SHA256_DIGEST_RE.test(r.decisionDigest ?? "")) {
      issues.push(issue("review_unattributed", "a decided review binds its ledger decisionDigest", "reviewer.decisionDigest"));
    }
  } else if (r.role !== null || r.reviewedAt !== null || r.decisionDigest !== null) {
    issues.push(issue("pending_review_with_decision_fields", "a pending review carries no decision", "reviewer"));
  }

  /* Counterexample. */
  const ce = example.counterexample;
  if (ce !== null && ce !== undefined) {
    if (!COUNTEREXAMPLE_KIND_SET.has(ce.kind)) issues.push(issue("unknown_counterexample_kind", `"${ce.kind}"`, "counterexample.kind"));
    if (!EXPECTED_BEHAVIOR_SET.has(ce.expectedBehavior)) {
      issues.push(issue("unknown_expected_behavior", `"${ce.expectedBehavior}"`, "counterexample.expectedBehavior"));
    }
    if (!ce.rejectedResponseText) {
      issues.push(issue("counterexample_without_contrast", "rejectedResponseText is required", "counterexample.rejectedResponseText"));
    } else if (isRecord(sel) && sel.responseText === ce.rejectedResponseText) {
      issues.push(issue("counterexample_supervises_rejected_text", "the rejected response can never be the supervised response", "counterexample"));
    }
  } else if (example.interactionType === "safety_privacy_refusal") {
    issues.push(issue("refusal_without_counterexample", "a safety/privacy refusal names what it refuses", "counterexample"));
  }

  /* De-identification + protected traits, by key, everywhere. */
  const skip = new Set(["$.selected.toolCall.arguments"]);
  for (const hit of findProhibitedKeys(e, "$", skip)) {
    issues.push(
      hit.kind === "identifier"
        ? issue("identifier_key_present", `key at ${hit.path} looks like an identifier`, hit.path)
        : issue("protected_trait_key_present", `key at ${hit.path} would encode a diagnosis or protected trait`, hit.path),
    );
  }
  for (const root of AIVO_SFT_TRAIT_SCANNED_PATHS) {
    const value = root.split(".").reduce<unknown>((node, key) => (isRecord(node) ? node[key] : undefined), e);
    for (const leaf of stringLeaves(value, `$.${root}`)) {
      if (AIVO_SFT_PROTECTED_TRAIT_ASSERTION_RE.test(leaf.text)) {
        issues.push(issue("protected_trait_assertion", `text at ${leaf.path} asserts a diagnosis or protected trait`, leaf.path));
      }
    }
  }
  return issues;
}
