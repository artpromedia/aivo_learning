import { waveModelSchema } from "./spark-waves.js";
import { circuitModelSchema } from "./spark-circuits.js";
import { forceModelSchema } from "./spark-forces.js";
import { energyModelSchema } from "./spark-energy.js";
import { fairTestModelSchema } from "./spark-fair-test.js";
import { measurementModelSchema } from "./spark-measurement.js";
import { matterModelSchema } from "./spark-matter.js";
import { reactionModelSchema } from "./spark-reactions.js";
import { lifeKit } from "./spark-life.js";
import { inheritanceKit } from "./spark-inheritance.js";
import { ecologyKit } from "./spark-ecology.js";
import { geologyKit } from "./spark-geology.js";
import { skyKit } from "./spark-sky.js";
import { earthCycleKit } from "./spark-earth-cycle.js";
import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerSparkAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const sparkTeachingDomain: TeachingDomainModule = {
  tutor: "spark", modelSchemas: [fairTestModelSchema, measurementModelSchema, matterModelSchema, reactionModelSchema, forceModelSchema, energyModelSchema, waveModelSchema, circuitModelSchema, lifeKit.modelSchema, inheritanceKit.modelSchema, ecologyKit.modelSchema, geologyKit.modelSchema, skyKit.modelSchema, earthCycleKit.modelSchema],
  attach: (lesson, ctx) => attach?.(lesson, ctx) ?? lesson,
};
