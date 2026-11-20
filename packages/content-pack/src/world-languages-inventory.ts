/**
 * World-languages supported-language inventory (K12-5 B09 / blocker B6).
 *
 * The explicit, typed answer to "which target languages does Lingua
 * actually have authored content for, at which bands?". Until this file
 * existed the answer lived only in pack titles ("Spanish" in the K, 3-5,
 * novice-low and 9-12 pack headers) and in prose. The runtime exposes it
 * read-only through `GET /api/tutors/lingua` so a client can never infer
 * support for a language from the tutor's existence.
 *
 * Honesty rules encoded here:
 *   - `authored` is claimed ONLY where a seeded, floor-valid pack in
 *     `SEEDED_PACKS` teaches that language at that band group, and the
 *     entry names the pack ids so the claim is checkable (the test in
 *     `__tests__/world-languages-inventory.test.ts` enforces that every
 *     listed pack exists, carries the language in its title, and that no
 *     other world-languages pack is left out of the inventory);
 *   - every other language × band is `not_authored`. Listing a language
 *     here is NOT a promise to author it; it records the program's
 *     candidate set so the gap is visible and the decision (blocker B6:
 *     "a program decision on supported target languages") has a place to
 *     land. `programDecision` is `pending` for every language but Spanish;
 *   - the PreK row is language-agnostic EXPOSURE (`world-languages-prek-
 *     fall-2026` and its protocol pack): it teaches no language-specific word and claims no
 *     proficiency, so it is recorded as `exposure_language_agnostic`, never
 *     as `authored` for any language;
 *   - proficiency claims are per band and only ever "novice-low" (ACTFL)
 *     where a pack explicitly anchors on the novice-low graph; nothing here
 *     asserts a higher level for any language.
 *
 * Instructional-locale certification (`locale-certification.ts`) is a
 * different question (the language the interface and tutor speak TO the
 * learner); this inventory is about the TARGET language being learned.
 */
import { LOCALE_NATIVE_NAMES, type SupportedLocale } from "@aivo/i18n-contract";
import type { ContentPack } from "./types.js";

export const WORLD_LANGUAGE_BAND_GROUPS = ["PRE_K", "K-2", "3-5", "6-8", "9-12"] as const;
export type WorldLanguageBandGroup = (typeof WORLD_LANGUAGE_BAND_GROUPS)[number];

export const WORLD_LANGUAGE_AUTHORING_STATES = ["authored", "not_authored", "exposure_language_agnostic"] as const;
export type WorldLanguageAuthoringState = (typeof WORLD_LANGUAGE_AUTHORING_STATES)[number];

/** The only proficiency label any seeded pack anchors on; nothing higher is claimed anywhere. */
export const WORLD_LANGUAGE_PROFICIENCY_CLAIMS = ["none", "pre_novice_exposure", "actfl_novice_low"] as const;
export type WorldLanguageProficiencyClaim = (typeof WORLD_LANGUAGE_PROFICIENCY_CLAIMS)[number];

export interface WorldLanguageBandStatus {
  status: WorldLanguageAuthoringState;
  /** Seeded pack ids that back an `authored` or `exposure_language_agnostic` claim; empty when `not_authored`. */
  packIds: readonly string[];
  /** Highest proficiency the band's packs claim for this language. `none` unless a pack anchors on a proficiency graph. */
  proficiencyClaim: WorldLanguageProficiencyClaim;
  /**
   * Optional subset of `packIds` that actually back `proficiencyClaim` when a
   * band carries both a proficiency-anchored pack and a reviewed grade-band
   * pack that makes no ACTFL proficiency claim. Defaults to `packIds`.
   */
  proficiencyPackIds?: readonly string[];
  /** The graph status behind the claim; drafts are servable to no one. */
  graphStatus: "reviewed" | "draft" | "none";
}

export interface SupportedWorldLanguage {
  /** BCP-47 primary language subtag. */
  code: string;
  /** English display name. */
  name: string;
  /** Endonym, for learner-facing labels. */
  nativeName: string;
  /**
   * Whether the program has decided to offer this language. Only Spanish is
   * `offered`; every other row is `pending` — a candidate, not a commitment
   * (blocker B6).
   */
  programDecision: "offered" | "pending";
  bands: Readonly<Record<WorldLanguageBandGroup, WorldLanguageBandStatus>>;
}

const NOT_AUTHORED: WorldLanguageBandStatus = Object.freeze({
  status: "not_authored",
  packIds: Object.freeze([]) as readonly string[],
  proficiencyClaim: "none",
  graphStatus: "none",
});

/**
 * PreK is exposure for whichever language the program offers in the
 * setting; the packs are language-agnostic and the same row applies to
 * every language. The `k12w5-prek-world-languages` graph was promoted to
 * reviewed with the owner's PreK approval (2026-11-08), so the band is
 * `authored` for Lingua — still claiming no proficiency level.
 */
