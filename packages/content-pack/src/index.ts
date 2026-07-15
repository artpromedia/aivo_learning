/**
 * `@aivo/content-pack` — schema, validators, and integrity primitives for
 * the AIVO content-pack authoring pipeline (admin-svc content-cms).
 *
 * Two validation bars ship here:
 *   - `validateContentPack` — structural rules for every lifecycle stage;
 *   - `validateAuthoredPackFloor` — the publishable floor: review/digest
 *     chain, skill-graph membership, asset checksums, and coverage of all
 *     five functioning levels.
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
  PackReview,
  Subject,
} from "./types.js";

export { validateContentPack, isContentPackValid } from "./validate.js";

export {
  FUNCTIONING_LEVELS,
  graphCoversGradeBand,
  meetsAuthoredPackFloor,
  validateAuthoredPackFloor,
  verifyAssetChecksums,
  type AssetByteResolver,
  type AuthoredPackFloorOptions,
  type FunctioningLevelName,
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

export {
  SEEDED_PACKS,
  getSeededPack,
  mathKFall2026,
  elaKFall2026,
  scienceKFall2026,
  codingK2Fall2026,
  AUTHORED_SUBJECT_PACKS,
  REAL_AUTHORED_PACK_IDS,
  isRealAuthoredPack,
} from "./seeds/index.js";
