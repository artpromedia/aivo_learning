/**
 * The AIVO learner assessment — the single, shared instrument.
 *
 * This is the ONE source of truth for the 6-section intake (focus, interests,
 * sensory, energy, comfort, goals). The parent fills it out during onboarding,
 * and an invited teacher, caregiver, or therapist fills out the EXACT same
 * instrument for the same child (see app/assessment/[learnerId]). Keeping the
 * questions here — instead of inline in one page — is what guarantees every role
 * is served the same assessment, so AIVO builds the child's brain from
 * consistent, comparable multi-rater input.
 *
 * Visible strings are next-intl keys under `onboarding.assessment.*` so the same
 * questions render identically everywhere. This module is intentionally
 * dependency-free (no lucide/React) so mobile can import it too; the web icon map
 * lives in ./instrument-icons.
 */
export interface AssessmentQuestion {
  id: string;
  labelKey: string;
  helper: "selectAll" | "pickClosest";
  multi: boolean;
  opts: string[];
  icons: boolean;
}
export interface AssessmentSection {
  key: string;
  questions: AssessmentQuestion[];
}

export const ASSESSMENT_SECTIONS: AssessmentSection[] = [
  { key: "focus", questions: [{ id: "subjects", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["math", "reading", "writing", "science", "social", "coding"] }] },
  { key: "interests", questions: [{ id: "interests", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["booksStories", "building", "artDrawing", "music", "space", "sports"] }] },
  { key: "sensory", questions: [
    { id: "sensory", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["loudNoises", "brightLights", "crowds", "textures", "smells", "touch"] },
    { id: "change", labelKey: "q2", helper: "pickClosest", multi: false, icons: false, opts: ["calm", "headsUp", "tricky", "depends"] },
  ] },
  { key: "energy", questions: [{ id: "focus", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["movementBreaks", "quietSpace", "shortTasks", "visualTimer", "fidgetToy", "rewards"] }] },
  { key: "comfort", questions: [
    { id: "reading_comfort", labelKey: "qReading", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
    { id: "math_comfort", labelKey: "qMath", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
  ] },
  { key: "goals", questions: [{ id: "goals", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["readingConfidence", "stayingFocused", "enjoyingMath", "writingSpelling", "makingFriends", "independence"] }] },

  // --- Extended intake (audit §2 port). Option ids are the canonical enum
  // values consumed by assessment-svc `normalizeToCanonical` via the
  // `${section}.${field}` key convention, so these answers flow straight into
  // the canonical model + parent-insight engine. Chips only (no renderer
  // change); icons:false so no icon-map entries are required.
  { key: "communicationMode", questions: [
    { id: "mode", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["verbal", "aac_device", "sign_language", "limited_verbal", "non_verbal", "pre_symbolic"] },
  ] },
  { key: "deviceInteraction", questions: [
    { id: "mode", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["independent", "with_prompts", "guided", "switch_access", "eye_gaze", "partner_assisted", "hand_over_hand"] },
  ] },
  { key: "responseMethod", questions: [
    { id: "method", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["typing", "voice", "touch_select", "switch_scan", "eye_gaze", "partner_response"] },
  ] },
  { key: "diagnoses", questions: [
    { id: "list", labelKey: "q", helper: "selectAll", multi: true, icons: false, opts: ["autism_spectrum", "adhd", "dyslexia", "dyscalculia", "dysgraphia", "speech_language", "sensory_processing", "intellectual_disability", "anxiety", "other"] },
  ] },
  { key: "services", questions: [
    { id: "current", labelKey: "q", helper: "selectAll", multi: true, icons: false, opts: ["speech_therapy", "occupational_therapy", "physical_therapy", "counseling", "aba", "tutoring", "rti_mtss"] },
  ] },
  { key: "writing", questions: [
    { id: "comfort", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
  ] },
  { key: "motorAccess", questions: [
    { id: "rating", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["independent", "emerging", "with_support", "significant_support"] },
  ] },
  { key: "frustration", questions: [
    { id: "triggers", labelKey: "q", helper: "selectAll", multi: true, icons: false, opts: ["transitions", "unexpected_change", "hard_tasks", "loud_environments", "time_pressure", "social_demands", "sensory_overload"] },
  ] },
  { key: "accommodations", questions: [
    { id: "known", labelKey: "q", helper: "selectAll", multi: true, icons: false, opts: ["extended_time", "read_aloud", "speech_to_text", "large_print", "movement_breaks", "quiet_space", "visual_supports"] },
  ] },
  { key: "pace", questions: [
    { id: "preferred", labelKey: "q", helper: "pickClosest", multi: false, icons: false, opts: ["slow", "steady", "fast"] },
  ] },
  { key: "parentConcerns", questions: [
    { id: "areas", labelKey: "q", helper: "selectAll", multi: true, icons: false, opts: ["academicProgress", "socialInteraction", "behavior", "anxiety", "motivation", "frustration", "independence"] },
  ] },
];

export const ASSESSMENT_TOTAL = ASSESSMENT_SECTIONS.length;

export type AssessmentAnswers = Record<string, string | string[]>;

/**
 * The persisted draft/answer key for a question. The server store keys every
 * answer `${sectionKey}.${questionId}` (see server/services/assessment/store
 * saveSection + assessment-svc's normalizeToCanonical), and bare question ids
 * are NOT unique across sections (e.g. `mode` exists in both communicationMode
 * and deviceInteraction) — so all draft reads/writes must use this key.
 */
export const answerKey = (sectionKey: string, questionId: string): string =>
  `${sectionKey}.${questionId}`;

/**
 * Resolve a question's answer from a stored/draft answer bag: the namespaced
 * `${sectionKey}.${questionId}` key is the persisted scheme; a bare question id
 * is accepted as a legacy fallback so old client-local drafts still rehydrate.
 */
export function readAnswer(
  answers: AssessmentAnswers,
  sectionKey: string,
  questionId: string,
): string | string[] | undefined {
  return answers[answerKey(sectionKey, questionId)] ?? answers[questionId];
}

/** True when a question has at least one answer (multi → non-empty array; single → a value). */
export function isQuestionAnswered(q: AssessmentQuestion, answers: AssessmentAnswers): boolean {
  const v = answers[q.id];
  return q.multi ? Array.isArray(v) && v.length > 0 : typeof v === "string" && !!v;
}
