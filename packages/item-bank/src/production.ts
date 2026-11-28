/**
 * Production item-bank loader (Sprint 3).
 *
 * Centralises access to the four production seed banks
 * (math / ela / science / writing) so callers — apps/web-v2/lib/db/seed.ts,
 * services/assessment-svc, the validate script — never reach into
 * individual seed files. Anything that depends on production items
 * should import from this module.
 *
 * Fixtures (`packages/item-bank/fixtures/**`) remain available for
 * tests / Storybook / lesson-player smoke; they are intentionally NOT
 * surfaced here so production code paths cannot accidentally consume
 * them.
 */
import type { Item, ItemBank } from "./types.js";
import { MATH_PRODUCTION_ITEMS } from "./seed-math.js";
import { ELA_PRODUCTION_ITEMS } from "./seed-ela.js";
import { SCIENCE_PRODUCTION_ITEMS } from "./seed-science.js";
import { WRITING_PRODUCTION_ITEMS } from "./seed-writing.js";
import { SEL_PRODUCTION_ITEMS } from "./seed-sel.js";
import { SPEECH_PRODUCTION_ITEMS } from "./seed-speech.js";
import { EXECUTIVE_FUNCTION_PRODUCTION_ITEMS } from "./seed-executive-function.js";
import { LIFE_SKILLS_PRODUCTION_ITEMS } from "./seed-life-skills.js";
import {
  CODING_PRODUCTION_ITEMS,
  CREATIVE_ARTS_PRODUCTION_ITEMS,
  GEOGRAPHY_PRODUCTION_ITEMS,
  MUSIC_PRODUCTION_ITEMS,
  PE_HEALTH_PRODUCTION_ITEMS,
  SOCIAL_STUDIES_PRODUCTION_ITEMS,
  STEM_ENGINEERING_PRODUCTION_ITEMS,
  WORLD_LANGUAGES_PRODUCTION_ITEMS,
} from "./seed-expansion-subjects.js";
import { PREK_FOUNDATION_ITEMS } from "./seed-prek-foundations.js";
import { PREK_K12_5_ITEMS } from "./seed-prek-k12-5.js";
// K-12 completion program: hand-authored per-band depth items layered
// over the expansion-subject baselines so every K-12 band clears the
// honest-coverage bar (>=3 active items) with distinct, band-true items.
import { SOCIAL_STUDIES_DEPTH_ITEMS } from "./seed-social-studies-depth.js";
import { CODING_DEPTH_ITEMS } from "./seed-coding-depth.js";
import { GEOGRAPHY_DEPTH_ITEMS } from "./seed-geography-depth.js";
import { MUSIC_DEPTH_ITEMS } from "./seed-music-depth.js";
import { PE_HEALTH_DEPTH_ITEMS } from "./seed-pe-health-depth.js";
import { WORLD_LANGUAGES_DEPTH_ITEMS } from "./seed-world-languages-depth.js";
import { STEM_ENGINEERING_DEPTH_ITEMS } from "./seed-stem-engineering-depth.js";
import { CREATIVE_ARTS_DEPTH_ITEMS } from "./seed-creative-arts-depth.js";
import { IMPORTED_PRODUCTION_ITEMS } from "./imported-items.js";
import { enrichItemForWs3 } from "./k2-choice-media.js";

export type RequiredSubjectSlug =
  | "math"
  | "ela"
  | "science"
  | "writing"
  | "sel"
  | "speech"
  | "executive_function"
  | "life_skills"
  | "creative_arts"
  | "social_studies"
  | "world_languages"
  | "coding"
  | "geography"
  | "music"
  | "pe_health"
  | "stem_engineering";

/** Items landed via `pnpm item-bank:import` (Sprint 05 — the import CLI
 *  persists for real; see cli/file-persist.ts). Merged per subject below. */
function importedFor(subject: RequiredSubjectSlug): Item[] {
  return IMPORTED_PRODUCTION_ITEMS.filter((entry) => entry.subject === subject).map(
    (entry) => entry.item as Item,
  );
}

function withWs3Media(items: readonly Item[]): readonly Item[] {
  return items.map(enrichItemForWs3);
}