export const PREK_EXPOSURE: WorldLanguageBandStatus = Object.freeze({
  status: "exposure_language_agnostic",
  packIds: Object.freeze(["world-languages-prek-fall-2026", "world-languages-prek-protocols-fall-2026"]) as readonly string[],
  proficiencyClaim: "pre_novice_exposure",
  graphStatus: "reviewed",
});

function notAuthoredEverywhere(): Record<WorldLanguageBandGroup, WorldLanguageBandStatus> {
  return { PRE_K: PREK_EXPOSURE, "K-2": NOT_AUTHORED, "3-5": NOT_AUTHORED, "6-8": NOT_AUTHORED, "9-12": NOT_AUTHORED };
}

function candidate(code: string, name: string, nativeName: string): SupportedWorldLanguage {
  return { code, name, nativeName, programDecision: "pending", bands: notAuthoredEverywhere() };
}

/**
 * A candidate that is also a platform locale takes its endonym from the one
 * locale registry (@aivo/i18n-contract), so the two can never spell the
 * same language differently. Only non-platform languages (ASL, Latin) name
 * themselves here.
 */
function platformLocaleCandidate(code: SupportedLocale, name: string): SupportedWorldLanguage {
  return candidate(code, name, LOCALE_NATIVE_NAMES[code]);
}

/**
 * Spanish is the only language with authored content. The K, 3-5, 6-8
 * objective-loop and 9-12 packs are Spanish-starter content on reviewed graphs
 * that do not anchor on a proficiency graph, so they claim `none`; only the
 * novice-low pack (band 6, 6-8 group) claims ACTFL novice-low.
 */
const SPANISH: SupportedWorldLanguage = {
  code: "es",
  name: "Spanish",
  nativeName: LOCALE_NATIVE_NAMES.es,
  programDecision: "offered",
  bands: {
    PRE_K: PREK_EXPOSURE,
    "K-2": {
      status: "authored",
      packIds: [
        "world-languages-k-fall-2026",
        "world-languages-k-lessons-fall-2026",
        "world-languages-g1-lessons-fall-2026",
        "world-languages-g2-lessons-fall-2026",
      ],
      proficiencyClaim: "none",
      graphStatus: "reviewed",
    },
    "3-5": {
      status: "authored",
      packIds: [
        "world-languages-3-5-fall-2026",
        "world-languages-g3-lessons-fall-2026",
        "world-languages-g4-lessons-fall-2026",
        "world-languages-g5-lessons-fall-2026",
      ],
      proficiencyClaim: "none",
      graphStatus: "reviewed",
    },
    "6-8": {
      status: "authored",
      packIds: [
        "world-languages-novice-low-fall-2026",
        "world-languages-6-8-fall-2026",
        "world-languages-g6-lessons-fall-2026",
        "world-languages-g7-lessons-fall-2026",
        "world-languages-g8-lessons-fall-2026",
      ],
      proficiencyClaim: "actfl_novice_low",
      proficiencyPackIds: ["world-languages-novice-low-fall-2026"],
      graphStatus: "reviewed",
    },
    "9-12": {
      status: "authored",
      packIds: [
        "world-languages-9-12-fall-2026",
        "world-languages-9-12-depth-fall-2026",
        "world-languages-g9-lessons-fall-2026",
        "world-languages-g10-lessons-fall-2026",
        "world-languages-g11-lessons-fall-2026",
        "world-languages-g12-lessons-fall-2026",
      ],
      proficiencyClaim: "none",
      graphStatus: "reviewed",
    },
  },
};

/**
 * The inventory. Order: the offered language first, then candidates in the
 * order US PreK-12 programs most commonly offer them. Adding a language is
 * a program decision recorded by flipping `programDecision`; adding
 * `authored` requires a seeded pack whose title names the language.
 */
export const SUPPORTED_WORLD_LANGUAGES: readonly SupportedWorldLanguage[] = Object.freeze([
  SPANISH,
  platformLocaleCandidate("fr", "French"),
  platformLocaleCandidate("zh", "Mandarin Chinese"),
  platformLocaleCandidate("de", "German"),
  candidate("ase", "American Sign Language", "ASL"),
  platformLocaleCandidate("ar", "Arabic"),
  platformLocaleCandidate("pt", "Portuguese"),
  platformLocaleCandidate("ja", "Japanese"),
  platformLocaleCandidate("ko", "Korean"),
  candidate("la", "Latin", "Latina"),
]);

/** Every seeded pack id the inventory accounts for (authored or exposure). */
export function worldLanguageInventoryPackIds(): string[] {
  const ids = new Set<string>();
  for (const language of SUPPORTED_WORLD_LANGUAGES) {
    for (const band of WORLD_LANGUAGE_BAND_GROUPS) {
      for (const id of language.bands[band].packIds) ids.add(id);
    }
  }
  return [...ids].sort();
}

