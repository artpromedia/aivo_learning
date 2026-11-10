import * as React from "react";
import { useTranslations } from "next-intl";
import type { EnsembleState, ContextState, TrackState, RehearsalState, PracticeState, VocalState } from "./view-types";
export function EnsembleView({state:s}:{state:EnsembleState}) {
  return <div className="space-y-2">{s.parts.map(p=><div key={p.name}><p className="font-bold">{p.name}</p><svg viewBox="0 0 340 48" className="w-full" aria-hidden="true">{s.derived.playingAt.map((names,i)=><g key={i}><rect x={i*330/s.derived.playingAt.length} y={3} width={330/s.derived.playingAt.length-2} height={20} fill={names.includes(p.name)?"currentColor":"none"} stroke="currentColor"/><text x={i*330/s.derived.playingAt.length} y={42} fontSize={11}>{i+1}</text></g>)}</svg></div>)}</div>;
}
export function ContextView({state:s}:{state:ContextState}) {
  const t=useTranslations("learner.lesson.teaching.domains.cadence");
  return <div className="space-y-3">{s.derived.profiles.map(p=><section key={p.label} className="rounded border-2 border-current p-2"><h4 className="font-bold">{t("profileReference",{name:p.label})}</h4><ul className="list-inside list-disc">{p.features.map(f=><li key={f}>{f}</li>)}</ul></section>)}</div>;
}
export function TrackView({state:s}:{state:TrackState}) {
  const end=Math.max(...s.tracks.map(p=>p.startSec+p.durationSec));
  return <svg viewBox="0 0 340 155" className="w-full" aria-hidden="true">{s.tracks.map((p,i)=><g key={p.name} opacity={p.muted?0.3:1}><text x={0} y={18+i*45}>{p.name}</text><rect x={p.startSec*320/end} y={25+i*45} width={p.durationSec*320/end} height={12} fill="currentColor"/><text x={325} y={38+i*45} fontSize={10}>{p.gainDb}</text></g>)}</svg>;
}
export function RehearsalView({state:s}:{state:RehearsalState}) {
  const max=Math.max(1,...s.attempts.map(a=>a.value)), width=300/s.attempts.length;
  return <svg viewBox="0 0 340 125" className="w-full" aria-hidden="true">{s.attempts.map((a,i)=><g key={a.label}><rect x={20+i*width} y={100-a.value*80/max} width={width-12} height={Math.max(1,a.value*80/max)} fill="currentColor"/><text x={20+i*width} y={117}>{i+1}</text><text x={20+i*width} y={95-a.value*80/max}>{a.value}</text></g>)}</svg>;
}
export function PracticeView({state:s}:{state:PracticeState}) {
  return <div className="space-y-2">{s.bars.map(b=><svg key={b.bar} viewBox="0 0 340 44" className="w-full" aria-hidden="true"><text x={0} y={28}>{b.bar}</text>{Array.from({length:b.notes},(_,i)=><line key={i} x1={30+i*300/b.notes} x2={30+i*300/b.notes} y1={5} y2={35} stroke="currentColor" strokeWidth={3}/>)}</svg>)}</div>;
}
export function VocalView({state:s}:{state:VocalState}) {
  const t=useTranslations("learner.lesson.teaching.domains.cadence"),low=Math.min(s.comfortable.low,...s.syllables.map(v=>v.midi))-2,high=Math.max(s.comfortable.high,...s.syllables.map(v=>v.midi))+2,y=(m:number)=>120-(m-low)*100/(high-low),end=s.derived.onsets.at(-1)!+s.syllables.at(-1)!.beats;
  return <><p>{t("vocalCare")}</p><svg viewBox="0 0 340 145" className="w-full" aria-hidden="true"><rect x={10} y={y(s.comfortable.high)} width={320} height={y(s.comfortable.low)-y(s.comfortable.high)} fill="currentColor" opacity={0.1}/>{s.syllables.map((v,i)=><g key={i}><line x1={15+s.derived.onsets[i]!*300/end} x2={15+(s.derived.onsets[i]!+v.beats)*300/end} y1={y(v.midi)} y2={y(v.midi)} stroke="currentColor" strokeWidth={3}/><circle cx={15+s.derived.onsets[i]!*300/end} cy={y(v.midi)} r={4} fill="currentColor"/><text x={15+s.derived.onsets[i]!*300/end} y={140}>{i+1}</text></g>)}</svg></>;
}
