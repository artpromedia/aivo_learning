import { describe, expect, it } from "vitest";
import { LOCALE_NATIVE_NAMES, isSupportedLocale } from "@aivo/i18n-contract";
import {
  PREK_EXPOSURE,
  SEEDED_PACKS,
  SUPPORTED_WORLD_LANGUAGES,
  WORLD_LANGUAGE_BAND_GROUPS,
  summarizeWorldLanguageInventory,
  validateWorldLanguageInventory,
  worldLanguageInventoryPackIds,
} from "../index.js";

/**
 * K12-5 B09 / blocker B6: the supported-language inventory is a checkable
 * claim, not prose. Every `authored` cell names a seeded world-languages
 * pack whose title names the language; every seeded world-languages pack
 * appears exactly once; Spanish is the only offered language; PreK is
 * language-agnostic exposure that claims no proficiency.
 */
describe("world-languages supported-language inventory", () => {
  it("names every platform-locale language with the locale registry's endonym", () => {
    const platform = SUPPORTED_WORLD_LANGUAGES.filter((l) => isSupportedLocale(l.code));
    expect(platform.map((l) => l.code).sort()).toEqual(["ar", "de", "es", "fr", "ja", "ko", "pt", "zh"]);
    for (const language of platform) {
      expect(language.nativeName, language.code).toBe(LOCALE_NATIVE_NAMES[language.code as keyof typeof LOCALE_NATIVE_NAMES]);
    }
  });

  it("is consistent with the seed registry", () => {
    expect(validateWorldLanguageInventory(SEEDED_PACKS)).toEqual([]);
  });

  it("Spanish is the only offered language and the only one with authored content", () => {
    const offered = SUPPORTED_WORLD_LANGUAGES.filter((l) => l.programDecision === "offered");
    expect(offered.map((l) => l.code)).toEqual(["es"]);
    for (const language of SUPPORTED_WORLD_LANGUAGES) {
      for (const band of WORLD_LANGUAGE_BAND_GROUPS) {
        const cell = language.bands[band];
        if (language.code !== "es" && band !== "PRE_K") {
          expect(cell.status, `${language.code}/${band}`).toBe("not_authored");
          expect(cell.packIds).toEqual([]);
          expect(cell.proficiencyClaim).toBe("none");
        }
      }
    }
  });

  it("claims ACTFL novice-low for Spanish at 6-8 only, and nothing higher anywhere", () => {
    const summary = summarizeWorldLanguageInventory();
    expect(summary.proficiencyClaims).toEqual([
      { code: "es", band: "6-8", claim: "actfl_novice_low", packIds: ["world-languages-novice-low-fall-2026"] },
    ]);
    for (const language of SUPPORTED_WORLD_LANGUAGES) {
      for (const band of WORLD_LANGUAGE_BAND_GROUPS) {
        expect(["none", "pre_novice_exposure", "actfl_novice_low"]).toContain(language.bands[band].proficiencyClaim);
      }
    }
  });

  it("PreK is language-agnostic exposure on the reviewed PreK graph for every language", () => {
    for (const language of SUPPORTED_WORLD_LANGUAGES) {
      expect(language.bands.PRE_K).toBe(PREK_EXPOSURE);
    }
    expect(PREK_EXPOSURE.status).toBe("exposure_language_agnostic");
    expect(PREK_EXPOSURE.proficiencyClaim).toBe("pre_novice_exposure");
    expect(PREK_EXPOSURE.graphStatus).toBe("reviewed");
    const pack = SEEDED_PACKS["world-languages-prek-fall-2026"]!;
    expect(pack.gradeBand).toBe("PRE_K");
    // The owner-approved exposure pack may use a language as a worked example
    // (its prompts say "Spanish example: ..."); the title and every learner-facing
    // prompt must still claim no ACTFL level and no novice proficiency.
    const text = [pack.title, ...pack.activities.flatMap((a) => [a.prompt, ...Object.values(a.adaptations?.variants ?? {}).map((v) => v?.prompt ?? "")])].join(" ");
    expect(pack.title).not.toMatch(/ACTFL|novice|proficien/i);
    expect(text.replace(/pre-novice/gi, "")).not.toMatch(/ACTFL|novice/i);
    expect(text).not.toMatch(/proficien/i);
  });

  it("accounts for every seeded world-languages pack", () => {
    const seeded = Object.values(SEEDED_PACKS).filter((p) => p.subject === "world_languages").map((p) => p.id).sort();
    expect(worldLanguageInventoryPackIds()).toEqual(seeded);
  });

  it("the summary is serialisable read-only metadata", () => {
    const summary = summarizeWorldLanguageInventory();
    expect(summary.schemaVersion).toBe(1);
    expect(summary.offered).toEqual(["es"]);
    expect(summary.candidates.length).toBe(SUPPORTED_WORLD_LANGUAGES.length - 1);
    expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
  });
});
