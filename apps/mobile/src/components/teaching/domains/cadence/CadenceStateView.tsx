import * as React from "react";
import { EnsembleView, ContextView, TrackView, RehearsalView, PracticeView, VocalView } from "./PlanViews";
import { useTranslations } from "@mobile/i18n";
import { ART, C } from "@mobile/theme";
import { View, StyleSheet } from "react-native";
import { Text } from "../../../ApprovedType";
import Svg, { Line, Circle, Ellipse, G, Text as SvgText, Path, Polyline, Rect } from "react-native-svg";
import type { State, Kind, PulseState, RhythmState, StaffState, PitchState, ChordState, FormState, ExpressionState, ListeningState, MotifState, EnsembleState, ContextState, TrackState, RehearsalState, PracticeState, VocalState } from "./view-types";
import { GLYPHS, KEY_STEPS, CLEF_PATHS } from "./notation";
import { observationRows } from "./observations";
import { NotationGlyph } from "./NotationGlyph";

export function PulseView({ state: s }: { state: PulseState }) {
  return <Svg viewBox="0 0 340 120" width="100%" height={155} accessible={false}>
    {Array.from({ length: s.derived.totalBeats }, (_, i) => <G key={i}><Line x1={15 + i * 310 / s.derived.totalBeats} x2={15 + i * 310 / s.derived.totalBeats} y1={20} y2={90} stroke={ART.notationInk} strokeWidth={i % s.beatsPerBar ? 1 : 3} /><SvgText x={15 + i * 310 / s.derived.totalBeats} y={110} fontSize={12}>{i + 1}</SvgText></G>)}
    {s.sounds.map(n => <Circle key={n.label} cx={15 + n.onsetBeat * 310 / s.derived.totalBeats} cy={55} r={6} fill={ART.notationInk} />)}
  </Svg>;
}
export function RhythmView({ state: s }: { state: RhythmState }) {
  if (s.tuplet || s.layers || s.feels || s.beatGroups) return <EventTimeline events={s.derived.events} />;
  return <><View style={styles.row}>{s.notes.map((n, i) => <View key={i} style={styles.cell}><NotationGlyph value={n.value} rest={n.rest} />{n.tieToNext && <Text>{GLYPHS.tie}</Text>}<Text style={styles.body}>{s.derived.counts[i]}</Text></View>)}</View><EventTimeline events={s.derived.events} span={s.derived.unitsPerBar / s.derived.beatUnits * Math.max(1, s.derived.barTotals.length)} /></>;
}
export function EventTimeline({ events, span = 1 }: { events: State["derived"]["events"]; span?: number }) {
  const end = Math.max(span, ...events.map(e => e.atBeat + e.beats)), pitches = [...new Set(events.map(e => e.midi))];
  return <Svg viewBox="0 0 340 100" width="100%" height={100} accessible={false}><Rect x={10} y={5} width={310} height={85} fill="none" stroke={ART.notationInk} />{events.map((e, i) => <G key={i}><Rect x={10 + e.atBeat * 310 / end} y={15 + pitches.indexOf(e.midi) * 28} width={Math.max(2, e.beats * 310 / end - 2)} height={22} fill={e.midi === undefined ? "white" : ART.notationInk} stroke={ART.notationInk} /></G>)}</Svg>;
}
export function StaffView({ state: s }: { state: StaffState }) {
  const bars = Array.from({ length: s.expectedBars ?? Math.max(...s.notes.map(n => n.bar)) }, (_, i) => i + 1);
  return <>{bars.map(bar => {
    const notes = s.notes.map((n, i) => ({ ...n, index: i })).filter(n => n.bar === bar);
    return <Svg key={bar} viewBox="0 0 340 155" width="100%" height={155} accessible={false}>
      {[0, 2, 4, 6, 8].map(step => <Line key={step} x1={8} x2={330} y1={110 - step * 6} y2={110 - step * 6} stroke={ART.notationInk} />)}
      <Path d={CLEF_PATHS[s.clef]} fill={s.clef === "bass" ? ART.notationInk : "none"} stroke={ART.notationInk} strokeWidth={s.clef === "bass" ? 1 : 2.5} />
      {s.clef === "bass" ? <><Circle cx={16} cy={74} r={3} fill={ART.notationInk} /><Circle cx={40} cy={68} r={2} fill={ART.notationInk} /><Circle cx={40} cy={80} r={2} fill={ART.notationInk} /></> : <Circle cx={18} cy={122} r={3} fill={ART.notationInk} />}
      {Array.from({ length: Math.abs(s.keyFifths) }, (_, i) => <SvgText key={i} x={45 + i * 10} y={115 - KEY_STEPS[s.clef][s.keyFifths < 0 ? "flat" : "sharp"][i] * 6} fontSize={22}>{s.keyFifths < 0 ? GLYPHS.flat : GLYPHS.sharp}</SvgText>)}
      {bars.length > 1 && <><Line x1={330} x2={330} y1={62} y2={110} stroke={ART.notationInk} /><SvgText x={10} y={145} fontSize={14}>{bar}</SvgText></>}
      {notes.map((n, i) => { const x = 145 + i * 170 / Math.max(1, notes.length - 1), y = 110 - n.step * 6; return <G key={n.index}>
        {(n.step < 0 || n.step > 8) && <Line x1={x - 10} x2={x + 10} y1={n.step < 0 ? 122 : 50} y2={n.step < 0 ? 122 : 50} stroke={ART.notationInk} />}
        {n.accidental !== "none" && <SvgText x={x - 17} y={y + 5} fontSize={20}>{GLYPHS[n.accidental as "sharp"]}</SvgText>}
        <Ellipse cx={x} cy={y} rx={5} ry={3.5} fill={n.units >= 8 ? "white" : ART.notationInk} stroke={ART.notationInk} />
        {n.units < 16 && <Line x1={x + 5} x2={x + 5} y1={y} y2={y - 26} stroke={ART.notationInk} />}
        {n.units < 4 && <Path d={`M ${x + 5} ${y - 26} q 12 6 3 16`} fill="none" stroke={ART.notationInk} />}
        {n.units === 1 && <Path d={`M ${x + 5} ${y - 20} q 12 6 3 16`} fill="none" stroke={ART.notationInk} />}
        {[3, 6, 12].includes(n.units) && <Circle cx={x + 11} cy={y - 3} r={1.5} fill={ART.notationInk} />}
      </G>; })}
    </Svg>;
  })}</>;
}
export function PitchView({ state: s }: { state: PitchState }) {
  const all = [...s.notes, ...(s.reference ?? [])], low = Math.min(...all.map(n => n.midi)), high = Math.max(...all.map(n => n.midi));
  const points = (notes: PitchState["notes"]) => notes.map((n, i) => (20 + i * 300 / (notes.length - 1)) + "," + (120 - (n.midi - low) * 95 / Math.max(1, high - low))).join(" ");
  return <Svg viewBox="0 0 340 150" width="100%" height={155} accessible={false}><Polyline points={points(s.notes)} fill="none" stroke={ART.notationInk} strokeWidth={3} />{s.reference && <Polyline points={points(s.reference)} fill="none" stroke={ART.notationInk} strokeDasharray="5 5" />}{s.notes.map((n, i) => <Circle key={i} cx={20 + i * 300 / (s.notes.length - 1)} cy={120 - (n.midi - low) * 95 / Math.max(1, high - low)} r={4} fill={ART.notationInk} />)}</Svg>;
}
export function ChordView({ state: s, hideNames = false }: { state: ChordState; hideNames?: boolean }) {
  return <View style={styles.row}>{s.derived.chordTones.map((tones, i) => <View key={i} style={styles.cell}>{[...tones].reverse().map((n, j) => <Text key={j} style={styles.body}>{hideNames ? GLYPHS.pulse : n}</Text>)}</View>)}</View>;
}
export function FormView({ state: s }: { state: FormState }) {
  return <View style={styles.row}>{s.sections.map((n, i) => <View key={i} style={[styles.cell, { flexGrow: n.bars }]}><Text style={styles.glyph}>{s.derived.letters[i]}</Text></View>)}</View>;
}
export function CadenceStateView({ kind, state, task = false, focus = "" }: { kind: Kind; state: State; task?: boolean; focus?: string }) {
  const t = useTranslations("learner.lesson.teaching.domains.cadence");
  return <View style={styles.frame} testID={"cadence-" + kind}>
    <Text accessibilityRole="header" style={styles.body}>{t(kind)}</Text>
    {kind === "pulse_grid" ? <PulseView state={state as PulseState} /> : kind === "rhythm_grid" ? <RhythmView state={state as RhythmState} /> : kind === "staff_reader" ? <StaffView state={state as StaffState} /> : kind === "pitch_contour" ? <PitchView state={state as PitchState} /> : kind === "chord_stack" ? <ChordView state={state as ChordState} hideNames={task && focus === "chord_tones"} /> : kind === "form_map" ? <FormView state={state as FormState} /> : kind === "expression_compare" ? <ExpressionView state={state as ExpressionState} /> : kind === "listening_map" ? <ListeningView state={state as ListeningState} /> : kind === "motif_workshop" ? <MotifView state={state as MotifState} /> : kind === "ensemble_parts" ? <EnsembleView state={state as EnsembleState} /> : kind === "context_listening" ? <ContextView state={state as ContextState} /> : kind === "track_mixer" ? <TrackView state={state as TrackState} /> : kind === "rehearsal_log" ? <RehearsalView state={state as RehearsalState} /> : kind === "practice_loop" ? <PracticeView state={state as PracticeState} /> : <VocalView state={state as VocalState} />}
    {observationRows(kind, state, task, focus, t).map((line, i) => <Text key={i} style={styles.body}>{line}</Text>)}
  </View>;
}
const styles = StyleSheet.create({ frame: { borderWidth: 2, borderColor: C.slateInk2, borderRadius: 12, padding: 12, gap: 8 }, body: { color: C.ink, fontSize: 18, flexShrink: 1 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, cell: { borderWidth: 1, padding: 8, minWidth: 48 }, glyph: { fontSize: 30 } });


export function ExpressionView({ state: s }: { state: ExpressionState }) {
  return <><View style={styles.row}>{s.versions.map((v, i) => <View key={i} style={styles.cell}><Text style={styles.body}>{i ? "B" : "A"} · {v.dynamic}</Text></View>)}</View><EventTimeline events={s.derived.events} /></>;
}
export function ListeningView({ state: s }: { state: ListeningState }) {
  return <Svg viewBox="0 0 340 125" width="100%" height={125} accessible={false}><Line x1={15} x2={325} y1={95} y2={95} stroke={ART.notationInk} />{s.derived.ordered.map((e, i) => <G key={i}>{e.lines.map((_, j) => <Rect key={j} x={15 + e.atSec * 300 / s.durationSec} y={78 - j * 14} width={12} height={11} fill={ART.notationInk} />)}<SvgText x={15 + e.atSec * 300 / s.durationSec} y={115}>{e.atSec}</SvgText></G>)}</Svg>;
}
export function MotifView({ state: s }: { state: MotifState }) {
  const t = useTranslations("learner.lesson.teaching.domains.cadence");
  const all = [...s.derived.source, ...s.derived.result], low = Math.min(...all.map(n => n.midi)), high = Math.max(...all.map(n => n.midi));
  const maxUnits = Math.max(...[s.derived.source, s.derived.result].map(notes => notes.reduce((sum, n) => sum + n.units, 0)));
  const draw = (notes: typeof s.derived.source, key: string) => <View key={key}><Text style={styles.body}>{t(key)}</Text><Svg viewBox="0 0 340 150" width="100%" height={150} accessible={false}><Polyline points={notes.map((n, i) => (20 + i * 300 / (notes.length - 1)) + "," + (120 - (n.midi - low) * 95 / Math.max(1, high - low))).join(" ")} fill="none" stroke={ART.notationInk} strokeWidth={3} />{notes.map((n, i) => <Rect key={i} x={20 + notes.slice(0, i).reduce((sum, p) => sum + p.units, 0) * 300 / maxUnits} y={135} width={n.units * 300 / maxUnits - 2} height={10} fill={ART.notationInk} />)}</Svg></View>;
  return <>{draw(s.derived.source, "sourceIdea")}{draw(s.derived.result, "resultIdea")}</>;
}
