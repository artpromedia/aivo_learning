import type { DiscoveryStartOptions, DiscoverySupport } from "@aivo/aivo-intelligence-contracts";
import { PrelearnerError, type Scope } from "@aivo/prelearner/domain";
import { resolveGuardianSeat, resolveTeacherLink } from "@aivo/db";
import { resolveBaselineRunAuthority } from "../lib/baseline-run-authority.js";
import { accountActive, isLearner, type Actor, type Child } from "./prelearner-authority.js";
import { mayUseScopedRun, preparationStart, type PreparedStart } from "./prelearner-store.js";
import { loadBaselineReadiness } from "./baseline-readiness.js";
import { scopePreparationPolicy } from "./prelearner-policy.js";
import { type BaselineAccessContext, resolveStartAccessContext, scopedStartAccess } from "./baseline-access-context.js";
import { loadDiscoveryOpening } from "./discovery-opening-evidence.js";
import { resolveLearnerInstructionLanguage } from "./learner-instruction-language.js";

export type DiscoveryFaultKind = "permission" | "consent" | "conflict" | "invalid" | "offline" | "configuration" | "model";
export class DiscoveryFault extends Error {
  constructor(readonly reason: DiscoveryFaultKind, message: string, readonly retryable = false) { super(message); }
}
export const denied = () => new DiscoveryFault("permission", "This discovery is unavailable for this account.");
export const changed = () => new DiscoveryFault("conflict", "This discovery changed. Open the current screen and try again.", true);
export async function reviewer(tx: any, actor: Actor, child: Child): Promise<"parent"|"teacher"> {
  if (child.tenantId !== actor.tenantId || !await accountActive(tx, actor.sub, true)) throw denied();
  if (actor.role.toUpperCase() === "TEACHER" && (await resolveTeacherLink(tx, actor, child.id)).allow) return "teacher";
  if (child.parentId === actor.sub || (await resolveGuardianSeat(tx, actor, child.id)).allow) return "parent";
  throw denied();
}
export async function participant(tx:any, actor:Actor, child:Child, scope:Scope|null) {
  if (actor.tenantId !== child.tenantId || !await accountActive(tx,actor.sub,!isLearner(actor,child))) throw denied();
  const authority = await resolveBaselineRunAuthority(tx,actor,child);
  if (!authority.allow || !["learner_self","guardian_facilitator","school_proctor"].includes(authority.capability)) throw denied();
  if (scope && !await mayUseScopedRun(tx,actor,child,scope)) throw denied();
  return authority;
}
async function optionalRound(tx:any, actor:Actor, child:Child, options:DiscoveryStartOptions) {
  const { preparationSource: source, preparationCycle: cycleId } = options;
  if (Boolean(source) !== Boolean(cycleId)) throw new DiscoveryFault("invalid","Choose a complete preparation round.");
  let result: PreparedStart;
  try { result = await preparationStart(tx,child,source && cycleId ? {source,cycleId} : undefined); }
  catch (error) { if (error instanceof PrelearnerError) return null; throw error; }
  return await mayUseScopedRun(tx,actor,child,result.scope) ? result : null;
}
export async function readinessFor(tx:any, child:Child, prepared:PreparedStart|null) {
  const baseline = await loadBaselineReadiness(tx,{learnerId:child.id});
  return prepared ? scopePreparationPolicy(baseline,prepared.receipts,prepared.scope.source,prepared.frozen) : baseline;
}

