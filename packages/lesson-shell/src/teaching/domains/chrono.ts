import type { TeachingDomainModule } from "./types.js";
import { chronoTimelineModelSchema } from "./chrono-timeline.js";
import { chronoSourceModelSchema } from "./chrono-source-inquiry.js";
import { chronoMapModelSchema } from "./chrono-place-map.js";
import { attachChronoTeaching } from "./chrono-generators.js";

export * from "./chrono-timeline.js";
export * from "./chrono-generators.js";
export * from "./chrono-topic-map.js";
export * from "./chrono-source-inquiry.js";
export * from "./chrono-place-map.js";

export const chronoTeachingDomain: TeachingDomainModule = {
  tutor: "chrono",
  modelSchemas: [chronoTimelineModelSchema, chronoSourceModelSchema, chronoMapModelSchema],
  attach: attachChronoTeaching,
};
