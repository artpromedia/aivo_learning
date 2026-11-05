/**
 * US 3-digit ZIP prefix to state (ISO 3166-2), derived from the US Census
 * Bureau's 2020 ZCTA relationship files (public domain); the derivation
 * script and source are in docs/onboarding/grade-cutoff-sources.md.
 *
 * EMPTY until the derived table is added: a ZIP resolves to "US" (country
 * only), which uses the default rule.
 */
export const US_ZIP3_TABLE_VERSION = "zip3/0-empty";

/** prefix -> state code, e.g. "900" -> "US-CA". */
export const US_ZIP3_TO_STATE: Readonly<Record<string, string>> = {};

/** Prefixes whose ZCTAs fall in more than one state: the 5-digit exceptions decide, else ambiguous. */
export const US_ZIP3_MULTI_STATE: Readonly<Record<string, Readonly<Record<string, string>>>> = {};
