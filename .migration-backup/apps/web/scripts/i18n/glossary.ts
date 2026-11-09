/**
 * Glossary / do-not-translate enforcement for the machine-translation pass.
 *
 * The terminology now lives in the canonical `@aivo/i18n-contract` registry so the web MT
 * gate, the backend services, and any future tooling all enforce the SAME approved
 * non-translatable terms. This module just re-exports the contract's glossary surface to keep
 * the build-tooling imports (`./glossary`) stable.
 *
 * `DO_NOT_TRANSLATE` is HARD-checked (a violation rejects the key → English fallback).
 * `PROPER_NOUNS` (tutor/mascot names that are also ordinary words) are a model hint only.
 */
export { DO_NOT_TRANSLATE, PROPER_NOUNS, glossaryViolations } from "@aivo/i18n-contract";
