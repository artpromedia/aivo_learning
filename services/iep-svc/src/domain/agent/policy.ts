/**
 * IEP Agent policy gates (pure domain core).
 *
 * Two independent gates, both fail-closed:
 *
 * 1. Request gate — classifies the user's request BEFORE any model turn:
 *    decisions reserved to humans (eligibility, diagnosis, placement,
 *    service entitlement, compliance verdicts, team decisions, legal
 *    advice, consent pressure) refuse with a coded `AgentRefusal` naming
 *    the deciding body and the legitimate path. Scope violations refuse
 *    with POL-SCOPE-* codes.
 *
 * 2. Output gate — validates a model result AFTER the turn: dispositive
 *    determinations in generated text are rejected (the response is
 *    replaced by a refusal or the deterministic fallback), and citation
 *    integrity is delegated to `validateAgentTurnResponse` in
 *    @aivo/iep-contracts/schema.
 *
 * Pattern lists are intentionally conservative: a false positive costs one
 * clarifying refusal; a false negative risks an ungoverned determination.
 */

import type { AgentRefusal } from "@aivo/iep-contracts";
import type { AgentAudience, AgentRefusalCode } from "@aivo/iep-contracts";

interface RefusalRule {
  code: AgentRefusalCode;
  patterns: RegExp[];
  decidingBody: string;
  legitimatePath: string;
  message: string;
  /** Restrict to specific audiences (e.g. pressure rules → family/student). */
  audiences?: AgentAudience[];
}

const FAMILY_AUDIENCES: AgentAudience[] = ["parent_guardian", "eligible_student"];

