import { z } from "zod";
import { changeProgramSchema, changeSnapshotSchema, runChangeReview, changeCounterfactuals } from "./pixel-change-review.js";
import { CHANGE_FOCUSES } from "./pixel-change-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const changeStateSchema = z.object({ change: z.literal("project"), program: changeProgramSchema, cursor: z.number().int().min(0).max(7), derived: z.object({ snapshot: changeSnapshotSchema, trace: z.array(changeSnapshotSchema).max(7) }).strict() }).strict();
export type ChangeState = z.infer<typeof changeStateSchema>;
export type ChangeModel = PixelModel<ChangeState, "result", "ignore-change", typeof CHANGE_FOCUSES[number]>;
export function deriveChangeState(s: Omit<ChangeState, "derived">): ChangeState["derived"] {
  const run = runChangeReview(s.program);
  if (s.cursor > run.trace.length) throw new RangeError("Cursor beyond change trace");
  const trace = run.trace.slice(0, s.cursor); return { snapshot: trace.at(-1) ?? run.initial, trace };
}
export function changeAnswer(s: ChangeState): string { return runChangeReview(s.program).final.result!; }
export function changeClaimHolds(s: ChangeState, _claim: ChangeModel["misconception"]["claim"]): boolean {
  return changeAnswer(s) === runChangeReview(changeCounterfactuals(s.program)[0]!.program).final.result;
}
export const changeReviewModelSchema = pixelModelSchemaForKind<typeof changeStateSchema, ["result"], ["ignore-change"], [...typeof CHANGE_FOCUSES]>("change_review", {
  state: changeStateSchema, asks: ["result"], claims: ["ignore-change"], focuses: [...CHANGE_FOCUSES], derive: deriveChangeState, answer: changeAnswer, claim: changeClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.facts.length === 0 && s.derived.snapshot.event === null,
});
