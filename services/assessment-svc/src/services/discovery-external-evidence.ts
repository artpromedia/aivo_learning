/**
 * Governed external evidence the four-area Discovery coverage evaluator reads
 * for the sections that have no learner task in `discovery-coverage/1` — today
 * only Speech (contract §6, §9 Q6).
 *
 * The ONLY governed Speech source in the schema is a `baseline_requirements`
 * row (evidence_type `therapist_assessment`, discipline `speech`) satisfied by a
 * non-invalidated `baseline_requirement_evidence_links` row. There is no landed
 * producer that reads the therapist assessment's OWN sufficiency (that arrives
 * with the `speech_profile` column, migration 0300), so a satisfied requirement
 * is reported CONSERVATIVELY as `provisional` — never `sufficient` from a link
 * alone. A required-but-unsatisfied Speech requirement is `pending_requirement`
 * (coverage `deferred`, `awaiting_external_evidence`); no Speech requirement at
 * all yields NO external evidence (coverage `unsupported`).
 *
 * Reads only the learner's own governed requirement rows — no learner content,
 * no θ, tenant-scoped by the caller's learner lookup.
 */
import { and, eq, isNull } from "drizzle-orm";
import { baselineRequirements, baselineRequirementEvidenceLinks } from "@aivo/db";
import type { ExternalSpeechEvidence } from "./discovery-coverage-evaluator.js";

const SPEECH_DISCIPLINE = "speech";
const THERAPIST_ASSESSMENT = "therapist_assessment";

/**
 * Resolve the learner's governed Speech evidence into the evaluator's typed
 * input. Returns `[]` when the learner has no Speech requirement (Speech is then
 * `unsupported`, its honest state until reviewed Speech content or a governed
 * SLP measure exists).
 */
export async function loadSpeechExternalEvidence(
  db: any,
  learnerId: string,
): Promise<ExternalSpeechEvidence[]> {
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
