/**
 * `@aivo/content-pack` — schema, validators, and integrity primitives for
 * the AIVO content-pack authoring pipeline (admin-svc content-cms).
 *
 * Two validation bars ship here:
 *   - `validateContentPack` — structural rules for every lifecycle stage;
 *   - `validateAuthoredPackFloor` — the production-authoring floor:
 *     review/digest chain, production reviewer/publisher identities,
 *     publish-date enforcement, skill-graph membership, standards↔skills
 *     alignment, asset checksums and minimums, complete instructional
 *     sequence (instruction → guided → independent → formative → reteach →
 *     transfer → summative), rubrics for constructed-response evidence,
 *     and explicit five-level adaptation authoring.
 *
 * Every seeded pack must clear the floor — the seed registry throws at
 * module load otherwise (`assertSeedRegistryValid`). There is no runtime
 * allowlist of "real" packs.
 *
 * Pack integrity is the review chain: `computeContentDigest` hashes the
 * canonical pack content (excluding the review block) and the publish
 * floor rejects any pack whose reviewed digest no longer matches — see
 * digest.ts.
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

export { validateContentPack, isContentPackValid } from "./validate.js";

export {
  FUNCTIONING_LEVELS,
  INSTRUCTIONAL_PHASES,
  MIN_ACTIVITIES_PER_LEVEL,
  MIN_ACTIVITIES_WITH_ASSETS,
  MIN_ASSETS,
  MIN_DISTINCT_MODALITIES,
  NON_VERBAL_RESPONSE_MODES,
  PHASE_MINIMUMS,
  graphCoversGradeBand,
  isProductionIdentity,
  isServableAuthoredPack,
  meetsAuthoredPackFloor,
  validateAuthoredPackFloor,
  verifyAssetChecksums,
  AGENT_BATCH_MAX_UNFIT,
  AGENT_BATCH_SAMPLE_SIZE,
  COUNTED_AUTHORSHIPS,
  WITHDRAWN_AGENT_BATCHES,
  agentReviewIssue,
  levelVariantFindings,
  LEVEL_CLAIM_CHECK_MODE,
  LEVEL_CLAIM_LEVELS,
  LEVEL_CLAIM_LIMITS,
  MIN_COMPARED_STANDARD_WORDS,
  isDecodingEncodingOrWritingSkill,
  measureLevelClaims,
  normaliseClaimText,
  type AssetByteResolver,
  type AuthoredPackFloorOptions,
  type FunctioningLevelName,
  type LevelClaimCount,
  type LevelClaimFinding,
  type LevelClaimFindingCode,
  type LevelClaimLevel,
  type LevelClaimLimits,
  type LevelClaimMeasure,
  type CountedAuthorship,
  type LevelVariantCheckOptions,
} from "./validate-floor.js";

export {
  SHA256_HEX_RE,
  canonicalJson,
  computeContentDigest,
  sealAuthoredPack,
  sha256Hex,
  withInlineAssetChecksums,
} from "./digest.js";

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
  LANGUAGE_SERVICE_STATES,
  gateInstructionalLocale,
  type LanguageServiceState,
  type LocaleCertification,
  type LocaleGateDecision,
} from "./locale-certification.js";

export {
  PREK_EXPOSURE,
  SUPPORTED_WORLD_LANGUAGES,
  WORLD_LANGUAGE_AUTHORING_STATES,
  WORLD_LANGUAGE_BAND_GROUPS,
  WORLD_LANGUAGE_PROFICIENCY_CLAIMS,
  summarizeWorldLanguageInventory,
  validateWorldLanguageInventory,
  worldLanguageInventoryPackIds,
  type SupportedWorldLanguage,
  type WorldLanguageAuthoringState,
  type WorldLanguageBandGroup,
  type WorldLanguageBandStatus,
  type WorldLanguageInventorySummary,
  type WorldLanguageProficiencyClaim,
} from "./world-languages-inventory.js";

/** K12-5 PreK pack authoring contract shared by every `k12w5-prek-*` pack. */
export { PREK_K12W5_DATE, PREK_ORIENTATION_TAG } from "./seeds/prek-shared.js";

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
  ALL_TUTORS_SCENES,
  BAND_SCENES,
  P5_SCIENCE_SCENES,
  P7_SCENES,
  LITERACY_SCENES,
  SEED_SCENES,
  findFallbackScene,
  getSeedScene,
} from "./scenes/index.js";

