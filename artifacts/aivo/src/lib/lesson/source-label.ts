/**
 * Honest content-source labels (ADR 0014 Decisions 5/6; design board 1a,
 * docs/04-truth-conditions.md).
 *
 * A label renders ONLY from the persisted provenance enums served by the
 * backend (lesson_sessions provenance columns / baseline item source events)
 * — never from free text and never guessed. Unknown or absent provenance
 * renders NOTHING (no label is more honest than a wrong one).
 *
 * The 7 adult-facing labels (board 1a):
 *   aiGenerated          — "AI generated & safety checked"        (contentSource=generated, gates passed)
 *   aiGeneratedReviewed  — "AI generated with reviewed replacements" (regeneration after gate fail + review)
 *   reviewedBank         — "Reviewed assessment-bank item"        (bank/reviewed_bank serve)
 *   authored             — "Authored lesson"                      (authored template, no failed generation)
 *   authoredFallback     — "Emergency fallback"                   (authored serve + typed generation-failure reason)
 *   observational        — "Observational assessment"             (baselineMode=observational)
 *   paused               — "Safely paused"                        (generation required, nothing served)
 *
 * Truth rule under test: "AI generated" NEVER renders for a bank or authored
 * serve. Learner-facing surfaces get only the neutral "Made for how you
 * learn." line — no model names, no "AI" branding (learner.lesson namespace).
 */

export type SourceLabelId =
  | "aiGenerated"
  | "aiGeneratedReviewed"
  | "reviewedBank"
  | "authored"
  | "authoredFallback"
  | "observational"
  | "paused";

/** Provenance fields as served by learning-svc / assessment-svc (subset). */
export interface ContentProvenance {
  contentSource?: string | null;
  generationMode?: string | null;
  fallbackReason?: string | null;
}

/**
 * Map persisted provenance → the single truthful label id, or null when the
 * provenance is absent/unknown (render nothing).
 */
export function resolveSourceLabelId(prov: ContentProvenance | null | undefined): SourceLabelId | null {
  const source = prov?.contentSource;
  if (!source) return null;
  switch (source) {
    case "generated":
      return "aiGenerated";
    case "generated_reviewed":
      return "aiGeneratedReviewed";
    case "bank":
    case "reviewed_bank":
    case "reviewed_bank_fallback":
      return "reviewedBank";
    case "authored":
      // An authored serve that carries a generation-failure reason IS a
      // fallback — label it as one (fail toward disclosure, never toward
      // hiding a failed generation behind "Authored lesson").
      return prov?.fallbackReason ? "authoredFallback" : "authored";
    case "authored_fallback":
      return "authoredFallback";
    case "observational":
      return "observational";
    case "paused":
      return "paused";
    default:
      return null;
  }
}

/** Label ids that may NEVER carry AI wording (doc 07 banned patterns). */
export function isAiLabel(id: SourceLabelId): boolean {
  return id === "aiGenerated" || id === "aiGeneratedReviewed";
}

/**
 * Learner-facing rule: the ONLY learner-visible source line is the neutral
 * "Made for how you learn." shown when the content was generated for them.
 * Bank/authored/fallback serves show nothing at all to the learner.
 */
export function showLearnerGeneratedLine(prov: ContentProvenance | null | undefined): boolean {
  const id = resolveSourceLabelId(prov);
  return id != null && isAiLabel(id);
}

/**
 * Tolerant reader: pull provenance fields out of a backend payload (e.g. the
 * session-summary JSON) WITHOUT inventing anything — absent keys stay absent,
 * non-string values are discarded.
 */
export function readContentProvenance(obj: unknown): ContentProvenance | null {
  if (!obj || typeof obj !== "object") return null;
  const rec = obj as Record<string, unknown>;
  const pick = (k: string): string | null => (typeof rec[k] === "string" && rec[k] ? (rec[k] as string) : null);
  const contentSource = pick("contentSource");
  if (!contentSource) return null;
  return {
    contentSource,
    generationMode: pick("generationMode"),
    fallbackReason: pick("fallbackReason"),
  };
}
