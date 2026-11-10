import { deviceBenchModelSchema } from "./pixel-device-model.js";
import { changeReviewModelSchema } from "./pixel-change-model.js";
import { evalModelSchema } from "./pixel-eval-model.js";
import type { TeachingDomainModule } from "./types.js";
import { commandGridModelSchema } from "./pixel-grid-model.js";
import { blockEventsModelSchema } from "./pixel-event-model.js";
import { textTraceModelSchema } from "./pixel-trace-model.js";
import { debugTestModelSchema } from "./pixel-debug-model.js";
import { dataStructureModelSchema } from "./pixel-structure-model.js";
import { algorithmTraceModelSchema } from "./pixel-algorithm-model.js";

import { moduleContractModelSchema } from "./pixel-module-model.js";

import { uiEventFlowModelSchema } from "./pixel-ui-model.js";
import { accessControlModelSchema } from "./pixel-access-model.js";
import { networkPathModelSchema } from "./pixel-network-model.js";
import { dataQueryModelSchema } from "./pixel-query-model.js";

let attach: TeachingDomainModule["attach"];
export function registerPixelAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const pixelTeachingDomain: TeachingDomainModule = {
  tutor: "pixel",
  modelSchemas: [commandGridModelSchema, blockEventsModelSchema, textTraceModelSchema, debugTestModelSchema, dataStructureModelSchema, algorithmTraceModelSchema, moduleContractModelSchema, uiEventFlowModelSchema, dataQueryModelSchema, networkPathModelSchema, accessControlModelSchema, evalModelSchema, changeReviewModelSchema, deviceBenchModelSchema],
  attach: (lesson, context) => attach?.(lesson, context) ?? lesson,
};
