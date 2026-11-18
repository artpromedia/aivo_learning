/**
 * The reviewable instructional content shipped with the Complete Learning
 * Experience, in one registry: what each item is, where it is used, which
 * QUALIFIED HUMAN reviewers must approve it, what they must check, and the
 * sha256 digest of exactly the content they review.
 *
 * The digest covers the canonical reviewable payload (never the code-level
 * `reviewStatus` flag), so a review recorded against a digest applies to that
 * exact wording only; any edit produces a new digest and the item is draft
 * again until it is re-reviewed. The educator review packet
 * (docs/learning-experience/content-review-packet.md) is GENERATED from this
 * registry (`pnpm --filter @aivo/learning-svc content-review:packet`), so the
 * packet and the server always agree on the digests.
 */
import { stableDigest } from "../../lib/learning-experience.js";
import { PROJECT_TEMPLATES, SHIPPED_RUBRICS, type ProjectRubric, type ProjectTemplate } from "../projects/templates.js";
import { OFFSCREEN_TEMPLATES, type OffscreenTemplate } from "../co-learning/offscreen-templates.js";
import { CO_LEARNING_GENERIC_CUE_SET, DEFAULT_GENERIC_CUE, GENERIC_CUE } from "../co-learning/cues.js";
import {
  EXPLANATION_EXTENSIONS,
  STUDIO_PRACTICE_VERSION,
  TUTOR_SHELLS,
  studioPracticeFrameCopy,
  studioPracticeLessonsCopy,
  studioPracticePinnedLessonsCopy,
  type AuthoredExplanationExtension,
} from "@aivo/lesson-shell";
import type { TutorKey } from "@aivo/billing-entitlements";
import { SCIENCE_CELLS_BUNDLE } from "../concepts/science-cells-bundle.js";
import { SCIENCE_ECOSYSTEMS_BUNDLE } from "../concepts/science-ecosystems-bundle.js";
import type { ConceptContentBundle } from "../concepts/types.js";
import { OBJECTIVE_TEACHING_PACKS, type ObjectiveTeachingPack } from "../objective-teaching-packs.js";
import { noBridgeItem, relationItems } from "./cross-domain-items.js";

export const CONTENT_REVIEW_KINDS = [
  "project_template",
  "project_rubric",
  "co_learning_followup",
  "co_learning_cue_set",
  "explanation_extension",
  // Cross-domain learning (migration 0389): typed relations and per-skill
  // no-valid-bridge decisions — see cross-domain-items.ts.
  "cross_domain_relation",
  "cross_domain_no_bridge",
  // Studio practice lessons (migration 0393): the shared lesson frame, and
  // each tutor's lesson titles and descriptions. Compiled from a manifest;
  // served without a review gate, registered so the wording can be signed off.
  // The owner's approval of 2026-11-14 is recorded as an owner attestation
  // against these digests in docs/teaching-studios/studio-kind-checklist.json
  // (practice_copy_review). It is not a review row: these items stay
  // draft_pending_review here until qualified reviewers' decisions are recorded.
  // A tutor's pinned-studio practice lessons (Nova's finance_ledger and
  // logic_graph, added 2026-11-14 after that approval) are a separate
  // studio_practice_lessons item, `studio-practice-lessons.<tutor>.pinned-studio`,
  // which the record lists as pending: no one has reviewed them.
  "studio_practice_wrapper",
  "studio_practice_lessons",
  "concept_bundle",
  "objective_teaching_pack",
] as const;
export type ContentReviewKind = (typeof CONTENT_REVIEW_KINDS)[number];

export const REVIEWER_QUALIFICATIONS = [
  "certified_teacher",
  "sped_specialist",
  "speech_language_pathologist",
  "family_engagement_specialist",
  "curriculum_specialist",
] as const;
export type ReviewerQualification = (typeof REVIEWER_QUALIFICATIONS)[number];

export const QUALIFICATION_LABELS: Record<ReviewerQualification, string> = {
  certified_teacher: "Certified teacher (subject and grade band named in the qualification detail)",
  sped_specialist: "Special-education teacher or specialist",
  speech_language_pathologist: "Speech-language pathologist",
  family_engagement_specialist: "Family-engagement / parent-coaching specialist",
  curriculum_specialist: "Curriculum specialist",
};

/** One group must be covered by at least one approval (any listed qualification). */
export interface RequiredReviewGroup {
  id: string;
  label: string;
  anyOf: readonly ReviewerQualification[];
  why: string;
  /** Subject the reviewer must be registered for (queue routing); absent = any. */
  subjectKey?: string;
}

