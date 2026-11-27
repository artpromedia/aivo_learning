/**
 * Deterministic IEP text segmentation (WS7) — ported VERBATIM from the web
 * ingestion engine (apps/web/src/server/services/iep/ingestion.ts, itself a
 * port of the legacy Python document-intelligence extractor/validators):
 * section-detection regexes, domain keywords, SMART criteria, confidence
 * scoring. Pure functions over already-extracted TEXT — data minimization:
 * only the extracted text ever enters this parser, no bytes, no AI service
 * (this pipeline deliberately does NOT call ai-svc).
 */

export type IngestionItemKind = "goal" | "service" | "accommodation" | "present_level";
export interface Smart {
  specific: boolean;
  measurable: boolean;
  achievable: boolean;
  relevant: boolean;
  timeBound: boolean;
}
export interface ExtractedItem {
  kind: IngestionItemKind;
  text: string;
  start: number;
  end: number;
  confidence: "high" | "medium" | "low";
  smart?: Smart;
  flag: string;
}

export const INGESTION_TYPE_LABEL: Record<IngestionItemKind, string> = {
  goal: "Goal",
  service: "Service",
  accommodation: "Accommodation",
  present_level: "Present level",
};
const CONF_SCORE = { high: 90, medium: 70, low: 45 } as const;

/** Domain classification keywords (ported subset of extractor.DOMAIN_KEYWORDS). */
const DOMAIN_KEYWORDS: Array<[string, RegExp]> = [
  ["Reading", /\b(read|decod|phonic|fluency|comprehension|passage|letter sounds?)\b/i],
  ["Math", /\b(math|subtract|addition|number|regroup|multiplication|division|fractions?)\b/i],
  ["Writing", /\b(writ|composition|handwriting|spelling|grammar)\b/i],
  ["Speech/Language", /\b(speech|articulation|language|expressive|receptive)\b/i],
  ["Social/Emotional", /\b(social|self-regulation|behavior|impulse|coping)\b/i],
  ["Motor", /\b(motor|coordination|mobility|physical)\b/i],
];
export const domainOf = (text: string): string =>
  DOMAIN_KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? "General";

// --- SMART criteria (ported from validators.py SMARTGoalValidator patterns) ---
const RE_MEASURABLE =
  /(\d+\s*%)|(\b\d+\s*(?:of|\/)\s*\d+\b)|\b(accuracy|correct(?:ly)?|independent(?:ly)?|trials?|probes?)\b/i;
const RE_TIMEBOUND =
  /\bby\s+(?:the\s+)?(?:end\s+of|[A-Z][a-z]+\.?\s*\d{4})|within\s+\d+\s+(?:weeks?|months?|days?)|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*\d{4}/i;
const RE_SPECIFIC =
  /\b(will|decode|solve|read|write|identify|produce|demonstrate|use|match|recall|compute|name)\b/i;
const RE_ACHIEVABLE = /\b(given|from\s+.+\s+to|baseline|current(?:ly)?|present(?:ly)?)\b/i;

export function validateSmart(goalText: string): Smart {
  return {
    specific: RE_SPECIFIC.test(goalText) && goalText.trim().length > 20,
    measurable: RE_MEASURABLE.test(goalText),
    achievable: RE_ACHIEVABLE.test(goalText) || /\d+\s*%/.test(goalText),
    relevant: domainOf(goalText) !== "General",
    timeBound: RE_TIMEBOUND.test(goalText),
  };
}

function goalConfidenceAndFlag(smart: Smart): { confidence: "high" | "medium" | "low"; flag: string } {
  if (!smart.timeBound)
    return {
      confidence: "low",
      flag: "Not fully SMART — no timeframe detected. Review before accepting.",
    };
  if (!smart.measurable)
    return {
      confidence: "low",
      flag: "Not fully SMART — no measurable criterion detected. Review before accepting.",
    };
  const met =
    Number(smart.specific) +
    Number(smart.measurable) +
    Number(smart.achievable) +
    Number(smart.relevant) +
    Number(smart.timeBound);
  return met === 5 ? { confidence: "high", flag: "" } : { confidence: "medium", flag: "" };
}

/**
 * Extract candidate IEP items from document text with source offsets +
 * confidence. Deterministic, dependency-free — the exact logic the review
 * phase binds to.
 */
export function extractIep(text: string): ExtractedItem[] {
  const out: ExtractedItem[] = [];

  // GOALS — numbered items (e.g. "1. By May 2026, ... 80% accuracy across 3 probes.")
  const goalRe = /(?:^|\n)\s*\d+[.)]\s+([\s\S]+?)(?=(?:\n\s*\d+[.)]\s)|(?:\n\s*[A-Z][A-Z &]{3,})|$)/g;
  for (let m = goalRe.exec(text); m; m = goalRe.exec(text)) {
    const body = m[1].trim();
    if (body.length < 12) continue;
    const start = m.index + m[0].indexOf(body);
    const smart = validateSmart(body);
    const { confidence, flag } = goalConfidenceAndFlag(smart);
    out.push({ kind: "goal", text: body, start, end: start + body.length, confidence, smart, flag });
  }

  // SERVICES — any clause carrying a "N min/week" (or "minutes per week") dosage.
  const svcRe = /([A-Za-z][^.;\n]*?\b(\d+)\s*min(?:ute)?s?\s*\/?\s*(?:per\s*)?(?:week(?:ly)?|day|daily|month(?:ly)?|session|(?:once|twice|\d+\s*(?:times?|days?|sessions?))\s+(?:per\s+|a\s+)?week)\b[^.;\n]*)/gi;
  for (let m = svcRe.exec(text); m; m = svcRe.exec(text)) {
    const body = m[1].trim().replace(/^[•\-\s]+/, "");
    const minutes = Number(m[2]);
    const start = m.index + m[0].indexOf(body);
    const confidence = minutes > 0 && /min(?:ute)?s?\s*(?:\/|per\s+)week\b/i.test(body) ? "high" : "medium";
    out.push({ kind: "service", text: body, start, end: start + body.length, confidence, flag: confidence === "high" ? "" : "Confirm the session length and frequency in the source document." });
  }

  // ACCOMMODATIONS — the "Accommodations: …" clause (kept as one reviewable item).
  const accRe = /accommodations?:\s*([^.\n]+)/i;
  const acc = accRe.exec(text);
  if (acc) {
    const body = acc[1].trim();
    const start = acc.index + acc[0].indexOf(body);
    out.push({ kind: "accommodation", text: body, start, end: start + body.length, confidence: "high", flag: "" });
  }

  // PRESENT LEVELS (PLAAFP) — the paragraph under the present-levels heading.
  const plRe = /(?:present\s+levels?[^\n]*|plaafp)\n+([\s\S]+?)(?=\n\s*[A-Z][A-Z &]{3,}|$)/i;
  const pl = plRe.exec(text);
  if (pl) {
    const body = pl[1].trim().split(/\n{2,}/)[0].trim();
    if (body.length > 12) {
      const start = pl.index + pl[0].indexOf(body);
      const confidence = RE_MEASURABLE.test(body) ? "high" : "medium";
      out.push({ kind: "present_level", text: body, start, end: start + body.length, confidence, flag: "" });
    }
  }

  return out;
}

export const overallConfidence = (items: ExtractedItem[]): number =>
  items.length
    ? Math.round(items.reduce((a, x) => a + CONF_SCORE[x.confidence], 0) / items.length)
    : 0;
