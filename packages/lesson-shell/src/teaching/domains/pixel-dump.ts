import type { DeviceModel } from "./pixel-device-model.js";
import type { ChangeModel } from "./pixel-change-model.js";
import type { EvalModel } from "./pixel-eval-model.js";
import type { UiModel } from "./pixel-ui-model.js";
import type { AccessModel } from "./pixel-access-model.js";
import type { NetworkModel } from "./pixel-network-model.js";
import type { QueryModel } from "./pixel-query-model.js";
import type { ModuleModel } from "./pixel-module-model.js";
import type { CommandGridModel } from "./pixel-grid-model.js";
import type { EventModel } from "./pixel-event-model.js";
import type { TraceModel } from "./pixel-trace-model.js";
import type { DebugModel } from "./pixel-debug-model.js";
import type { StructureModel } from "./pixel-structure-model.js";
import type { AlgorithmModel } from "./pixel-algorithm-model.js";

export function pixelLearnerCopy(model: CommandGridModel | EventModel | TraceModel | DebugModel | StructureModel | AlgorithmModel | ModuleModel | UiModel | QueryModel | NetworkModel | AccessModel | EvalModel | ChangeModel | DeviceModel): string[] {
  const taskCopy = (task: (CommandGridModel | EventModel | TraceModel | DebugModel | StructureModel | AlgorithmModel | ModuleModel | UiModel | QueryModel | NetworkModel | AccessModel | EvalModel | ChangeModel | DeviceModel)["guided"]) => [task.prompt, ...task.hints, task.right, ...task.choices.flatMap(c => [c.label, ...(c.feedback ? [c.feedback] : [])])];
  return [model.construct, ...model.beats.flatMap(b => [b.caption, ...(b.why ? [b.why] : [])]),
    ...taskCopy(model.guided), model.misconception.prompt, model.misconception.feedbackYes, model.misconception.feedbackNo,
    ...model.misconception.reteach.flatMap(b => [b.caption, ...(b.why ? [b.why] : [])]), ...taskCopy(model.misconception.fresh)];
}

export function dumpPixelScript(model: CommandGridModel | EventModel | TraceModel | DebugModel | StructureModel | AlgorithmModel | ModuleModel | UiModel | QueryModel | NetworkModel | AccessModel | EvalModel | ChangeModel | DeviceModel): string {
  return [model.construct,
    ...model.beats.map(b => `MODEL: ${b.caption}\n${b.why ? `WHY: ${b.why}\n` : ""}STATE: ${JSON.stringify(b.state)}`),
    `GUIDED: ${JSON.stringify(model.guided)}`,
    `CLAIM: ${model.misconception.prompt}\n${model.misconception.feedbackYes}\n${model.misconception.feedbackNo}`,
    ...model.misconception.reteach.map(b => `RETEACH: ${b.caption}\n${b.why ?? ""}\nSTATE: ${JSON.stringify(b.state)}`),
    `FRESH: ${JSON.stringify(model.misconception.fresh)}`].join("\n");
}
