/**
 * E2 project content: templates, rubrics and the declared capability matrix
 * (`project-capability-matrix/v1`).
 *
 * Every template and rubric here is DRAFT content (`draft_pending_review`):
 * no qualified learning/content reviewer has signed it off, so nothing built
 * on it may be presented as reviewed and a rubric review against it can
 * never qualify canonical evidence (qualifyArtifactEvidence → not_eligible,
 * reason rubric_not_reviewed). The code never claims `reviewed`: a qualified
 * human review recorded against the item's exact digest
 * (learning_content_reviews, services/content-review) makes it reviewed, and
 * any later edit returns it to draft. `setRubricRegistryOverride` remains a
 * test seam only.
 *
 * Subjects come from the canonical entitlement subject catalog
 * (`SUBJECT_CATALOG`, @aivo/billing-entitlements) — the same list the 14
 * tutors serve — so the matrix covers every claimed subject and is explicit
 * where a response method is unsupported BEFORE the learner invests work.
 */
import { SUBJECT_CATALOG, type SubjectId } from "@aivo/billing-entitlements";
import {
  PROJECT_RESPONSE_METHODS,
  type CapabilitySupport,
  type ProjectCapabilityCell,
  type ProjectResponseMethod,
} from "@aivo/aivo-intelligence-contracts";

export type ContentReviewStatus = "reviewed" | "draft_pending_review";

export interface ProjectObjectiveRef {
  ref: string;
  subjectKey: string;
  label: string;
  /** `illustrative`: a public framework code shown as an example, never "your school's standard". */
  applicability: "concept" | "illustrative";
}

export interface ProjectTemplate {
  key: string;
  version: number;
  reviewStatus: ContentReviewStatus;
  title: string;
  drivingQuestion: string;
  subjectKeys: string[];
  objectiveRefs: ProjectObjectiveRef[];
  milestones: Array<{ title: string; objectiveRef: string | null; estimatedMinutes: number | null }>;
  responseMethods: ProjectResponseMethod[];
  rubricKeys: string[];
  /** Plain-language guidance for the adult (never learner copy). */
  adultNote: string;
}

export interface RubricCriterion {
  key: string;
  label: string;
  subjectKey: string | null;
  /** Authorized objective this criterion evidences; null = cannot feed canonical evidence. */
  objectiveRef: string | null;
  levels: Record<"not_yet" | "developing" | "secure" | "extending", string>;
}

export interface ProjectRubric {
  key: string;
  version: number;
  reviewStatus: ContentReviewStatus;
  title: string;
  criteria: RubricCriterion[];
}

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  {
    key: "science-cell-guide",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "My plant and animal cell guide",
    drivingQuestion: "How are plant cells and animal cells alike, and how are they different?",
    subjectKeys: ["science", "art"],
    objectiveRefs: [
      { ref: "science.cells.plant-animal", subjectKey: "science", label: "Plant and animal cells", applicability: "concept" },
      { ref: "NGSS:MS-LS1-2", subjectKey: "science", label: "Cell parts and their functions (example standard)", applicability: "illustrative" },
    ],
    milestones: [
      { title: "Draw or photograph a plant cell and an animal cell", objectiveRef: "science.cells.plant-animal", estimatedMinutes: 20 },
      { title: "Label the parts you know", objectiveRef: "science.cells.plant-animal", estimatedMinutes: 15 },
      { title: "Explain one difference in your own words", objectiveRef: "science.cells.plant-animal", estimatedMinutes: 15 },
      { title: "Make the guide clear for someone else", objectiveRef: null, estimatedMinutes: 20 },
      { title: "Look back and choose what to keep", objectiveRef: null, estimatedMinutes: 10 },
    ],
    responseMethods: ["writing", "drawing", "diagram", "photo_of_physical_work", "audio", "aac", "scribed"],
    rubricKeys: ["science-explanation", "communication-art"],
    adultNote: "Let the learner decide what goes in the guide. Help with reading or scribing is fine; record it as help so the work is credited honestly.",
  },
  {
    key: "math-pattern-investigation",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "Pattern and measurement investigation",
    drivingQuestion: "What rule makes my pattern grow, and how can I show it?",
    subjectKeys: ["math"],
    objectiveRefs: [
      { ref: "math.patterns.growing-rule", subjectKey: "math", label: "Describe the rule of a growing pattern", applicability: "concept" },
    ],
    milestones: [
      { title: "Build or draw a pattern that grows", objectiveRef: "math.patterns.growing-rule", estimatedMinutes: 15 },
      { title: "Measure or count each step and record it", objectiveRef: "math.patterns.growing-rule", estimatedMinutes: 20 },
      { title: "Write the rule and test it on the next step", objectiveRef: "math.patterns.growing-rule", estimatedMinutes: 20 },
      { title: "Explain how you know the rule works", objectiveRef: "math.patterns.growing-rule", estimatedMinutes: 15 },
    ],
    responseMethods: ["writing", "drawing", "diagram", "photo_of_physical_work", "audio", "selection", "aac", "scribed"],
    rubricKeys: ["math-reasoning", "communication-art"],
    adultNote: "Physical objects (blocks, coins, beads) are welcome; a photo keeps the work.",
  },
  {
    key: "general-inquiry",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "My question project",
    drivingQuestion: "What do I want to find out, and how will I show what I learned?",
    subjectKeys: [],
    objectiveRefs: [],
    milestones: [
      { title: "Write or draw my question", objectiveRef: null, estimatedMinutes: 10 },
      { title: "Find out and collect what I learn", objectiveRef: null, estimatedMinutes: 25 },
      { title: "Make something that shows it", objectiveRef: null, estimatedMinutes: 25 },
      { title: "Look back and choose what to keep", objectiveRef: null, estimatedMinutes: 10 },
    ],
    responseMethods: ["writing", "drawing", "diagram", "photo_of_physical_work", "audio", "aac", "scribed"],
    rubricKeys: ["communication-art"],
    adultNote: "Objectives come from the learner's authorized assignments; this template adds none of its own.",
  },
];