const SUBJECT_ITEMS: Record<RequiredSubjectSlug, readonly Item[]> = {
  math: withWs3Media([...PREK_FOUNDATION_ITEMS.math, ...PREK_K12_5_ITEMS.math, ...MATH_PRODUCTION_ITEMS, ...importedFor("math")]),
  ela: withWs3Media([...PREK_FOUNDATION_ITEMS.ela, ...PREK_K12_5_ITEMS.ela, ...ELA_PRODUCTION_ITEMS, ...importedFor("ela")]),
  science: withWs3Media([...PREK_FOUNDATION_ITEMS.science, ...PREK_K12_5_ITEMS.science, ...SCIENCE_PRODUCTION_ITEMS, ...importedFor("science")]),
  writing: withWs3Media([...PREK_FOUNDATION_ITEMS.writing, ...PREK_K12_5_ITEMS.writing, ...WRITING_PRODUCTION_ITEMS, ...importedFor("writing")]),
  sel: withWs3Media([...PREK_FOUNDATION_ITEMS.sel, ...PREK_K12_5_ITEMS.sel, ...SEL_PRODUCTION_ITEMS, ...importedFor("sel")]),
  speech: withWs3Media([...PREK_FOUNDATION_ITEMS.speech, ...PREK_K12_5_ITEMS.speech, ...SPEECH_PRODUCTION_ITEMS, ...importedFor("speech")]),
  executive_function: withWs3Media([
    ...PREK_FOUNDATION_ITEMS.executive_function, ...PREK_K12_5_ITEMS.executive_function,
    ...EXECUTIVE_FUNCTION_PRODUCTION_ITEMS,
    ...importedFor("executive_function"),
  ]),
  life_skills: withWs3Media([...PREK_FOUNDATION_ITEMS.life_skills, ...PREK_K12_5_ITEMS.life_skills, ...LIFE_SKILLS_PRODUCTION_ITEMS, ...importedFor("life_skills")]),
  creative_arts: withWs3Media([...PREK_FOUNDATION_ITEMS.creative_arts, ...PREK_K12_5_ITEMS.creative_arts, ...CREATIVE_ARTS_PRODUCTION_ITEMS, ...CREATIVE_ARTS_DEPTH_ITEMS, ...importedFor("creative_arts")]),
  social_studies: withWs3Media([...PREK_FOUNDATION_ITEMS.social_studies, ...PREK_K12_5_ITEMS.social_studies, ...SOCIAL_STUDIES_PRODUCTION_ITEMS, ...SOCIAL_STUDIES_DEPTH_ITEMS, ...importedFor("social_studies")]),
  world_languages: withWs3Media([...PREK_FOUNDATION_ITEMS.world_languages, ...PREK_K12_5_ITEMS.world_languages, ...WORLD_LANGUAGES_PRODUCTION_ITEMS, ...WORLD_LANGUAGES_DEPTH_ITEMS, ...importedFor("world_languages")]),
  coding: withWs3Media([...PREK_FOUNDATION_ITEMS.coding, ...PREK_K12_5_ITEMS.coding, ...CODING_PRODUCTION_ITEMS, ...CODING_DEPTH_ITEMS, ...importedFor("coding")]),
  geography: withWs3Media([...PREK_FOUNDATION_ITEMS.geography, ...PREK_K12_5_ITEMS.geography, ...GEOGRAPHY_PRODUCTION_ITEMS, ...GEOGRAPHY_DEPTH_ITEMS, ...importedFor("geography")]),
  music: withWs3Media([...PREK_FOUNDATION_ITEMS.music, ...PREK_K12_5_ITEMS.music, ...MUSIC_PRODUCTION_ITEMS, ...MUSIC_DEPTH_ITEMS, ...importedFor("music")]),
  pe_health: withWs3Media([...PREK_FOUNDATION_ITEMS.pe_health, ...PREK_K12_5_ITEMS.pe_health, ...PE_HEALTH_PRODUCTION_ITEMS, ...PE_HEALTH_DEPTH_ITEMS, ...importedFor("pe_health")]),
  stem_engineering: withWs3Media([...PREK_FOUNDATION_ITEMS.stem_engineering, ...PREK_K12_5_ITEMS.stem_engineering, ...STEM_ENGINEERING_PRODUCTION_ITEMS, ...STEM_ENGINEERING_DEPTH_ITEMS, ...importedFor("stem_engineering")]),
};

/** Default defect budget for production banks — auto-retire variants
 *  that accumulate 5 defect reports without manual intervention. */
const DEFAULT_DEFECT_BUDGET = 5;

/** All production items across the four required subjects. */
export function getAllProductionItems(): Item[] {
  return Object.values(SUBJECT_ITEMS).flatMap((items) => [...items]);
}

/** Items for one required subject. */
export function getProductionItemsForSubject(subject: RequiredSubjectSlug): readonly Item[] {
  return SUBJECT_ITEMS[subject];
}

/** Construct an ItemBank wrapper for one required subject. */
export function getProductionBankForSubject(
  subject: RequiredSubjectSlug,
  defectBudget: number = DEFAULT_DEFECT_BUDGET,
): ItemBank {
  return {
    id: `prod-${subject}-2026`,
    schemaVersion: 1,
    items: [...SUBJECT_ITEMS[subject]],
    defectBudget,
  };
}

/** A single combined production bank across all required subjects. */
export function getCombinedProductionBank(defectBudget: number = DEFAULT_DEFECT_BUDGET): ItemBank {
  return {
    id: "prod-required-subjects-2026",
    schemaVersion: 1,
    items: getAllProductionItems(),
    defectBudget,
  };
}

/** Item counts per required subject — used by the validate script and
 *  the curriculum-coverage gate for fast sanity checks. */
export function getProductionItemCounts(): Record<RequiredSubjectSlug, number> {
  return Object.fromEntries(
    Object.entries(SUBJECT_ITEMS).map(([subject, items]) => [subject, items.length]),
  ) as Record<RequiredSubjectSlug, number>;
}