export interface ReviewableItem {
  kind: ContentReviewKind;
  key: string;
  version: number;
  title: string;
  /** Who sees it and how it is used — so the reviewer judges it in context. */
  intendedUse: string;
  /** Where the server uses it (for the operator, not the reviewer). */
  usedBy: string;
  /** The exact content the reviewer reviews (what the digest covers). */
  content: unknown;
  digest: string;
  requiredGroups: readonly RequiredReviewGroup[];
  checklist: readonly string[];
}

const SUBJECT_TEACHER = (subject: string): RequiredReviewGroup => ({
  id: "subject_teacher",
  label: `Certified ${subject} teacher for the stated grade band`,
  anyOf: ["certified_teacher", "curriculum_specialist"],
  why: "Checks accuracy of the content and that it fits the age/grade it is offered to.",
});
const ACCESS_SPECIALIST: RequiredReviewGroup = {
  id: "access_specialist",
  label: "Special-education teacher or speech-language pathologist",
  anyOf: ["sped_specialist", "speech_language_pathologist"],
  why: "Checks the response methods (AAC, scribing, pictures, audio) and adult guidance work for neurodiverse learners.",
};
const FAMILY_SPECIALIST: RequiredReviewGroup = {
  id: "family_or_sped_specialist",
  label: "Special-education or family-engagement specialist",
  anyOf: ["sped_specialist", "family_engagement_specialist", "speech_language_pathologist"],
  why: "These words are read by parents and caregivers of neurodiverse children; checks tone, safety and that they coach rather than test.",
};
const ANY_TEACHER: RequiredReviewGroup = {
  id: "subject_teacher",
  label: "Certified teacher (any subject)",
  anyOf: ["certified_teacher", "curriculum_specialist"],
  why: "Checks the instructional quality of guidance that applies across subjects.",
};

const TEMPLATE_CHECKLIST = [
  "The driving question and milestones are accurate, achievable and age-appropriate for the subjects listed.",
  "Objectives marked as an example standard are clearly examples, never presented as the learner's school standard.",
  "Milestone time estimates are realistic (or should be left unknown).",
  "Every listed response method (writing, drawing, photo, audio, AAC, scribed …) is a fair way to show this work.",
  "The adult note gives correct guidance and never invites the adult to do the work for the child.",
  "No diagnosis, deficit or grade-equivalent language appears anywhere.",
];
const RUBRIC_CHECKLIST = [
  "Each criterion measures the stated objective: understanding, not neatness, length or effort.",
  "The four levels are distinguishable and accurate for the subject.",
  "A criterion with no objective is appropriate for feedback only and is not used as learning evidence.",
  "Wording is understandable to a teacher and fair to learners using AAC, scribing or pictures.",
];
const FOLLOWUP_CHECKLIST = [
  "Optional, short and doable at home with ordinary, safe materials (no sharp, toxic or choking-hazard items for the age band).",
  "Fits the stated age band and minutes; works for a child who does not speak or read (pointing, pictures, acting out).",
  "Coaches rather than tests: never asks the adult to supply the answer.",
  "Connects to the lesson's objective without assuming a particular lesson's content.",
  "Plain, warm, non-judgmental language for a parent or caregiver.",
];
const CUE_CHECKLIST = [
  "Each cue guides thinking without revealing an answer.",
  "Includes wait time or lets the child try first; never pressures.",
  "Works for children who communicate without speech (pointing, AAC, gestures).",
  "Plain, warm, non-judgmental language a parent or caregiver can say as written.",
];

const SUBJECT_NAMES: Record<string, string> = { science: "science", math: "mathematics", art: "art", ela: "English language arts", reading: "reading", "social-studies": "social studies", geography: "geography" };

function templatePayload(t: ProjectTemplate) {
  return {
    key: t.key, version: t.version, title: t.title, drivingQuestion: t.drivingQuestion, subjectKeys: t.subjectKeys,
    objectiveRefs: t.objectiveRefs, milestones: t.milestones, responseMethods: t.responseMethods, rubricKeys: t.rubricKeys, adultNote: t.adultNote,
  };
}
function rubricPayload(r: ProjectRubric) {
  return { key: r.key, version: r.version, title: r.title, criteria: r.criteria };
}
function followupPayload(t: OffscreenTemplate) {
  return { key: t.key, version: t.version, subjectFamily: t.subjectFamily, title: t.title, steps: t.steps, materials: t.materials, minutes: t.minutes, ageBand: t.ageBand };
}
function cueSetPayload() {
  return { key: CO_LEARNING_GENERIC_CUE_SET.key, version: CO_LEARNING_GENERIC_CUE_SET.version, cuesByStepKind: GENERIC_CUE, defaultCue: DEFAULT_GENERIC_CUE };
}

