/**
 * Governed external evidence the four-area Discovery coverage evaluator reads
 * for the sections that have no learner task in `discovery-coverage/1` — today
 * only Speech (contract §6, §9 Q6).
 *
 * The governed Speech source is the learner's own `therapist_assessments` row
 * with `therapy_discipline='speech'` (the SLP source, migration 0300). Its OWN
 * sufficiency is now read (via the Speech/SEL producer): a completed, renderable
 * assessment is `sufficient`, a present-but-not-yet-renderable one `provisional`
 * (contract §6, §9 P0300). Before the producer landed a satisfied requirement
 * was reported conservatively as `provisional`; that requirement-set path stays
 * as the fallback when no direct assessment is found — a `baseline_requirements`
 * row (evidence_type `therapist_assessment`, discipline `speech`) satisfied by a
 * non-invalidated `baseline_requirement_evidence_links` row → `provisional`; a
 * required-but-unsatisfied Speech requirement → `pending_requirement` (coverage
 * `deferred`, `awaiting_external_evidence`); nothing at all → NO external
 * evidence (coverage `unsupported`).
 *
 * Reads only the learner's own governed rows — no learner content, no θ,
 * tenant-scoped by the caller's learner lookup.
 */
import { and, eq, isNull } from "drizzle-orm";
import { baselineRequirements, baselineRequirementEvidenceLinks } from "@aivo/db";
import type { ExternalSpeechEvidence } from "./discovery-coverage-evaluator.js";
import { loadGovernedSpeechAssessment, speechCoverageEvidence } from "./speech-sel-producer.js";

const SPEECH_DISCIPLINE = "speech";
const THERAPIST_ASSESSMENT = "therapist_assessment";

/**
 * Resolve the learner's governed Speech evidence into the evaluator's typed
 * input. The direct SLP assessment (its own sufficiency, migration 0300) wins;
 * absent one, the requirement-set path decides `pending_requirement` / `[]`.
 * Returns `[]` when the learner has no Speech evidence at all (Speech is then
 * `unsupported`, its honest state until a governed SLP measure exists).
 */
export async function loadSpeechExternalEvidence(
  db: any,
  learnerId: string,
): Promise<ExternalSpeechEvidence[]> {
  // The governed SLP source: the learner's own speech therapist assessment,
  // read for its own sufficiency (a completed, renderable assessment →
  // sufficient; a present-but-not-renderable one → provisional).
  const speech = await loadGovernedSpeechAssessment(db, learnerId);
  if (speech) return speechCoverageEvidence(speech);

  // No direct assessment: fall back to the requirement-set path (unchanged) —
  // a satisfied requirement is provisional, a required-unsatisfied one defers.
  const reqs = await db
    .select({ id: baselineRequirements.id, required: baselineRequirements.required, waivedAt: baselineRequirements.waivedAt })
    .from(baselineRequirements)
    .where(
      and(
        eq(baselineRequirements.learnerId, learnerId),
        eq(baselineRequirements.evidenceType, THERAPIST_ASSESSMENT),
        eq(baselineRequirements.discipline, SPEECH_DISCIPLINE),
      ),
    );
  if (reqs.length === 0) return [];

  let sawPendingRequired = false;
  for (const req of reqs) {
    if (req.waivedAt != null) continue; // a waived requirement neither governs nor defers
    // A satisfying link is validated and not invalidated.
    const [link] = await db
      .select({ id: baselineRequirementEvidenceLinks.id })
      .from(baselineRequirementEvidenceLinks)
      .where(
        and(
          eq(baselineRequirementEvidenceLinks.requirementId, req.id),
          isNull(baselineRequirementEvidenceLinks.invalidatedAt),
        ),
      )
      .limit(1);
    if (link) {
      // Governed evidence exists. Conservative sufficiency until a producer
      // reads the therapist assessment's own record (migration 0300).
      return [{ area: "speech", status: "governed", sufficiency: "provisional" }];
    }
    if (req.required) sawPendingRequired = true;
  }
  return sawPendingRequired ? [{ area: "speech", status: "pending_requirement" }] : [];
}
