/**
 * Concept content bundles (Child-Profile Adaptive Teaching pack, Oct 2026 —
 * prompts B3/B6/B8).
 *
 * A bundle is the reviewable unit of instruction for ONE concept: the
 * lesson template, the concept-level prerequisite overlay that links the
 * concept to existing skill-graph nodes, the misconception taxonomy, the
 * glossary, the alternate representations each step can be retaught
 * through, the diagram specs, and the source pins. The engines (planner,
 * prerequisite walk, action policy, entry check) read bundles through this
 * interface only — nothing downstream branches on a concept id.
 *
 * Review status is carried, not assumed: a `draft_pending_review` bundle is
 * served only where the draft-content policy allows it (never by default
 * in production), and its serves are labelled unqualified practice.
 */
import type { LessonTemplate, Step } from "@aivo/lesson-shell";
import type { ConceptMapping, PrerequisiteGraphNode } from "@aivo/pedagogy";

export type BundleReviewStatus = "draft_pending_review" | "reviewed";

export interface ConceptMisconception {
  id: string;
  /** What a learner holding it tends to say or choose. */
  signature: string;
  /** The accurate statement the reteach establishes. */
  correction: string;
  /** Representation the contrast is best taught through. */
  preferredRepresentation: "diagram_model" | "concrete_example" | "alternate_explanation";
}

/** One labelled part of a representative diagram, revealed progressively. */
export interface DiagramLabel {
  id: string;
  label: string;
  /** Plain-language function, shown with the label. */
  description: string;
  /** Reveal order (1 = first). */
  revealOrder: number;
}

/**
 * Structured diagram spec for code/vector rendering on web and native.
 * `accessibleDescription` conveys the same instructional information as the
 * picture; `checkSafeDescription` is the variant used when the diagram sits
 * on an independent check — it never names the answer.
 */
export interface DiagramSpec {
  id: string;
  kind: "plant_cell_model" | "animal_cell_model" | "plant_animal_comparison" | "ecosystem_matter_energy_flow";
  title: string;
  /** Always shown: diagrams are representative models, not photographs. */
  modelDisclaimer: string;
  labels: DiagramLabel[];
  accessibleDescription: string;
  checkSafeDescription: string;
}

/** Retaught representations for one step (authored, reviewed with the bundle). */
export interface StepRepresentations {
  alternateExplanation?: string;
  concreteExample?: string;
  /** A diagram spec id from the bundle. */
  diagramId?: string;
  /** Smaller pieces of the same idea, one per card. */
  chunks?: string[];
  /** Worked-example lines (model the reasoning; exposes the answer on a check). */
  workedExample?: string[];
  /** Misconceptions a wrong choice on this step signals (choice index → id). */
  misconceptionByChoice?: Record<number, string>;
  /** The prerequisite node this step most directly rests on (for a prerequisite branch). */
  prerequisiteSkillId?: string;
}

/** Reviewed teaching + a fresh check for one prerequisite node (A06 prerequisite branch). */
export interface PrerequisiteTeaching {
  skillId: string;
  title: string;
  chunks: string[];
  check: Step;
}

export interface BundleSourcePin {
  sourceId: string;
  /** sha256:<hex> over the cited text, so a reused serve keeps its provenance. */
  contentHash: string;
  kind: "authored_bundle" | "standard_reference";
  /** Human-readable citation; standard references are illustrative only. */
  citation: string;
}

/**
 * One accessible mode for constructing or revising a scientific/system model
 * without narrowing the construct measured by the performance expectation.
 */
export interface AccessibleModelInputMode {
  modeId: "graphic_node_link_canvas" | "keyboard_relationship_editor" | "aac_structured_statement_builder";
  label: string;
  /** Exact learner-facing instructions for this modality. */
  learnerInstructions: string;
  /** How this mode produces the same relational graph for rubric evaluation. */
  constructEquivalence: string;
  /** Whether the mode requires pointer/drag dexterity. */
  requiresPointerDrag: boolean;
}

/**
 * A learner-constructed or learner-revised system model task (e.g. NGSS MS-LS2-3
 * bounded ecosystem model distinguishing matter cycling from one-way energy flow).
 */