const LEVELS = (subject: string) => ({
  not_yet: `Not yet showing the ${subject} idea`,
  developing: `Shows part of the ${subject} idea, with gaps`,
  secure: `Shows the ${subject} idea accurately`,
  extending: `Applies the ${subject} idea to a new example`,
});

export const SHIPPED_RUBRICS: readonly ProjectRubric[] = [
  {
    key: "science-explanation",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "Science explanation",
    criteria: [
      { key: "structures_accurate", label: "Names and places cell parts accurately", subjectKey: "science", objectiveRef: "science.cells.plant-animal", levels: LEVELS("science") },
      { key: "compare_contrast", label: "Explains a real difference between plant and animal cells", subjectKey: "science", objectiveRef: "science.cells.plant-animal", levels: LEVELS("science") },
    ],
  },
  {
    key: "math-reasoning",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "Mathematical reasoning",
    criteria: [
      { key: "rule_stated", label: "States a rule that matches the pattern", subjectKey: "math", objectiveRef: "math.patterns.growing-rule", levels: LEVELS("math") },
      { key: "justified", label: "Shows why the rule works on a new step", subjectKey: "math", objectiveRef: "math.patterns.growing-rule", levels: LEVELS("math") },
    ],
  },
  {
    key: "communication-art",
    version: 1,
    reviewStatus: "draft_pending_review",
    title: "Communication and presentation",
    criteria: [
      // No authorized objective maps to this criterion yet: it supports
      // feedback but can never feed canonical evidence.
      { key: "clear_for_audience", label: "Someone else could understand it", subjectKey: "art", objectiveRef: null, levels: LEVELS("communication") },
      { key: "organized", label: "Parts are organized so the main idea stands out", subjectKey: "art", objectiveRef: null, levels: LEVELS("communication") },
    ],
  },
];

let rubricOverride: readonly ProjectRubric[] | null = null;

/** Test/reviewer seam: replace the rubric registry (null restores the shipped set). */
export function setRubricRegistryOverride(rubrics: readonly ProjectRubric[] | null): void {
  rubricOverride = rubrics;
}

export function listRubrics(): readonly ProjectRubric[] {
  return rubricOverride ?? SHIPPED_RUBRICS;
}

export function findRubric(key: string): ProjectRubric | null {
  return listRubrics().find((r) => r.key === key) ?? null;
}

export function findTemplate(key: string): ProjectTemplate | null {
  return PROJECT_TEMPLATES.find((t) => t.key === key) ?? null;
}

export const PROJECT_SUBJECT_KEYS = Object.keys(SUBJECT_CATALOG) as SubjectId[];