export {
  ALL_TUTORS_CHECKIN,
  ALL_TUTORS_LESSON_CONTENT,
  ALL_TUTORS_REFLECT,
  ALL_TUTORS_STAGE_PLAN,
  getAllTutorsLessonContent,
  type AllTutorsChip,
  type AllTutorsChoice,
  type AllTutorsLessonContent,
  type AllTutorsLessonMeta,
  type AllTutorsMcqItem,
  type AllTutorsTeach,
} from "./lessons/index.js";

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

export { P4_SCIENCE_SCENES } from "./scenes/index.js";

// C03: the explicit learner-client scene contract (stimulus + affordances,
// no scoring key) and its projection. Server code grades from `SceneSpec`;
// every renderer types its scene as `ClientSceneSpec`.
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

export {
  ARTICULATION_PRACTICE_SETS,
  SPANISH_ARTICULATION_OBSERVATION_NOTES,
  INTERVENTION_DRAFT_PACKS,
  getInterventionDraftPack,
  getNumberSenseManipulatives,
  numberSenseManipulativeSteps,
  type ArticulationLocale,
  type DraftIntervention,
  type InterventionFlag,
  type InterventionManipulatives,
  type WordPosition,
  EARLY_LEARNING_ACTIVITY_PACKS,
  EARLY_LEARNING_REQUEST_KEYS,
  getEarlyLearningActivityPack,
  toEarlyLearningTrialRecord,
  type EarlyLearningActivity,
  type EarlyLearningActivityPack,
  type EarlyLearningAgeRegister,
  type EarlyLearningSequence,
  SEEDED_PACKS,
  assertSeedRegistryValid,
  getSeededPack,
  mathKFall2026,
  elaKFall2026,
  scienceKFall2026,
  codingK2Fall2026,
} from "./seeds/index.js";
// K12-7: prior versions of re-versioned seeds, retained only so in-flight
// plans that pinned them keep resolving; never a candidate for a new plan.
export { SUPERSEDED_SEEDED_PACKS, getSupersededSeededPack } from "./seeds/superseded/index.js";

export { PATTERN_COVERAGE, type PatternCoverageEntry } from "./pattern-coverage.js";
// CX11: eye-contact and masking content lint (also run by the publish floor).
export * from "./content-lint.js";
export * from "./math-workbench.js";
export * from "./scenes/math-workbenches.js";
export * from "./nova-math.js";
export * from "./nova-board.js";
export * from "./nova-diagram.js";
export * from "./nova-exemplars.js";
export {
  DOMAIN_TASK_GALLERY_FIXTURES,
  GALLERY_CARD_PATTERN_IDS,
  GALLERY_CARD_SKILL_IDS,
  P4_PATTERN_GALLERY_FIXTURES,
  SCIENCE_GALLERY_FIXTURES,
  LITERACY_GALLERY_FIXTURES,
} from "./pattern-gallery-fixtures.js";
export { P5_SCIENCE_SKILL_GAPS } from "./scenes/science912.js";
export * from "./p7-activities.js";
export * from "./whole-learner-exemplars.js";
export * from "./whole-learner-coverage.js";
export {
  MATH_LOAD_BANDS,
  MATH_LOAD_BAND_ORDER,
  getMathLoadBand,
  checkMathLoadAgainstBand,
  type MathLoadBand,
  type MathLoadCheckInput,
  type MathLoadCheckResult,
  type MathLoadDecimalPolicy,
  type MathLoadFractionPolicy,
  type MathLoadGrade,
  type MathLoadProseGuidance,
  type MathLoadViolation,
} from "./math-load-bands.js";
export {
  MATH_G7_AT_G5_VARIANT_CANDIDATES,
  type LeveledVariantCandidate,
  type LeveledVariantLessonStep,
  type LeveledVariantObjectiveSpec,
} from "./leveled-variants/math-g7-at-g5-candidates.js";
export {
  LJ_D7_FLOOR_CANDIDATES,
  type LjD7BandGroup,
  type LjD7FloorCandidate,
} from "./coverage-floor/lj-d7-floor-candidates.js";
