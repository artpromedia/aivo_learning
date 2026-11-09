import { fairTestModelSchema } from "./spark-fair-test.js";
import { measurementModelSchema } from "./spark-measurement.js";
import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerSparkAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const sparkTeachingDomain: TeachingDomainModule = {
  tutor: "spark", modelSchemas: [fairTestModelSchema, measurementModelSchema],
  attach: (lesson, ctx) => attach?.(lesson, ctx) ?? lesson,
};
