import * as React from "react";
import { useTranslations } from "@mobile/i18n";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { G, Line, Rect, Text as SvgText, Circle } from "react-native-svg";
import type { EnsembleState, ContextState, TrackState, RehearsalState, PracticeState, VocalState } from "./view-types";
import { ART } from "@mobile/theme";
export function EnsembleView({state:s}:{state:EnsembleState}) {
  return <View >{s.parts.map(p=><View key={p.name}><Text >{p.name}</Text><Svg width="100%" height={150} viewBox="0 0 340 48"  accessible={false}>{s.derived.playingAt.map((names,i)=><G key={i}><Rect x={i*330/s.derived.playingAt.length} y={3} width={330/s.derived.playingAt.length-2} height={20} fill={names.includes(p.name)?ART.notationInk:"none"} stroke={ART.notationInk}/><SvgText x={i*330/s.derived.playingAt.length} y={42} fontSize={11}>{i+1}</SvgText></G>)}</Svg></View>)}</View>;
}
export function ContextView({state:s}:{state:ContextState}) {
  const t=useTranslations("learner.lesson.teaching.domains.cadence");
  return <View >{s.derived.profiles.map(p=><View key={p.label} ><Text >{t("profileReference",{name:p.label})}</Text><View >{p.features.map(f=><Text key={f}>{f}</Text>)}</View></View>)}</View>;
}
export function TrackView({state:s}:{state:TrackState}) {
  const end=Math.max(...s.tracks.map(p=>p.startSec+p.durationSec));
  return <Svg width="100%" height={150} viewBox="0 0 340 155"  accessible={false}>{s.tracks.map((p,i)=><G key={p.name} opacity={p.muted?0.3:1}><SvgText x={0} y={18+i*45}>{p.name}</SvgText><Rect x={p.startSec*320/end} y={25+i*45} width={p.durationSec*320/end} height={12} fill={ART.notationInk}/><SvgText x={325} y={38+i*45} fontSize={10}>{p.gainDb}</SvgText></G>)}</Svg>;
}
export function RehearsalView({state:s}:{state:RehearsalState}) {
  const max=Math.max(1,...s.attempts.map(a=>a.value)), width=300/s.attempts.length;
  return <Svg width="100%" height={150} viewBox="0 0 340 125"  accessible={false}>{s.attempts.map((a,i)=><G key={a.label}><Rect x={20+i*width} y={100-a.value*80/max} width={width-12} height={Math.max(1,a.value*80/max)} fill={ART.notationInk}/><SvgText x={20+i*width} y={117}>{i+1}</SvgText><SvgText x={20+i*width} y={95-a.value*80/max}>{a.value}</SvgText></G>)}</Svg>;
}
export function PracticeView({state:s}:{state:PracticeState}) {
  return <View >{s.bars.map(b=><Svg width="100%" height={50} key={b.bar} viewBox="0 0 340 44"  accessible={false}><SvgText x={0} y={28}>{b.bar}</SvgText>{Array.from({length:b.notes},(_,i)=><Line key={i} x1={30+i*300/b.notes} x2={30+i*300/b.notes} y1={5} y2={35} stroke={ART.notationInk} strokeWidth={3}/>)}</Svg>)}</View>;
}
export function VocalView({state:s}:{state:VocalState}) {
  const t=useTranslations("learner.lesson.teaching.domains.cadence"),low=Math.min(s.comfortable.low,...s.syllables.map(v=>v.midi))-2,high=Math.max(s.comfortable.high,...s.syllables.map(v=>v.midi))+2,y=(m:number)=>120-(m-low)*100/(high-low),end=s.derived.onsets.at(-1)!+s.syllables.at(-1)!.beats;
  return <><Text>{t("vocalCare")}</Text><Svg width="100%" height={150} viewBox="0 0 340 145"  accessible={false}><Rect x={10} y={y(s.comfortable.high)} width={320} height={y(s.comfortable.low)-y(s.comfortable.high)} fill={ART.notationInk} opacity={0.1}/>{s.syllables.map((v,i)=><G key={i}><Line x1={15+s.derived.onsets[i]!*300/end} x2={15+(s.derived.onsets[i]!+v.beats)*300/end} y1={y(v.midi)} y2={y(v.midi)} stroke={ART.notationInk} strokeWidth={3}/><Circle cx={15+s.derived.onsets[i]!*300/end} cy={y(v.midi)} r={4} fill={ART.notationInk}/><SvgText x={15+s.derived.onsets[i]!*300/end} y={140}>{i+1}</SvgText></G>)}</Svg></>;
}
