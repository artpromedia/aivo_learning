/**
 * Skill-graph schema (§5 Content infrastructure, v2.1).
 *
 * A skill graph is a directed acyclic graph (DAG) of curriculum skills,
 * each anchored to one or more standards-framework codes (e.g. CCSS-Math,
 * NGSS, WIDA). Edges encode prerequisites: an edge `A -> B` means a learner
 * is expected to have mastered A before encountering B.
 *
 * This replaces brain-svc's LLM-synthesized-on-demand curriculum graph with
 * a static, versionable, auditable artifact.
 */

/** Standards-frameworks we anchor to. Extend as new domains come online. */
export type FrameworkId =
  | "AIVO-Early-Communication"
  | "AIVO-Intervention"
  | "CCSS-Math"
  | "CCSS-ELA"
  | "NGSS"
  | "NGSS-Engineering"
  | "WIDA-ELD"
  | "ISTE"
  | "C3"
  | "NCSS"
  | "NCGE"
  | "CSTA"
  | "CASEL"
  | "ASHA"
  | "NCAS"
  | "SHAPE"
  | "ACTFL"
  | "CEC-LS"
  /**
   * BX10: the SYNTHETIC test-fixture state (ISO user-assigned US-ZZ) that
   * proves the state-standards path. Test-only — never served. No real
   * state framework (TEKS or any other) is listed here: one is added only
   * when that state's standards have been ingested under its recorded terms.
   */
  | "US-ZZ-FIXTURE";

/** A reference to a single code in an external standards framework. */
export interface FrameworkRef {
  framework: FrameworkId;
  /** The framework's own code (e.g. "K.CC.A.1", "K-PS2-1"). */
  code: string;
  /** Optional human-readable label for that code. */
  label?: string;
}

/** Coarse subject buckets used by the tutor router. */
export type Subject =
  | "math"
  | "ela"
  | "writing"
  | "science"
  | "social_studies"
  | "geography"
  | "coding"
  | "speech"
  | "sel"
  | "life_skills"
  | "executive_function"
  | "music"
  | "pe_health"
  | "world_languages"
  | "stem_engineering"
  | "creative_arts";

/** Grade-band targeting. We use the U.S. K–12 convention; "PRE_K" and
 * "ADULT" exist for transition / SPED workflows. */
export type GradeBand =
  | "PRE_K"
  | "K"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "10"
  | "11"
  | "12"
  | "ADULT";

/** A single skill node in the graph. */
export interface Skill {
  /** Stable, human-readable id; e.g. "ccss-math.K.CC.A.1". */
  id: string;
  /** Short title used in tutor narration ("Count to 10"). */
  title: string;
  /** One-sentence learner-facing description ("I can count from 1 to 10"). */
  description: string;
  /**
   * Adult-language description for parents, teachers and therapists
   * ("Counts aloud from 1 to 10"). Optional until it is seeded; its
   * translations live in @aivo/content-variants (field path
   * `adultDescription`, K-T1), never in this record.
   */
  adultDescription?: string;
  subject: Subject;
  /** Grade band where the skill is typically introduced. */
  gradeBand: GradeBand;
  /** Standards-framework codes this skill aligns to. May be empty for
   * scaffolding skills that exist only as pedagogical bridges. */
  frameworkRefs: FrameworkRef[];
  /** IDs of skills that must be mastered first. May be empty for entry-
   * point ("foundational") skills. */
  prerequisites: string[];
  /** Curriculum sub-domain id from the K-12 universe vocabulary
   * (packages/skill-graphs/data/k12-universe/sources/subdomains.json).
   * Optional for backward compatibility; K12-1 tags existing skills via
   * data/subdomain-tags/, and K12-2 completes it per skill. */
  subDomain?: string;
  /** K-12 universe entry ids this skill covers (data/k12-universe/).
   * A skill may cover several closely related entries; every universe
   * entry must be referenced by at least one skill for the entry's skill
   * layer to count as complete. */
  universeRefs?: string[];
  /** What a learner does to show the skill — specific enough to write
   * assessment items against (K12-2 fills these; K12-3 requires an
   * easier/on-level/harder item per statement). */
  evidenceStatements?: string[];
  /** Marks a deliberate progression entry point: an empty prerequisites
   * list is complete only when this is true. */
  entryPoint?: boolean;
}

/**
 * Review/sign-off state of a graph artifact (14-Tutor coverage program).
 * A graph is production-consumable only when it is BOTH non-draft by
 * version AND carries a recorded attestation (see `attestations.ts`).
 * Optional for backward compatibility: an absent status reads as the
 * legacy informal state (draft-ness encoded only in version/title).
 */
export type SkillGraphStatus = "draft" | "reviewed" | "signed";

/**
 * A recorded review attestation for a graph artifact. `reviewedBy` is a
 * stable reviewer identity; session-conducted reviews record the program
 * identity and note that operator ratification is pending — the same
 * delegation posture the training-dataset approvals use.
 */
export interface SkillGraphAttestation {
  reviewedBy: string;
  /** RFC3339 timestamp of the review. */
  reviewedAt: string;
  /** What the review actually verified (codes checked, scope, caveats). */
  note: string;
}

/** A complete skill graph for a (subject, gradeBand) slice. */
export interface SkillGraph {
  /** Stable id, e.g. "ccss-math-k". */
  id: string;
  /** Display title. */
  title: string;
  /** Schema version of this artifact — bump on incompatible changes. */
  version: string;
  /** Source-of-truth provenance, e.g. "CCSS Math 2010, Kindergarten domain". */
  source: string;
  framework: FrameworkId;
  subject: Subject;
  gradeBand: GradeBand;
  skills: Skill[];
  /** Review/sign-off state; absent = legacy informal state. */
  status?: SkillGraphStatus;
}

/** Issues surfaced by `validateGraph()`. */
export interface GraphIssue {
  code: "duplicate_skill_id" | "missing_prerequisite" | "self_prerequisite" | "cycle_detected";
  skillId?: string;
  detail: string;
}
