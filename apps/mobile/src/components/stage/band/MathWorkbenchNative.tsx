import * as React from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { functionFormula, geometryDimensions, initialMathWork, mathControls, mathRows, notationText, summarizeData, type MathWorkbench, type Notation } from "../../../../../../packages/content-pack/src/math-workbench";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { applyMathKeypadKey } from "@aivo/learner-ui/math-keypad";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { MathKeypadNative } from "../../MathKeypadNative";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useLocale } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { WorkbenchFrameNative } from "../kit/WorkbenchFrameNative";
import { StepperNative } from "../kit/StepperNative";
import { useMathTranslations } from "./mathMessagesNative";
import type { BandRendererNativeProps } from "./bandNativeUi";
import { useBandStatus } from "./bandNativeUi";

function readLocaleDecimalSeparator(locale: string): string {
  const part = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === "decimal")?.value;
  return part && part.length === 1 ? part : ".";
}

export function MathWorkbenchNative({activity,register,prompt,locked = false,status,onSubmit,onHint}: {activity:MathWorkbench;register:AgeBand;prompt:string;locked?:boolean;status?:string;onSubmit:(response:SceneResponse)=>void;onHint?:()=>void}) {
  const t = useMathTranslations();
  const {locale} = useLocale();
  const decimalGlyph = React.useMemo(() => readLocaleDecimalSeparator(locale), [locale]);
  const tokens=NATIVE_TOKENS.register[register];
  const labelId=React.useId();
  const textStyle={fontSize:tokens.typeBody,color:C.ink};
  const [work,setWork]=React.useState(()=>initialMathWork(activity.model));
  const [answer,setAnswer]=React.useState("");
  const [note,setNote]=React.useState("");
  const [steps,setSteps]=React.useState<string[]>([]);
  const [paused,setPaused]=React.useState(false);
  const [notation,setNotation]=React.useState<Notation>({kind:"fraction",first:1,second:2});
  const rows=mathRows(activity.model,work);
  const fmt=(n:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:activity.precision}).format(n);
  const rowLabel=(label:string)=>["left","right","sin","cos"].includes(label)?t(label):label;
  const m=activity.model;
  const statistics=m.mode==="statistics"?summarizeData(m.data):null;
  const functionDescription=m.mode==="function"?`; y = a·f(b(x − h)) + k; f(u) = ${functionFormula(m.family)}; a=${fmt(work.a)}, b=${fmt(work.b)}, h=${fmt(work.h)}, k=${fmt(work.k)}; x ∈ [−6,6], y ∈ [−6,6]; ${t("target")}: ${m.points.map(point=>point.map(fmt).join(", ")).join("; ")}`:"";
  const distributionDescription=statistics?`; min=${fmt(statistics.min)}, Q1=${fmt(statistics.q1)}, Q2=${fmt(statistics.median)}, Q3=${fmt(statistics.q3)}, max=${fmt(statistics.max)}`:"";
  const description=t("description",{pattern:t(m.mode+"Title"),state:rows.map(row=>rowLabel(row.label)+": "+fmt(row.x)+", "+(row.y===null?t("undefined"):fmt(row.y))).join("; ")+functionDescription+distributionDescription});
  const parsed=parseLocaleNumber(answer,locale);
  const button=(label:string,onPress:()=>void,disabled=false,id=label)=><ScanTarget key={id} label={label} enabled={!locked&&!disabled} onActivate={onPress}><Pressable testID={"math-"+id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:locked||disabled}} disabled={locked||disabled} onPress={onPress} style={{minHeight:tokens.target,minWidth:tokens.target,padding:tokens.gap,borderColor:C.border,borderWidth:1,borderRadius:NATIVE_TOKENS.radius.lg,backgroundColor:C.card}}><Text style={{fontSize:tokens.typeBody,color:C.ink}}>{label}</Text></Pressable></ScanTarget>;
  const model=activity.model;
  const notationHasSecond=notation.kind!=="root";
  const notationSecondMin=notation.kind==="fraction"?1:-12;
  return <WorkbenchFrameNative register={register} title={t(model.mode+"Title")}>
    <Text style={{fontSize:tokens.typeBody,color:C.ink}}>{prompt}</Text>
    <Text style={{fontSize:tokens.typeBody,color:C.ink}}>{t(activity.calculator === "allowed" ? "calculatorAllowed" : "calculatorNotAllowed")}</Text>
    {button(t(paused?"resume":"break"),()=>setPaused(!paused),false,"break")}
    {paused?<Text accessibilityLiveRegion="polite" style={textStyle}>{t("retained")}</Text>:<View style={{gap:tokens.gap}}>
      <Text accessibilityRole="image" accessibilityLabel={description} style={{fontSize:tokens.typeBody,color:C.ink}}>{description}</Text>
      {model.mode==="equation"&&<Text style={textStyle}>{model.leftCoefficient}x + {model.leftConstant} = {model.rightCoefficient}x + {model.rightConstant}</Text>}
      {model.mode==="function"&&<Text style={textStyle}>y = a·f(b(x − h)) + k; f(u) = {functionFormula(model.family)}; {t("target")}: {model.points.map(point=>point.map(fmt).join(", ")).join("; ")}</Text>}
      {model.mode==="geometry"&&<Text style={textStyle}>{t(model.shape)}: {geometryDimensions(model).map(fmt).join(" × ")}</Text>}
      {model.mode==="rational"&&<Text style={textStyle}>{fmt(model.left)} + {fmt(model.right)} = ?; {t("zeroPairs",{count:model.left*model.right<0?Math.min(Math.abs(model.left),Math.abs(model.right)):0})}</Text>}
      {statistics&&<Text style={textStyle}>{t("spread",{median:fmt(statistics.median),mad:fmt(statistics.mad)})}</Text>}
      {model.mode==="probability"&&<Text style={textStyle}>{t("sampleSpace",{favourable:model.favourable,total:model.outcomes,trials:work.trials??0})}</Text>}
      {model.mode==="trigonometry"&&<Text style={textStyle}>r = {fmt(model.radius)}</Text>}
      <View accessibilityLabel={t("table")}>{rows.map((row,i)=><Text key={i} style={{fontSize:tokens.typeBody,color:C.ink}}>{rowLabel(row.label)}: {fmt(row.x)}; {row.y===null?t("undefined"):fmt(row.y)}</Text>)}</View>
      {mathControls(model).map(field=><StepperNative key={field.key} register={register} label={t(field.key)} value={work[field.key]} min={field.min} max={field.max} step={field.key==="angle"?15:1} onChange={value=>{if(!locked)setWork({...work,[field.key]:value});}} />)}
      {model.mode==="probability"&&<View>{button(t("stepTrial"),()=>setWork({trials:Math.min(1000,(work.trials??0)+1)}),(work.trials??0)>=1000,"trial")}{button(t("resetTrials"),()=>setWork({trials:0}),false,"reset")}</View>}
      {model.mode==="proof"?<View style={{gap:tokens.gap}}>
        {model.cards.map(card=>button(card.statement+" — "+card.reason,()=>setSteps([...steps,card.id]),steps.includes(card.id),card.id))}
        <Text accessibilityLabel={t("proofOrder")} accessibilityLiveRegion="polite" style={textStyle}>{steps.map(id=>model.cards.find(card=>card.id===id)?.statement).join(" → ")}</Text>
        {button(t("undo"),()=>setSteps(steps.slice(0,-1)),!steps.length,"undo")}
      </View>:model.mode!=="equation"&&model.mode!=="function"&&<View style={{gap:tokens.gap}}>
        <Text nativeID={labelId+"-answer"} style={textStyle}>{t("answer",{precision:activity.precision})}</Text>
        <TextInput testID="math-answer" accessibilityLabelledBy={labelId+"-answer"} accessibilityLabel={t("answer",{precision:activity.precision})} value={answer} onChangeText={setAnswer} editable={!locked} keyboardType="numbers-and-punctuation" style={{minHeight:tokens.target,borderWidth:1,borderColor:C.border,color:C.ink,fontSize:tokens.typeBody,padding:tokens.gap}} />
        <MathKeypadNative
          audience="learner"
          register={register}
          disabled={locked}
          decimalGlyph={decimalGlyph}
          capabilities={{ fractions: false, parentheses: false }}
          testIdPrefix="math-workbench-key"
          testID="math-workbench-keypad-native"
          onKey={(key)=>setAnswer((prev)=>applyMathKeypadKey(prev,key,{decimalSeparator:decimalGlyph}))}
        />
      </View>}
      <Text nativeID={labelId+"-note"} style={textStyle}>{t("workNote")}</Text>
      <TextInput multiline accessibilityLabelledBy={labelId+"-note"} accessibilityLabel={t("workNote")} value={note} onChangeText={setNote} editable={!locked} style={{minHeight:tokens.target,borderWidth:1,borderColor:C.border,color:C.ink,fontSize:tokens.typeBody,padding:tokens.gap}} />
      {onHint&&button(t("hint"),onHint,false,"hint")}
      {button(t("submit"),()=>onSubmit(model.mode==="proof"?{values:{},proofSteps:steps}:model.mode==="function"?{values:work}:model.mode==="equation"?{values:{x:work.x}}:{values:{value:parsed.ok?parsed.value:NaN}}),model.mode==="proof"?!steps.length:model.mode!=="function"&&model.mode!=="equation"&&!parsed.ok,"submit")}
    </View>}
    <Text accessibilityLiveRegion="polite" style={{fontSize:tokens.typeBody,color:C.ink}}>{status??t("unverified")}</Text>
    <View accessibilityLabel={t("notation")} style={{gap:tokens.gap}}>
      {(["fraction","power","root","subscript"] as const).map(kind=>button(t(kind),()=>setNotation({...notation,kind}),false,kind))}
      <StepperNative register={register} label={t("first")} min={-12} max={12} value={notation.first} onChange={first=>setNotation({...notation,first})} />
      {notationHasSecond&&<StepperNative register={register} label={t("second")} min={notationSecondMin} max={12} value={notation.second} onChange={second=>setNotation({...notation,second})} />}
      <Text accessibilityLabel={t("spoken"+notation.kind,{first:fmt(notation.first),second:fmt(notation.second)})} style={{fontSize:tokens.typeBody,color:C.ink}}>{notationText(notation)}</Text>
    </View>
  </WorkbenchFrameNative>;
}

export function MathBandActivityNative(props:BandRendererNativeProps) {
  const {status,check}=useBandStatus(props.scene,props.ladder,props.t);
  if(props.scene.bandActivity?.kind!=="mathlab") return null;
  return <MathWorkbenchNative activity={props.scene.bandActivity} register={props.register??"g68"} prompt={props.scene.prompt} status={status}
    locked={props.ladder.resolved||props.ladder.pending||props.awaitingNext} onHint={()=>{void props.ladder.stuck();}}
    onSubmit={response=>{void check(response,props.scene.oops??props.scene.prompt);}} />;
}
