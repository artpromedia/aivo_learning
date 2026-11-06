/**
 * `@aivo/content-variants/server` — server-only: hashing, unit extraction,
 * never-translate detection, source markers, validation, resolution and the
 * per-locale data loader. Browser and React Native bundles resolve this
 * entry to a module that throws (see client-guard.ts).
 *
 * Design: docs/i18n/kt1-content-variants-design.md.
 */
export { SOURCE_HASH_PATTERN, canonicalSourceText, sourceHash, unitSourceHash } from "./hash.js";
export {
  countOccurrences,
  detectProtectedSpans,
  glossaryTermsFrom,
  mergeSpans,
  missingProtectedSpans,
  type GlossaryDocument,
  type ProtectContext,
} from "./protect.js";
export { DEFAULT_POLICY, parsePolicy, type VariantPolicy } from "./policy.js";
export {
  checkMarkersAgainstUnits,
  parseSourceMarkerFile,
  type FieldMarker,
  type MarkerSpan,
  type SourceMarkerFile,
  type UnitMarker,
} from "./markers.js";
export {
  extractItemUnit,
  extractLessonUnit,
  extractPackUnit,
  extractSceneUnit,
  extractSkillUnit,
  indexUnits,
  subjectsForTutor,
  type ContentPackSource,
  type ExtractOptions,
  type ItemSource,
  type LessonTemplateSource,
  type SceneSource,
  type SkillSource,
} from "./extract.js";
export {
  fieldVariantProblems,
  missingLocaleManifests,
  parseLocaleManifest,
  parseVariantFile,
  placementStateProblems,
  unclassifiedFields,
  validateLocaleVariants,
  type LocaleValidation,
  type ParsedVariantFile,
  type UnitsByDomain,
} from "./validate.js";
export {
  REVIEWED_ONLY_DOMAINS,
  resolvePlacementItem,
  resolveUnit,
  resolveUnitGroup,
  servingGateFromDecision,
} from "./resolve.js";
export { PLACEMENT_PATH, markStale, reviewWrites, type ReviewWrite, type StaleChange } from "./maintain.js";
export {
  DEFAULT_DATA_DIR,
  createVariantStore,
  loadPolicy,
  loadSourceMarkers,
  readAllLocales,
  readLocaleDirectory,
  type LocaleDirectory,
  type VariantStore,
} from "./store.js";
// K-T2: the translation pipeline (docs/i18n/kt2-translation-pipeline-design.md).
export * from "./translate/index.js";
