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

import { brainNarration } from "../../../messages/en.json";
import type { NarrationTranslator } from "./narration";
import { buildProvenance, evidence } from "./provenance";
import { type Decision, type EvidenceRef, type ProfileCategory, type SourceType } from "./types";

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
  /** Which parts rest on real parent answers (contracts BrainProfile.evidence). */
  evidence?: { sensoryReported: boolean; energyReported: boolean; interestsReported: boolean; guideChosen: boolean };
}

export interface AdaptOptions {
  /** An IEP/support-plan document is on file → supports may cite it. */
  hasIep?: boolean;
  /**
   * J4: the evidence sources that are actually complete (readiness). When
   * given, a card cites only sources that exist; a card with none left is
   * shown as an AIVO inference.
   */
  completeSources?: readonly SourceType[];
  localization?: {
    locale: string;
    translate: NarrationTranslator;
    mastery: (level: "new" | "building" | "on_grade" | "advanced") => string;
  };
}

type ParentTopic = "sensory" | "energy" | "interests" | "general";

/** Keep only the sources that really exist for this learner (J4 real provenance). */
function cite(p: ProfileLike, opts: AdaptOptions, topic: ParentTopic, types: SourceType[]): EvidenceRef[] {
  const reported =
    topic === "sensory"
      ? p.evidence?.sensoryReported
      : topic === "energy"
        ? p.evidence?.energyReported
        : topic === "interests"
          ? p.evidence?.interestsReported
          : undefined;
  const kept = types.filter((t) =>
    t === "parent_report"
      ? reported !== false
      : !opts.completeSources || opts.completeSources.includes(t),
  );
  return (kept.length ? kept : (["system_inference"] as SourceType[])).map((t) => evidence(t));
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

const english: NarrationTranslator = (key, values) => {
  let cursor: unknown = brainNarration.decisions;
  for (const part of key.split(".")) {
    cursor = cursor && typeof cursor === "object" ? (cursor as Record<string, unknown>)[part] : undefined;
  }
  const template = typeof cursor === "string" ? cursor : key;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (_m, name: string) => (name in values ? String(values[name]) : `{${name}}`));
};

const profileLabelKeys: Readonly<Record<string, string>> = {
  "read aloud": "readAloud",
  "readaloud": "readAloud",
  "read aloud support": "readAloud",
  "extended time": "extendedTime",
  "extra time": "extendedTime",
  "aac": "aac",
  "aac responses": "aac",
  "sensory breaks": "sensoryBreaks",
  "movement break": "movementBreak",
  "movement breaks": "movementBreak",
  "quiet break": "quietBreak",
  "short break": "shortBreak",
  "quiet space": "quietSpace",
  "short tasks": "shortTasks",
  "visual timer": "visualTimer",
  "fidget tool": "fidgetTool",
  "earning rewards": "rewards",
  "loud noises": "loudNoises",
  "bright lights": "brightLights",
  "crowded spaces": "crowdedSpaces",
  "certain textures": "textures",
  "strong smells": "smells",
  "unexpected touch": "touch",
  "highly sensitive": "highlySensitive",
  "sensitive": "sensitive",
  "mild": "mild",
  "balanced": "balanced",
  "standard": "standard",
  "low stimulation": "lowStimulation",
  "books & stories": "books",
  "building": "building",
  "art & drawing": "art",
  "music": "music",
  "space": "space",
  "sports": "sports",
  "soccer": "soccer",
};

function displayLabel(value: string, localization: AdaptOptions["localization"]): string {
  // Free-text reports may be in any language. Only translate known generated labels.
  if (!localization) return value;
  const key = profileLabelKeys[value.trim().toLowerCase().replace(/[_-]+/g, " ")];
  return key ? localization.translate(`labels.${key}`) : value;
}

function displayLevel(value: string, localization: AdaptOptions["localization"]): string {
  switch (value) {
    case "new":
    case "building":
    case "on_grade":
    case "advanced":
      return localization?.mastery(value) ?? value;
    default:
      return value;
  }
}

function supportEffects(t: NarrationTranslator, category: ProfileCategory, label: string): string[] {
  switch (category) {
    case "communication":
      return [t("communicationEffect", { label }), t("keepTargets")];
    case "sensory_support":
      return [t("offerWhenNeeded", { label }), t("reduceSensoryLoad")];
    case "attention_pacing":
      return [t("applySupport", { label }), t("shorterSegments")];
    case "accessibility":
      return [t("offerSupport", { label }), t("reduceUnnecessaryLoad"), t("keepTargets")];
    default:
      return [t("applyWhereUseful", { label }), t("keepTargets")];
  }
}

