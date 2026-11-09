import { waveModelSchema } from "./spark-waves.js";
import { circuitModelSchema } from "./spark-circuits.js";
import { forceModelSchema } from "./spark-forces.js";
import { energyModelSchema } from "./spark-energy.js";
import { fairTestModelSchema } from "./spark-fair-test.js";
import { measurementModelSchema } from "./spark-measurement.js";
import { matterModelSchema } from "./spark-matter.js";
import { reactionModelSchema } from "./spark-reactions.js";
import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerSparkAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const sparkTeachingDomain: TeachingDomainModule = {
  tutor: "spark", modelSchemas: [fairTestModelSchema, measurementModelSchema, matterModelSchema, reactionModelSchema, forceModelSchema, energyModelSchema, waveModelSchema, circuitModelSchema],
  attach: (lesson, ctx) => attach?.(lesson, ctx) ?? lesson,
};
