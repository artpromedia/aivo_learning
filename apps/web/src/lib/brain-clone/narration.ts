/**
 * Brain Clone — accessible narration + text alternative (prompt §13).
 *
 * Provides a semantic text equivalent for the visual sequence so screen-reader, reduced-motion, and
 * "text alternative for the animation" users receive the full transparency narrative — never a
 * degraded experience. Narration is truthful about tense: replay describes what AIVO DID; live
 * describes what AIVO IS DOING for the active stage and what has not started yet.
 */

import { isHumanOrObserved } from "./provenance";
import { type StoryboardStage, type WatchMode, type EvidenceRef } from "./types";

export type NarrationTranslator = (key: string, values?: Record<string, string | number>) => string;

interface NarrationLocalization {
  locale: string;
  translate: NarrationTranslator;
}

/** Join a list into "a, b, and c" / "a and b" / "a". */
export function humanJoin(items: string[]): string {
  const xs = items.filter(Boolean);
  if (xs.length === 0) return "";
  if (xs.length === 1) return xs[0];
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`;
}

/** Distinct human/observed source phrases used in a stage (for "based on …"). */
function sourcePhrases(stage: StoryboardStage): string[] {
  const seen = new Map<string, string>();
  const all: EvidenceRef[] = stage.decisions.flatMap((d) => d.provenance.sources);
  for (const s of all) {
    if (!isHumanOrObserved(s.source)) continue;
    // Lowercase the chip into a phrase: "From parent assessment" → "the parent assessment".
    const phrase = s.label
      .replace(/^From /, "the ")
      .replace(/^Observed during /, "the ")
      .replace(/^Reported by /, "the ")
      .replace(/^Recommended by /, "the ")
      .replace(/^Accessibility preference you set/, "your accessibility preferences")
      .toLowerCase();
    seen.set(s.source, phrase);
  }
  return [...seen.values()];
}

/** One screen-reader line for a stage: "Step N of M. Title. …". */
export function narrateStage(stage: StoryboardStage, firstName: string, mode: WatchMode, localization?: NarrationLocalization): string {
  if (localization) return localizedStage(stage, firstName, mode, localization);
  const name = firstName.trim() || "your learner";
  const head = `Step ${stage.index} of 7. ${stage.title}.`;

  if (mode === "live" && !stage.reached) {
    return `${head} Not started yet.`;
  }

  const items = humanJoin(stage.decisions.map((d) => d.title.toLowerCase()));
  const sources = humanJoin(sourcePhrases(stage));
  const basedOn = sources ? ` based on ${sources}` : "";

  // Stages without decisions get their caption as the narration body.
  if (stage.decisions.length === 0) {
    if (mode === "live" && stage.indeterminate) {
      return `${head} ${stage.caption} This is in progress.`;
    }
    return `${head} ${stage.caption}`;
  }

  if (mode === "replay") {
    return `${head} ${capitalize(items)} have been added for ${name}${basedOn}.`;
  }
  if (stage.indeterminate) {
    return `${head} Adding ${items} for ${name}${basedOn}. This is in progress.`;
  }
  return `${head} ${capitalize(items)} added for ${name}${basedOn}.`;
}

function localizedStage(stage: StoryboardStage, firstName: string, mode: WatchMode, { locale, translate: t }: NarrationLocalization) {
  const name = firstName.trim() || t("learner");
  const head = t("stage", { index: stage.index, title: stage.title });
  if (mode === "live" && !stage.reached) return `${head} ${t("pending")}`;
  const list = new Intl.ListFormat(locale);
  const items = list.format(stage.decisions.map(d => d.title));
  const lead = mode === "replay" ? "replayAdded" : stage.indeterminate ? "adding" : "added";
  const body = items ? t(lead, { items, name }) : stage.caption;
  const sources = [...new Set(stage.decisions.flatMap(d => d.provenance.sources)
    .filter(s => isHumanOrObserved(s.source)).map(s => t(`sources.${s.source}`)))];
  return [
    head,
    body,
    sources.length ? t("evidence", { sources: list.format(sources) }) : "",
    mode === "live" && stage.indeterminate ? t("progress") : "",
  ].filter(Boolean).join(" ");
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** The two-brain opening description used in the text alternative and the visual's aria-label. */
export function twoBrainDescription(firstName: string): string {
  const name = firstName.trim() || "your learner";
  return (
    `On the left is the Aivo Main Brain—the shared teaching foundation used by every Aivo ` +
    `tutor. On the right is ${name}'s Learning Brain, which begins as a dim outline and gains its ` +
    `own colors and connections as Aivo personalizes the foundation. Information moves from left to ` +
    `right: Aivo synthesizes a learning profile for ${name} from the evidence you authorized and ` +
    `adjusts it to fit. ${name}'s Learning Brain becomes visibly distinct—this is an educational ` +
    `learning profile, not a copy of a biological brain.`
  );
}

/** Full semantic text equivalent of the whole sequence (prompt §13). */
export function textAlternative(args: {
  learnerFirstName: string;
  mode: WatchMode;
  stages: StoryboardStage[];
  localization?: NarrationLocalization;
}): string {
  if (args.localization) {
    const { locale, translate: t } = args.localization;
    const name = args.learnerFirstName.trim() || t("learner");
    const list = new Intl.ListFormat(locale);
    return [t("opening", { name }), t(args.mode), ...args.stages.flatMap(stage => [
      narrateStage(stage, name, args.mode, args.localization),
      ...stage.decisions.map(decision => {
        const sources = list.format(decision.provenance.sources.map(source => t(`sources.${source.source}`)));
        const confidence = decision.provenance.needsMoreEvidence
          ? t("moreEvidence")
          : t("confidence", { confidence: t(`confidenceLevel.${decision.provenance.confidence}`) });
        return `• ${decision.title}. ${decision.summary} ${t("evidence", { sources })} ${confidence}`;
      }),
    ])].join("\n");
  }
  const lines: string[] = [];
  lines.push(twoBrainDescription(args.learnerFirstName));
  lines.push(
    args.mode === "replay"
      ? `This is a replay explaining how the profile was built. You can read each step below.`
      : `Aivo is building the profile now. Steps update as each one is reached.`,
  );
  for (const stage of args.stages) {
    lines.push(narrateStage(stage, args.learnerFirstName, args.mode));
    for (const d of stage.decisions) {
      const chips = humanJoin(d.provenance.sources.map((s) => s.label));
      const conf = d.provenance.needsMoreEvidence
        ? " Aivo needs more evidence here."
        : ` Confidence: ${d.provenance.confidence}.`;
      lines.push(`• ${d.title}: ${d.summary} Source: ${chips}.${conf}`);
    }
  }
  return lines.join("\n");
}
