import type { TeachingDomainModule } from "./types.js";
import { chronoTimelineModelSchema } from "./chrono-timeline.js";
import { chronoSourceModelSchema } from "./chrono-source-inquiry.js";
import { attachChronoTeaching } from "./chrono-generators.js";

export * from "./chrono-timeline.js";
export * from "./chrono-generators.js";
export * from "./chrono-topic-map.js";
export * from "./chrono-source-inquiry.js";

export const chronoTeachingDomain: TeachingDomainModule = {
  tutor: "chrono",
  modelSchemas: [chronoTimelineModelSchema, chronoSourceModelSchema],
  attach: attachChronoTeaching,
};
