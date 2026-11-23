import * as React from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import { speakStageText } from "../stageSpeech";
import Svg, { Line, Rect, Circle, Path, Text as SvgText } from "react-native-svg";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { createNovaDraft, novaReduce, novaResponse, type NovaDraft, type NovaAction, type NovaMathActivity } from "@aivo/content-pack/nova-math";
import { novaBoard, type NovaLabel } from "@aivo/content-pack/nova-board";
import { labelStride, novaDiagram, shouldShowLabel } from "@aivo/content-pack/nova-diagram";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";

export function NovaMathWorkbenchNative({activity,register,disabled,onSubmit,prompt,initialDraft,onDraftChange,lowStimulation}:{activity:NovaMathActivity;register:AgeBand;prompt?:string;initialDraft?:NovaDraft;onDraftChange?:(draft:NovaDraft)=>void;lowStimulation?:boolean;disabled?:boolean;onSubmit:(response:{values:Record<string,number>})=>void}) {
  const t = useTranslations("learningPatterns.nova");
  const {locale} = useLocale();
  const labelText = (label: NovaLabel) => t(label.key,{...label.values,...(typeof label.values?.unit==="string" ? {unit:t(`units.${label.values.unit}`,{value:label.values.value ?? 0})} : {})});
  const tokens=NATIVE_TOKENS.register[register];
  const [draft,setDraft]=React.useState(()=>initialDraft ?? createNovaDraft(activity.model));
  const vectors=novaDiagram(activity.model);
  const [diagramWidth,setDiagramWidth]=React.useState(320);
  const elapsedRuler=activity.model.tool==="measure"&&activity.model.view==="elapsed";
  const elapsedTicks=elapsedRuler?vectors.filter(vector=>vector.kind==="text"&&vector.tickIndex!==undefined):[];
  const stride=labelStride(diagramWidth,elapsedTicks.length,32);
  const vectorTags={line:Line,rect:Rect,circle:Circle,text:SvgText,path:Path};
  const board=novaBoard(activity.model,draft);
  const [edits,setEdits]=React.useState<Record<string,string>>({});
  const showBoardActions=activity.model.tool!=="count"||activity.model.view==="peek";
  const send=(action:NovaAction,typing=false)=>{if(disabled)return;if(!typing&&action.type==="value")setEdits(current=>{const next={...current};delete next[action.key];return next;});setDraft(current=>{const next=novaReduce(activity.model,current,action);onDraftChange?.(next);return next;});};
  const base={color:C.ink,fontSize:tokens.typeBody};
  const control={minHeight:tokens.target,minWidth:tokens.target,padding:tokens.pad/2,borderWidth:1,borderColor:C.border,borderRadius:RADIUS.md,backgroundColor:C.card,alignItems:"center" as const,justifyContent:"center" as const};
  const number=(value:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:4}).format(value);
  const button=(key:string,label:string,text:string,action:NovaAction,active?:boolean,inactive?:boolean)=><ScanTarget key={key} label={label} enabled={!disabled&&!inactive} onActivate={()=>send(action)}><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!!disabled||!!inactive,selected:!!active}} disabled={disabled||inactive} onPress={()=>send(action)} style={[control,active&&{borderWidth:3}]}><Text style={base}>{text}</Text></Pressable></ScanTarget>;
  return <View testID="nova-workbench-native" style={{padding:tokens.pad,gap:tokens.gap,backgroundColor:C.card}}>
    <Text accessibilityRole="header" style={{...base,fontSize:tokens.typePrompt}}>{t(`tools.${activity.model.tool}`)}</Text>
    <Text style={base}>{prompt ?? t("instruction")}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t("hear")} style={control} onPress={()=>speakStageText(prompt ?? t("instruction"),{language:locale})}><Text style={base}>{t("hear")}</Text></Pressable>
    <Text accessibilityLiveRegion="polite" style={base}>{t(board.summary.key,board.summary.values)}</Text>
    {vectors.length>0 && <>
      <View testID={elapsedRuler?"nova-elapsed-ruler":undefined} onLayout={event=>{const width=event.nativeEvent.layout.width;if(width>0&&Number.isFinite(width))setDiagramWidth(width);}} style={{width:"100%"}}>
        <Svg viewBox="0 0 320 210" width="100%" height={tokens.target*3} accessibilityRole="image" accessibilityLabel={t("diagram")}>{vectors.map((vector,i)=>{
          if(elapsedRuler&&vector.kind==="text"&&vector.tickIndex!==undefined&&!shouldShowLabel(vector.tickIndex,elapsedTicks.length,stride))return null;
          const testID=elapsedRuler&&vector.tickIndex!==undefined?`elapsed-tick-${vector.kind==="line"?"mark":"label"}-${vector.tickIndex}`:undefined;
          return React.createElement(vectorTags[vector.kind] as React.ElementType,{key:i,...vector.props,...(testID?{testID}:{}),stroke:C.ink,strokeWidth:2,fill:vector.kind==="text"?C.ink:vector.shade&&!lowStimulation?C.bg:"none",fontSize:tokens.typeBody},vector.text);
        })}</Svg>
      </View>
      {elapsedTicks.length>0&&<Text accessible accessibilityRole="text" accessibilityLabel={elapsedTicks.map(vector=>vector.text).join(", ")} style={{position:"absolute",left:-10000,width:1,height:1,overflow:"hidden"}}>{elapsedTicks.map(vector=>vector.text).join(", ")}</Text>}
    </>}
    {board.panels.filter(panel=>panel.kind!=="clock" && !(activity.model.tool==="measure" && (activity.model.view==="protractor" || activity.model.view==="coins"))).map((panel,p)=><View key={`${panel.id}-${p}`} style={{gap:tokens.gap}}>
      <Text accessibilityRole="header" style={base}>{t(panel.label.key,panel.label.values)}</Text>
      <ScrollView horizontal><View style={{flexDirection:"row",flexWrap:"wrap",width:Math.min(panel.columns,20)*(tokens.target+tokens.gap/2),gap:tokens.gap/2}}>{panel.cells.map((cell,i)=>cell.action ? button(String(i),labelText(cell.label),/^-?\d+(\.\d+)?$/.test(cell.text)?number(Number(cell.text)):cell.text,cell.action,cell.active) : <Text key={i} accessibilityLabel={labelText(cell.label)} style={[base,control]}>{cell.text}</Text>)}</View></ScrollView>
    </View>)}
    {board.fields.map(field=><View key={field.key} style={{gap:tokens.gap/2}}>
      <Text style={base}>{t(field.label.key,field.label.values)}</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:tokens.gap/2,alignItems:"center"}}>
        {button(`${field.key}-minus`,t("decrease",{label:t(field.label.key,field.label.values)}),"−",{type:"value",key:field.key,value:Math.max(field.min,Number((field.value-field.step).toFixed(4)))},false,field.value<=field.min)}
        <TextInput accessibilityLabel={t(field.label.key,field.label.values)} editable={!disabled} value={edits[field.key]??number(field.value)} keyboardType="decimal-pad" style={{...base,...control,flex:1,textAlign:"center"}} onBlur={()=>setEdits(current=>{const next={...current};delete next[field.key];return next;})} onChangeText={value=>{setEdits(current=>({...current,[field.key]:value}));const parsed=parseLocaleNumber(value,locale);if(parsed.ok&&parsed.value>=field.min&&parsed.value<=field.max)send({type:"value",key:field.key,value:parsed.value},true);}}/>
        {button(`${field.key}-plus`,t("increase",{label:t(field.label.key,field.label.values)}),"+",{type:"value",key:field.key,value:Math.min(field.max,Number((field.value+field.step).toFixed(4)))},false,field.value>=field.max)}
      </View>
    </View>)}
    {showBoardActions&&board.actions.map(action=>button(action.id,t(action.label.key,action.label.values),t(action.label.key,action.label.values),action.action,false,action.disabled))}
    <ScanTarget label={t("check")} enabled={!disabled} onActivate={()=>onSubmit(novaResponse(activity.model,draft))}><Pressable testID="nova-check" accessibilityRole="button" accessibilityLabel={t("check")} disabled={disabled} onPress={()=>onSubmit(novaResponse(activity.model,draft))} style={control}><Text style={base}>{t("check")}</Text></Pressable></ScanTarget>
  </View>;
}