/**
 * Map a stored profile into the ordered list of decisions shown across the explanatory stages.
 * Deterministic; safe to run on server or client.
 */
export function profileToDecisions(p: ProfileLike, opts: AdaptOptions = {}): Decision[] {
  const decisions: Decision[] = [];
  const localization = opts.localization;
  const t = localization?.translate ?? english;
  const list = new Intl.ListFormat(localization?.locale ?? "en", { type: "conjunction" });
  const label = (value: string) => displayLabel(value, localization);

  // Strengths (strengths-first; prompt §6 Stage 3).
  for (const sp of p.superpowers) {
    const value = label(sp);
    decisions.push({
      id: `strength_${slug(sp)}`,
      category: "strengths",
      title: t("strengthTitle", { label: cap(value) }),
      summary: t("strengthSummary", { label: value }),
      whatChanges: [t("strengthEffect", { label: value })],
      provenance: buildProvenance(cite(p, opts, "interests", ["learner_baseline", "parent_report"])),
    });
  }

  // Academic starting points (qualitative, never stigmatizing).
  decisions.push({
    id: "start_reading",
    category: "academic_starting_points",
    title: t("readingTitle"),
    summary: t("readingSummary", { level: displayLevel(p.comfort.reading, localization) }),
    whatChanges: [t("readingEffect"), t("adjustEvidence")],
    provenance: buildProvenance(cite(p, opts, "general", ["learner_baseline", "parent_report"]).filter((e, _i, all) => all.length === 1 || e.source !== "parent_report")),
  });
  decisions.push({
    id: "start_math",
    category: "academic_starting_points",
    title: t("mathTitle"),
    summary: t("mathSummary", { level: displayLevel(p.comfort.math, localization) }),
    whatChanges: [t("mathEffect"), t("adjustEvidence")],
    provenance: buildProvenance(cite(p, opts, "general", ["learner_baseline", "parent_report"]).filter((e, _i, all) => all.length === 1 || e.source !== "parent_report")),
  });

  // Supports (prompt §6 Stage 4).
  for (const sup of p.supports) {
    const category = classifySupport(sup);
    const value = label(sup);
    const sources = cite(p, opts, "general", opts.hasIep ? ["parent_report", "iep_document"] : ["parent_report"]);
    decisions.push({
      id: `support_${slug(sup)}`,
      category,
      title: t("supportTitle", { label: cap(value) }),
      summary: t("supportSummary", { label: value }),
      whatChanges: supportEffects(t, category, value),
      provenance: buildProvenance(sources),
    });
  }

  // Sensory + attention/pacing.
  const pattern = cap(label(p.sensory.pattern));
  const sensitivities = list.format(p.sensory.sensitivities.filter(Boolean).map(label));
  decisions.push({
    id: "sensory_profile",
    category: "sensory_support",
    title: t("sensoryTitle"),
    summary: sensitivities ? t("sensorySummary", { pattern, sensitivities }) : t("sensorySummaryWithoutDetails", { pattern }),
    whatChanges: [t("sensoryComfort"), t("sensoryBreaks")],
    provenance: buildProvenance(cite(p, opts, "sensory", ["parent_report"])),
  });
  decisions.push({
    id: "attention_pacing",
    category: "attention_pacing",
    title: t("pacingTitle"),
    summary: t("pacingSummary", { minutes: p.attention.focusWindowMin, style: label(p.attention.breakStyle) }),
    whatChanges: [t("pacingSegments", { minutes: p.attention.focusWindowMin }), t("pacingBreaks")],
    provenance: buildProvenance(cite(p, opts, "energy", ["parent_report"])),
  });

  // Motivation.
  if (p.motivators.length) {
    const themes = list.format(p.motivators.filter(Boolean).map(label));
    decisions.push({
      id: "motivation",
      category: "motivation",
      title: t("motivationTitle"),
      summary: t("motivationSummary", { themes }),
      whatChanges: [t("motivationEffect", { themes })],
      provenance: buildProvenance(cite(p, opts, "interests", ["parent_report"])),
    });
  }

  // Tutor strategies — explicitly an AIVO inference (never attributed to a person).
  decisions.push({
    id: "tutor_persona",
    category: "tutor_strategies",
    title: t("tutorTitle", { style: p.tutorPersona }),
    summary: t("tutorSummary", { style: p.tutorPersona }),
    whatChanges: [t("sameProfile"), t("subjectProfile")],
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
