/**
 * @aivo/curriculum-sync — connector SDK + execution engine for global
 * curriculum authority synchronization. Automation terminates at
 * NEEDS_REVIEW; humans verify, approve, publish, assign, revoke, roll back.
 */
export {
  SAFE_FETCH_ERROR_CODES,
  SafeFetchError,
  safeFetch,
  type SafeFetchErrorCode,
  type SafeFetchFn,
  type SafeFetchPolicy,
  type SafeFetchRequest,
  type SafeFetchResult,
  type SafeFetchTestOverrides,
} from "./net/safe-fetch.js";
export { checkAddress, type AddressVerdict } from "./net/ip-policy.js";
export {
  ArtifactImmutabilityError,
  InMemoryArtifactStorage,
  LocalDirArtifactStorage,
  artifactStorageKey,
  sha256OfBuffer,
  type ArtifactStorage,
} from "./storage.js";
export {
  CONNECTOR_BLOCKED_REASONS,
  ConnectorBlockedError,
  type CanonicalCurriculumDraft,
  type CanonicalObjectiveDraft,
  type CanonicalSubjectDraft,
  type CanonicalUnitDraft,
  type ConnectorBlockedReason,
  type ConnectorContext,
  type CurriculumSourceConnector,
  type DiscoveredArtifact,
  type ImmutableRawArtifact,
  type ParsedAuthorityDocument,
  type ParsedStatement,
  type RawArtifactPart,
} from "./types.js";
export {
  NORMALIZER_VERSION,
  canonicalizeSourceSubject,
  normalizeParsedDocument,
} from "./normalize/normalizer.js";
export { validateCanonicalDraft, type GateContext, type GateIssue } from "./normalize/gates.js";
export {
  computeSemanticDiff,
  hasSemanticChanges,
  type ObjectiveChange,
  type SemanticDiffCounts,
  type SemanticDiffDocument,
} from "./diff.js";
export { computeImpactCounts, type ImpactCounts } from "./impact.js";
export {
  NOOP_METRICS,
  RUN_LEASE_MS,
  appendSyncEvent,
  bundleContentSha,
  claimDueRun,
  executeRun,
  pausedJurisdictionsFromEnv,
  runSyncTick,
  scheduleDueRuns,
  type EngineDeps,
  type RunOutcome,
  type SyncMetrics,
} from "./engine.js";
export { connectorForSource, registeredSourceIds } from "./adapters/registry.js";
export { CCSS_PARSER_VERSION, CCSS_PINNED_SETS, CcssConnector } from "./adapters/ccss.js";
export {
  GB_PARSER_VERSION,
  GB_PINNED_PROGRAMMES,
  GbNationalCurriculumConnector,
  bandsForHeading,
  extractStatements,
  removeNonStatutoryBlocks,
} from "./adapters/gb-nc.js";
export {
  AE_MOE_PARSER_VERSION,
  AeMoeConnector,
  NERDC_PARSER_VERSION,
  NgNerdcConnector,
  bandFromPartKey,
  extractAeMoeStatements,
  extractNerdcStatements,
  extractPdfText,
  subjectFromPartKey,
} from "./adapters/pdf-publication.js";
export {
  STATE_STANDARDS_PARSER_VERSION,
  StateStandardsConnector,
  TERMS_REFUSAL_REASONS,
  US_TX_TEA,
  extractStateStatements,
  loadSourceCardRegistry,
  stateTermsVerdict,
  type ExtractedStateStatement,
  type SourceCardRegistryDocument,
  type StateStandardsConnectorOptions,
  type StateStandardsLayout,
  type StateStandardsSource,
  type TermsRefusalReason,
  type TermsVerdict,
} from "./adapters/us-state-standards.js";
