import { z } from "zod";
import { networkProgramSchema, networkSnapshotSchema, runNetworkPath, networkCounterfactuals } from "./pixel-network-path.js";
import { NETWORK_FOCUSES } from "./pixel-network-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const networkStateSchema = z.object({ network: z.literal("simulation"), program: networkProgramSchema, cursor: z.number().int().min(0).max(25), derived: z.object({ snapshot: networkSnapshotSchema, trace: z.array(networkSnapshotSchema).max(25) }).strict() }).strict();
export type NetworkState = z.infer<typeof networkStateSchema>;
export type NetworkModel = PixelModel<NetworkState, "result", "ignore-rule", typeof NETWORK_FOCUSES[number]>;
export function deriveNetworkState(s: Omit<NetworkState, "derived">): NetworkState["derived"] {
  const run = runNetworkPath(s.program);
  if (s.cursor > run.trace.length) throw new RangeError("Cursor beyond simulation trace");
  const trace = run.trace.slice(0, s.cursor); return { snapshot: trace.at(-1) ?? run.initial, trace };
}
export function networkAnswer(s: NetworkState): string { return runNetworkPath(s.program).final.result!; }
export function networkClaimHolds(s: NetworkState, _claim: NetworkModel["misconception"]["claim"]): boolean {
  return networkAnswer(s) === runNetworkPath(networkCounterfactuals(s.program)[0]!.program).final.result;
}
export const networkPathModelSchema = pixelModelSchemaForKind<typeof networkStateSchema, ["result"], ["ignore-rule"], [...typeof NETWORK_FOCUSES]>("network_path", {
  state: networkStateSchema, asks: ["result"], claims: ["ignore-rule"], focuses: [...NETWORK_FOCUSES], derive: deriveNetworkState, answer: networkAnswer, claim: networkClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.path.length === 0 && s.derived.snapshot.packets.length === 0 && s.derived.snapshot.missing.length === 0 && s.derived.snapshot.ticks === null && s.derived.snapshot.event === null,
});
