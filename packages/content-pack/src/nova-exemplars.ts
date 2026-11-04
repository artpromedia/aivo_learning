import { novaMathActivitySchema, type NovaMathModel, type NovaMathActivity } from "./nova-math.js";
import { sceneSpecSchema, type SceneSpec } from "./scene-spec.js";

export interface NovaExemplar { id: string; standards: string[]; skill: string; activity: NovaMathActivity; expected: Record<string,number>; fraction?: true }
const exemplar = (id:string,density:"prek2"|"g35",model:NovaMathModel,skill:string,expected:Record<string,number>,fraction?:true):NovaExemplar => ({id,standards:[skill.replace("ccss.math.","CCSS.MATH.CONTENT.").toUpperCase()],skill,activity:novaMathActivitySchema.parse({kind:"novaMath",density,model}),expected,fraction});
export const NOVA_EXEMPLARS: readonly NovaExemplar[] = [
  ...(["tag","peek","ten-frame","double-frame"] as const).map(view=>exemplar(`count-${view}`,"prek2",{tool:"count",view,quantity:view==="double-frame"?13:5},"ccss.math.k.cc.b.4",{tagged:view==="double-frame"?13:5})),
  exemplar("number-track","prek2",{tool:"line",view:"track",start:0,end:10,step:1,from:3},"ccss.math.k.cc.a.2",{position:5}),
  exemplar("number-bond","prek2",{tool:"bond",total:5},"ccss.math.k.oa.a.1",{sum:5}),
  exemplar("base-ten","prek2",{tool:"place",view:"blocks",quantity:13,minPower:0,maxPower:1},"ccss.math.k.nbt.a.1",{total:13}),
  exemplar("shape-sort","prek2",{tool:"shape",view:"sort",rows:2,columns:3,given:[]},"ccss.math.k.g.b.4",{item0:0,item1:1,item2:2,item3:0,item4:2,item5:1}),
  exemplar("shape-compose","prek2",{tool:"shape",view:"compose",rows:3,columns:3,given:[0,1,3,4]},"ccss.math.k.g.b.6",Object.fromEntries(Array.from({length:9},(_,i)=>[`cell${i}`,Number([0,1,3,4].includes(i))]))),
  ...(["length","balance","clock","coins"] as const).map(view=>exemplar(`measure-${view}`,"prek2",{tool:"measure",view,left:view==="clock"?150:6,right:4,unit:view==="clock"?"minute":view==="coins"?"cent":"unit",step:1},view==="clock"?"ccss.math.1.md.b.3":view==="coins"?"ccss.math.2.md.c.8":"ccss.math.k.md.a.1",{answer:view==="clock"?150:view==="coins"?6:2})),
  ...(["picture","tally"] as const).map(view=>exemplar(`data-${view}`,"prek2",{tool:"data",view,data:[3,5,2],step:1},"ccss.math.k.md.b.3",{row0:3,row1:5,row2:2})),
  ...(["regroup","chart"] as const).map(view=>exemplar(`place-${view}`,"g35",{tool:"place",view,quantity:123,minPower:0,maxPower:2},"ccss.math.4.nbt.b.4",{total:123})),
  exemplar("open-line","g35",{tool:"line",view:"open",start:0,end:100,step:5,from:35},"ccss.math.2.md.b.6",{position:60}),
  ...(["multiply","divide"] as const).map(view=>exemplar(`array-${view}`,"g35",{tool:"array",view,rows:3,columns:4,remainder:view==="divide"?2:0},"ccss.math.3.oa.a.1",view==="divide"?{quotient:3,remainder:2}:{answer:12})),
  exemplar("tape","g35",{tool:"tape",parts:[3,4]},"ccss.math.4.oa.a.3",{answer:4}),
  ...(["strip","wall","area","set","mixed","add","multiply","decimal-grid"] as const).map(view=>exemplar(`fraction-${view}`,"g35",{tool:"fraction",view,numerator:view==="mixed"?5:view==="decimal-grid"?50:1,denominator:view==="decimal-grid"?100:view==="mixed"?4:2,secondNumerator:1,secondDenominator:4},view==="add"?"ccss.math.5.nf.a.1":view==="multiply"?"ccss.math.5.nf.b.4":"ccss.math.3.nf.a.1",{numerator:view==="mixed"?5:view==="decimal-grid"?50:view==="add"?3:1,denominator:view==="decimal-grid"?100:view==="mixed"?4:view==="add"?4:view==="multiply"?8:2},true)),
  exemplar("decimal-line","g35",{tool:"line",view:"decimal",start:0,end:1,step:0.1,from:0},"ccss.math.4.nf.c.6",{position:0.5}),
  ...(["ruler-cm","ruler-inch","protractor","scale","liquid","elapsed","units"] as const).map(view=>exemplar(`measure-${view}`,"g35",{tool:"measure",view,left:view==="protractor"?60:view==="elapsed"?120:6,right:view==="elapsed"?180:4,unit:view==="ruler-inch"?"inch":view==="protractor"?"degree":view==="scale"?"gram":view==="liquid"?"millilitre":view==="elapsed"?"minute":"cm",step:1},view==="protractor"?"ccss.math.4.md.c.6":view==="elapsed"?"ccss.math.3.md.a.1":view==="scale"||view==="liquid"?"ccss.math.3.md.a.2":"ccss.math.2.md.a.1",{answer:view==="protractor"?60:view==="elapsed"?60:view==="units"?2:6})),
  ...(["bar","line-plot"] as const).map(view=>exemplar(`data-${view}`,"g35",{tool:"data",view,data:[3,5,2],step:1},"ccss.math.3.md.b.4",{row0:3,row1:5,row2:2})),
  ...(["area","perimeter","volume"] as const).map(view=>exemplar(`solid-${view}`,"g35",{tool:"solid",view,rows:3,columns:4,depth:2},view==="volume"?"ccss.math.5.md.c.5":"ccss.math.3.md.c.7",{answer:view==="area"?12:view==="perimeter"?14:24})),
  exemplar("machine","g35",{tool:"machine",operation:"multiply",operand:3,inputs:[1,2,4]},"ccss.math.4.oa.c.5",{row0:3,row1:6,row2:12}),
  exemplar("symmetry","g35",{tool:"shape",view:"symmetry",rows:4,columns:4,given:[0,4,5]},"ccss.math.4.g.a.3",Object.fromEntries(Array.from({length:16},(_,i)=>[`cell${i}`,Number([3,7,6].includes(i))]))),
  exemplar("coordinate","g35",{tool:"shape",view:"coordinate",rows:5,columns:5,given:[]},"ccss.math.5.g.a.1",Object.fromEntries(Array.from({length:25},(_,i)=>[`cell${i}`,Number(i===12)]))),
];

/** Copy is supplied by the localized authoring/catalog boundary; no keys enter learner speech. */
export function novaExemplarScene(exemplar:NovaExemplar,copy:{prompt:string;recovery:string;complete:string}):SceneSpec {
  return sceneSpecSchema.parse({
    sceneId:`p2-${exemplar.id}`,tutor:"nova",band:"k5",theme:"nova-world",skill:exemplar.skill,
    primitive:"manipulate",prompt:copy.prompt,oops:copy.recovery,win:copy.complete,scaffolds:[],
    bandActivity:exemplar.activity,answer:{kind:"values",expected:exemplar.expected,...(exemplar.fraction?{equivalence:"fraction"}:{})},
  });
}

export const NOVA_EXEMPLAR_SCENES: readonly SceneSpec[] = NOVA_EXEMPLARS.map((entry) =>
  novaExemplarScene(entry, {
    prompt: `Synthetic ${entry.id} prompt`,
    recovery: "Try another way.",
    complete: "That is correct.",
  }),
);
