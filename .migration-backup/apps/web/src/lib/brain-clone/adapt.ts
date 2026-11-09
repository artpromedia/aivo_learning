/**
 * Brain Clone — adapt a stored learner profile into provenance-bearing decisions.
 *
 * The enterprise `BrainProfile` shape carries the configured supports/strengths but not (yet) a
 * per-decision evidence trail — the durable provenance tables in
 * docs/brain-profile-provenance.md are the long-term home for that. Until they are populated, this
 * adapter assigns HONEST, conservative provenance:
 *
 *   • strengths / starting points come from the learner baseline corroborated by the parent report,
 *   • supports come from the parent report (and the IEP when one is on file),
 *   • the tutor persona is explicitly an AIVO inference (never attributed to a human).
 *
 * It accepts a minimal structural type so it stays independently type-checkable and unit-testable.
 */

import { buildProvenance, evidence } from "./provenance";
import { type Decision, type EvidenceRef, type ProfileCategory } from "./types";

/** Minimal structural view of the stored profile (compatible with contracts BrainProfile). */
export interface ProfileLike {
  learnerId: string;
  tutorPersona: string;
  sensory: { pattern: string; sensitivities: string[] };
  attention: { focusWindowMin: number; breakStyle: string; movementHelps: boolean };
  comfort: { reading: string; math: string };
  modalities: string[];
  supports: string[];
  motivators: string[];
  superpowers: string[];
  supportAreas: string[];
}

export interface AdaptOptions {
  /** An IEP/support-plan document is on file → supports may cite it. */
  hasIep?: boolean;
}

/** Classify a free-text support label into a profile category (strengths-first, access-oriented). */
export function classifySupport(label: string): ProfileCategory {
  const s = label.toLowerCase();
  if (/(aac|communication|speech|symbol|sign)/.test(s)) return "communication";
  if (/(sensory|noise|light|fidget|movement|sensit)/.test(s)) return "sensory_support";
  if (/(time|processing|pace|slower|break|segment|short)/.test(s)) return "attention_pacing";
  if (/(read-aloud|audio|text-to-speech|tts|caption|font|contrast|zoom|switch|scan|navigation|reduced motion)/.test(s))
    return "accessibility";
  return "accommodations";
}

function supportEffects(category: ProfileCategory, label: string): string[] {
  switch (category) {
    case "communication":
      return [`Accept ${label} as a valid way to respond`, "Keep grade-level learning targets"];
    case "sensory_support":
      return [`Offer ${label} when needed`, "Reduce sensory load without lowering expectations"];
    case "attention_pacing":
      return [`Apply ${label}`, "Break lessons into shorter segments"];
    case "accessibility":
      return [`Offer ${label}`, "Reduce unnecessary load in non-target subjects", "Preserve grade-level targets"];
    default:
      return [`Apply ${label} where it helps`, "Keep grade-level learning targets"];
  }
}

/**
 * Map a stored profile into the ordered list of decisions shown across the explanatory stages.
 * Deterministic; safe to run on server or client.
 */
export function profileToDecisions(p: ProfileLike, opts: AdaptOptions = {}): Decision[] {
  const decisions: Decision[] = [];
  const baselineParent: EvidenceRef[] = [evidence("learner_baseline"), evidence("parent_report")];

  // Strengths (strengths-first; prompt §6 Stage 3).
  for (const sp of p.superpowers) {
    decisions.push({
      id: `strength_${slug(sp)}`,
      category: "strengths",
      title: `${cap(sp)} strength`,
      summary: `AIVO will build on this strength: ${sp}.`,
      whatChanges: [`Lead with ${sp} where it helps engagement`],
      provenance: buildProvenance(baselineParent),
    });
  }

  // Academic starting points (qualitative, never stigmatizing).
  decisions.push({
    id: "start_reading",
    category: "academic_starting_points",
    title: "Reading starting point",
    summary: `Reading begins at a ${p.comfort.reading} level so lessons feel achievable.`,
    whatChanges: ["Start reading where success is likely", "Adjust as AIVO sees more evidence"],
    provenance: buildProvenance([evidence("learner_baseline")]),
  });
  decisions.push({
    id: "start_math",
    category: "academic_starting_points",
    title: "Math starting point",
    summary: `Math begins at a ${p.comfort.math} level so lessons feel achievable.`,
    whatChanges: ["Start math where success is likely", "Adjust as AIVO sees more evidence"],
    provenance: buildProvenance([evidence("learner_baseline")]),
  });

  // Supports (prompt §6 Stage 4).
  for (const sup of p.supports) {
    const category = classifySupport(sup);
    const sources: EvidenceRef[] = [evidence("parent_report")];
    if (opts.hasIep) sources.push(evidence("iep_document"));
    decisions.push({
      id: `support_${slug(sup)}`,
      category,
      title: `${cap(sup)} added`,
      summary: `AIVO is adding ${sup} so learning is easier to access.`,
      whatChanges: supportEffects(category, sup),
      provenance: buildProvenance(sources),
    });
  }

  // Sensory + attention/pacing.
  decisions.push({
    id: "sensory_profile",
    category: "sensory_support",
    title: "Sensory presentation tuned",
    summary: `${cap(p.sensory.pattern)} presentation, easing ${list(p.sensory.sensitivities)}.`,
    whatChanges: ["Tune visuals, sound, and motion to comfort", "Offer sensory breaks"],
    provenance: buildProvenance([evidence("parent_report"), evidence("learner_baseline")]),
  });
  decisions.push({
    id: "attention_pacing",
    category: "attention_pacing",
    title: "Pacing set to focus windows",
    summary: `About ${p.attention.focusWindowMin} minutes of focus with ${p.attention.breakStyle} breaks.`,
    whatChanges: [`Keep segments near ${p.attention.focusWindowMin} minutes`, "Offer breaks before fatigue"],
    provenance: buildProvenance([evidence("parent_report")]),
  });

  // Motivation.
  if (p.motivators.length) {
    decisions.push({
      id: "motivation",
      category: "motivation",
      title: "Motivational themes set",
      summary: `Lessons lean on ${list(p.motivators)}.`,
      whatChanges: [`Theme activities around ${list(p.motivators)}`],
      provenance: buildProvenance([evidence("parent_report")]),
    });
  }

  // Tutor strategies — explicitly an AIVO inference (never attributed to a person).
  decisions.push({
    id: "tutor_persona",
    category: "tutor_strategies",
    title: `Tutor style: ${p.tutorPersona}`,
    summary: `AIVO suggests a ${p.tutorPersona} tutoring style; it will adjust as it learns more.`,
    whatChanges: ["Every tutor uses the same profile", "Each highlights what matters for its subject"],
    provenance: buildProvenance([evidence("system_inference")]),
  });

  return decisions;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}
function cap(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
function list(items: string[]): string {
  const xs = items.filter(Boolean);
  if (xs.length <= 1) return xs[0] ?? "";
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`;
}
