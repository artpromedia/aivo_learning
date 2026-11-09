import { CHRONO_INQUIRY_TOPICS } from "./chrono-inquiry-topics.js";
import { generateChronoSourceModel } from "./chrono-source-inquiry.js";
import { CHRONO_GEOGRAPHY_TOPICS } from "./chrono-geography-topics.js";
import { generateChronoMapModel } from "./chrono-place-map.js";
import { generateChronoCauseModel } from "./chrono-cause-consequence.js";
import { CHRONO_HISTORY_TOPICS } from "./chrono-history-topics.js";
import { chronoSourceQuestions } from "./chrono-source-questions.js";
import { generateChronoClaimModel } from "./chrono-claim-check.js";
import { CHRONO_CLAIM_TOPICS } from "./chrono-claim-topics.js";
import { generateChronoCivicModel } from "./chrono-civic-process.js";
import { CHRONO_CIVIC_TOPICS } from "./chrono-civic-topics.js";
import { generateChronoEconomicModel } from "./chrono-economic-choice.js";
import { CHRONO_ECONOMIC_TOPICS } from "./chrono-economic-topics.js";
import { presentChronoModel } from "./chrono-presentation.js";
import { CHRONO_CASE_TOPICS } from "./chrono-case-topics.js";
import { generateChronoCaseModel, type ChronoCaseModel } from "./chrono-case-reasoning.js";

export interface ChronoSceneOptions { segmentId: string; avoid?: ReadonlySet<string>; gradeBand?: string }

export function chronoSceneSegment(model: ReturnType<typeof generateChronoSourceModel> | ReturnType<typeof generateChronoMapModel> | ReturnType<typeof generateChronoCauseModel> | ReturnType<typeof generateChronoClaimModel> | ReturnType<typeof generateChronoCivicModel> | ReturnType<typeof generateChronoEconomicModel> | ChronoCaseModel, options: ChronoSceneOptions) {
  const strings: string[] = [];
  const visit = (value: unknown): void => {
    if (typeof value === "string" || typeof value === "number") strings.push(String(value).normalize("NFKC").toLowerCase());
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  visit(model);
  for (const avoided of options.avoid ?? []) {
    const token = avoided.normalize("NFKC").trim().toLowerCase();
    if (token && strings.some((value) => value === token || (token.length > 3 && value.includes(token)))) return null;
  }
  return {
    version: "teaching-segment/v1" as const, segmentId: options.segmentId,
    domain: "social_studies" as const,
    path: "First we will work through the evidence together. Then you will try different content without a score.",
    model: presentChronoModel(model),
  };
}

export function generateChronoSourceTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const history = CHRONO_HISTORY_TOPICS[canonicalSkillId];
  if (history?.kind === "chrono-source-inquiry") return chronoSceneSegment(generateChronoSourceModel(chronoSourceQuestions(canonicalSkillId, history.example, options.gradeBand)), options);
  const topic = CHRONO_INQUIRY_TOPICS[canonicalSkillId];
  return topic ? chronoSceneSegment(generateChronoSourceModel(chronoSourceQuestions(canonicalSkillId, topic.example, options.gradeBand)), options) : null;
}

export function generateChronoCauseTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const topic = CHRONO_HISTORY_TOPICS[canonicalSkillId];
  return topic?.kind === "chrono-cause-consequence" ? chronoSceneSegment(generateChronoCauseModel({ ...topic.example, languageStyle: options.gradeBand && ["PRE_K", "K", "1", "2"].includes(options.gradeBand) ? "early" : topic.example.languageStyle }), options) : null;
}

export function generateChronoClaimTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const topic = CHRONO_CLAIM_TOPICS[canonicalSkillId];
  return topic ? chronoSceneSegment(generateChronoClaimModel(topic.example), options) : null;
}

export function generateChronoCivicTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const caseTopic = CHRONO_CASE_TOPICS[canonicalSkillId];
  if (caseTopic?.kind === "chrono-civic-process") return chronoSceneSegment(generateChronoCaseModel(caseTopic), options);
  const topic = CHRONO_CIVIC_TOPICS[canonicalSkillId];
  return topic ? chronoSceneSegment(generateChronoCivicModel(topic.example), options) : null;
}

export function generateChronoEconomicTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const caseTopic = CHRONO_CASE_TOPICS[canonicalSkillId];
  if (caseTopic?.kind === "chrono-economic-choice") return chronoSceneSegment(generateChronoCaseModel(caseTopic), options);
  const topic = CHRONO_ECONOMIC_TOPICS[canonicalSkillId];
  return topic ? chronoSceneSegment(generateChronoEconomicModel(topic.example), options) : null;
}

export function generateChronoMapTopic(canonicalSkillId: string, options: ChronoSceneOptions) {
  const topic = CHRONO_GEOGRAPHY_TOPICS[canonicalSkillId];
  return topic ? chronoSceneSegment(generateChronoMapModel(topic.example), options) : null;
}
