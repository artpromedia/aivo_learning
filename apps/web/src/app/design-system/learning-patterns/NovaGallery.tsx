"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { GALLERY_CARD_PATTERN_IDS, NOVA_EXEMPLARS, novaExemplarScene } from "@aivo/content-pack/gallery";
import { evaluateSceneAnswer } from "@aivo/content-pack/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { NovaMathWorkbench } from "@/components/learner/stage/band/NovaMathWorkbench";
import { controlStyle } from "@/components/learner/stage/kit/kitStyles";

const phases=["teach","guided","independent","check","recovery","break","reflection","complete"] as const;
const states=["ready","loading","saving","saved","offline","reconnecting","resumed","partial","unavailable","denied"] as const;
export default function NovaGallery({initialState}:{initialState:Record<string,string>}) {
  const t=useTranslations("learningPatterns.nova");
  const [id,setId]=React.useState(initialState.nova || "count-tag");
  const [register,setRegister]=React.useState<AgeBand>((["prek2","g35","g68","g912"].includes(initialState.register)?initialState.register:"prek2") as AgeBand);
  const [level,setLevel]=React.useState<"STANDARD"|"SUPPORTED"|"LOW_VERBAL"|"NON_VERBAL"|"PRE_SYMBOLIC">("STANDARD");
  const [phase,setPhase]=React.useState<(typeof phases)[number]>("independent");
  const [state,setState]=React.useState<(typeof states)[number]>("ready");
  const [rm,setRm]=React.useState(initialState.rm==="1");
  const [ls,setLs]=React.useState(initialState.ls==="1");
  const [verdict,setVerdict]=React.useState("");
  const fixture=NOVA_EXEMPLARS.find(item=>item.id===id) ?? NOVA_EXEMPLARS[0];
  const prompt=t(`tasks.${fixture.activity.model.tool}`,{target:fixture.expected.position ?? fixture.expected.answer ?? 0});
  const blocked=["loading","unavailable","denied"].includes(state)||phase==="break"||phase==="complete";
  const patternIds=GALLERY_CARD_PATTERN_IDS[`nova-${fixture.id}`] ?? [];
  const labelStyle={display:"grid",minWidth:0,width:"100%",gap:"calc(var(--register-g35-gap) / 2)",overflowWrap:"anywhere"} as const;
  const selectStyle={...controlStyle,minHeight:"var(--register-g35-target)",maxWidth:"100%",minWidth:0,width:"100%",boxSizing:"border-box" as const};
  return <main data-testid="nova-gallery" data-pattern={`nova-${fixture.id}`} data-reduced-motion={rm} data-low-stimulation={ls} style={{width:"100%",boxSizing:"border-box",overflowWrap:"anywhere",padding:"var(--register-g35-gap)",display:"grid",gap:"var(--register-g35-gap)",maxWidth:"70rem",marginInline:"auto",color:"var(--ink)",background:"var(--bg)",fontSize:"var(--register-g35-type-body)",minWidth:0}}>
    <h1>{t("gallery")}</h1>
    {patternIds.length > 0 && <div role="group" aria-label="Served patterns">{patternIds.join(", ")}</div>}
    <a href="/design-system/learning-patterns">{t("allPatterns")}</a>
    <div style={{display:"grid",minWidth:0,gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,15rem),1fr))",gap:"var(--register-g35-gap)"}}>
      <label style={labelStyle}>{t("pattern")}<select aria-label={t("pattern")} value={id} style={selectStyle} onChange={event=>{setId(event.target.value);setVerdict("");}}>{NOVA_EXEMPLARS.map((item,index)=><option key={item.id} value={item.id}>{t("example",{tool:t(`tools.${item.activity.model.tool}`),value:index+1})}</option>)}</select></label>
      <label style={labelStyle}>{t("register")}<select value={register} style={selectStyle} onChange={event=>setRegister(event.target.value as AgeBand)}>{["prek2","g35","g68","g912"].map(value=><option key={value} value={value}>{t(`registers.${value}`)}</option>)}</select></label>
      <label style={labelStyle}>{t("density")}<select value={fixture.activity.density} style={selectStyle} onChange={event=>{const next=NOVA_EXEMPLARS.find(item=>item.activity.density===event.target.value);if(next)setId(next.id);}}>{["prek2","g35"].map(value=><option key={value} value={value}>{t(`registers.${value}`)}</option>)}</select></label>
      <label style={labelStyle}>{t("level")}<select value={level} style={selectStyle} onChange={event=>setLevel(event.target.value as typeof level)}>{["STANDARD","SUPPORTED","LOW_VERBAL","NON_VERBAL","PRE_SYMBOLIC"].map(value=><option key={value} value={value}>{t(`levels.${value}`)}</option>)}</select></label>
      <label style={labelStyle}>{t("phase")}<select value={phase} style={selectStyle} onChange={event=>setPhase(event.target.value as typeof phase)}>{phases.map(value=><option key={value} value={value}>{t(`phases.${value}`)}</option>)}</select></label>
      <label style={labelStyle}>{t("stateLabel")}<select value={state} style={selectStyle} onChange={event=>setState(event.target.value as typeof state)}>{states.map(value=><option key={value} value={value}>{t(`states.${value}`)}</option>)}</select></label>
      <label style={labelStyle}>{t("locale")}<select value={initialState.locale||"en"} style={selectStyle} onChange={event=>{const query=new URLSearchParams({nova:id,locale:event.target.value,register,rm:rm?"1":"0",ls:ls?"1":"0"});window.location.assign(`?${query}`);}}>{SUPPORTED_LOCALES.map(locale=><option key={locale} value={locale}>{new Intl.DisplayNames([initialState.locale||"en"],{type:"language"}).of(locale)}</option>)}</select></label>
      <label style={{...labelStyle,minHeight:"var(--register-g35-target)",display:"flex",alignItems:"center"}}><input type="checkbox" checked={rm} onChange={event=>setRm(event.target.checked)}/>{t("reducedMotion")}</label>
      <label><input type="checkbox" checked={ls} onChange={event=>setLs(event.target.checked)}/>{t("lowStimulation")}</label>
    </div>
    <p role="status">{verdict||t(`states.${state}`)}</p>
    <p>{t(`phases.${phase}`)}</p>
    <NovaMathWorkbench key={id} activity={fixture.activity} prompt={prompt} register={register} level={level} lowStimulation={ls} disabled={blocked} onSubmit={response=>{
      if(state==="offline"||state==="reconnecting"){setVerdict(t("offlineDraft"));return;}
      const scene=novaExemplarScene(fixture,{prompt,recovery:t("recovery"),complete:t("complete")});
      setVerdict(evaluateSceneAnswer(scene,response)==="correct"?t("complete"):t("recovery"));
    }}/>
  </main>;
}