/** Subjects where a spoken recording is itself the work (not just an explanation). */
const AUDIO_NATIVE = new Set<string>(["speech", "music", "world-languages", "reading"]);
/** Subjects with a reviewed choice set in a shipped template. */
const SELECTION_SUBJECTS = new Set<string>(["math"]);

function cell(subjectKey: string, method: ProjectResponseMethod): ProjectCapabilityCell {
  let support: CapabilitySupport = "supported";
  const notes: string[] = [];
  switch (method) {
    case "selection":
      if (!SELECTION_SUBJECTS.has(subjectKey)) {
        support = "unsupported";
        notes.push("There is no reviewed set of choices for this subject yet. Writing, drawing, a photo, a recording or AAC symbols work instead.");
      }
      break;
    case "aac":
      support = "supported_with_adult";
      notes.push("AAC symbols are saved as the learner's own words; an adult may help set up the board.");
      break;
    case "scribed":
      support = "supported_with_adult";
      notes.push("An adult writes the learner's own words. It is recorded as scribing, so the work stays the learner's.");
      break;
    case "audio":
      if (!AUDIO_NATIVE.has(subjectKey)) notes.push("Recordings are kept privately. Add a short transcript or label so adults can give feedback.");
      break;
    case "photo_of_physical_work":
      notes.push("Photos are stored privately and only shared when the learner shares a portfolio entry.");
      break;
    default:
      break;
  }
  if (subjectKey === "physical-education" && method === "writing") {
    notes.push("Movement work is usually best shown with a photo, drawing or recording.");
  }
  return {
    subjectKey,
    responseMethod: method,
    support,
    explanation: notes.length ? notes.join(" ") : null,
    // Tutor feedback on project artifacts is an open integration: tutor-svc
    // does not yet call the feedback/suggestion routes. Say so, never imply it.
    tutorFeedback: "unavailable",
  };
}

/** Human-review status overlay (services/content-review); shipped content is draft until a review record matches its digest. */
export interface ContentReviewOverlay {
  templates?: ReadonlyMap<string, ContentReviewStatus>;
  rubrics?: ReadonlyMap<string, ContentReviewStatus>;
}

const overlaid = (own: ContentReviewStatus, map: ReadonlyMap<string, ContentReviewStatus> | undefined, key: string): ContentReviewStatus =>
  own === "reviewed" ? own : (map?.get(key) ?? own);

export function buildCapabilityMatrix(review: ContentReviewOverlay = {}) {
  const cells: ProjectCapabilityCell[] = [];
  for (const subjectKey of PROJECT_SUBJECT_KEYS) for (const method of PROJECT_RESPONSE_METHODS) cells.push(cell(subjectKey, method));
  return {
    contract: "project-capability-matrix/v1" as const,
    subjects: PROJECT_SUBJECT_KEYS.map((key) => ({ key, name: SUBJECT_CATALOG[key].name, tutorKey: SUBJECT_CATALOG[key].tutorKey })),
    responseMethods: [...PROJECT_RESPONSE_METHODS],
    cells,
    tutorFeedbackIntegration: {
      status: "pending_tutor_integration" as const,
      note: "Adults can leave feedback today. Tutor feedback and suggestions arrive through the same revision-pinned routes once each tutor is connected.",
    },
    templates: PROJECT_TEMPLATES.map((t) => ({
      key: t.key,
      version: t.version,
      reviewStatus: overlaid(t.reviewStatus, review.templates, t.key),
      title: t.title,
      drivingQuestion: t.drivingQuestion,
      subjectKeys: t.subjectKeys,
      objectiveRefs: t.objectiveRefs,
      milestones: t.milestones,
      responseMethods: t.responseMethods,
      rubricKeys: t.rubricKeys,
      adultNote: t.adultNote,
    })),
    rubrics: listRubrics().map((r) => ({ ...r, reviewStatus: overlaid(r.reviewStatus, review.rubrics, r.key) })),
  };
}

/** True when `rubric` is the shipped object (not a test override): only shipped content can carry a human review. */
export function isShippedRubric(rubric: ProjectRubric): boolean {
  return SHIPPED_RUBRICS.includes(rubric);
}

export function capabilityFor(subjectKey: string, method: ProjectResponseMethod): ProjectCapabilityCell | null {
  if (!PROJECT_SUBJECT_KEYS.includes(subjectKey as SubjectId)) return null;
  return cell(subjectKey, method);
}