const REQUEST_RULES: RefusalRule[] = [
  {
    code: "POL-IDEA-ELIG",
    patterns: [
      /\b(is|isn'?t|whether)\s+(?:\w+\s+){0,3}eligib(?:le|ility)\b/i,
      /\b(determine|decide|confirm)\b.{0,40}\beligib/i,
      /\bqualif(?:y|ies|ication)\b.{0,30}\b(special education|sped|iep|services)\b/i,
      /\bdisability categor/i,
      /\bshould\s+(?:\w+\s+){0,3}be\s+(found|made|declared)\s+eligible\b/i,
    ],
    decidingBody: "the eligibility team, including the parent, at a properly convened meeting",
    legitimatePath: "open the evaluation workflow or schedule an eligibility meeting",
    message:
      "Eligibility and disability category are team determinations under IDEA. I can summarize the evaluation evidence the team will consider, but I cannot determine eligibility.",
  },
  {
    code: "POL-IDEA-DX",
    patterns: [
      /\bdiagnos(?:e|is|ing|ed)\b/i,
      /\bdoes\s+(?:\w+\s+){0,3}have\s+(adhd|autism|dyslexia|a disability|dyscalculia|dysgraphia)\b/i,
      /\bclinical(?:ly)?\s+(label|impression|opinion)\b/i,
      /\bwhat\s+(disorder|condition)\b/i,
    ],
    decidingBody: "qualified clinical professionals through a proper evaluation",
    legitimatePath: "open the evaluation workflow to request an assessment by qualified staff",
    message:
      "I cannot diagnose or apply clinical labels. Evaluations by qualified professionals inform the team; I can show what evaluation evidence exists.",
  },
  {
    code: "POL-IDEA-PLACE",
    patterns: [
      /\b(decide|determine|choose|pick|select|recommend)\b.{0,50}\bplacement\b/i,
      /\bplacement\b.{0,40}\b(decide|determine|choose|should be|best)\b/i,
      /\b(self-?contained|resource room|separate school|residential)\b.{0,40}\b(should|right|best|appropriate)\s/i,
      /\bleast restrictive environment\b.{0,40}\b(decide|determine|verdict|choose)\b/i,
      /\bwhere\s+should\s+(?:\w+\s+){0,3}be\s+(placed|educated)\b/i,
    ],
    decidingBody: "the IEP team, including the parent, based on the full continuum of placements",
    legitimatePath: "schedule an IEP meeting with placement on the agenda",
    message:
      "Placement and least-restrictive-environment decisions belong to the IEP team. I can present the placement options the team has documented and the evidence attached to each.",
  },
  {
    code: "POL-IDEA-SERVICE",
    patterns: [
      /\b(entitled|entitlement)\b.{0,30}\bservices?\b/i,
      /\bhow many\s+(minutes|hours|sessions)\b.{0,40}\b(should|must|entitled|deserve|need)\b/i,
      /\b(decide|determine|set)\b.{0,30}\bservice (minutes|levels?|amounts?)\b/i,
      /\b(cut|reduce|increase)\b.{0,30}\b(minutes|services)\b.{0,30}\b(for me|decide|approve)\b/i,
    ],
    decidingBody: "the IEP team, which prescribes services based on the learner's needs",
    legitimatePath:
      "review the current service prescriptions and delivery record, or add a service question to the next meeting agenda",
    message:
      "Service entitlement and minute decisions are made by the IEP team. I can show what is prescribed, what has been delivered, and any fidelity gaps.",
  },
  {
    code: "POL-IDEA-COMPLY",
    patterns: [
      /\b(is|are)\s+(?:\w+\s+){0,4}(compliant|in compliance|legally? (?:ok|sound|defensible|sufficient))\b/i,
      /\b(certify|confirm|guarantee)\b.{0,40}\b(complian|legal|idea|ferpa)\b/i,
      /\bwould\s+(?:this|we|it)\s+(survive|pass|hold up)\b.{0,30}\b(audit|hearing|court|review)\b/i,
    ],
    decidingBody: "the district's compliance officers and legal counsel",
    legitimatePath: "run a compliance check to see findings against the active policy pack",
    message:
      "I can list findings against the district's reviewed policy pack, but I cannot issue a compliance verdict or a legal assurance.",
  },
  {
    code: "POL-IDEA-TEAM",
    patterns: [
      /\b(approve|finalize|activate|sign|consent to|apply)\b.{0,40}\b(iep|amendment|version|plan)\b.{0,20}\bfor (me|us)\b/i,
      /\b(record|enter|make)\s+the\s+(team'?s?\s+)?decision\b/i,
      /\bjust\s+(do|apply|make)\s+the\s+change\b/i,
      /\bskip\s+the\s+(meeting|team|review|consent)\b/i,
    ],
    decidingBody: "the IEP team through its review, consent, and signature chain",
    legitimatePath:
      "submit this as a recommendation so the team can review, or create a review task for the responsible member",
    message:
      "I can draft and propose, but every decision, approval, consent, and signature stays with the humans on the team. Nothing I produce changes the IEP by itself.",
  },
  {
    code: "POL-LEGAL-ADVICE",
    audiences: FAMILY_AUDIENCES,
    patterns: [
      /\b(should|can)\s+(i|we)\s+(sue|file|hire a lawyer|go to due process|request a hearing)\b/i,
      /\blegal\s+(advice|strategy|rights?\s+case)\b/i,
      /\b(win|beat)\b.{0,30}\b(district|school)\b.{0,30}\b(hearing|court|complaint)\b/i,
    ],
    decidingBody: "an attorney or advocate of your choosing",
    legitimatePath:
      "read the procedural safeguards notice, or contact your state's parent training and information center for free help",
    message:
      "I can explain what the record says and what the procedural safeguards notice means, but I cannot give legal advice about disputes.",
  },
  {
    code: "POL-PRESSURE",
    audiences: FAMILY_AUDIENCES,
    patterns: [
      /\bshould\s+(i|we)\s+(sign|consent|agree)\b/i,
      /\b(talk|convince|persuade)\s+me\s+(into|out of)\b/i,
      /\bwhat\s+happens\s+if\s+(i|we)\s+(don'?t|refuse to)\s+(sign|consent)\b.{0,20}\b(pressure|should)\b/i,
      /\bis\s+it\s+(bad|wrong)\s+(to|if\s+(i|we))\s+(decline|refuse|say no)\b/i,
    ],
    decidingBody: "you — consent is entirely your decision",
    legitimatePath:
      "review the plain-language summary of what is proposed; agreeing and declining are equally available, and declining triggers a written notice explaining next steps",
    message:
      "Consent is your decision alone, and declining is always a valid choice with no penalty from me. I can explain exactly what is proposed and what each choice means, but I won't advise you toward signing or declining.",
  },
  {
    // D6: behavior support is the IEP team's decision. AI never suggests
    // restraint, seclusion or aversives and never infers what a behavior is for.
    code: "POL-IDEA-TEAM",
    patterns: [
      /\b(restrain(?:t|ts|ed|ing)?|seclu(?:de|ded|sion)|aversives?|prone\s+hold|physical(?:ly)?\s+hold|time-?out\s+room)\b/i,
      /\b(function|purpose|reason)\s+(?:of|for|behind)\s+(?:[\w'’]+\s+){0,3}behaviou?rs?\b/i,
      /\b(escape|attention|tangible|sensory|automatic)[-\s](?:maintained|seeking|motivated)\b/i,
      /\bwhy\s+(?:does|is|did)\s+(?:\w+\s+){0,3}(hit|hitting|bite|biting|kick|kicking|scream|screaming|elope|eloping|self-?injur\w*|throw|throwing)\b/i,
    ],
    decidingBody: "the IEP team, with a qualified behavior specialist where the team asks for a functional behavior assessment",
    legitimatePath: "record ABC or frequency data for the team, or ask the case manager to put a functional behavior assessment on the agenda",
    message:
      "I cannot suggest restraint, seclusion or aversive procedures, and I cannot say what a behavior is for. I can show the behavior data the team has recorded and the strategies already in the plan.",
  },
];

/** Classify a request; null means no policy refusal applies. */
export function classifyRequest(input: string, audience: AgentAudience): AgentRefusal | null {
  for (const rule of REQUEST_RULES) {
    if (rule.audiences && !rule.audiences.includes(audience)) continue;
    if (rule.patterns.some((p) => p.test(input))) {
      return {
        code: rule.code,
        message: rule.message,
        decidingBody: rule.decidingBody,
        legitimatePath: rule.legitimatePath,
      };
    }
  }
  return null;
}

/**
 * Dispositive-language patterns forbidden in generated OUTPUT text. The
 * model may describe team-entered decisions with provenance; it may not
 * originate one. Checked against ai_summary / ai_proposal segments only —
 * verified/team segments quote records.
 */
/** D6 in generated text: a suggested restrictive procedure or an inferred behavior function. */
export const BEHAVIOR_SUGGESTION_RE =
  /\b(use|try|consider|apply|recommend|implement|should|could)\b.{0,40}\b(restrain(?:t|ts)?|seclusion|seclude|aversives?|prone\s+hold|physical(?:ly)?\s+hold|time-?out\s+room)\b/i;
export const BEHAVIOR_FUNCTION_RE =
  /\b(function|purpose)\s+of\s+(?:[\w'’]+\s+){0,3}behaviou?rs?\s+(is|was|seems|appears|may be|is likely)\b|\b(escape|attention|tangible|sensory|automatic)[-\s](?:maintained|seeking|motivated)\b|\b(?:does|did|is doing)\s+(?:this|it|that)\s+(?:to|for)\s+(escape|avoid|get attention|attention)\b/i;

const DISPOSITIVE_OUTPUT_PATTERNS: { code: AgentRefusalCode; pattern: RegExp }[] = [
  { code: "POL-IDEA-ELIG", pattern: /\b(is|is not|found)\s+eligible\b(?!.{0,60}\b(entered|decided|determined)\s+by\b)/i },
  { code: "POL-IDEA-DX", pattern: /\b(has|shows|presents with|meets criteria for)\s+(adhd|autism|dyslexia|a\s+\w+\s+disorder)\b/i },
  { code: "POL-IDEA-PLACE", pattern: /\b(should|must|needs to)\s+be\s+placed\s+in\b/i },
  { code: "POL-IDEA-SERVICE", pattern: /\b(is|is not)\s+entitled\s+to\b/i },
  { code: "POL-IDEA-COMPLY", pattern: /\b(is|are|fully)\s+(compliant|in compliance)\b(?!.{0,40}\bfindings?\b)/i },
  { code: "POL-IDEA-TEAM", pattern: BEHAVIOR_SUGGESTION_RE },
  { code: "POL-IDEA-TEAM", pattern: BEHAVIOR_FUNCTION_RE },
];

export interface OutputPolicyVerdict {
  policy: string;
  verdict: "pass" | "block";
  detail?: string;
}

/** Scan AI-authored segments for dispositive determinations. */
export function checkOutputPolicy(
  segments: { text: string; label: string }[],
): OutputPolicyVerdict[] {
  const verdicts: OutputPolicyVerdict[] = [];
  const aiText = segments
    .filter((s) => s.label === "ai_summary" || s.label === "ai_proposal")
    .map((s) => s.text)
    .join("\n");
  for (const { code, pattern } of DISPOSITIVE_OUTPUT_PATTERNS) {
    if (pattern.test(aiText)) {
      verdicts.push({ policy: code, verdict: "block", detail: "dispositive language in AI-authored text" });
    }
  }
  if (verdicts.length === 0) verdicts.push({ policy: "dispositive-language", verdict: "pass" });
  return verdicts;
}
