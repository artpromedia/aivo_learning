import { z } from "zod";
import { accessProgramSchema, accessSnapshotSchema, runAccessControl, accessCounterfactuals } from "./pixel-access-control.js";
import { ACCESS_FOCUSES } from "./pixel-access-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const accessStateSchema = z.object({ access: z.literal("sandbox"), program: accessProgramSchema, cursor: z.number().int().min(0).max(7), derived: z.object({ snapshot: accessSnapshotSchema, trace: z.array(accessSnapshotSchema).max(7) }).strict() }).strict();
export type AccessState = z.infer<typeof accessStateSchema>;
export type AccessModel = PixelModel<AccessState, "result", "ignore-control", typeof ACCESS_FOCUSES[number]>;
export function deriveAccessState(s: Omit<AccessState, "derived">): AccessState["derived"] {
  const run = runAccessControl(s.program);
  if (s.cursor > run.trace.length) throw new RangeError("Cursor beyond defensive trace");
  const trace = run.trace.slice(0, s.cursor); return { snapshot: trace.at(-1) ?? run.initial, trace };
}
export function accessAnswer(s: AccessState): string { return runAccessControl(s.program).final.result!; }
export function accessClaimHolds(s: AccessState, _claim: AccessModel["misconception"]["claim"]): boolean {
  return accessAnswer(s) === runAccessControl(accessCounterfactuals(s.program)[0]!.program).final.result;
}
export const accessControlModelSchema = pixelModelSchemaForKind<typeof accessStateSchema, ["result"], ["ignore-control"], [...typeof ACCESS_FOCUSES]>("access_control", {
  state: accessStateSchema, asks: ["result"], claims: ["ignore-control"], focuses: [...ACCESS_FOCUSES], derive: deriveAccessState, answer: accessAnswer, claim: accessClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.facts.length === 0 && s.derived.snapshot.event === null,
});
