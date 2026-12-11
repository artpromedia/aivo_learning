import "server-only";
import { platformPolicyResponseSchema, type PlatformPolicyResponse } from "@aivo/admin-contracts";
import { readIntelSummary } from "./intel-summary";

export function readPolicy() {
  return readIntelSummary<PlatformPolicyResponse>("policy","admin-svc.policy",value => {
    const pair = platformPolicyResponseSchema.parse(value);
    if (Boolean(pair.planner.data) !== Boolean(pair.ranker.data)) throw Error("unverified_pair");
    return pair;
  },result => ({planner:result,ranker:result}));
}
