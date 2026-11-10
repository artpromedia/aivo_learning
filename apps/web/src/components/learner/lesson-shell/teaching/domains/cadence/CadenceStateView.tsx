import * as React from "react";
import { useTranslations } from "next-intl";
import type { State, Kind, PulseState, RhythmState, StaffState, PitchState, ChordState, FormState } from "./view-types";
import { GLYPHS, KEY_STEPS, CLEF_PATHS } from "./notation";
import { observationRows } from "./observations";
import { NotationGlyph } from "./NotationGlyph";

export function PulseView({ state: s }: { state: PulseState }) {
  return <svg viewBox="0 0 340 120" aria-hidden="true" className="w-full">
    {Array.from({ length: s.derived.totalBeats }, (_, i) => <g key={i}><line x1={15 + i * 310 / s.derived.totalBeats} x2={15 + i * 310 / s.derived.totalBeats} y1={20} y2={90} stroke="currentColor" strokeWidth={i % s.beatsPerBar ? 1 : 3} /><text x={15 + i * 310 / s.derived.totalBeats} y={110} fontSize={12}>{i + 1}</text></g>)}
    {s.sounds.map(n => <circle key={n.label} cx={15 + n.onsetBeat * 310 / s.derived.totalBeats} cy={55} r={6} fill="currentColor" />)}
  </svg>;
}
export function RhythmView({ state: s }: { state: RhythmState }) {
  if (s.tuplet || s.layers || s.feels || s.beatGroups) return <EventTimeline events={s.derived.events} />;
  return <><div className="flex flex-wrap gap-1">{s.notes.map((n, i) => <div key={i} className="flex min-w-12 flex-col items-center border border-current p-2"><NotationGlyph value={n.value} rest={n.rest} />{n.tieToNext && <span aria-hidden="true">{GLYPHS.tie}</span>}<span>{s.derived.counts[i]}</span></div>)}</div><EventTimeline events={s.derived.events} span={s.derived.unitsPerBar / s.derived.beatUnits * Math.max(1, s.derived.barTotals.length)} /></>;
}
export function EventTimeline({ events, span = 1 }: { events: State["derived"]["events"]; span?: number }) {
  const end = Math.max(span, ...events.map(e => e.atBeat + e.beats)), pitches = [...new Set(events.map(e => e.midi))];
  return <svg viewBox="0 0 340 100" className="w-full" aria-hidden="true"><rect x={10} y={5} width={310} height={85} fill="none" stroke="currentColor" />{events.map((e, i) => <rect key={i} x={10 + e.atBeat * 310 / end} y={15 + pitches.indexOf(e.midi) * 28} width={Math.max(2, e.beats * 310 / end - 2)} height={22} fill={e.midi === undefined ? "white" : "currentColor"} stroke="currentColor" />)}</svg>;
}
export function StaffView({ state: s }: { state: StaffState }) {
  return <>{[...new Set(s.notes.map(n => n.bar))].map(bar => {
    const notes = s.notes.map((n, i) => ({ ...n, index: i })).filter(n => n.bar === bar);
    return <svg key={bar} viewBox="0 0 340 155" className="w-full" aria-hidden="true">
      {[0, 2, 4, 6, 8].map(step => <line key={step} x1={8} x2={330} y1={110 - step * 6} y2={110 - step * 6} stroke="currentColor" />)}
      <path d={CLEF_PATHS[s.clef]} fill={s.clef === "bass" ? "currentColor" : "none"} stroke={"currentColor"} strokeWidth={s.clef === "bass" ? 1 : 2.5} />
      {s.clef === "bass" ? <><circle cx={16} cy={74} r={3} fill={"currentColor"} /><circle cx={40} cy={68} r={2} fill={"currentColor"} /><circle cx={40} cy={80} r={2} fill={"currentColor"} /></> : <circle cx={18} cy={122} r={3} fill={"currentColor"} />}
      {Array.from({ length: Math.abs(s.keyFifths) }, (_, i) => <text key={i} x={45 + i * 10} y={115 - KEY_STEPS[s.clef][s.keyFifths < 0 ? "flat" : "sharp"][i] * 6} fontSize={22}>{s.keyFifths < 0 ? GLYPHS.flat : GLYPHS.sharp}</text>)}
      <text x={10} y={145} fontSize={14}>{bar}</text>
      {notes.map((n, i) => { const x = 145 + i * 170 / Math.max(1, notes.length - 1), y = 110 - n.step * 6; return <g key={n.index}>
        {(n.step < 0 || n.step > 8) && <line x1={x - 10} x2={x + 10} y1={n.step < 0 ? 122 : 50} y2={n.step < 0 ? 122 : 50} stroke="currentColor" />}
        {n.accidental !== "none" && <text x={x - 17} y={y + 5} fontSize={20}>{GLYPHS[n.accidental as "sharp"]}</text>}
        <ellipse cx={x} cy={y} rx={5} ry={3.5} fill={n.units >= 8 ? "white" : "currentColor"} stroke="currentColor" />
        {n.units < 16 && <line x1={x + 5} x2={x + 5} y1={y} y2={y - 26} stroke="currentColor" />}
        {n.units < 4 && <path d={`M ${x + 5} ${y - 26} q 12 6 3 16`} fill="none" stroke="currentColor" />}
        {n.units === 1 && <path d={`M ${x + 5} ${y - 20} q 12 6 3 16`} fill="none" stroke="currentColor" />}
        {[3, 6, 12].includes(n.units) && <circle cx={x + 11} cy={y - 3} r={1.5} fill="currentColor" />}
      </g>; })}
    </svg>;
  })}</>;
}
export function PitchView({ state: s }: { state: PitchState }) {
  const all = [...s.notes, ...(s.reference ?? [])], low = Math.min(...all.map(n => n.midi)), high = Math.max(...all.map(n => n.midi));
  const points = (notes: PitchState["notes"]) => notes.map((n, i) => (20 + i * 300 / (notes.length - 1)) + "," + (120 - (n.midi - low) * 95 / Math.max(1, high - low))).join(" ");
  return <svg viewBox="0 0 340 150" aria-hidden="true" className="w-full"><polyline points={points(s.notes)} fill="none" stroke="currentColor" strokeWidth={3} />{s.reference && <polyline points={points(s.reference)} fill="none" stroke="currentColor" strokeDasharray="5 5" />}{s.notes.map((n, i) => <circle key={i} cx={20 + i * 300 / (s.notes.length - 1)} cy={120 - (n.midi - low) * 95 / Math.max(1, high - low)} r={4} fill="currentColor" />)}</svg>;
}
export function ChordView({ state: s }: { state: ChordState }) {
  return <div className="flex flex-wrap gap-3">{s.derived.chordTones.map((tones, i) => <ol key={i} className="min-w-16 rounded border-2 border-current p-2">{[...tones].reverse().map((n, j) => <li key={j} className="border-b border-current py-1">{n}</li>)}</ol>)}</div>;
}
export function FormView({ state: s }: { state: FormState }) {
  return <div className="flex flex-wrap gap-2">{s.sections.map((n, i) => <div key={i} className="min-w-16 border-2 border-current p-3 text-center" style={{ flexGrow: n.bars }}><strong className="text-2xl">{s.derived.letters[i]}</strong></div>)}</div>;
}
export function CadenceStateView({ kind, state, task = false }: { kind: Kind; state: State; task?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.cadence");
  return <figure className="min-w-0 space-y-3 rounded-xl border-2 border-current p-3" data-testid={"cadence-" + kind}>
    <figcaption className="font-bold">{t(kind)}</figcaption>
    {kind === "pulse_grid" ? <PulseView state={state as PulseState} /> : kind === "rhythm_grid" ? <RhythmView state={state as RhythmState} /> : kind === "staff_reader" ? <StaffView state={state as StaffState} /> : kind === "pitch_contour" ? <PitchView state={state as PitchState} /> : kind === "chord_stack" ? <ChordView state={state as ChordState} /> : <FormView state={state as FormState} />}
    <ul className="space-y-1 break-words text-sm">{observationRows(kind, state, task).map((r, i) => <li key={i}>{t(r.key)}: {r.valueKey ? t(r.valueKey) : r.value}</li>)}</ul>
  </figure>;
}
