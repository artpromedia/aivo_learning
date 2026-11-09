/**
 * COPPA pre-collection gates (M06). The adaptive baseline collects the
 * CHILD's own responses through the assessment service, and consent must be
 * verified BEFORE that processing — not at the review screen afterwards. The
 * BFF proxy stays generic; this small declarative table names the child-data
 * write paths that require an active guardian consent for the addressed
 * learner. Reads and adult-only paths are not listed. Lives outside the
 * route file because Next.js route modules may only export handlers.
 */
const CHILD_DATA_CONSENT_GATES: Array<{ svc: string; pattern: RegExp }> = [
  // assessment-svc adaptive baseline: start/respond/skip/finalize all carry
  // or elicit the child's answers. Segment 1 is the learnerId only on start;
  // respond/skip/finalize address the session, whose start was gated.
  { svc: "assessment", pattern: /^api\/baseline\/([^/]+)\/start$/ },
];

/** The learnerId a gated child-data path addresses, or null when ungated. */
export function childDataGateLearnerId(svc: string, segments: string[]): string | null {
  const joined = segments.join("/");
  for (const gate of CHILD_DATA_CONSENT_GATES) {
    if (gate.svc !== svc) continue;
    const match = joined.match(gate.pattern);
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
}
