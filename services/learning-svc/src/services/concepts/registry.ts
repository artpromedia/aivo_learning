/**
 * Versioned concept registry (Child-Profile Adaptive Teaching pack — B3).
 *
 * Every mapping says honestly what exists behind it: a reviewed or draft
 * content bundle, or nothing yet (`contentBundleId: null`). A sense without
 * content still matters — it is what lets "cells" be disambiguated instead
 * of silently resolved to the only sense that happens to have a lesson.
 *
 * Objective references are ILLUSTRATIVE unless an authorized curriculum
 * binds them: a concept request never claims a school's standard.
 *
 * The draft-content policy decides whether a `draft_pending_review` bundle
 * may serve: `AIVO_DRAFT_CONCEPT_CONTENT=allow|deny`; unset → deny in
 * production, allow elsewhere (synthetic/dev learners). An invalid value
 * denies (fail closed) — a typo can never put unreviewed content in front
 * of a child.
 */
import type { ConceptMapping, ConceptRegistry } from "@aivo/pedagogy";
import { effectiveReviewStatus } from "../content-review/status.js";
import { CELLS_TARGET_SKILL_ID, SCIENCE_CELLS_BUNDLE } from "./science-cells-bundle.js";
import {
  ECOSYSTEMS_CONCEPT_ID,
  ECOSYSTEMS_PREREQ_SKILL_ID,
  ECOSYSTEMS_TARGET_SKILL_ID,
  SCIENCE_ECOSYSTEMS_BUNDLE,
} from "./science-ecosystems-bundle.js";
import type { ConceptCatalogEntry, ConceptContentBundle } from "./types.js";

export const CONCEPT_REGISTRY_VERSION = "concept-registry/2026-11-18.1";

const CELLS: ConceptMapping = {
  conceptId: "science.cells.plant-animal",
  version: "1",
  label: "Plant and animal cells",
  subjectKey: "science",
  aliases: [
    "plant and animal cells",
    "animal and plant cells",
    "plant cells",
    "animal cells",
    "plant cell",
    "animal cell",
    "cell membrane",
    "cell wall",
    "cell parts",
    "parts of a cell",
    "organelles",
    "cell biology",
  ],
  ambiguousStems: ["cell", "cells"],
  qualifiers: ["plant", "plants", "animal", "animals", "living", "biology", "organism", "organisms", "nucleus", "mitochondria", "chloroplast", "chloroplasts", "microscope", "body"],
  clarificationLabel: "Cells in living things (plants and animals)",
  objectiveRefs: [{ framework: "NGSS", code: "MS-LS1-2", gradeBand: "6-8", applicability: "illustrative" }],
  skillIds: [CELLS_TARGET_SKILL_ID, "ngss.MS-LS1-1.g6"],
  contentBundleId: SCIENCE_CELLS_BUNDLE.bundleId,
  reviewStatus: "draft_pending_review",
};

const BATTERY_CELLS: ConceptMapping = {
  conceptId: "science.electricity.battery-cells",
  version: "1",
  label: "Battery cells and circuits",
  subjectKey: "science",
  aliases: ["battery cells", "electric cells", "electrochemical cells", "dry cell", "solar cells"],
  ambiguousStems: ["cell", "cells"],
  qualifiers: ["battery", "batteries", "electric", "electricity", "circuit", "voltage", "solar"],
  clarificationLabel: "Cells in a battery or circuit",
  objectiveRefs: [],
  skillIds: [],
  contentBundleId: null,
  reviewStatus: "draft_pending_review",
};

const SPREADSHEET_CELLS: ConceptMapping = {
  conceptId: "coding.spreadsheets.cells",
  version: "1",
  label: "Spreadsheet cells and formulas",
  subjectKey: "coding",
  aliases: ["spreadsheet cells", "spreadsheet cell", "cell reference", "cell references"],
  ambiguousStems: ["cell", "cells"],
  qualifiers: ["spreadsheet", "spreadsheets", "excel", "sheets", "formula", "formulas", "column", "row"],
  clarificationLabel: "Boxes in a spreadsheet",
  objectiveRefs: [],
  skillIds: [],
  contentBundleId: null,
  reviewStatus: "draft_pending_review",
};

/**
 * A second, unrelated science concept mapped onto an existing graph node
 * with NO bundle: proves intake → planner focus works without a
 * concept-specific code path (and that "no content" is reported, not faked).
 */
