/**
 * `@aivo/content-pack/client` — the client-safe surface (BK-F1).
 *
 * Types, schemas and pure helpers that learner clients (web client
 * components, the mobile app) render and check scenes with: the SceneSpec
 * contract and its client projection, scene answer evaluation, the science
 * engine (`atomBalance`, `isP4ActivityKind`, ...), the math workbench
 * (`canonicalProofOrder`, ...), Nova and P7 activity helpers, domain
 * capabilities, homework routing and semver.
 *
 * Server-only modules stay on `@aivo/content-pack/server` and the package
 * root: `validate-floor` (it imports the skill-graph seed registry), the
 * seeded packs and their load-time floor gate, digests and pack validators,
 * the seed scene and lesson content registries, locale certification,
 * coverage tables and gallery fixtures (`@aivo/content-pack/gallery`).
 *
 * Never import `./index.js`, a registry or a fixture module from this file:
 * the entry-points test walks this module's import graph and fails if it
 * reaches one.
 */
export type {
  Asset,
  Activity,
  ActivityType,
  AdaptationProfile,
  ContentPack,
  ContentPackIssue,
  ContentPackIssueCode,
  DifficultyLevel,
  GradeBand,
  InstructionalPhase,
  LevelVariant,
  PackLevelAdaptation,
  PackReview,
  ResponseMode,
  Rubric,
  RubricCriterion,
  RubricLevel,
  Subject,
  EvidenceClaim,
  EvidenceDemand,
} from "./types.js";

export {
  CONTENT_TOPICS,
  EVIDENCE_DEMANDS,
  TEMPLATE_BY_DEFAULT_LEVELS,
  VARIANT_AUTHORSHIPS,
  VARIANT_SCORING_MODES,
  variantAuthorship,
  variantScoring,
} from "./types.js";
export type { AgentReview, ContentTopic, VariantAuthorship, VariantScoring } from "./types.js";

export {
  SEMVER_RE,
  compareSemver,
  isSemverGreater,
  isValidSemver,
} from "./semver.js";

export {
  CANONICAL_SUBJECTS,
  DOMAIN_EXPERIENCE_CAPABILITIES,
  PRODUCT_GRADE_BANDS,
  PRODUCT_READINESS_STATES,
  PRODUCT_RESPONSE_MODES,
  getDomainExperienceCapability,
  validateDomainExperienceCapabilities,
  type CanonicalSubject,
  type CanonicalTutor,
  type DomainExperienceCapability,
  type DomainOperationalMetadata,
  type ProductGradeBand,
  type ProductReadinessState,
  type ProductResponseMode,
} from "./domain-capabilities.js";

export {
  routeHomework,
  type HomeworkRouteUnavailableReason,
  type HomeworkRoutingDecision,
  type HomeworkRoutingInput,
} from "./homework-routing.js";

export {
  SCENE_BANDS,
  SCENE_PRIMITIVES,
  SCENE_PRIMITIVE_TO_STEP_KIND,
  SCENE_TUTORS,
  sceneAnswerSchema,
  sceneBandActivitySchema,
  sceneScienceActivitySchema,
  sceneSpecSchema,
  validateSceneSpec,
  type SceneAnswer,
  type SceneBand,
  type SceneBandActivity,
  type SceneScienceActivity,
  type SceneCard,
  type SceneCode,
  type ScenePad,
  type SceneContainer,
  type SceneManipulativeGroup,
  type ScenePrimitive,
  type SceneSource,
  type SceneSpec,
  type SceneSpecInput,
  type SceneSpecValidation,
  type SceneSpeech,
  type SceneTutor,
  type SceneZone,
} from "./scene-spec.js";

export {
  DEFAULT_CODE_GRID,
  codeGridOf,
  evaluateAssignmentsByKey,
  evaluateSceneAnswer,
  expandedSources,
  expandedZones,
  isCodePlan,
  isPlacementComplete,
  shortestCodePlan,
  simulateCodePlan,
  stepCodePosition,
  type CodeDirection,
  type CodeGrid,
  type SceneResponse,
  type SceneVerdict,
} from "./scene-answer.js";

export {
  P4_ACTIVITY_KINDS,
  p4ConfigSchemas,
  atomBalance,
  circuitState,
  deriveBandValues,
  designEvaluate,
  fairTestCheck,
  isP4ActivityKind,
  initialBandConfig,
  labelDiagramValues,
  leverTorque,
  linkDiagramValues,
  moonPhase,
  netForce,
  observeValues,
  particleState,
  punnettCells,
  waveValues,
  type P4ActivityKind,
  type P4BandConfig,
} from "./science-engine.js";

export {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  SCENE_SERVER_HELD_COPY_FIELDS,
  SCENE_VISIBLE_TARGETS,
  projectSceneAnswerForClient,
  projectSceneForClient,
  sceneKeyPaths,
  type ClientBandActivity,
  type ClientSceneAnswer,
  type ClientSceneAnswerKind,
  type ClientSceneSpec,
  type SceneProjectionOptions,
  type SceneServerHeldCopyField,
} from "./scene-client.js";

export * from "./math-workbench.js";

export * from "./nova-math.js";

export * from "./nova-board.js";

export * from "./nova-diagram.js";

export * from "./p7-activities.js";
