import type { TeachingDomainModule } from "./types.js";
import { chronoTimelineModelSchema } from "./chrono-timeline.js";
import { chronoSourceModelSchema } from "./chrono-source-inquiry.js";
import { chronoMapModelSchema } from "./chrono-place-map.js";
import { chronoCauseModelSchema } from "./chrono-cause-consequence.js";
import { chronoClaimModelSchema } from "./chrono-claim-check.js";
import { chronoCivicModelSchema } from "./chrono-civic-process.js";
import { chronoEconomicModelSchema } from "./chrono-economic-choice.js";
import { attachChronoTeaching } from "./chrono-generators.js";
import { resolveChronoTopic } from "./chrono-topic-map.js";
import { chronoCaseModelSchema } from "./chrono-case-reasoning.js";

export * from "./chrono-timeline.js";
export * from "./chrono-generators.js";
export * from "./chrono-topic-map.js";
export * from "./chrono-source-inquiry.js";
export * from "./chrono-place-map.js";
export * from "./chrono-cause-consequence.js";
export * from "./chrono-claim-check.js";
export * from "./chrono-civic-process.js";
export * from "./chrono-economic-choice.js";

export const chronoTeachingDomain: TeachingDomainModule = {
  tutor: "chrono",
  resolveTopic: (ids) => resolveChronoTopic(ids) ?? null,
  modelSchemas: [chronoTimelineModelSchema, chronoSourceModelSchema, chronoMapModelSchema, chronoCauseModelSchema, chronoClaimModelSchema, chronoCivicModelSchema, chronoEconomicModelSchema, chronoCaseModelSchema],
  attach: attachChronoTeaching,
};
