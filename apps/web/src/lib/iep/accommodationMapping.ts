/**
 * AG8 (TM1, TM3, TM4, D9) — shared pure helpers for canonical IEP screens:
 *   1. Accommodation-to-support-token mapping preview (`SUPPORT_TOKENS` from
 *      `@aivo/aivo-intelligence-contracts`), matching `iep-svc`'s DV7 table so
 *      case managers immediately see which accommodations map to automatic
 *      lesson supports and which are unmapped (manual classroom supports that
 *      are kept on the legal record and never silently dropped).
 *   2. D9 canonical plan types (`iep`, `section_504`, `mtss_tier2`,
 *      `mtss_tier3`) — no `family_support` canonical plan type because
 *      learners without a school record accommodations in the support profile.
 *   3. Extracting DV2's "choose a canonical decision rule" state from either
 *      a live `decisionRuleChoiceRequired` payload or a stored progress
 *      snapshot's `decisionTrace.fired`.
 */
import { SUPPORT_TOKENS, type SupportToken } from "@aivo/aivo-intelligence-contracts";
import {
  DECISION_RULE_KINDS,
  LEGACY_DECISION_RULES_NEEDING_CHOICE,
} from "@aivo/iep-contracts";

/* ---------------------------- D9 Plan types ---------------------------- */

export const CANONICAL_PLAN_TYPES = [
  "iep",
  "section_504",
  "mtss_tier2",
  "mtss_tier3",
] as const;

export type CanonicalPlanType = (typeof CANONICAL_PLAN_TYPES)[number];

export function isCanonicalPlanType(value: unknown): value is CanonicalPlanType {
  return typeof value === "string" && (CANONICAL_PLAN_TYPES as readonly string[]).includes(value);
}

export const PLAN_TYPE_LABELS: Record<CanonicalPlanType, string> = {
  iep: "IEP",
  section_504: "Section 504",
  mtss_tier2: "MTSS Tier 2",
  mtss_tier3: "MTSS Tier 3",
};

export const PLAN_TYPE_DESCRIPTIONS: Record<CanonicalPlanType, string> = {
  iep: "Full IDEA plan with present levels, goals, services, accommodations, placement, and transition.",
  section_504: "Section 504 plan carrying accommodations and classroom supports without IEP goal machinery.",
  mtss_tier2: "Tier 2 targeted intervention plan with progress monitoring, decision rules, and accommodations.",
  mtss_tier3: "Tier 3 intensive intervention plan with progress monitoring, decision rules, and accommodations.",
};

/* ---------------- DV2 Legacy decision-rule choice helper --------------- */

export interface DecisionRuleChoiceRequired {
  legacyKind: string;
  options: readonly string[];
}

export function extractDecisionRuleChoiceRequired(progress: {
  status?: string;
  decisionRuleChoiceRequired?: DecisionRuleChoiceRequired;
  decisionTrace?: { rule: string; fired: string[] };
} | null | undefined): DecisionRuleChoiceRequired | null {
  if (!progress) return null;
  if (progress.decisionRuleChoiceRequired?.legacyKind) {
    return {
      legacyKind: progress.decisionRuleChoiceRequired.legacyKind,
      options:
        progress.decisionRuleChoiceRequired.options.length > 0
          ? progress.decisionRuleChoiceRequired.options
          : DECISION_RULE_KINDS,
    };
  }
  const fired = progress.decisionTrace?.fired ?? [];
  const marker = fired.find((f) => f.startsWith("legacy-decision-rule-needs-choice:"));
  if (marker) {
    const legacyKind = marker.slice("legacy-decision-rule-needs-choice:".length);
    return { legacyKind, options: DECISION_RULE_KINDS };
  }
  if (
    progress.status === "measurement_plan_invalid" &&
    progress.decisionTrace?.rule &&
    (LEGACY_DECISION_RULES_NEEDING_CHOICE as readonly string[]).includes(progress.decisionTrace.rule)
  ) {
    return { legacyKind: progress.decisionTrace.rule, options: DECISION_RULE_KINDS };
  }
  return null;
}