export interface ModelConstructionTaskSpec {
  taskId: string;
  role: "independent_model_construction" | "transfer_model_revision";
  constructId: string;
  standardReference: string;
  systemContext: string;
  systemBoundary: string;
  prompt: string;
  simplePrompt: string;
  availableComponents: ReadonlyArray<{
    id: string;
    label: string;
    category: "abiotic_energy_input" | "abiotic_matter_pool" | "producer" | "consumer" | "decomposer" | "energy_output_heat";
  }>;
  allowedRelationshipTypes: ReadonlyArray<{
    id: "matter_cycle" | "energy_flow" | "energy_loss_heat";
    label: string;
    rule: string;
  }>;
  changedConditionRevision: {
    scenario: string;
    prompt: string;
    expectedRevisionSummary: string;
  };
  accessibleModes: readonly AccessibleModelInputMode[];
  rubricId: string;
  /** Never exposed on the client wire; server/reviewer evaluation guide only. */
  scoringGuide: {
    requiredMatterCycleEdges: ReadonlyArray<{ from: string; to: string }>;
    requiredEnergyFlowEdges: ReadonlyArray<{ from: string; to: string }>;
    prohibitedMisconceptionEdges: ReadonlyArray<{ from: string; to: string; misconceptionId: string; feedback: string }>;
  };
}

/** Criterion-based rubric registered for human review alongside the concept bundle. */
export interface ConceptRubricCriterion {
  criterionId: string;
  dimension: string;
  standardAlignment: string;
  meetsDescription: string;
  partialDescription: string;
  misconceptionIndicators: readonly string[];
  nextTeachingMove: string;
}

export interface ConceptAssessmentRubric {
  rubricId: string;
  version: number;
  title: string;
  standardReference: string;
  reviewStatus: BundleReviewStatus;
  criteria: readonly ConceptRubricCriterion[];
}

export interface ConceptClaimScopeBoundary {
  selectedResponseClaim: string;
  constructedModelClaim: string;
  prerequisiteBridgeIsolationRule: string;
}

export interface ConceptContentBundle {
  bundleId: string;
  version: string;
  conceptId: string;
  subjectKey: string;
  tutorSlug: string;
  reviewStatus: BundleReviewStatus;
  /** Recorded reviewer, null until the owner process signs it. */
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** The concept's target node (lives in the overlay, links to graph nodes). */
  targetSkillId: string;
  /** Concept-level prerequisite nodes; may reference existing graph node ids. */
  overlayNodes: PrerequisiteGraphNode[];
  /** Extra prerequisite edges onto existing graph nodes (node id → prereq ids). */
  overlayEdges: Record<string, string[]>;
  template: LessonTemplate;
  /** Optional dedicated prerequisite bridge lesson templates keyed by prerequisite skillId. */
  prerequisiteTemplates?: Record<string, LessonTemplate>;
  /** Optional fresh checks keyed by prerequisite skillId for prerequisite bridge lessons. */
  prerequisiteFreshChecks?: Record<string, Step[]>;
  representations: Record<string, StepRepresentations>;
  /** Reviewed prerequisite teaching, keyed by overlay/graph node id. */
  prerequisiteTeaching: PrerequisiteTeaching[];
  /** Spare never-served independent items for the target (fresh checks after exposure). */
  freshChecks: Step[];
  /** Equivalent delayed-review forms for retention checks across time. */
  delayedReviewForms?: Step[];
  /** Optional learner-constructed / revised model tasks with accessible equivalents. */
  modelConstructionTasks?: readonly ModelConstructionTaskSpec[];
  /** Optional criterion-based rubric gating full performance-expectation claims. */
  assessmentRubric?: ConceptAssessmentRubric;
  /** Explicit separation of selected-response vs model-construction vs bridge claims. */
  claimScopeBoundary?: ConceptClaimScopeBoundary;
  misconceptions: ConceptMisconception[];
  /** term → plain-language definition. */
  glossary: Record<string, string>;
  diagrams: DiagramSpec[];
  sources: BundleSourcePin[];
  /** Essential distinctions simplification may never drop (validated by tests). */
  essentialDistinctions: string[];
}

export interface ConceptCatalogEntry {
  mapping: ConceptMapping;
  bundle: ConceptContentBundle | null;
}
