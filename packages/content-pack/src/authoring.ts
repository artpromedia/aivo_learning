/**
 * `@aivo/content-pack/authoring` — the authoring-time surface WITHOUT the
 * seed registry.
 *
 * Importing the package root (`@aivo/content-pack`) loads the seed registry,
 * which throws at module load when ANY seed is below the production-
 * authoring floor (that fail-loud behavior is intentional for consumers:
 * tutor-svc boot, admin-svc CMS, web lesson generation). Authoring tools,
 * starter-pack modules, and CMS validators need the schema + validators +
 * sealing helpers WITHOUT coupling to the current seed-authoring state —
 * they import this entry point instead.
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
  EvidenceClaim,
  EvidenceDemand,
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
} from "./types.js";

export { validateContentPack, isContentPackValid } from "./validate.js";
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

export { SEMVER_RE, compareSemver, isSemverGreater, isValidSemver } from "./semver.js";
