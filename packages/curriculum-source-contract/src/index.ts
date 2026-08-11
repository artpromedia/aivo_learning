/**
 * @aivo/curriculum-source-contract — the human-verified machine contract for
 * global curriculum authority synchronization. Zero-dependency root entry;
 * Zod runtime schemas live under `./schema`; descriptor fixtures under
 * `./fixtures`; generated JSON Schema artifacts under `schemas/`.
 */
export {
  CURRICULUM_SOURCE_CONTRACT_ID,
  CURRICULUM_SOURCE_CONTRACT_MAJOR,
  CURRICULUM_SOURCE_CONTRACT_VERSION,
} from "./version.js";
export {
  CHECKSUM_POLICIES,
  CONNECTOR_KINDS,
  KNOWN_LICENSE_IDENTIFIERS,
  KNOWN_MEDIA_TYPES,
  REFRESH_CADENCES,
  REFRESH_CADENCE_HOURS,
  SOURCE_AUTHORITY_TYPES,
  SOURCE_VERIFICATION_STATES,
  SYNC_RUN_STATUSES,
  SYNC_RUN_TRIGGERS,
  SYNC_STAGES,
  alignmentAuthorityTypeFor,
  isChecksumPolicy,
  isConnectorKind,
  isKnownLicenseIdentifier,
  isKnownMediaType,
  isRefreshCadence,
  isSourceAuthorityType,
  isSourceVerificationState,
  isSyncRunStatus,
  isSyncRunTrigger,
  isSyncStage,
  type ChecksumPolicy,
  type ConnectorKind,
  type KnownLicenseIdentifier,
  type KnownMediaType,
  type RefreshCadence,
  type SourceAuthorityType,
  type SourceVerificationState,
  type SyncRunStatus,
  type SyncRunTrigger,
  type SyncStage,
} from "./vocabulary.js";
export {
  MAX_ARTIFACT_BYTES_CEILING,
  isValidSourceDescriptor,
  validateSourceDescriptor,
  type CurriculumSourceDescriptor,
  type PinnedPublication,
  type SourceLicense,
  type SourcePause,
  type SourceVerification,
} from "./descriptor.js";
export {
  SYNC_BLOCKER_CODES,
  TRAINING_BLOCKER_CODES,
  licenseBlockers,
  maySync,
  syncBlockers,
  trainingUseBlockers,
  type SyncBlocker,
  type SyncBlockerCode,
  type SyncGateContext,
  type TrainingBlockerCode,
  type TrainingUseBlocker,
} from "./gates.js";
