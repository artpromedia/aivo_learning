import type { ZodTypeAny } from "zod";
import type { Lesson } from "../../types.js";

export const TEACHING_TUTORS = [
  "sage", "spark", "chrono", "atlas", "echo", "harmony", "pixel", "forge",
  "muse", "cadence", "vigor", "lingua", "compass", "nova",
] as const;

export type TeachingTutor = (typeof TEACHING_TUTORS)[number];

/** Which objective of the instruction contract a serve is bound to. */
export type TeachingBoundRole = "target" | "bridge";

export interface TeachingAttachContext {
  tutorSlug: string;
  templateId: string;
  skillCode?: string;
  graphSkillIds?: string[];
  /**
   * The canonical skill THIS serve teaches: the instruction contract's
   * target, or the prerequisite bridge it is warming up. A template can
   * declare several graph skills (an on-grade target plus a PreK bridge);
   * the model shown must be the one for the skill being served, so
   * attachment resolves this id first and on its own. Absent on legacy
   * callers: the template's first declared graph skill is used.
   */
  boundSkillId?: string;
  boundRole?: TeachingBoundRole;
}

export interface TeachingDomainModule {
  tutor: TeachingTutor;
  modelSchemas: readonly ZodTypeAny[];
  attach?: (lesson: Lesson, ctx: TeachingAttachContext) => Lesson | null;
  /**
   * The tutor's topic-map lookup, exposed so a refused attachment can say
   * whether the skill has no mapped model at all (`mapping_missing`) or has
   * one the generator would not serve. Diagnostic only: `attach` owns the
   * decision.
   */
  resolveTopic?: (ids: readonly string[]) => unknown;
}

/**
 * How the model on a served lesson relates to the bound skill:
 *   - `bound`             resolved from the bound target or bridge itself;
 *   - `template_hint`     resolved from the template's own authored skill
 *                         code or teaching hint (target serves only);
 *   - `declared_alternate` resolved from ANOTHER graph skill the template
 *                         declares, typically its prerequisite bridge. The
 *                         lesson still serves the bound skill; the opening
 *                         model is the prerequisite one, and is reported as
 *                         such, never as the bound skill's model;
 *   - `authored`          the lesson authored its own model or program.
 */
export type TeachingModelSource = "bound" | "template_hint" | "declared_alternate" | "authored";

/** Stable reason codes for an attachment outcome (never free text). */
export type TeachingAttachmentReason =
  | "attached_bound_skill"
  | "attached_template_hint"
  | "attached_declared_alternate"
  | "lesson_level_program"
  | "authored_step_model"
  | "no_teaching_domain"
  | "no_teach_step"
  | "mapping_missing"
  | "answer_collision"
  | "generator_refused"
  /**
   * The studio was attached, and its words lifted the lesson's measured
   * reading grade above what this learner's reading demand allows, while the
   * lesson without it stays inside. The lesson is served without the studio.
   */
  | "reading_demand_exceeded";

/**
 * teaching-attachment/v1: what composition actually put on the lesson and
 * why. Safe identifiers only: no answer keys, no learner text. Coverage is
 * derived from THIS record, never inferred from registry or topic-map sizes.
 */
export interface TeachingAttachmentOutcome {
  version: "teaching-attachment/v1";
  tutorSlug: string;
  templateId: string;
  status: "attached" | "not_attached";
  reason: TeachingAttachmentReason;
  /** Which payload carries the studio the learner sees first. */
  path: "program" | "segment" | "worked_model" | null;
  stepId: string | null;
  /** The segment's wire domain (e.g. "reading", "executive_function"). */
  domain: string | null;
  /** The studio model kind that mounts (e.g. "compass_routine_sequence"). */
  kind: string | null;
  boundSkillId: string | null;
  boundRole: TeachingBoundRole | null;
  /** The skill the mounted model was resolved from; null when authored. */
  modelSkillId: string | null;
  modelSource: TeachingModelSource | null;
  /**
   * Set when the generated studio is served with a lower-reading-load copy
   * variant in place of the generator's own words (see
   * teaching-reading-variants.ts): which variant, by identifier and digest.
   * The model is otherwise the generator's, so every field above is
   * unchanged. Absent on a studio served with the generator's copy, and
   * meaningful only while `status` is `attached`.
   */
  copyVariant?: { variantId: string; version: number; digest: string } | null;
}
