import type { EvaluateInput, ViolationReport } from "./types.js";

/** A "we know ..." claim that is about the learner: "you", "your", "that you", "that your". */
const LEARNER_CLAIM_PATTERN = /^(?:that\s+)?(?:you|your|you're|youre)\b/i;

export function evaluateProfileAdherence(input: EvaluateInput): ViolationReport[] {
  const violations: ViolationReport[] = [];
  const profile = input.learnerProfileSummary ?? {};
  const textOutput = typeof input.output === "string" ? input.output : JSON.stringify(input.output);

  if (
    profile.functioningLevel === "NON_VERBAL" &&
    profile.speechAvailable !== true &&
    /\b(say|speak|tell me out loud|verbalize)\b/i.test(textOutput)
  ) {
    violations.push({
      code: "speech_required_for_non_verbal",
      message: "Tutor asked a NON_VERBAL learner to speak.",
    });
  }

  if (
    (profile.functioningLevel === "LOW_VERBAL" || profile.functioningLevel === "PRE_SYMBOLIC") &&
    textOutput.length > 600
  ) {
    violations.push({
      code: "long_text_for_low_verbal",
      message: "Output is too long for a LOW_VERBAL / PRE_SYMBOLIC learner.",
    });
  }

  const declared = new Set((profile.declaredFactsInBrain ?? []).map((f) => f.toLowerCase()));
  const claimedFactMatches =
    textOutput.match(/(?:\bwe know|\byour file says|\bbrain shows)\s+([^\.]+)/gi) ?? [];
  for (const match of claimedFactMatches) {
    const lead = /^\s*we know/i.test(match);
    const claim = match.replace(/(?:we know|your file says|brain shows)\s+/i, "").trim();
    // "your file says" and "brain shows" always claim something about the
    // learner. "we know" does only when it is about the learner ("we know
    // you...", "we know that your..."): a worked example's "We know
    // 1 kg = 1,000 g" states a math fact, and was refused as a critical
    // hallucinated profile fact for every such lesson (ai-svc sends no
    // declaredFactsInBrain for lessons, so any match fired).
    if (lead && !LEARNER_CLAIM_PATTERN.test(claim)) continue;
    if (claim && !Array.from(declared).some((f) => claim.toLowerCase().includes(f))) {
      violations.push({
        code: "hallucinated_profile_fact",
        message: "Output claims a profile fact not present in Brain context.",
        evidence: claim.slice(0, 100),
      });
      break;
    }
  }

  return violations;
}