/** Read-only summary for API metadata: what is actually authored, per language. */
export interface WorldLanguageInventorySummary {
  /** Schema of this summary; bump on shape changes. */
  schemaVersion: 1;
  /** Languages the program has decided to offer (currently Spanish only). */
  offered: string[];
  /** Candidate languages listed so the gap is explicit; no content exists for them. */
  candidates: string[];
  /** The one proficiency label any pack claims, and where. */
  proficiencyClaims: Array<{ code: string; band: WorldLanguageBandGroup; claim: WorldLanguageProficiencyClaim; packIds: string[] }>;
  /** PreK: language-agnostic exposure, draft graph, claims no proficiency. */
  prek: { status: WorldLanguageAuthoringState; packIds: string[]; proficiencyClaim: WorldLanguageProficiencyClaim; graphStatus: WorldLanguageBandStatus["graphStatus"]; note: string };
  languages: SupportedWorldLanguage[];
}

export function summarizeWorldLanguageInventory(): WorldLanguageInventorySummary {
  const proficiencyClaims: WorldLanguageInventorySummary["proficiencyClaims"] = [];
  for (const language of SUPPORTED_WORLD_LANGUAGES) {
    for (const band of WORLD_LANGUAGE_BAND_GROUPS) {
      const status = language.bands[band];
      if (status.status === "authored" && status.proficiencyClaim !== "none") {
        proficiencyClaims.push({
          code: language.code,
          band,
          claim: status.proficiencyClaim,
          packIds: [...(status.proficiencyPackIds ?? status.packIds)],
        });
      }
    }
  }
  return {
    schemaVersion: 1,
    offered: SUPPORTED_WORLD_LANGUAGES.filter((l) => l.programDecision === "offered").map((l) => l.code),
    candidates: SUPPORTED_WORLD_LANGUAGES.filter((l) => l.programDecision === "pending").map((l) => l.code),
    proficiencyClaims,
    prek: {
      status: PREK_EXPOSURE.status,
      packIds: [...PREK_EXPOSURE.packIds],
      proficiencyClaim: PREK_EXPOSURE.proficiencyClaim,
      graphStatus: PREK_EXPOSURE.graphStatus,
      note: "Pre-novice exposure for whichever target language the program offers in the setting; language-agnostic, claims no ACTFL level, never assumes a home language; draft graph pending early-childhood and world-languages specialist review.",
    },
    languages: SUPPORTED_WORLD_LANGUAGES.map((l) => ({ ...l, bands: { ...l.bands } })),
  };
}

/**
 * Cross-check used by the inventory test and available to CI: every pack id
 * the inventory cites must be a seeded world-languages pack, and every
 * seeded world-languages pack must be cited exactly once. Returns the
 * problems found (empty = consistent).
 */
export function validateWorldLanguageInventory(packs: Readonly<Record<string, ContentPack>>): string[] {
  const problems: string[] = [];
  const cited = new Map<string, number>();
  for (const language of SUPPORTED_WORLD_LANGUAGES) {
    for (const band of WORLD_LANGUAGE_BAND_GROUPS) {
      const status = language.bands[band];
      if (status.status === "not_authored" && status.packIds.length > 0) {
        problems.push(`${language.code}/${band}: not_authored but cites packs ${status.packIds.join(", ")}`);
      }
      if (status.status === "authored" && status.packIds.length === 0) {
        problems.push(`${language.code}/${band}: authored without a pack id`);
      }
      for (const id of status.packIds) {
        const pack = packs[id];
        if (!pack) {
          problems.push(`${language.code}/${band}: pack "${id}" is not in the seed registry`);
          continue;
        }
        if (pack.subject !== "world_languages") problems.push(`${language.code}/${band}: pack "${id}" is ${pack.subject}, not world_languages`);
        if (status.status === "authored" && !pack.title.includes(language.name)) {
          problems.push(`${language.code}/${band}: pack "${id}" title does not name ${language.name}: "${pack.title}"`);
        }
        if (status.status === "exposure_language_agnostic" && pack.gradeBand !== "PRE_K") {
          problems.push(`${language.code}/${band}: exposure pack "${id}" is not PRE_K`);
        }
        if (status.status !== "exposure_language_agnostic") cited.set(id, (cited.get(id) ?? 0) + 1);
      }
    }
  }
  for (const [id, pack] of Object.entries(packs)) {
    if (pack.subject !== "world_languages") continue;
    if (pack.gradeBand === "PRE_K") {
      if (!PREK_EXPOSURE.packIds.includes(id)) problems.push(`PRE_K world-languages pack "${id}" is not recorded as exposure`);
      continue;
    }
    const count = cited.get(id) ?? 0;
    if (count === 0) problems.push(`seeded world-languages pack "${id}" is missing from the inventory`);
    if (count > 1) problems.push(`seeded world-languages pack "${id}" is cited by ${count} language rows; a pack teaches one language`);
  }
  return problems;
}