/** The reviewable payload of an explanation extension (exactly what the digest covers). */
export function explanationExtensionPayload(e: AuthoredExplanationExtension) {
  return {
    extensionId: e.extensionId,
    templateId: e.templateId,
    lessonVersion: e.lessonVersion,
    ideas: e.ideas,
    workedExamples: e.workedExamples,
    misconceptions: e.misconceptions,
    connections: e.connections ?? [],
  };
}

const EXTENSION_CHECKLIST = [
  "Every fact, number and example is correct for the stated subject and grade band.",
  "The worked examples are NOT copies of the lesson's practice, show or exit-ticket items (watching must not reveal a check answer).",
  "Each misconception is a real, common one, and its correction is accurate and kind.",
  "Wording is short, concrete and readable aloud by a computer voice; no clinical or diagnostic language.",
  "Nothing here assumes a learner's ability from a diagnosis or response method.",
] as const;

const PRACTICE_FRAME_CHECKLIST = [
  "Every prompt, choice and note is short, concrete and readable aloud by a computer voice.",
  "The words make clear this is practice and nothing is scored; no line reads as a test or a grade.",
  "The check-ins ask how the learner feels or how a try went; every choice is a fair, non-judgmental answer.",
  "The steps work for a learner who answers by tapping, AAC, pointing or with an adult's help.",
  "Nothing names a grade, a level, a diagnosis or a deficit.",
] as const;
const PRACTICE_LESSONS_CHECKLIST = [
  "Each title and description is accurate for the subject and matches the skill named beside it.",
  "Each lesson suits the grade band it is listed under.",
  "The studio named for each lesson is a sensible way to model that skill.",
  "Wording is short, concrete and child-facing; no jargon the learner has not met.",
  "Nothing names a grade, a level, a diagnosis or a deficit.",
] as const;
const PRACTICE_PINNED_LESSONS_CHECKLIST = [
  ...PRACTICE_LESSONS_CHECKLIST,
  "The studio pinned in each lesson (its example, numbers, captions and guided choices) is correct and is a sensible model of the skill named beside it, although it is not the studio the skill gets in other lessons.",
  "The worked example's answer is right, and the guided try's choices include exactly one right answer.",
] as const;

function item(base: Omit<ReviewableItem, "digest">): ReviewableItem {
  return { ...base, digest: stableDigest(base.content) };
}

