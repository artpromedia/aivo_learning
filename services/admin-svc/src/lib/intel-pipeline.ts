import {
  platformPipelineResponseSchema,platformPipelineStageSchema,
  type PlatformPipelineResponse,type PlatformPipelineStage,
} from "@aivo/admin-contracts";
import { hasPlatformCapability, Permission } from "@aivo/security";
import type { IntelActor } from "./intel-read.js";
import { policySummary, type PolicyBinding } from "./intel-policy.js";

const curriculum = ["sources","sync","review","licenses","alerts"];
type Result = PlatformPipelineResponse["stages"][number]["result"];
type Projection = Partial<Record<PlatformPipelineStage,unknown>>;
type Owner = {metrics:Projection} | {error:"not_configured"|"unavailable"|"permission_limited"};

/** Forward only the already verified human bearer to the fixed identity owner
 * route. Never retry as the service, follow redirects, or reuse a list page. */
export async function identityProjection(token:string|undefined):Promise<Owner> {
  if (!token) return {error:"permission_limited"};
  const base = process.env.IDENTITY_SVC_URL;
  if (!base) return {error:"not_configured"};
  try {
    const url=new URL("/api/platform/curriculum-sync/pipeline-summary",base);
    const response=await fetch(url,{
      headers:{authorization:token},signal:AbortSignal.timeout(700),redirect:"error",cache:"no-store",
    });
    if (response.status===401||response.status===403) return {error:"permission_limited"};
    if (response.status===404) return {error:"not_configured"};
    if (!response.ok) return {error:"unavailable"};
    const wire=await response.json() as {metrics:Projection};
    if (!wire?.metrics || Object.keys(wire).length!==1 || Object.keys(wire.metrics).some(k=>!curriculum.includes(k)))
      return {error:"unavailable"};
    return {metrics:wire.metrics};
  } catch {return {error:"unavailable"};}
}

export async function pipelineRead(actor:IntelActor, identity:()=>Promise<Owner>, policy?:PolicyBinding):Promise<PlatformPipelineResponse> {
  const curriculumAllowed=actor.role==="PLATFORM_ADMIN" && hasPlatformCapability(actor,"curriculumSources.manage");
  const licenses=curriculumAllowed && actor.has(Permission.ComplianceRead);
  const models=actor.has(Permission.AiRead) && hasPlatformCapability(actor,"model_program.read");
  const [owner,pair]=await Promise.all([
    curriculumAllowed ? identity().catch(() => ({error:"unavailable" as const})) : {error:"permission_limited" as const},
    models ? policySummary(policy) : null,
  ]);
  const readAt=new Date().toISOString();
  const denied = (state:"permission_limited"|"not_configured"|"unavailable",source:string):Result => ({
    state,source:state==="permission_limited"?"platform":source,readAt,sourceAsOf:null,missingSources:[],data:null,
    reasonCode:state==="permission_limited"?"forbidden":state==="not_configured"?"aggregate_not_configured":"owner_read_failed",
  });
  const countResult = (source:string,raw:unknown,sourceAsOf:string|null=null):Result => {
    if (!raw || typeof raw !== "object" || Object.keys(raw).length!==2 || !("count" in raw) || !("worst" in raw)
        || typeof raw.count!=="number" || !Number.isSafeInteger(raw.count) || raw.count<0
        || (raw.count===0 ? raw.worst!==null : !["critical","high","medium","info","clear"].some(v=>v===raw.worst)))
      return denied("unavailable",source);
    return {source,state:raw.count?"ok":"empty",data:raw as Result["data"],reasonCode:null,missingSources:[],readAt,sourceAsOf};
  };
  const project = (stage:PlatformPipelineStage):Result => {
    if (curriculum.includes(stage)) {
      const source="identity-svc.curriculum."+stage;
      if ((stage==="licenses"||stage==="alerts") && !licenses) return denied("permission_limited",source);
      if ("error" in owner) return denied(owner.error,source);
      const value=countResult(source,owner.metrics[stage]);
      if (stage==="alerts" && ["sources","sync","licenses"].some(k=>!countResult(source,owner.metrics[k as PlatformPipelineStage]).data))
        return denied("unavailable",source);
      return value;
    }
    if (!models) return denied("permission_limited","platform");
    if (stage==="policy" && pair) {
      const source="admin-svc.policy";
      const {planner,ranker}=pair;
      if (!planner.data || !ranker.data)
        return denied(planner.state==="not_configured"?"not_configured":"unavailable",source);
      const active=[planner.data,ranker.data].filter(p=>p.mode==="serving");
      const worst=!active.length ? null : active.some(p=>p.decision==="blocked") ? "critical"
        : active.some(p=>p.decision==="hold") ? "high" : "clear";
      return countResult(source,{count:active.length,worst},
        new Date(Math.min(Date.parse(planner.data.verifiedAt),Date.parse(ranker.data.verifiedAt))).toISOString());
    }
    // Model-serving does not publish an authorized complete aggregate for
    // these stages. The operator-status endpoints expose bounded pages only.
    return denied("not_configured","model-serving."+stage);
  };
  return platformPipelineResponseSchema.parse({
    stages:platformPipelineStageSchema.options.map(stage=>({stage,result:project(stage)})),
  });
}
