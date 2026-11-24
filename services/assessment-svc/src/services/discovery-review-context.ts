import type { DiscoverySupport, DiscoveryReviewContext } from "@aivo/aivo-intelligence-contracts";
import type { Actor } from "./prelearner-authority.js";
import type { ReportedProjection } from "./discovery-player-context.js";
const roleNames:Record<string,string>={primary:"Parent",second:"Second parent",teacher:"Teacher",support:"School support staff",therapist:"Therapist",caregiver:"Caregiver",
  learner_choice:"Learner choice",iep_official:"School plan",approved_revision:"Approved profile",presentation_approved_revision:"Approved access supports"};
type Field=ReportedProjection["fields"][number];
const isProtected = (source:string) => ["learner_choice","iep_official","approved_revision","presentation_approved_revision"].includes(source);
export function reviewContext(projection:ReportedProjection, actor:Actor, role:"parent"|"teacher", canCorrect:boolean):DiscoveryReviewContext {
  const sponsor=role==="parent"?"family":"district";
  function sourceFor(f:Field) {
    if(f.owner===actor.sub) return "Your report";
    if(isProtected(f.source)) return roleNames[f.source]!;
    if(f.sponsor===sponsor) return roleNames[f.source] ?? "Team report";
    return f.field==="support"?"Access record":null;
  }
  const fields=projection.fields.flatMap(f=>{
    const source=sourceFor(f);
    if (!source) return [];
    return [{field:f.field,value:f.value,source}];
  }).filter((f,i,a)=>a.findIndex(x=>x.field===f.field && x.value===f.value && x.source===f.source)===i);
  const conflicts=projection.conflicts.flatMap(c=>{
    const visible=fields.filter(f=>f.field===c.field);
    const values=visible.map(({value,source})=>({value,source}));
    return new Set(values.map(v=>v.value)).size>1 ? [{field:c.field,values}] : [];
  });
  const own=projection.fields.filter(f=>f.owner===actor.sub);
  const theme=own.filter(f=>f.field==="interest").at(-1)?.value;
  return {fields,conflicts,canCorrect,editable:{supports:own.filter(f=>f.field==="support").map(f=>f.value as DiscoverySupport),...(theme?{theme}:{})}};
}
export function applyReportedCorrection(projection:ReportedProjection,actor:Actor,role:"parent"|"teacher",
  changes:{supports?:DiscoverySupport[];theme?:string}):ReportedProjection {
  const fields=projection.fields.filter(f=>f.owner!==actor.sub ||
    !((f.field==="support" && changes.supports!==undefined)||(f.field==="interest" && changes.theme!==undefined)));
  const add=(field:string,value:string)=>fields.push({field,value,source:role==="parent"?"primary":"teacher",owner:actor.sub,
    sponsor:role==="parent"?"family":"district",refs:[]});
  for (const s of changes.supports ?? []) add("support",s);
  if(changes.theme) add("interest",changes.theme);
  const supports=[...new Set(fields.filter(f=>f.field==="support").map(f=>f.value as DiscoverySupport))];
  const theme=fields.find(f=>f.field==="interest" && f.source==="learner_choice")?.value ??
    changes.theme ?? fields.find(f=>f.field==="interest")?.value;
  return {...projection,fields,supports,...(theme?{theme}:{})};
}