/** Every reviewable item, in packet order. Uses the SHIPPED rubric set (never a test override). */
export function listReviewableItems(): ReviewableItem[] {
  const items: ReviewableItem[] = [];
  for (const t of PROJECT_TEMPLATES) {
    const subject = t.subjectKeys.find((k) => k !== "art");
    items.push(
      item({
        kind: "project_template",
        key: t.key,
        version: t.version,
        title: t.title,
        intendedUse: "Offered to the learner (and their adult) when starting a project; sets the question, milestones and the ways the learner may respond. Milestones appear once in the learner's Today plan.",
        usedBy: "GET /api/learning/projects/capabilities (templates[].reviewStatus)",
        content: templatePayload(t),
        requiredGroups: [subject ? SUBJECT_TEACHER(SUBJECT_NAMES[subject] ?? subject) : ANY_TEACHER, ACCESS_SPECIALIST],
        checklist: TEMPLATE_CHECKLIST,
      }),
    );
  }
  for (const r of SHIPPED_RUBRICS) {
    const subject = r.criteria.find((c) => c.subjectKey)?.subjectKey ?? "general";
    items.push(
      item({
        kind: "project_rubric",
        key: r.key,
        version: r.version,
        title: r.title,
        intendedUse: "Used by a teacher or therapist to review a learner's project revision. Only a REVIEWED rubric criterion with an authorized objective can qualify project work as learning evidence; until then every review is recorded as not eligible.",
        usedBy: "POST /api/learning/revisions/:revisionId/rubric-reviews (rubricReviewStatus → evidence qualification)",
        content: rubricPayload(r),
        requiredGroups: [SUBJECT_TEACHER(SUBJECT_NAMES[subject] ?? subject)],
        checklist: RUBRIC_CHECKLIST,
      }),
    );
  }
  for (const t of OFFSCREEN_TEMPLATES) {
    items.push(
      item({
        kind: "co_learning_followup",
        key: t.key,
        version: t.version,
        title: t.title,
        intendedUse: `Suggested to a parent or caregiver at the end of a co-learning session as an OPTIONAL offscreen activity (subject family: ${t.subjectFamily}, ages ${t.ageBand.min}–${t.ageBand.max}). The adult can record what they observed; it never counts as independent evidence.`,
        usedBy: "Co-learning debrief followUp.reviewStatus (POST /api/learning/co-learning/sessions/:id/end)",
        content: followupPayload(t),
        requiredGroups: [ANY_TEACHER, FAMILY_SPECIALIST],
        checklist: FOLLOWUP_CHECKLIST,
      }),
    );
  }
  items.push(
    item({
      kind: "co_learning_cue_set",
      key: CO_LEARNING_GENERIC_CUE_SET.key,
      version: CO_LEARNING_GENERIC_CUE_SET.version,
      title: "Generic coaching cues for parents",
      intendedUse: "Shown ONLY on the adult's coaching screen during co-learning, when the lesson step has no authored hint or alternative explanation. One cue per kind of lesson step, plus a default.",
      usedBy: "GET /api/learning/co-learning/sessions/:id/coach (cuePolicy.contentReview when cue.source = generic_policy)",
      content: cueSetPayload(),
      requiredGroups: [ANY_TEACHER, FAMILY_SPECIALIST],
      checklist: CUE_CHECKLIST,
    }),
  );
  for (const e of EXPLANATION_EXTENSIONS) {
    items.push(
      item({
        kind: "explanation_extension",
        key: e.extensionId,
        version: e.lessonVersion,
        title: `Expanded explanation material for ${e.templateId}`,
        intendedUse: `Composed (verbatim, deterministically) into the OPTIONAL 3–5 minute expanded explanation of lesson ${e.templateId} (grade band ${e.gradeBand}) — narrated by a computer voice, captioned and transcribed. Never graded; watching never counts as learning evidence.`,
        usedBy: "POST /api/learning/lesson-shell/:sessionId/explainer/expanded (extensionReview)",
        content: explanationExtensionPayload(e),
        requiredGroups: [SUBJECT_TEACHER(SUBJECT_NAMES[e.subject] ?? e.subject), ACCESS_SPECIALIST],
        checklist: EXTENSION_CHECKLIST,
      }),
    );
  }
  items.push(...relationItems());
  items.push(
    item({
      kind: "studio_practice_wrapper",
      key: "studio-practice-frame",
      version: STUDIO_PRACTICE_VERSION,
      title: "Studio practice lessons: the shared lesson frame",
      intendedUse:
        "Shown to learners. Every studio practice lesson uses these same steps around one tutor's teaching studio: a check-in, the tutor modelling in the studio, a try together, a try alone and a closing reflection. The lesson is unscored. {tutor}, {title} and {description} are filled from the lesson (reviewed per tutor).",
      usedBy: "POST /api/learning/lesson-shell/prepare when a studio-practice/v1 lesson is selected (AIVO_FEATURE_STUDIO_PRACTICE_LESSONS). Not gated on this review.",
      content: studioPracticeFrameCopy(),
      requiredGroups: [ANY_TEACHER, ACCESS_SPECIALIST],
      checklist: PRACTICE_FRAME_CHECKLIST,
    }),
  );
  for (const tutor of Object.keys(TUTOR_SHELLS) as TutorKey[]) {
    const lessons = studioPracticeLessonsCopy(tutor);
    if (lessons.length === 0) continue;
    const shell = TUTOR_SHELLS[tutor];
    items.push(
      item({
        kind: "studio_practice_lessons",
        key: `studio-practice-lessons.${tutor}`,
        version: STUDIO_PRACTICE_VERSION,
        title: `Studio practice lessons for ${shell.name} (${shell.subject}): ${lessons.length} lessons`,
        intendedUse: `Shown to learners. The title heads the lesson and the description is its first line and its goal. Each lesson mounts ${shell.name}'s teaching studio of the kind listed, for the skill listed, and is unscored practice.`,
        usedBy: "POST /api/learning/lesson-shell/prepare (studio-practice/v1 lesson for the tutor). Not gated on this review.",
        content: { tutor, tutorName: shell.name, subject: shell.subject, lessons },
        requiredGroups: [SUBJECT_TEACHER(shell.subject)],
        checklist: PRACTICE_LESSONS_CHECKLIST,
      }),
    );
  }
  // Pinned-studio practice lessons: a separate item per tutor, so the item
  // above keeps exactly the lessons a record was made against.
  for (const tutor of Object.keys(TUTOR_SHELLS) as TutorKey[]) {
    const lessons = studioPracticePinnedLessonsCopy(tutor);
    if (lessons.length === 0) continue;
    const shell = TUTOR_SHELLS[tutor];
    items.push(
      item({
        kind: "studio_practice_lessons",
        key: `studio-practice-lessons.${tutor}.pinned-studio`,
        version: STUDIO_PRACTICE_VERSION,
        title: `Studio practice lessons for ${shell.name} (${shell.subject}) with a pinned studio: ${lessons.length} lessons`,
        intendedUse: `Shown to learners. The title heads the lesson and the description is its first line and its goal. Each lesson mounts the ${shell.name} studio listed with it, built from the fixed example shown (not the studio the skill's own topic row gives it elsewhere), for the skill listed, and is unscored practice.`,
        usedBy: "POST /api/learning/lesson-shell/prepare (studio-practice/v1 lesson for the tutor). Not gated on this review.",
        content: { tutor, tutorName: shell.name, subject: shell.subject, lessons },
        requiredGroups: [SUBJECT_TEACHER(shell.subject)],
        checklist: PRACTICE_PINNED_LESSONS_CHECKLIST,
      }),
    );
  }
  const conceptBundles: readonly ConceptContentBundle[] = [SCIENCE_CELLS_BUNDLE, SCIENCE_ECOSYSTEMS_BUNDLE];
  for (const b of conceptBundles) {
    items.push(
      item({
        kind: "concept_bundle",
        key: b.bundleId,
        version: Number(b.version) || 1,
        title: `Concept bundle: ${b.template.lesson.title} (${b.conceptId})`,
        intendedUse: `Served when a learner or authorized adult launches concept ${b.conceptId}. Includes the target lesson (${b.template.id}), optional prerequisite bridge lessons, fresh post-help checks, and delayed review forms.`,
        usedBy: "POST /api/learning/lesson-shell/prepare & POST /api/learning/learners/:learnerId/entry-check",
        content: {
          bundleId: b.bundleId,
          version: b.version,
          conceptId: b.conceptId,
          subjectKey: b.subjectKey,
          targetSkillId: b.targetSkillId,
          template: b.template,
          prerequisiteTemplates: b.prerequisiteTemplates ?? {},
          freshChecks: b.freshChecks,
          delayedReviewForms: b.delayedReviewForms ?? [],
          essentialDistinctions: b.essentialDistinctions,
        },
        requiredGroups: [SUBJECT_TEACHER(SUBJECT_NAMES[b.subjectKey] ?? b.subjectKey), ACCESS_SPECIALIST],
        checklist: [
          "The target lesson and prerequisite bridge lessons are scientifically/academically accurate and age-respectful for the intended grade band.",
          "Every check item has one unambiguous correct answer and never leaks the answer key in teaching chunks.",
          "Prerequisite checks assess only the prerequisite skill and never claim target-grade credit.",
          "Wording and diagrams work across read-aloud, high-contrast, reduced-choices, and alternative input modes.",
        ],
      }),
    );
  }
  for (const p of OBJECTIVE_TEACHING_PACKS) {
    items.push({
      kind: "objective_teaching_pack",
      key: p.packId,
      version: p.version,
      title: `Objective pack: ${p.template.lesson.title} (${p.skillId})`,
      intendedUse: `Equips target objective ${p.skillId} (${p.tutorSlug}, grade ${p.gradeBand}) with worked example, guided activity, independent check, misconception reteach, fresh post-help form, and equivalent delayed-review form.`,
      usedBy: "POST /api/learning/lesson-shell/prepare & POST /api/learning/lesson-shell/:sessionId/answer",
      content: {
        packId: p.packId,
        version: p.version,
        skillId: p.skillId,
        standardCode: p.standardCode,
        subjectKey: p.subjectKey,
        tutorSlug: p.tutorSlug,
        gradeBand: p.gradeBand,
        expectedStudioKind: p.expectedStudioKind,
        template: p.template,
        freshChecks: p.freshChecks,
        delayedReviewForms: p.delayedReviewForms,
      },
      digest: p.digest,
      requiredGroups: [SUBJECT_TEACHER(SUBJECT_NAMES[p.subjectKey] ?? p.subjectKey), ACCESS_SPECIALIST],
      checklist: [
        "Worked example, guided activity, independent item, fresh post-help form, and delayed-review form all assess the exact objective named.",
        "Each form is distinct (no cloned answer keys across independent, post-help, and delayed review).",
        "Accommodations preserve the construct measured (e.g. decoding/self-correction vs quantitative reasoning).",
        "No deficit, diagnosis, or babyish phrasing appears anywhere.",
      ],
    });
  }
  return items;
}

export function findReviewableItem(kind: string, key: string): ReviewableItem | null {
  // Per-skill decisions are resolved on demand: 4,485 skills are never listed.
  if (kind === "cross_domain_no_bridge") return noBridgeItem(key);
  return listReviewableItems().find((i) => i.kind === kind && i.key === key) ?? null;
}
