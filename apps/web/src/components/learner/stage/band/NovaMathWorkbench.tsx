"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { novaDiagram, novaBoard, novaReduce, novaResponse, createNovaDraft, labelStride, shouldShowLabel, type NovaLabel, type NovaDraft, type NovaMathActivity, type NovaAction } from "@aivo/content-pack/client";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { WorkbenchFrame } from "../kit/WorkbenchFrame";
import { controlStyle, targetStyle } from "../kit/kitStyles";

export interface NovaMathWorkbenchProps {
  activity: NovaMathActivity;
  register: AgeBand;
  level?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  lowStimulation?: boolean;
  disabled?: boolean;
  initialDraft?: NovaDraft;
  onDraftChange?: (draft: NovaDraft) => void;
  onSubmit: (response: { values: Record<string, number> }) => void;
  prompt?: string;
  readAloud?: (text: string) => void;
}

export function NovaMathWorkbench({ activity, register, level = "STANDARD", lowStimulation, disabled, initialDraft, onDraftChange, onSubmit, prompt, readAloud }: NovaMathWorkbenchProps) {
  const t = useTranslations("learningPatterns.nova");
  const locale = useLocale();
  const labelText = (label: NovaLabel) => t(label.key,{...label.values,...(typeof label.values?.unit==="string" ? {unit:t(`units.${label.values.unit}`,{value:label.values.value ?? 0})} : {})});
  const [draft, setDraft] = React.useState(() => initialDraft ?? createNovaDraft(activity.model));
  const [edits,setEdits] = React.useState<Record<string,string>>({});
  const [scan, setScan] = React.useState(0);
  const [diagramWidth, setDiagramWidth] = React.useState(320);
  const diagramRef = React.useRef<SVGSVGElement>(null);
  const diagram = novaDiagram(activity.model);
  const elapsedRuler = activity.model.tool === "measure" && activity.model.view === "elapsed";
  const elapsedTicks = elapsedRuler ? diagram.filter(vector => vector.kind === "text" && vector.tickIndex !== undefined) : [];
  const stride = labelStride(diagramWidth, elapsedTicks.length, 32);
  React.useEffect(() => {
    const element = diagramRef.current;
    if (!elapsedRuler || !element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width;
      if (width && Number.isFinite(width)) setDiagramWidth(width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [elapsedRuler]);
  const board = novaBoard(activity.model, draft);
  const send = (action: NovaAction, typing = false) => {
    if (!typing && action.type === "value") setEdits(current => { const next={...current};delete next[action.key];return next;});
    if (disabled) return;
    setDraft(current => { const next = novaReduce(activity.model, current, action); onDraftChange?.(next); return next; });
  };
  const buttons = board.panels.flatMap(panel => panel.cells.filter(cell => cell.action).map(cell => ({ label: labelText(cell.label), action: cell.action! })));
  const selected = buttons[scan % Math.max(1, buttons.length)];
  const target = targetStyle(register);
  const buttonStyle: React.CSSProperties = { ...controlStyle, ...target, paddingInline:`calc(var(--register-${register}-pad) / 2)`, maxWidth: "100%", overflowWrap: "anywhere" };
  const number = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(value);
  const instruction = prompt ?? t(level === "LOW_VERBAL" || level === "NON_VERBAL" || level === "PRE_SYMBOLIC" ? "shortInstruction" : "instruction");

  return <WorkbenchFrame register={register} title={t(`tools.${activity.model.tool}`)}>
    <div data-testid="nova-workbench" data-tool={activity.model.tool} data-low-stimulation={lowStimulation || undefined} style={{display:"grid",gap:`var(--register-${register}-gap)`, minWidth:0,overflowWrap:"anywhere"}}>
      <p>{instruction}</p>
      {<button type="button" style={buttonStyle} onClick={() => {if(readAloud){readAloud(instruction);return;}if(typeof window !== "undefined" && "speechSynthesis" in window){window.speechSynthesis.cancel();const speech=new SpeechSynthesisUtterance(instruction);speech.lang=locale;window.speechSynthesis.speak(speech);}}}>{t("hear")}</button>}
      <p role="status" aria-live="polite" aria-atomic="true">{t(board.summary.key, board.summary.values)}</p>
      {(level === "NON_VERBAL" || level === "PRE_SYMBOLIC") && selected && <div role="group" aria-label={t("scan")} style={{display:"flex",flexWrap:"wrap",gap:`var(--register-${register}-gap)`}}>
        <span aria-live="polite">{selected.label}</span>
        <button type="button" disabled={disabled} style={buttonStyle} onClick={() => setScan(scan+1)}>{t("nextChoice")}</button>
        <button type="button" disabled={disabled} style={buttonStyle} onClick={() => send(selected.action)}>{t("selectChoice")}</button>
      </div>}
      {diagram.length > 0 && <>
        <svg ref={diagramRef} role="img" aria-label={t("diagram")} viewBox="0 0 320 210" style={{width:"100%",maxWidth:"28rem",color:"var(--ink)"}}>{diagram.map((vector,i)=>{
          if(elapsedRuler&&vector.kind==="text"&&vector.tickIndex!==undefined&&!shouldShowLabel(vector.tickIndex,elapsedTicks.length,stride))return null;
          const testId=elapsedRuler&&vector.tickIndex!==undefined?`elapsed-tick-${vector.kind==="line"?"mark":"label"}-${vector.tickIndex}`:undefined;
          return React.createElement(vector.kind,{key:i,...vector.props,...(testId?{"data-testid":testId}:{}),stroke:"currentColor",strokeWidth:2,fill:vector.kind==="text"?"currentColor":vector.shade?"var(--bg)":"none",fontSize:"1em"},vector.text&&(/^-?\\d+(\\.\\d+)?$/.test(vector.text)?number(Number(vector.text)):vector.text));
        })}</svg>
        {elapsedTicks.length>0&&<ol className="sr-only" aria-label={t("diagram")}>{elapsedTicks.map((vector,index)=><li key={index}>{vector.text}</li>)}</ol>}
      </>}
      {board.panels.filter(panel=>panel.kind!=="clock" && !(activity.model.tool==="measure" && (activity.model.view==="protractor" || activity.model.view==="coins"))).map((panel,panelIndex) => <section key={`${panel.id}-${panelIndex}`} aria-label={t(panel.label.key, panel.label.values)} tabIndex={0} style={{display:"grid",gap:`var(--register-${register}-gap)`,minWidth:0,overflowX:"auto"}}>
        <h3 className="text-label">{t(panel.label.key, panel.label.values)}</h3>
        <div style={{display:"grid",gridTemplateColumns:`repeat(auto-fit,minmax(min(100%,var(--register-${register}-target)),1fr))`,gap:`calc(var(--register-${register}-gap) / 2)`,maxWidth:"100%",width:"100%",direction: panel.id === "line" || panel.id === "grid" ? "ltr" : undefined}}>
          {panel.cells.map((cell,i) => {
            const content = /^-?\d+(\.\d+)?$/.test(cell.text) ? number(Number(cell.text)) : cell.text;
            const style: React.CSSProperties = {...buttonStyle, minWidth: cell.action ? target.minWidth : 0, minHeight: cell.action ? target.minHeight : undefined,padding:`calc(var(--register-${register}-gap) / 2)`, borderStyle: cell.active ? "solid" : "dashed", borderWidth:cell.active ? "3px" : "1px",background:cell.active && !lowStimulation ? "var(--bg)" : "var(--card)",borderRadius:cell.shape === "circle" ? "var(--radius-pill)" : "var(--radius-row)",textAlign:"center"};
            return cell.action ? <button key={i} type="button" aria-label={labelText(cell.label)} aria-pressed={cell.active} disabled={disabled} style={style} onClick={() => send(cell.action!)}>{content}</button> : <span key={i} role="img" aria-label={labelText(cell.label)} style={style}>{content}</span>;
          })}
        </div>
      </section>)}
      <div style={{display:"grid",gap:`var(--register-${register}-gap)`}}>{board.fields.map(field => <fieldset key={field.key} disabled={disabled} style={{border:0,padding:0,margin:0,minWidth:0}}>
        <legend>{t(field.label.key,field.label.values)}</legend>
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:`calc(var(--register-${register}-gap) / 2)`}}>
          <button type="button" aria-label={t("decrease",{label:t(field.label.key,field.label.values)})} disabled={disabled || field.value <= field.min} style={buttonStyle} onClick={() => send({type:"value",key:field.key,value:Math.max(field.min,Number((field.value-field.step).toFixed(4)))})}>−</button>
          <input type="text" inputMode="decimal" aria-label={t(field.label.key,field.label.values)} value={edits[field.key] ?? number(field.value)} style={{...buttonStyle,flex:1,width:0,minWidth:`var(--register-${register}-target)`,textAlign:"center"}} onBlur={()=>setEdits(current=>{const next={...current};delete next[field.key];return next;})} onChange={event => {const raw=event.currentTarget.value;setEdits(current=>({...current,[field.key]:raw}));const p=parseLocaleNumber(raw,locale);if(p.ok && p.value >= field.min && p.value <= field.max)send({type:"value",key:field.key,value:p.value},true);}}/>
          <button type="button" aria-label={t("increase",{label:t(field.label.key,field.label.values)})} disabled={disabled || field.value >= field.max} style={buttonStyle} onClick={() => send({type:"value",key:field.key,value:Math.min(field.max,Number((field.value+field.step).toFixed(4)))})}>+</button>
        </div>
      </fieldset>)}</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:`var(--register-${register}-gap)`}}>{board.actions.filter(action => activity.model.tool === "count" ? activity.model.view === "peek" : true).map(action => <button key={action.id} type="button" disabled={disabled || action.disabled} style={buttonStyle} onClick={() => send(action.action)}>{t(action.label.key,action.label.values)}</button>)}</div>
      <button type="button" data-testid="nova-check" disabled={disabled} style={{...buttonStyle,fontWeight:700}} onClick={() => onSubmit(novaResponse(activity.model,draft))}>{t("check")}</button>
    </div>
  </WorkbenchFrame>;
}
