import { compositionModelSchema } from "./muse-composition.js";
import { colorModelSchema } from "./muse-color.js";
import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerMuseAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void { attach = handler; }
export const museTeachingDomain: TeachingDomainModule = {
  tutor: "muse", modelSchemas: [compositionModelSchema, colorModelSchema],
  attach: (lesson, ctx) => attach?.(lesson, ctx) ?? lesson,
};
