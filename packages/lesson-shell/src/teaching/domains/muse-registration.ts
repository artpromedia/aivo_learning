import { compositionModelSchema } from "./muse-composition.js";
import { colorModelSchema } from "./muse-color.js";
import { drawingModelSchema } from "./muse-drawing.js";
import { paintModelSchema } from "./muse-painting.js";
import { collageModelSchema } from "./muse-collage.js";
import { printModelSchema } from "./muse-print.js";
import { formModelSchema } from "./muse-form.js";
import { craftModelSchema } from "./muse-craft.js";
import { frameModelSchema } from "./muse-frame.js";
import { layoutModelSchema } from "./muse-layout.js";
import { planModelSchema } from "./muse-plan.js";
import { contextModelSchema } from "./muse-context.js";
import { critiqueModelSchema } from "./muse-critique.js";
import { portfolioModelSchema } from "./muse-portfolio.js";
import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerMuseAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void { attach = handler; }
export const museTeachingDomain: TeachingDomainModule = {
  tutor: "muse", modelSchemas: [compositionModelSchema, colorModelSchema, drawingModelSchema, paintModelSchema, collageModelSchema, printModelSchema, formModelSchema, craftModelSchema, frameModelSchema, layoutModelSchema, planModelSchema, contextModelSchema, critiqueModelSchema, portfolioModelSchema],
  attach: (lesson, ctx) => attach?.(lesson, ctx) ?? lesson,
};
