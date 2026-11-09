/**
 * Typed Prior Written Notice builder (pure domain core).
 *
 * Replaces generic PWN generation: narrative text derives ONLY from the
 * typed fields of `IepPriorWrittenNotice`. AI drafting in `pwn_drafting`
 * mode receives these fields and nothing else; a required empty field
 * blocks narrative release and issuance; issuance additionally requires an
 * authorized human author and reviewer countersign (enforced at the route +
 * store layers; validated again here, fail-closed).
 */

import type { IepPriorWrittenNotice } from "@aivo/iep-contracts";

/** Required-field checklist mirroring FB-PWN-CONTENT (34 C.F.R. §300.503(b)). */
export function pwnBlockingIssues(pwn: IepPriorWrittenNotice): string[] {
  const issues: string[] = [];
  if (!pwn.action?.description?.trim()) issues.push("pwn-missing:action.description");
  if (!pwn.explanation?.trim()) issues.push("pwn-missing:explanation");
  if (!pwn.evidenceReliedUpon?.length) issues.push("pwn-missing:evidenceReliedUpon");
  if (!pwn.proceduralSafeguardsStatement?.trim()) {
    issues.push("pwn-missing:proceduralSafeguardsStatement");
  }
  if (!pwn.assistanceResources?.length) issues.push("pwn-missing:assistanceResources");
  if (
    !pwn.optionsConsidered?.length ||
    pwn.optionsConsidered.some((o) => !o.option?.trim() || !o.rejectedReason?.trim())
  ) {
    issues.push("pwn-missing:optionsConsidered");
  }
  if (!pwn.issuingAgency?.trim()) issues.push("pwn-missing:issuingAgency");
  if (!pwn.language?.trim()) issues.push("pwn-missing:language");
  if (!pwn.authorId?.trim()) issues.push("pwn-missing:authorId");
  return issues;
}

/** Issuance additionally requires the reviewer countersign. */
export function pwnIssuanceIssues(pwn: IepPriorWrittenNotice): string[] {
  const issues = pwnBlockingIssues(pwn);
  if (!pwn.reviewerId?.trim()) issues.push("pwn-missing:reviewerId");
  if (!pwn.reviewerCountersignedAt) issues.push("pwn-missing:reviewerCountersignedAt");
  return issues;
}

/**
 * Deterministic narrative assembled verbatim from typed facts. Serves as the
 * model-free fallback AND as the grounding text a model draft is diffed
 * against — a model narrative introducing facts absent from the typed fields
 * fails review. Returns null while any required field is empty (callers
 * surface `pwnBlockingIssues` instead; nothing is ever padded).
 */
export function deterministicPwnNarrative(pwn: IepPriorWrittenNotice): string | null {
  if (pwnBlockingIssues(pwn).length > 0) return null;
  const verb = pwn.action.kind === "proposed" ? "proposes" : "refuses";
  const options = pwn.optionsConsidered
    .map((o) => `- ${o.option} — not selected because: ${o.rejectedReason}`)
    .join("\n");
  const resources = pwn.assistanceResources.map((r) => `- ${r}`).join("\n");
  const parts = [
    `${pwn.issuingAgency} ${verb} the following action: ${pwn.action.description}`,
    `Why: ${pwn.explanation}`,
    `This decision relies on ${pwn.evidenceReliedUpon.length} evaluation(s), assessment(s), record(s), or report(s), each listed with this notice.`,
    `Other options considered:\n${options}`,
    pwn.otherRelevantFactors?.trim()
      ? `Other relevant factors: ${pwn.otherRelevantFactors}`
      : null,
    `Your protections: ${pwn.proceduralSafeguardsStatement}`,
    `Help understanding this notice:\n${resources}`,
    pwn.effectiveDate ? `Effective date: ${pwn.effectiveDate}` : null,
  ].filter((p): p is string => p !== null);
  return parts.join("\n\n");
}
