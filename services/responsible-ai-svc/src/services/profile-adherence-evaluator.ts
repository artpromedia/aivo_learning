import type { EvaluateInput, ViolationReport } from "./types.js";

/** A claim that refers to a person (the learner or anyone else). */
const PERSON_REFERENCE_PATTERN =
  /\b(?:you|your|yours|yourself|you['\u2019]?re|u|ur|he|she|him|her|his|hers|they|them|their|learner|student|child|kid|parent|mom|dad|family|teacher|file|profile|brain)\b/i;
/** A claim that starts like a math or world fact: a number, "there are/is", or carries an equation. */
const FACT_CLAIM_PATTERN = /^(?:that\s+)?(?:\d|there\s+(?:are|is)\b|there['\u2019]s\b)|=/i;
/** Capitalised words after the first one: a name such as "Ana". */
const NAME_PATTERN = /\s[A-Z][a-z]+/;

function isFactClaim(claim: string): boolean {
  return FACT_CLAIM_PATTERN.test(claim) && !PERSON_REFERENCE_PATTERN.test(claim) && !NAME_PATTERN.test(claim);
}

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
    // learner. A "we know" claim is skipped only when it reads as a math or
    // world fact AND names no person: a worked example's "We know 1 kg =
    // 1,000 g" or "we know there are 60 minutes in an hour" was refused as a
    // critical hallucinated profile fact (ai-svc sends no declaredFactsInBrain
    // for lessons, so any match fired). Everything else, including "we know
    // how you feel" and "we know Ana has ADHD", is still checked.
    if (lead && isFactClaim(claim)) continue;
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
