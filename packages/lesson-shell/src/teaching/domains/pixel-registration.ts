import type { TeachingDomainModule } from "./types.js";
import { commandGridModelSchema } from "./pixel-grid-model.js";
import { blockEventsModelSchema } from "./pixel-event-model.js";
import { textTraceModelSchema } from "./pixel-trace-model.js";
import { debugTestModelSchema } from "./pixel-debug-model.js";
import { dataStructureModelSchema } from "./pixel-structure-model.js";

let attach: TeachingDomainModule["attach"];
export function registerPixelAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const pixelTeachingDomain: TeachingDomainModule = {
  tutor: "pixel",
  modelSchemas: [commandGridModelSchema, blockEventsModelSchema, textTraceModelSchema, debugTestModelSchema, dataStructureModelSchema],
  attach: (lesson, context) => attach?.(lesson, context) ?? lesson,
};
