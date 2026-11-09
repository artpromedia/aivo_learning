import type { TeachingDomainModule } from "./types.js";
import { chronoTimelineModelSchema } from "./chrono-timeline.js";
import { attachChronoTeaching } from "./chrono-generators.js";

export * from "./chrono-timeline.js";
export * from "./chrono-generators.js";
export * from "./chrono-topic-map.js";

export const chronoTeachingDomain: TeachingDomainModule = {
  tutor: "chrono",
  modelSchemas: [chronoTimelineModelSchema],
  attach: attachChronoTeaching,
};
