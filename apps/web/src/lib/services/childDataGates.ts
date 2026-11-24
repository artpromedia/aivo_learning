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
  { svc: "assessment", pattern: /^api\/discovery\/([^/]+)\/(?:start|answer|pause)$/ },
  // assessment-svc adaptive baseline. EVERY discovery write is gated, not just
  // the start: start and resume open or re-serve the child's items, respond
  // (and skip) carry the child's answers, pause writes the run's state, and
  // finalize derives the profile from those answers. Each one names the
  // learner in the path (/api/baseline/:learnerId/<write>).
  //
  // Only `start` used to be listed, on the claim that the later writes
  // "address the session, whose start was gated" — so a guardian's withdrawal
  // mid-run stopped nothing here: every later answer was still proxied. The
  // withdrawal is in THIS app's ledger the moment it is recorded (the mirror
  // to the canonical ledger is asynchronous), which makes this gate the one
  // that closes immediately; assessment-svc rechecks the canonical ledger
  // under its own consent gate lock on each of the same writes.
  { svc: "assessment", pattern: /^api\/baseline\/([^/]+)\/(?:start|respond|pause|finalize)$/ },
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