const PHOTOSYNTHESIS: ConceptMapping = {
  conceptId: "science.photosynthesis",
  version: "1",
  label: "Photosynthesis",
  subjectKey: "science",
  aliases: ["photosynthesis", "how plants make food", "plants make food"],
  clarificationLabel: "How plants make food from light",
  objectiveRefs: [{ framework: "NGSS", code: "HS-LS1-5", gradeBand: "9-12", applicability: "illustrative" }],
  skillIds: ["ngss.HS-LS1-5"],
  contentBundleId: null,
  reviewStatus: "draft_pending_review",
};

const ECOSYSTEMS_MATTER_ENERGY: ConceptMapping = {
  conceptId: ECOSYSTEMS_CONCEPT_ID,
  version: "1",
  label: "Matter cycling and energy flow in ecosystems",
  subjectKey: "science",
  aliases: [
    "ecosystem matter and energy",
    "matter cycling in ecosystems",
    "energy flow in ecosystems",
    "food web matter and energy",
  ],
  clarificationLabel: "How matter cycles and energy flows through ecosystems",
  objectiveRefs: [{ framework: "NGSS", code: "MS-LS2-3", gradeBand: "6-8", applicability: "illustrative" }],
  skillIds: [ECOSYSTEMS_TARGET_SKILL_ID, ECOSYSTEMS_PREREQ_SKILL_ID],
  contentBundleId: SCIENCE_ECOSYSTEMS_BUNDLE.bundleId,
  reviewStatus: "draft_pending_review",
};

export const CONCEPT_BUNDLES: readonly ConceptContentBundle[] = [
  SCIENCE_CELLS_BUNDLE,
  SCIENCE_ECOSYSTEMS_BUNDLE,
];

export const CONCEPT_REGISTRY: ConceptRegistry = {
  version: CONCEPT_REGISTRY_VERSION,
  concepts: [CELLS, BATTERY_CELLS, SPREADSHEET_CELLS, PHOTOSYNTHESIS, ECOSYSTEMS_MATTER_ENERGY],
};

export function conceptCatalogEntry(conceptId: string): ConceptCatalogEntry | null {
  const mapping = CONCEPT_REGISTRY.concepts.find((c) => c.conceptId === conceptId);
  if (!mapping) return null;
  const bundle = mapping.contentBundleId ? (CONCEPT_BUNDLES.find((b) => b.bundleId === mapping.contentBundleId) ?? null) : null;
  return { mapping, bundle };
}

export function conceptBundleById(bundleId: string): ConceptContentBundle | null {
  return CONCEPT_BUNDLES.find((b) => b.bundleId === bundleId) ?? null;
}

/**
 * Resolve a concept bundle's effective review status against human review
 * records (`learning_content_reviews`) bound to the bundle's current digest.
 * Unreviewed or digest-mismatched bundles remain `draft_pending_review`.
 */
export async function resolveEffectiveConceptBundle(
  db: unknown,
  bundle: ConceptContentBundle,
): Promise<ConceptContentBundle> {
  if (bundle.reviewStatus === "reviewed") return bundle;
  if (!db) return bundle;
  try {
    const status = await effectiveReviewStatus(db, "concept_bundle", bundle.bundleId);
    if (status === "reviewed") {
      return { ...bundle, reviewStatus: "reviewed" };
    }
  } catch {
    // Unreadable review table fails closed to static draft status.
  }
  return bundle;
}

export const DRAFT_CONCEPT_CONTENT_ENV = "AIVO_DRAFT_CONCEPT_CONTENT";

export type DraftContentDecision =
  | { serve: true; reason: "reviewed" | "draft_allowed" }
  | { serve: false; reason: "draft_denied" | "draft_policy_invalid" };

export function draftContentDecision(
  bundle: Pick<ConceptContentBundle, "reviewStatus">,
  env: Record<string, string | undefined> = process.env,
): DraftContentDecision {
  if (bundle.reviewStatus === "reviewed") return { serve: true, reason: "reviewed" };
  const raw = String(env[DRAFT_CONCEPT_CONTENT_ENV] ?? "").trim().toLowerCase();
  if (raw === "allow") return { serve: true, reason: "draft_allowed" };
  if (raw === "deny") return { serve: false, reason: "draft_denied" };
  if (raw !== "") return { serve: false, reason: "draft_policy_invalid" };
  return env.NODE_ENV === "production" ? { serve: false, reason: "draft_denied" } : { serve: true, reason: "draft_allowed" };
}
