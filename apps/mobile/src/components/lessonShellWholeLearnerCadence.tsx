import * as React from "react";
import { Platform, Vibration, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { Button, Choices, Describe, Paged, Save, Text, WholeFrame, theme, useWhole, useReducedMotion, type Payload, type Value, type WholeCtx } from "./lessonShellWholeLearnerShared";

export function StaffGrid({ payload }: { payload: Payload<"CAD-STAFF@v1"> }) {
  const { t, size } = useWhole();
  const [measures, setMeasures] = React.useState<Value<"CAD-STAFF@v1">["measures"]>(() => Array.from({ length: payload.measures }, () => ({ description: "", notes: [] })));
  const [measure, setMeasure] = React.useState(0);
  const [pitch, setPitch] = React.useState(payload.pitches[0]);
  const [duration, setDuration] = React.useState(1);
  const describe = (notes: (typeof measures)[number]["notes"]) => notes.map(n => `${n.pitch} · ${t("duration", { value: n.duration })}`).join(", ") || t("emptyMeasure");
  const updateNotes = (notes: (typeof measures)[number]["notes"]) => setMeasures(m => m.map((bar, i) => i === measure ? { notes, description: describe(notes) } : bar));
  const starts = measures[measure].notes.map((_, i, notes) => notes.slice(0, i).reduce((n, note) => n + note.duration, 0));
  const nextBeat = measures[measure].notes.reduce((n, note) => n + note.duration, 0);
  const beats = Array.from({ length: Math.max(1, Math.ceil(payload.meter[0] * 8 / payload.meter[1])) }, (_, i) => i / 2);
  const [beat, setBeat] = React.useState(0);
  const place = (rowPitch: string) => {
    const index = starts.indexOf(beat);
    if (index < 0 && beat !== nextBeat) return;
    const notes = [...measures[measure].notes];
    if (index < 0) notes.push({ pitch: rowPitch, duration }); else notes[index] = { pitch: rowPitch, duration };
    updateNotes(notes);
  };
  return <><Text>{t("meter", { top: payload.meter[0], bottom: payload.meter[1] })}</Text>
    {payload.constraints?.startOnTonic ? <Text>{t("startTonic", { value: payload.constraints.tonic ?? t("authoredTonic") })}</Text> : null}
    {payload.constraints?.endOnTonic ? <Text>{t("endTonic", { value: payload.constraints.tonic ?? t("authoredTonic") })}</Text> : null}
    {payload.constraints?.range ? <Text>{t("pitchRange", { from: payload.pitches[payload.constraints.range[0]] ?? "", to: payload.pitches[payload.constraints.range[1]] ?? "" })}</Text> : null}
    <Choices label={t("chooseMeasure")} options={measures.map((_, i) => ({ id: String(i), label: t("measure", { n: i + 1 }) }))} selected={[String(measure)]} onSelect={id => { setMeasure(Number(id)); setBeat(0); }} />
    <Choices label={t("choosePitch")} options={payload.pitches.map(id => ({ id, label: id }))} selected={[pitch]} onSelect={setPitch} />
    <Choices label={t("chooseDuration")} options={[0.5, 1, 2, 4].map(n => ({ id: String(n), label: t("duration", { value: n }) }))} selected={[String(duration)]} onSelect={id => setDuration(Number(id))} />
    <View accessibilityRole="image" accessibilityLabel={t("staffState", { value: describe(measures[measure].notes) })}>{Array.from({ length: 5 }, (_, i) => <View key={i} style={{ borderBottomWidth: 1, borderColor: theme.ink, minHeight: size.gap }}>{i === 2 ? <Text>{measures[measure].notes.map(n => `${n.pitch} (${n.duration})`).join(" · ")}</Text> : null}</View>)}</View>
    <Choices label={t("staffGrid")} options={beats.map(n => ({ id: String(n), label: t("beatPosition", { n: n + 1 }) }))} selected={[String(beat)]} onSelect={id => setBeat(Number(id))} />
    <Paged items={payload.pitches} label={t("choosePitch")}>{pitches => <View>{pitches.map(p => <Button key={p} selected={measures[measure].notes[starts.indexOf(beat)]?.pitch === p} accessibilityLabel={t("staffCell", { pitch: p, beat: beat + 1 })} disabled={!starts.includes(beat) && beat !== nextBeat} onPress={() => place(p)}>{p}</Button>)}</View>}</Paged>
    <Button onPress={() => updateNotes([...measures[measure].notes, { pitch, duration }])}>{t("placeNote")}</Button><Button disabled={!measures[measure].notes.length} onPress={() => updateNotes(measures[measure].notes.slice(0, -1))}>{t("undo")}</Button>
    <Describe>{measures.map((bar, i) => `${t("measure", { n: i + 1 })}: ${describe(bar.notes)}`).join("; ")}</Describe><Save value={{ measures: measures.map(m => ({ ...m, description: describe(m.notes) })) }} />
  </>;
}
export function ChordLab({ payload }: { payload: Payload<"CAD-CHORD@v1"> }) {
  const { t } = useWhole();
  const [bar, setBar] = React.useState(0);
  const [chords, setChords] = React.useState<string[]>([]);
  return <><Text>{t("chordBars", { n: payload.bars })}</Text>{payload.endsOn ? <Text>{t("endChord", { value: payload.endsOn })}</Text> : null}{payload.cadence ? <Text>{t("cadence", { value: payload.cadence.join(" → ") })}</Text> : null}
    <Choices label={t("chooseBar")} options={Array.from({ length: payload.bars }, (_, i) => ({ id: String(i), label: t("bar", { n: i + 1 }) }))} selected={[String(bar)]} onSelect={id => setBar(Number(id))} />
    <Choices label={t("chooseChord")} options={payload.chords.map(id => ({ id, label: id }))} selected={chords[bar] ? [chords[bar]] : []} onSelect={id => setChords(c => { const next = Array.from({ length: payload.bars }, (_, i) => c[i] ?? ""); next[bar] = id; return next; })} />
    <Describe>{Array.from({ length: payload.bars }, (_, i) => `${t("bar", { n: i + 1 })}: ${chords[i] || t("none")}`).join("; ")}</Describe><Save disabled={chords.length !== payload.bars || chords.some(c => !c)} value={{ chords }} />
  </>;
}
export function ListeningMap({ payload }: { payload: Payload<"CAD-LISTEN@v1"> }) {
  const { t, ctx } = useWhole();
  const [form, setForm] = React.useState<string[]>([]);
  const [segmentId, setSegment] = React.useState(payload.segments[0].id);
  const segment = payload.segments.find(s => s.id === segmentId)!;
  const tags = [...new Set(payload.acceptedForms.flat())];
  const [tag, setTag] = React.useState(tags[0]);
  const index = payload.segments.findIndex(s => s.id === segmentId);
  return <><Choices label={t("chooseSegment")} options={payload.segments.map(s => ({ id: s.id, label: s.visualAlternative }))} selected={[segmentId]} onSelect={setSegment} />
    <Text accessibilityRole="header">{segment.visualAlternative}</Text><Text>{segment.transcript}</Text><Text>{t("hapticPattern", { value: segment.hapticAlternative })}</Text>
    {ctx.readAloud ? <Button onPress={() => ctx.readAloud?.(segment.transcript)}>{t("hearTranscript")}</Button> : null}<Text>{t("listeningHelp")}</Text>
    <Choices label={t("formTag")} options={tags.map(id => ({ id, label: id }))} selected={[tag]} onSelect={setTag} />
    <Button onPress={() => setForm(f => payload.segments.map((_, i) => i === index ? tag : f[i] ?? ""))}>{t("addSegment")}</Button><Button disabled={!form[index]} onPress={() => setForm(f => f.map((v, i) => i === index ? "" : v))}>{t("undo")}</Button>
    <Describe>{t("formState", { value: payload.segments.map((s, i) => `${s.visualAlternative}: ${form[i] || t("none")}`).join(" → ") })}</Describe><Save disabled={form.length !== payload.segments.length || form.some(v => !v)} value={{ form }} />
  </>;
}
function Beat({ submitLabel }: { submitLabel: string }) {
  const { ctx, variant, size, t } = useWhole();
  const { beats, bpm } = ctx.step.domainTask!.payload as { beats: number; bpm?: number };
  const [taps, setTaps] = React.useState<number[]>([]);
  const [haptic, setHaptic] = React.useState(() => Boolean(ctx.hapticsEnabled));
  React.useEffect(() => {
    if (ctx.hapticsEnabled) setHaptic(true);
  }, [ctx.hapticsEnabled]);
  const reduced = useReducedMotion();
  const canHaptic = reduced === false && !ctx.reducedMotion && !ctx.lowStimulation && variant.level === "STANDARD" && (Platform.OS === "ios" || Platform.OS === "android") && typeof Vibration.vibrate === "function";
  const tr = useTranslations("domain.cadence");
  return <><Text>{t("beatHelp")}</Text>{bpm ? <Text>{tr("bpm", { bpm })}</Text> : null}
    <Button testID="whole-haptic" accessibilityRole="checkbox" accessibilityState={{ checked: haptic }} disabled={!canHaptic} onPress={() => setHaptic(v => !v)}>{t("enableHaptics")}</Button>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{Array.from({ length: beats }, (_, i) => <Text key={i} testID={`whole-beat-${i}`} accessibilityLabel={t("beatPosition", { n: i + 1 })} accessibilityState={{ selected: i === taps.length - 1 }} style={{ minWidth: size.target, minHeight: size.target, borderWidth: i === taps.length - 1 ? 2 : 1, borderColor: theme.ink, borderRadius: variant.register === "g912" ? size.gap : size.target, backgroundColor: i < taps.length ? theme.panelStrong : theme.card }}>{i + 1}</Text>)}</View>
    <Button testID="cadence-tap" disabled={ctx.submissionPending || taps.length >= beats} onPress={() => { if (taps.length >= beats) return; setTaps(v => [...v, Date.now()]); if (haptic && canHaptic) { try { Vibration.vibrate(30); } catch { /* Visual steps remain available. */ } } }}>{tr("tap")}</Button>
    <Describe>{tr("tapCount", { done: taps.length, total: beats })}</Describe><Save label={submitLabel} disabled={!taps.length} value={{ tapOffsetsMs: taps.map(n => n - taps[0]), latencyMs: null }} />
  </>;
}
export function WholeLearnerBeatSurface(ctx: WholeCtx & { t: (key: string, values?: Record<string, string | number>) => string }) {
  return <WholeFrame ctx={ctx}><Beat submitLabel={ctx.t("domain.check")} /></WholeFrame>;
}
