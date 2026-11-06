/**
 * The K-T2 translation pipeline, server-only: draft checks, the provider
 * interface with its gateway and fake implementations, the planner, the
 * run, and the run-summary reader K-T0's coverage section uses.
 *
 * Design: docs/i18n/kt2-translation-pipeline-design.md.
 */
export { CHECK_IDS, DRAFT_FAILURES, backTranslationCheck, runDraftChecks, type CheckContext, type CheckId, type CheckResult, type DraftFailure } from "./checks.js";
export { BINDING_GLOSSARY_STATUSES, approvedGlossaryRenderings, glossaryProblems, renderingsFor, usesTerm, type GlossaryRendering } from "./glossary.js";
export { isLatinScriptLocale, languageProblem } from "./language.js";
export { LENGTH_BUDGETS, displayWidth, lengthBudget } from "./length.js";
export { icuArguments, markupTags, placeholderProblems, type IcuArgument } from "./markup.js";
export { allowedNumbering, compareNumbers, englishNumbers, formatNumber, numberTokens, type NumberCheck, type NumberToken } from "./numbers.js";
export {
  JA_KANJI_SHARE,
  READING_GRADE_TOLERANCE,
  READING_LEVEL_MIN_WORDS,
  estimateReadingLevel,
  jaKanjiLimit,
  judgeReadingLevel,
  type ReadingConfidence,
  type ReadingEstimate,
  type ReadingLevelVerdict,
} from "./reading-level.js";
export {
  BACK_TRANSLATION_MIN_CONTENT_WORDS,
  BACK_TRANSLATION_THRESHOLD,
  contentStems,
  judgeBackTranslation,
  stemF1,
  type SimilarityVerdict,
} from "./similarity.js";
export {
  ContentOnlyViolation,
  MAX_FIELDS_PER_REQUEST,
  MAX_SOURCE_CHARS_PER_REQUEST,
  assertContentOnlyRequest,
  buildBackTranslatePrompt,
  buildBackTranslateRequest,
  buildDraftPrompt,
  buildDraftRequests,
  parseProviderJson,
  requestUnit,
  teachesUsMoney,
  type BackTranslateRequest,
  type DraftFieldRequest,
  type DraftRequest,
  type ProviderRequest,
  type RequestUnit,
} from "./request.js";
export { ProviderUnavailable, ZERO_USAGE, type ProviderResult, type ProviderUsage, type TranslationProvider } from "./provider.js";
export { FAKE_MODEL_ID, FAKE_PROVIDER_ID, createFakeProvider, fakeBackTranslation, fakeDraft, type FakeFaults } from "./fake-provider.js";
export {
  BACK_TRANSLATE_PROMPT_VERSION,
  DRAFT_PROMPT_VERSION,
  GATEWAY_CAPS,
  GATEWAY_CONTRACT_PATH,
  GATEWAY_PATH,
  GATEWAY_PROVIDER_ID,
  GATEWAY_PURPOSE,
  GATEWAY_SCHEMA_VERSION,
  GATEWAY_SURFACE,
  assertGatewayBody,
  buildGatewayBody,
  createGatewayProvider,
  gatewayPreflight,
  readGatewayContract,
  type GatewayConfig,
  type GatewayContract,
  type Preflight,
} from "./gateway-provider.js";
export { SKIP_REASONS, fieldsNeedingDraft, planTranslation, type EnglishReview, type PlannedUnit, type SkipReason, type TranslationPlan } from "./plan.js";
export {
  TranslationRunAborted,
  compactTime,
  defaultShard,
  runTranslation,
  type DraftRecord,
  type FailureRecord,
  type RunInput,
  type RunOutput,
} from "./run.js";
export {
  RUN_COUNTERS,
  TRANSLATION_DRAFTS_SCHEMA,
  TRANSLATION_FAILURES_SCHEMA,
  TRANSLATION_RUNS_DIR,
  TRANSLATION_RUN_SCHEMA,
  emptyCounters,
  parseTranslationRunSummary,
  readTranslationRuns,
  summarizeTranslationRuns,
  type RunCounter,
  type RunCounters,
  type TranslationRunCell,
  type TranslationRunSummary,
  type TranslationRunsReport,
} from "./runs.js";
export { canonical, gradeLowerBound, letterWords, maskTexts, sentenceCount } from "./text.js";
