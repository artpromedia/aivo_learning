/**
 * DV7 (TM3, TM9): one mapping from an IEP, 504 or parent accommodation's
 * wording to the closed `SUPPORT_TOKENS`. Matching is on normalized keywords,
 * not exact text, so "Extended time (1.5x)" and "extra time on tests" both
 * map. Wording with no rule is returned as unmapped for the case manager or
 * parent to see; it is never dropped. DB-10 will carry these rules as data;
 * until then this table is the seed.
 */
import { SUPPORT_TOKENS, type SupportToken } from "@aivo/aivo-intelligence-contracts";

export interface MappedAccommodation {
  token: SupportToken;
  params: Record<string, unknown>;
  text: string;
}

export interface AccommodationMapping {
  mapped: MappedAccommodation[];
  unmapped: string[];
}

interface Rule {
  token: SupportToken;
  any: RegExp;
}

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
  { token: "dyslexia_font", any: /\bdyslexi[ac]\s+(?:friendly\s+)?font\b|\bopendyslexic\b/ },
  { token: "low_stimulation", any: /\blow[-\s]stimulation\b|\breduced\s+(?:distractions?|stimulation)\b|\bdistraction[-\s]free\b|\bquiet\s+(?:setting|space|room|area)\b|\bseparate\s+setting\b/ },
  { token: "confirm_before_submit", any: /\bconfirm\s+before\s+submit/ },
  { token: "screen_reader", any: /\bscreen\s+reader\b/ },
  { token: "haptic_cues", any: /\bhaptic\b|\btactile\s+cues?\b/ },
  { token: "cvi_presentation", any: /\bcvi\b|\bcortical\s+visual\b/ },
];

const KNOWN = new Set<string>(SUPPORT_TOKENS);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[×]/g, "x")
    .replace(/[^a-z0-9.\s/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extendedTimeFactor(norm: string): number | null {
  const m = norm.match(/\b(\d(?:\.\d+)?)\s*x\b/) ?? norm.match(/\b(\d{2,3})\s*(?:percent|pct)\b/);
  if (m) {
    const n = Number(m[1]);
    const factor = n >= 10 ? 1 + n / 100 : n;
    if (factor > 1 && factor <= 4) return factor;
  }
  if (/\btime\s+and\s+a\s+half\b/.test(norm)) return 1.5;
  if (/\bdouble\s+time\b/.test(norm)) return 2;
  return null;
}

/** Map accommodation wordings to support tokens; one wording may set several. */
export function mapAccommodations(texts: readonly string[]): AccommodationMapping {
  const mapped: MappedAccommodation[] = [];
  const unmapped: string[] = [];
  const seen = new Set<SupportToken>();
  for (const text of texts) {
    const norm = normalize(text);
    if (!norm) continue;
    const hits = RULES.filter((r) => KNOWN.has(r.token) && r.any.test(norm));
    if (hits.length === 0) {
      unmapped.push(text);
      continue;
    }
    for (const hit of hits) {
      if (seen.has(hit.token)) continue;
      seen.add(hit.token);
      const params: Record<string, unknown> = {};
      if (hit.token === "extended_time") {
        const factor = extendedTimeFactor(norm);
        if (factor !== null) params.factor = factor;
      }
      mapped.push({ token: hit.token, params, text });
    }
  }
  return { mapped, unmapped };
}