/* --------------- DV7 Accommodation -> SupportToken mapping ------------- */

export const SUPPORT_TOKEN_LABELS: Record<SupportToken, string> = {
  extended_time: "Extended time",
  read_aloud: "Read aloud",
  speech_to_text: "Speech to text",
  captions: "Captions",
  audio_description: "Audio description",
  large_text: "Large text",
  high_contrast: "High contrast",
  reduced_motion: "Reduced motion",
  chunking: "Chunked steps",
  simplified_language: "Simplified language",
  visual_supports: "Visual supports",
  visual_schedule: "Visual schedule",
  visual_timer: "Visual timer",
  first_then: "First / then board",
  transition_warnings: "Transition warnings",
  reduced_choices: "Reduced choices",
  breaks: "Scheduled breaks",
  movement_breaks: "Movement breaks",
  switch_access: "Switch access",
  aac: "AAC communication",
  keyboard_input: "Keyboard input",
  scribe: "Scribe",
  alternative_response: "Alternative response",
  calculator: "Calculator",
  manipulatives: "Manipulatives",
  graphic_organizer: "Graphic organizer",
  dyslexia_font: "Easy-read font",
  low_stimulation: "Low stimulation",
  confirm_before_submit: "Confirm before submit",
  screen_reader: "Screen reader",
  haptic_cues: "Haptic cues",
  cvi_presentation: "CVI presentation",
  speech_optional: "Speech optional",
  fluency_support: "Fluency support",
  speech_intelligibility_support: "Speech clarity support",
  declarative_language: "Declarative language",
  literal_language: "Literal language",
};

interface Rule {
  token: SupportToken;
  any: RegExp;
}

// Mirrors `services/iep-svc/src/lib/accommodation-tokens.ts` (DV7).
const RULES: readonly Rule[] = [
  { token: "extended_time", any: /\b(extended|extra|additional|more)\s+time\b|\btime\s+and\s+a\s+half\b|\b\d(?:\.\d+)?\s*x\s+time\b/ },
  { token: "read_aloud", any: /\bread\s*(?:-|\s)?aloud\b|\btext\s+to\s+speech\b|\btts\b|\boral\s+administration\b|\bread\s+to\s+(?:the\s+)?(?:student|learner)\b/ },
  { token: "speech_to_text", any: /\bspeech\s+to\s+text\b|\bdictation\b|\bvoice\s+typing\b/ },
  { token: "captions", any: /\bcaption(?:s|ed|ing)?\b|\bsubtitles?\b/ },
  { token: "audio_description", any: /\baudio\s+descri/ },
  { token: "large_text", any: /\blarge\s+(?:print|text|font)\b|\benlarged\s+(?:print|text)\b|\bmagnif/ },
  { token: "high_contrast", any: /\bhigh\s+contrast\b/ },
  { token: "reduced_motion", any: /\breduced\s+motion\b|\bno\s+animations?\b/ },
  { token: "chunking", any: /\bchunk(?:ed|ing)?\b|\bbreak\s+(?:tasks?|assignments?)\s+into\b|\bshorter\s+(?:tasks?|assignments?|sections?)\b/ },
  { token: "simplified_language", any: /\bsimplified\s+(?:language|directions|wording)\b|\bplain\s+language\b/ },
  { token: "visual_supports", any: /\bvisual\s+(?:supports?|cues?|aids?)\b|\bpicture\s+supports?\b/ },
  { token: "visual_schedule", any: /\bvisual\s+schedule\b|\bpicture\s+schedule\b/ },
  { token: "visual_timer", any: /\bvisual\s+timer\b|\btime\s+timer\b/ },
  { token: "first_then", any: /\bfirst[\s/-]+then\b/ },
  { token: "transition_warnings", any: /\btransition\s+(?:warnings?|cues?|notice)\b|\badvance\s+notice\s+of\s+transitions?\b/ },
  { token: "reduced_choices", any: /\breduced\s+(?:answer\s+)?choices\b|\bfewer\s+(?:answer\s+)?choices\b|\bfield\s+of\s+(?:two|three|2|3)\b/ },
  { token: "movement_breaks", any: /\bmovement\s+breaks?\b|\bsensory\s+breaks?\b/ },
  { token: "breaks", any: /\b(?:frequent|scheduled|short)\s+breaks?\b|\bbreaks?\s+as\s+needed\b|\brest\s+breaks?\b/ },
  { token: "switch_access", any: /\bswitch\s+(?:access|scanning)\b/ },
  { token: "aac", any: /\baac\b|\baugmentative\b|\bspeech[-\s]generating\s+device\b|\bcommunication\s+(?:device|board)\b/ },
  { token: "keyboard_input", any: /\bkeyboard(?:ing)?\b|\btyp(?:e|ed|ing)\s+(?:responses?|answers?)\b|\bword\s+processor\b/ },
  { token: "scribe", any: /\bscribe\b|\badult\s+(?:writes|records)\s+(?:responses?|answers?)\b/ },
  { token: "alternative_response", any: /\balternat(?:e|ive)\s+(?:response|format)\b|\bpoint\s+to\s+(?:answers?|responses?)\b|\boral\s+responses?\b/ },
  { token: "calculator", any: /\bcalculator\b/ },
  { token: "manipulatives", any: /\bmanipulatives?\b|\bcounters\b|\bbase[-\s]ten\s+blocks\b/ },
  { token: "graphic_organizer", any: /\bgraphic\s+organi[sz]ers?\b/ },
  { token: "dyslexia_font", any: /\bdyslexi[ac]\s+(?:friendly\s+)?font\b|\bopendyslexic\b|\batkinson\s+hyperlegible\b/ },
  { token: "low_stimulation", any: /\blow[-\s]stimulation\b|\breduced\s+(?:distractions?|stimulation)\b|\bdistraction[-\s]free\b|\bquiet\s+(?:setting|space|room|area)\b|\bseparate\s+setting\b/ },
  { token: "confirm_before_submit", any: /\bconfirm\s+before\s+submit/ },
  { token: "screen_reader", any: /\bscreen\s+reader\b/ },
  { token: "haptic_cues", any: /\bhaptic\b|\btactile\s+cues?\b/ },
  { token: "cvi_presentation", any: /\bcvi\b|\bcortical\s+visual\b/ },
];