const labels:Record<DiscoverySupport,string> = {
  readDirections:"Read directions aloud",readPassage:"Read passages aloud when permitted",largeText:"Large text",
  quietLayout:"Quiet layout",breaks:"Breaks",untimed:"Extra time",aac:"Alternative communication",
};
export const supportLabels = (supports:DiscoverySupport[]) => supports.map(key => labels[key]);
interface ReportedField { field:string; value:string; source:string; refs:string[]; owner?:string; sponsor?:"district"|"family" }
export interface ReportedProjection {
  supports:DiscoverySupport[]; theme?:string; fields:ReportedField[]; sourceRefs:string[];
  conflicts:{field:string;values:{value:string;source:string}[]}[];
}
function extractProjection(ctx:BaselineAccessContext, prepared:PreparedStart|null, options:DiscoveryStartOptions, actor:Actor, child:Child) {
  const refs = (prepared?.receipts ?? []).map(r => r.role + "/" + r.submissionId);
  const fields:ReportedField[] = [];
  const supports = new Set<DiscoverySupport>();
  const register = (field:string,value:string,source:string, references:string[] = [],owner?:string,sponsor?:"district"|"family") => {
    if (!fields.some(f=>f.field===field && f.value===value && f.source===source && f.refs.join()===references.join())) fields.push({field,value,source,refs:references,...(owner?{owner}:{}),...(sponsor?{sponsor}:{})});
  };
  const add = (key:DiscoverySupport,source:string) => { supports.add(key); register("support",key,source); };
  if (ctx.requiresReadAloud) add("readDirections",ctx.fieldSources.requiresReadAloud ?? "access_record");
  if (ctx.requiresAAC) add("aac",ctx.fieldSources.requiresAAC ?? "access_record");
  if (ctx.extendedTime) add("untimed",ctx.fieldSources.extendedTime ?? "access_record");
  if (ctx.breaksPreferred) add("breaks",ctx.fieldSources.breaksPreferred ?? "access_record");
  if (ctx.sensory.reducedAudio || ctx.sensory.reducedMotion) add("quietLayout",ctx.fieldSources.sensory ?? "access_record");
  const choosing = isLearner(actor,child) ? "learner_choice" : "facilitator_choice";
  for (const key of options.supports ?? []) { supports.add(key); register("support",key,choosing,[],actor.sub); }
  for (const interest of ctx.interests) register("interest",interest,ctx.fieldSources.interests ?? "access_record");
  if (options.theme) register("interest",options.theme,choosing,[],actor.sub);
  if (ctx.responseMode) register("responseMode",ctx.responseMode,ctx.fieldSources.responseMode ?? "access_record");
  for (const r of prepared?.receipts ?? []) {
    // Explicitly selected fields only. The instrument's instruction language
    // does not establish a home language. Free notes and diagnoses stay out.
    const keys = {"strengths.INT-01":"interest","context.CTX-01":"instructionLanguage",
      "responseMethod.method":"responseMode","communicationMode.mode":"communicationMode"} as const;
    for (const [key,field] of Object.entries(keys)) {
      const raw = r.answers[key]?.v;
      const values = Array.isArray(raw) ? raw : [raw];
      for (const v of values) if (typeof v === "string" && v.length > 0 && v.length <= 96) register(field,v,r.role,[r.submissionId],r.respondentId,r.source);
    }
  }
  const conflicts = ["instructionLanguage","responseMode","communicationMode"].flatMap(field=>{
    const values = fields.filter(f=>f.field===field).map(f=>({value:f.value,source:f.source}));
    return new Set(values.map(v=>v.value)).size>1 ? [{field,values}] : [];
  });
  const reported:ReportedProjection = {supports:[...supports], fields, conflicts,
    sourceRefs:[...new Set([...refs,...ctx.sources.canonicalAssessmentIds,...ctx.sources.officialEvidenceIds,...ctx.sources.iepProfileIds])],
    ...(options.theme || ctx.interests[0] ? {theme:options.theme ?? ctx.interests[0]} : {})};
  return reported;
}
export async function prepareDiscovery(tx:any,actor:Actor,child:Child,options:DiscoveryStartOptions) {
  const prepared = await optionalRound(tx,actor,child,options);
  const readiness = await readinessFor(tx,child,prepared);
  if (!readiness.readiness.canStart) throw new DiscoveryFault("conflict","Required discovery preparation is still in progress.",true);
  const access = prepared ? await scopedStartAccess(tx,child,prepared.receipts) : await resolveStartAccessContext(tx,child);
  if (!access.ok) throw new DiscoveryFault("offline","Learning supports are temporarily unavailable.",true);
  if (prepared) await preparationStart(tx,child,prepared.scope,true,prepared);
  const reported = extractProjection(access.context,prepared,options,actor,child);
  const instruction = await resolveLearnerInstructionLanguage(tx,{tenantId:child.tenantId,learnerId:child.id});
  const { firstActivityByDomain } = await loadDiscoveryOpening(
    tx, child, access.context, !!prepared || !!options.preparationCycle,
  );
  return {scope:prepared?.scope ?? null,reported,engineContext:{
    ...(firstActivityByDomain ? {firstActivityByDomain} : {}),
    functioningLevel:(child as Child & {functioningLevel?:string}).functioningLevel, supports:reported.supports, ...(reported.theme ? {theme:reported.theme} : {}),
    ...(access.context.responseMode ? {responseMode:access.context.responseMode} : {}),locale:instruction.locale,
  }};
}
