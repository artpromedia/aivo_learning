/**
 * `@aivo/content-variants` — client-safe entry: the variant record types,
 * constants and the field-path grammar. It reads no data and imports no
 * Node built-ins, so the review console and BFFs may import it.
 *
 * Hashing, extraction, validation, resolution and the per-locale data
 * loader live in the server-only `@aivo/content-variants/server` entry.
 * Design: docs/i18n/kt1-content-variants-design.md.
 */
export * from "./types.js";
export { LITERACY_POLICY, type LiteracyPolicy } from "./literacy.js";
export { calibrationLabel, initialPlacementState } from "./placement.js";
export {
  fieldPathPattern,
  formatFieldPath,
  isCanonicalFieldPath,
  parseFieldPath,
  type PathSegment,
} from "./field-path.js";
