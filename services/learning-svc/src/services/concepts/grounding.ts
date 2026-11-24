/**
 * A concept bundle's reviewed content as GROUNDING for a generated lesson
 * (order CR-E: "all lessons are LLM generated based on the learner's learning
 * profile"; the bundle's reviewed content "may be used as grounding and
 * source material for generation ... not served as the lesson").
 *
 * Under `llm_required` a concept request is answered with a GENERATED lesson
 * for the concept's target skill. The bundle's own lesson template is not
 * served. What the bundle contributes is what its reviewers established: the
 * distinctions a simplification may never drop, the accurate statement that
 * corrects each known misconception, and the glossary. Those lines are sent
 * to the generator as quoted source material, under the bundle's pinned
 * source id and digest, so the generated lesson's cache key and grounding
 * receipt name exactly the reviewed content it was written from.
 *
 * What is NOT sent: the bundle's items, choices, answer keys, fresh checks,
 * delayed-review forms, rubrics and scoring guides. A generated lesson writes
 * its own tasks; it does not copy a reviewed item (which would also spend the
 * bundle's unexposed checks).
 *
 * The text is reviewed AIVO content, not learner data.
 */
import type { ConceptContentBundle } from "./types.js";

/** One line of reviewed source material forwarded to the generator. */
export interface GenerationSourceMaterial {
  /** The pinned source the line comes from (`BundleSourcePin.sourceId`). */
  sourceId: string;
  /** What kind of line it is. A closed set. */
  label: "essential distinction" | "accurate statement" | "term";
  text: string;
}

/**
 * The lesson-shell prompt is already large for the owned model's input bound
 * (see the runbook's "What still stands" list), so the material is small:
 * the distinctions first, then corrections, then glossary terms, until a cap
 * is reached.
 */
export const CONCEPT_GROUNDING_LIMITS = { maxLines: 12, maxLineChars: 200, maxTotalChars: 1600 } as const;

function oneLine(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, CONCEPT_GROUNDING_LIMITS.maxLineChars);
}

/**
 * The bundle's grounding lines, in a fixed order. Empty when the bundle pins
 * no authored source (nothing to attribute the lines to).
 */
export function conceptBundleGroundingMaterials(bundle: ConceptContentBundle): GenerationSourceMaterial[] {
  const pin = bundle.sources.find((source) => source.kind === "authored_bundle");
  if (!pin) return [];
  const candidates: Array<Omit<GenerationSourceMaterial, "sourceId">> = [
    ...bundle.essentialDistinctions.map((text) => ({ label: "essential distinction" as const, text })),
    ...bundle.misconceptions.map((m) => ({ label: "accurate statement" as const, text: m.correction })),
    ...Object.entries(bundle.glossary).map(([term, definition]) => ({ label: "term" as const, text: `${term}: ${definition}` })),
  ];
  const out: GenerationSourceMaterial[] = [];
  let total = 0;
  for (const candidate of candidates) {
    const text = oneLine(candidate.text);
    if (!text || out.some((line) => line.text === text)) continue;
    if (out.length >= CONCEPT_GROUNDING_LIMITS.maxLines || total + text.length > CONCEPT_GROUNDING_LIMITS.maxTotalChars) break;
    out.push({ sourceId: pin.sourceId, label: candidate.label, text });
    total += text.length;
  }
  return out;
}
