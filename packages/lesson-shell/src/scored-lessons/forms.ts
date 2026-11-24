/**
 * scored-lesson/v1: an objective-bound scored lesson and the forms it is
 * assessed with.
 *
 * Why it exists. A studio practice lesson makes a studio reachable for a
 * skill and scores nothing (`studio-practice.ts`). Its header says what has
 * to replace it: "When a qualified item is authored for a skill, an authored
 * lesson with a real check should replace its row." A scored lesson is that
 * replacement for one skill. It carries:
 *
 *   - the lesson itself, an ordinary `LessonTemplate` every runtime already
 *     serves, scores and persists: goal, worked model, guided item,
 *     independent check, transfer item;
 *   - one FORM record per scored item: its own item id, the construct and
 *     item family it belongs to, how it is scored, and what gives its key
 *     away;
 *   - RESERVE forms that are not in the lesson script: a fresh equivalent
 *     check for the return after a reteach, and a delayed form for a later
 *     check of the same skill;
 *   - the aids a learner may use, separated into those that preserve the
 *     independence of the response and those that change the evidence;
 *   - the misconceptions its wrong answers show and the next action for each.
 *
 * What it is not. A definition here is authored content, not a reviewed
 * item. The whole definition is one content-review item (kind
 * `scored_lesson_forms`); until qualified reviewers approve the digest of
 * exactly this content the server serves the lesson as practice only. No
 * field here records a review and none may be added: the review record is
 * the human record in `learning_content_reviews`.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import type { LessonTemplate, Step } from "../types.js";

export const SCORED_LESSON_SCHEMA = "scored-lesson/v1" as const;

/**
 * What a form is for.
 *   guided          worked with the tutor right after the model: guided practice, never evidence
 *   guided_reteach  the fresh, supported item at the end of a misconception reteach
 *   practice        scored practice on the target (ladder credit, never an independent observation)
 *   independent     the lesson's independent check
 *   transfer        the same construct in a new context
 *   recheck         reserve: the fresh equivalent check served after a reteach
 *   delayed         reserve: a later check of the same skill, never shown in the lesson
 */
export const SCORED_FORM_ROLES = ["guided", "guided_reteach", "practice", "independent", "transfer", "recheck", "delayed"] as const;
export type ScoredFormRole = (typeof SCORED_FORM_ROLES)[number];

/** Roles whose answer must never have been shown, said or worked before the form is served. */
export const FRESH_FORM_ROLES: readonly ScoredFormRole[] = ["guided_reteach", "independent", "transfer", "recheck", "delayed"];

/** Roles that can give independent evidence, so they must sit in one item family. */
export const INDEPENDENT_FORM_ROLES: readonly ScoredFormRole[] = ["independent", "recheck", "delayed"];

export interface ScoredForm {
  /** The form's own item id. Equals the id of the step that serves it; unique in the definition by root id. */
  formId: string;
  role: ScoredFormRole;
  /** The graph skill the form measures. Every form of a lesson measures the lesson's target. */
  construct: string;
  /** Index into `goal.evidenceStatements`: the graph evidence statement this form elicits. */
  evidenceStatement: number;
  /**
   * Item family. Forms in one family ask the same thing the same way, so a
   * result on one stands for a result on another. The validator requires one
   * family across independent, recheck and delayed forms; whether the
   * parameters below make them equally hard is the reviewer's judgement.
   */
  family: string;
  /** What varies inside the family, shown to the reviewer beside each form. */
  parameters: Record<string, string | number | boolean>;
  /** Where the task is set. A transfer form's context differs from the independent check's. */
  context: string;
  /** The identity of what is asked. Unique across the definition. */
  stimulusFingerprint: string;
  scoring: {
    /**
     * `choice_key`: the stored step's keyed choice. `scene_count`: the
     * scene's count rule. `constructed_response`: the step serves an
     * evidence form (constructed-response/v1) and is scored only from the
     * learner's own work, read by the registered definition the form
     * names. Such a step holds no key and offers no hint, and its form is
     * a fresh form (independent, transfer, recheck or delayed).
     */
    rule: "choice_key" | "scene_count" | "constructed_response";
    /** The rule in words, for the reviewer and the backend. */
    description: string;
    /** Other responses that count as the same answer, in words. Empty when only the key counts. */
    acceptableVariants: string[];
  };
  /**
   * What gives this form's key away. Each inner list is a set of tokens; a
   * piece of copy discloses the form when it contains every token of a set.
   * The validator searches every other step and every worked model for
   * them, and this form's own copy that is shown before an answer.
   */
  disclosure: string[][];
}

export interface ScoredLessonMisconception {
  /** Stable id, used on choices, on scene response values and in the outcome ledger. */
  id: string;
  /** What the learner appears to be doing, for adults. Never shown to the learner. */
  description: string;
  /** What the lesson does next for a learner who shows it. */
  nextAction: string;
}

export interface ScoredLessonAid {
  aid: string;
  /** Why it leaves the response the learner's own, or what it does to the evidence. */
  effect: string;
}

export interface ScoredLessonDefinition {
  schema: typeof SCORED_LESSON_SCHEMA;
  /** Content-review key (`scored_lesson_forms`). */
  key: string;
  /**
   * Content version. Any change to reviewed content is a new digest; bump the version when the lesson changes meaning.
   * A new version is a new definition with its own template id (`<key>.v<version>`). The earlier one stays
   * registered: a session prepared on it resolves it by template id and is served and scored as it was.
   */
  version: number;
  tutorSlug: TutorKey;
  /** Subject key the reviewer must be registered for. */
  subjectKey: string;
  /** Subject as a reviewer reads it. */
  subjectName: string;
  targetSkillId: string;
  standardCode: string;
  /** The grade the content is written for (the skill's grade in its graph). */
  gradeBand: string;
  locale: "en";
  goal: {
    /** The learner's goal, in the learner's words. */
    learner: string;
    /** The skill's evidence statements, copied from the graph. A test holds them to the graph. */
    evidenceStatements: string[];
  };
  /** How the worked model and the reteach each show the idea. They must differ. */
  representations: { model: string; reteach: string };
  template: LessonTemplate;
  forms: ScoredForm[];
  /** Reserve forms: stored steps that are not in the lesson script. */
  reserve: { recheck: Step[]; delayed: Step[] };
  misconceptions: ScoredLessonMisconception[];
  aids: {
    /** Access tools: the response stays the learner's own. */
    preserveIndependence: ScoredLessonAid[];
    /** Help that supplies part of the answer: the evidence changes as stated. */
    changeEvidence: ScoredLessonAid[];
  };
  responseMethods: {
    /** Ways a learner can answer every scored form. */
    supported: string[];
    /** Ways that are not available or would change the construct, each with the reason. */
    notSupported: { method: string; reason: string }[];
  };
  /** The studio practice lesson this lesson replaces for the skill once it is approved, if any. */
  replacesStudioPractice: string | null;
}