const KNOWN_TOKENS = new Set<string>(SUPPORT_TOKENS);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[×]/g, "x")
    .replace(/[^a-z0-9.\s/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface AccommodationMappingClassification {
  mappedTokens: SupportToken[];
  unmapped: boolean;
  source: "server" | "preview";
}

/**
 * Determine whether an accommodation maps to automatic lesson support tokens or
 * is unmapped (manual classroom support). Trusts explicit server metadata when
 * present; falls back to the DV7 keyword table otherwise.
 */
export function classifyAccommodationMapping(input: {
  name?: string | null;
  description?: string | null;
  supportTokens?: readonly string[] | null;
  unmapped?: boolean | null;
}): AccommodationMappingClassification {
  if (Array.isArray(input.supportTokens)) {
    const valid = input.supportTokens.filter((t): t is SupportToken => KNOWN_TOKENS.has(t));
    const unmapped = typeof input.unmapped === "boolean" ? input.unmapped : valid.length === 0;
    return { mappedTokens: valid, unmapped, source: "server" };
  }
  if (typeof input.unmapped === "boolean") {
    return { mappedTokens: [], unmapped: input.unmapped, source: "server" };
  }

  const combined = [input.name ?? "", input.description ?? ""].filter(Boolean).join(" ");
  const norm = normalize(combined);
  if (!norm) return { mappedTokens: [], unmapped: true, source: "preview" };

  const seen = new Set<SupportToken>();
  const mappedTokens: SupportToken[] = [];
  for (const rule of RULES) {
    if (KNOWN_TOKENS.has(rule.token) && rule.any.test(norm) && !seen.has(rule.token)) {
      seen.add(rule.token);
      mappedTokens.push(rule.token);
    }
  }
  return { mappedTokens, unmapped: mappedTokens.length === 0, source: "preview" };
}
