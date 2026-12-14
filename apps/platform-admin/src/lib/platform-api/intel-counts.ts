import "server-only";
import { platformPipelineResponseSchema, type PlatformPipelineResponse } from "@aivo/admin-contracts";
import { readIntelSummary } from "./intel-summary";
import { intelAccess,stages } from "./intel-access";

export async function readPipeline(access:ReturnType<typeof intelAccess>) {
  if (!access.stages.length) return [];
  const summary = await readIntelSummary<PlatformPipelineResponse>("pipeline","admin-svc.pipeline",
    raw=>platformPipelineResponseSchema.parse(raw), result=>({stages:stages.map(stage=>({stage,result}))}));
  return summary.stages.filter(({stage})=>access.stages.includes(stage)).map(({stage,result})=>{
    if (!access.canSummarize(stage)) return {stage,result:{
      data:null,state:"permission_limited" as const,reasonCode:"forbidden",source:"platform",
      readAt:result.readAt,sourceAsOf:null,missingSources:[],
    }};
    if (result.state==="partial" || result.state==="estimated") return {stage,result:{...result,data:null}};
    return {stage,result};
  });
}
