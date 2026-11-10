import { z } from "zod";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const REHEARSAL_FOCUSES = ["which_met","trend","next_step"] as const;
export const REHEARSAL_SCENARIOS = ["lead-sectional-feedback","revise-after-reading","defend-work-interpretation","evaluate-own-intonation","evaluate-rhythmic-precision","revise-own-expression","revise-after-feedback","rubric-evaluate","evidence-based-critique","rehearse-and-select","create-perform-respond","7","5","8"] as const;
export const REHEARSAL_CRITERIA = {
  steady_tempo: { label: "Tempo deviation in beats per minute", lower: true, target: 2 },
  correct_notes: { label: "Note entries needing repair", lower: true, target: 0 },
  dynamic_contrast: { label: "Observed dynamic contrast in decibels", lower: false, target: 6 },
  intonation: { label: "Annotated distance from a reference in cents", lower: true, target: 10 },
  alignment: { label: "Annotated entrance separation in milliseconds", lower: true, target: 30 },
  revision: { label: "Unresolved written revision requests", lower: true, target: 0 }
} as const;
const criterion = z.enum(["steady_tempo","correct_notes","dynamic_contrast","intonation","alignment","revision"]);
const attempt = z.object({ label: z.string().min(1).max(30), value: z.number().int().min(0).max(200), bar: z.number().int().min(1).max(32), beat: z.number().int().min(1).max(4), observation: z.string().min(1).max(180) }).strict();
const input = z.object({ highlight: z.boolean().optional(), goal: z.object({ criterion, target: z.number().int().min(0).max(100), instruction: z.string().min(1).max(180) }).strict(), attempts: z.array(attempt).min(2).max(12), sharing: z.enum(["private","teacher_only"]), recordingRequired: z.literal(false) }).strict();
const facts = z.object({ criterionLabel: z.string(), lowerBetter: z.boolean(), met: z.array(z.boolean()), best: z.array(z.string()), trend: z.enum(["improving","flat","mixed"]), nextStep: z.enum(["keep","isolate","slow_down"]), events: z.array(cadenceEventSchema) }).strict();
export const rehearsalStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (new Set(s.attempts.map(a=>a.label)).size !== s.attempts.length) ctx.addIssue({ code:"custom",message:"Attempt labels must be distinct" });
  try { if (!cadenceEqual(s.derived,deriveRehearsal(s))) ctx.addIssue({code:"custom",message:"Rehearsal facts must match observations"}); } catch { ctx.addIssue({code:"custom",message:"Invalid rehearsal log"}); }
});
export type RehearsalState = z.infer<typeof rehearsalStateSchema>;
export function deriveRehearsal(s: z.infer<typeof input>): z.infer<typeof facts> {
  const lower=REHEARSAL_CRITERIA[s.goal.criterion].lower, values=s.attempts.map(a=>lower?-a.value:a.value), best=Math.max(...values), met=s.attempts.map(a=>lower?a.value<=s.goal.target:a.value>=s.goal.target);
  const trend=values.every(v=>v===values[0])?"flat":values.slice(1).every((v,i)=>v>=values[i]!) && values.at(-1)!>values[0]!?"improving":"mixed";
  return {criterionLabel: REHEARSAL_CRITERIA[s.goal.criterion].label, lowerBetter: lower, met,best:s.attempts.filter((_,i)=>values[i]===best).map(a=>a.label),trend,nextStep:met.every(Boolean)?"keep":s.goal.criterion==="steady_tempo"||s.goal.criterion==="alignment"?"slow_down":"isolate",events:[]};
}
export function rehearsalAnswer(s: RehearsalState, ask: string): string {
  const d=deriveRehearsal(s);
  switch(ask){
    case "which_met": return s.attempts.filter((_,i)=>d.met[i]).map(a=>a.label).join(", ")||"No listed attempt";
    case "trend": return d.trend==="improving"?"Moving toward the criterion":d.trend==="flat"?"The observation stays unchanged":"Not consistently improving";
    case "next_step": return d.nextStep==="keep"?"Keep this focused plan":d.nextStep==="slow_down"?"Reduce tempo for the same passage":"Isolate the located passage";
    default:throw new Error("Unknown rehearsal question");
  }
}
export const rehearsalClaim=(s:RehearsalState,c:{type:string;params:Record<string,string|number>})=>rehearsalAnswer(s,c.type)===c.params.answer;
export const rehearsalCreateValid=(s:RehearsalState)=>rehearsalStateSchema.safeParse(s).success;
export const rehearsalModelSchema = cadenceModelSchemaForKind("rehearsal_log", { state: rehearsalStateSchema, asks: [...REHEARSAL_FOCUSES], focuses: [...REHEARSAL_FOCUSES], claims: [...REHEARSAL_FOCUSES], derive: deriveRehearsal, answer: rehearsalAnswer, claim: rehearsalClaim, createValid: rehearsalCreateValid });
export function generateRehearsalModel(spec:CadenceSpec,segment:string){
  if(!(REHEARSAL_SCENARIOS as readonly string[]).includes(spec.scenario)||!(REHEARSAL_FOCUSES as readonly string[]).includes(spec.focus))throw new Error("Unknown rehearsal binding");
  const example=(n:number):CadenceExample<RehearsalState>&{look:string;mark:string}=>{
    const baseTopic: z.infer<typeof criterion> = spec.scenario==="evaluate-own-intonation"?"intonation":spec.scenario==="evaluate-rhythmic-precision"?"alignment":spec.scenario==="revise-after-reading"||spec.scenario==="revise-after-feedback"||spec.scenario==="7"?"revision":spec.scenario==="defend-work-interpretation"||spec.scenario==="revise-own-expression"?"dynamic_contrast":spec.scenario==="rubric-evaluate"?(["steady_tempo","correct_notes","dynamic_contrast"] as const)[spec.focus === "next_step" ? 0 : n]!:"steady_tempo";
    const topic = spec.focus === "next_step" ? n === 2 ? "dynamic_contrast" : n === 0 ? baseTopic : baseTopic === "steady_tempo" || baseTopic === "alignment" ? "revision" : "steady_tempo" : baseTopic;
    const c=REHEARSAL_CRITERIA[topic], target=c.target;
    const values=spec.focus==="which_met"?[0,1,2].map(i=>c.lower?i===n?target:target+4+i:i===n?target+2:Math.max(0,target-4-i)):spec.focus==="trend"?(n===0?[6,4,2]:n===1?[4,4,4]:[2,5,3]).map(v=>c.lower?target+v:Math.max(0,target+6-v)):n===2?[target+1,target+2,target+3]:c.lower?[target+6,target+4,target+2]:[Math.max(0,target-6),Math.max(0,target-4),Math.max(0,target-2)];
    const draft={goal:{criterion:topic,target,instruction:"Compare one observed criterion at a located musical moment; do not grade the performer."},attempts:values.map((value,i)=>({label:"Attempt "+(i+1),value,bar:n+2,beat:1,observation:c.label+" observed at this marked moment."})),sharing:(n === 1 ? "teacher_only" : "private") as "teacher_only" | "private",recordingRequired:false as const},state={...draft,derived:deriveRehearsal(draft)},answer=rehearsalAnswer(state,spec.focus);
    const choices=spec.focus==="which_met"?["Attempt 1","Attempt 2","Attempt 3"]:spec.focus==="trend"?["Moving toward the criterion","The observation stays unchanged","Not consistently improving"]:["Keep this focused plan","Reduce tempo for the same passage","Isolate the located passage"];
    const prompt=spec.focus==="which_met"?"Which attempt meets the stated criterion at the located moment?":spec.focus==="trend"?"Across these observations, how does this one criterion change?":"Use this rule: when every observed moment meets its target, retain the plan. For unmet timing goals, use a slower pass; for another unmet goal, focus on the named location. Which next action fits?";
    const evidence="At bar "+(n+2)+", the observations are "+values.join(", ")+" against a criterion of "+target;
    return{state,answer,prompt,hints:["Compare like observations at the same located passage. More attempts alone do not establish improvement."],look:"Read a separate private log of "+values.length+" observations at bar "+(n+2)+".",mark:"At bar "+(n+2)+", beat 1, compare "+c.label.toLowerCase()+": "+values.join(", ")+" against target "+target+". These are written observations, not a grade.",explanation:answer+". "+evidence+". These observations do not assign a grade.",
      distractors:choices.filter(label=>label!==answer).map((label,i)=>({label,misconception:i?"generalize-one-success":"count-attempts-instead-of-evidence",feedback:i?"That treats a single success or another feature as a conclusion about the whole performance. "+evidence+". Keep the claim local.":"That counts attempts or applies the criterion in the wrong direction. "+evidence+". Inspect the located values instead."}))};
  };
  const guided=example(0),fresh=example(1),demo=example(2);
  return cadenceWorkedModel({kind:"rehearsal_log",family:"music_perform_reflect",spec,segment,guided,fresh,demo,opening:demo.look,construct:"Use a private, located observation to plan one revision. This is reflection, not a grade.",why:"A criterion and a musical moment make feedback actionable; one success does not finish a whole piece.",claim:{type:spec.focus,params:{answer:guided.distractors[0]!.label}},claimPrompt:"Someone judges the whole piece by the number of attempts rather than the located criterion. Does this log support that?",claimHolds:false,reteach:"At bar "+guided.state.attempts[0]!.bar+", compare the three observations with the stated target of "+guided.state.goal.target+". Name one located difference before choosing the next action.",createPrompt:"Keep private written notes, or share only a written plan with a teacher. No recording or public performance is required.",createLabels:["Keep a private written plan","Prepare teacher only written notes"],reflectionStems:["The located evidence is…","I will change this one feature…"]});
}
