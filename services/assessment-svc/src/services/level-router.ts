/**
 * @deprecated — retired by ADR 0009 §4. `determineFunctioningLevel` implied a
 * global "functioning level" could be derived from communication/access
 * method; it cannot. The renamed access-compat adapter in
 * ./legacy-functioning-level.ts keeps the identical mapping alive for legacy
 * consumers only. This re-export exists so out-of-tree imports keep
 * compiling during the migration window; do not add new callers.
 */
export {
  deriveLegacyAccessCompatLevel as determineFunctioningLevel,
  type AccessCompatSignals as ParentSignals,
  type AccessCompatLevel as LevelResult,
} from "./legacy-functioning-level.js";
