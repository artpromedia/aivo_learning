"use client";

import * as React from "react";
import { Button, Choices, Describe, Save, useWhole } from "./shared";
import type { Payload, Value } from "./types";

export function StaffGrid({ payload }: { payload: Payload<"CAD-STAFF@v1"> }) {
  const { t } = useWhole();
  const [measures, setMeasures] = React.useState<Value<"CAD-STAFF@v1">["measures"]>(() => Array.from({ length: payload.measures }, () => ({ description: "", notes: [] })));
  const [measure, setMeasure] = React.useState(0);
  const [pitch, setPitch] = React.useState(payload.pitches[0]);
  const [duration, setDuration] = React.useState(1);
  const describe = (notes: (typeof measures)[number]["notes"]) => notes.map(n => `${n.pitch} · ${t("duration", { value: n.duration })}`).join(", ") || t("emptyMeasure");
  const updateNotes = (notes: (typeof measures)[number]["notes"]) => setMeasures(m => m.map((bar, i) => i === measure ? { notes, description: describe(notes) } : bar));
  const starts = measures[measure].notes.map((_, i, notes) => notes.slice(0, i).reduce((n, note) => n + note.duration, 0));
  const nextBeat = measures[measure].notes.reduce((n, note) => n + note.duration, 0);
  const columns = Math.max(1, Math.ceil(payload.meter[0] * 8 / payload.meter[1]));
  return <>
    <p>{t("meter", { top: payload.meter[0], bottom: payload.meter[1] })}</p>
    {payload.constraints?.startOnTonic ? <p>{t("startTonic", { value: payload.constraints.tonic ?? t("authoredTonic") })}</p> : null}
    {payload.constraints?.endOnTonic ? <p>{t("endTonic", { value: payload.constraints.tonic ?? t("authoredTonic") })}</p> : null}
    {payload.constraints?.range ? <p>{t("pitchRange", { from: payload.pitches[payload.constraints.range[0]] ?? "", to: payload.pitches[payload.constraints.range[1]] ?? "" })}</p> : null}
    <Choices label={t("chooseMeasure")} options={measures.map((_, i) => ({ id: String(i), label: t("measure", { n: i + 1 }) }))} selected={[String(measure)]} onSelect={id => setMeasure(Number(id))} />
    <Choices label={t("choosePitch")} options={payload.pitches.map(id => ({ id, label: id }))} selected={[pitch]} onSelect={setPitch} />
    <Choices label={t("chooseDuration")} options={[0.5, 1, 2, 4].map(n => ({ id: String(n), label: t("duration", { value: n }) }))} selected={[String(duration)]} onSelect={id => setDuration(Number(id))} />
    <div role="img" aria-label={t("staffState", { value: describe(measures[measure].notes) })} style={{ display: "grid", gap: "var(--space-2)", paddingBlock: "var(--space-3)" }}>
      {Array.from({ length: 5 }, (_, i) => <div aria-hidden="true" key={i} style={{ borderBlockEnd: "1px solid var(--ink)", minBlockSize: "var(--space-1)" }}>{i === 2 ? measures[measure].notes.map(n => `${n.pitch} (${n.duration})`).join(" · ") : "\u00a0"}</div>)}
    </div>
    <div style={{ overflowInline: "auto" }}>
      <table aria-label={t("staffGrid")}><thead><tr><th scope="col">{t("choosePitch")}</th>{Array.from({ length: columns }, (_, col) => <th scope="col" key={col}>{t("beatPosition", { n: col / 2 + 1 })}</th>)}</tr></thead>
        <tbody>{payload.pitches.map(rowPitch => <tr key={rowPitch}><th scope="row">{rowPitch}</th>{Array.from({ length: columns }, (_, col) => {
          const index = starts.indexOf(col / 2);
          const note = measures[measure].notes[index];
          return <td key={col}><Button aria-label={t("staffCell", { pitch: rowPitch, beat: col / 2 + 1 })} aria-pressed={note?.pitch === rowPitch} disabled={index < 0 && col / 2 !== nextBeat} onClick={() => {
            const notes = [...measures[measure].notes];
            if (index < 0) notes.push({ pitch: rowPitch, duration });
            else notes[index] = { pitch: rowPitch, duration };
            updateNotes(notes);
          }}>{note?.pitch === rowPitch ? `${rowPitch} (${note.duration})` : "·"}</Button></td>;
        })}</tr>)}</tbody>
      </table>
    </div>
    <Button onClick={() => updateNotes([...measures[measure].notes, { pitch, duration }])}>{t("placeNote")}</Button>
    <Button disabled={!measures[measure].notes.length} onClick={() => updateNotes(measures[measure].notes.slice(0, -1))}>{t("undo")}</Button>
    <Describe>{measures.map((bar, i) => `${t("measure", { n: i + 1 })}: ${describe(bar.notes)}`).join("; ")}</Describe>
    <Save value={{ measures: measures.map(m => ({ ...m, description: describe(m.notes) })) } satisfies Value<"CAD-STAFF@v1">} />
  </>;
}

export function ChordLab({ payload }: { payload: Payload<"CAD-CHORD@v1"> }) {
  const { t } = useWhole();
  const [chords, setChords] = React.useState<string[]>([]);
  const [bar, setBar] = React.useState(0);
  return <>
    <p>{t("chordBars", { n: payload.bars })}</p>
    {payload.endsOn ? <p>{t("endChord", { value: payload.endsOn })}</p> : null}
    {payload.cadence ? <p>{t("cadence", { value: payload.cadence.join(" → ") })}</p> : null}
    <Choices label={t("chooseBar")} options={Array.from({ length: payload.bars }, (_, i) => ({ id: String(i), label: t("bar", { n: i + 1 }) }))} selected={[String(bar)]} onSelect={id => setBar(Number(id))} />
    <Choices label={t("chooseChord")} options={payload.chords.map(id => ({ id, label: id }))} selected={chords[bar] ? [chords[bar]] : []} onSelect={id => setChords(c => { const next = Array.from({ length: payload.bars }, (_, i) => c[i] ?? ""); next[bar] = id; return next; })} />
    <Describe>{Array.from({ length: payload.bars }, (_, i) => `${t("bar", { n: i + 1 })}: ${chords[i] || t("none")}`).join("; ")}</Describe>
    <Save disabled={chords.length !== payload.bars || chords.some(c => !c)} value={{ chords } satisfies Value<"CAD-CHORD@v1">} />
  </>;
}

export function ListeningMap({ payload }: { payload: Payload<"CAD-LISTEN@v1"> }) {
  const { t, ctx } = useWhole();
  const [form, setForm] = React.useState<string[]>([]);
  const [segmentId, setSegment] = React.useState(payload.segments[0].id);
  const segment = payload.segments.find(s => s.id === segmentId)!;
  const tags = [...new Set(payload.acceptedForms.flat())];
  const [tag, setTag] = React.useState(tags[0]);
  const segmentIndex = payload.segments.findIndex(s => s.id === segmentId);
  return <>
    <Choices label={t("chooseSegment")} options={payload.segments.map(s => ({ id: s.id, label: s.visualAlternative }))} selected={[segmentId]} onSelect={setSegment} />
    <article><h3>{segment.visualAlternative}</h3><p>{segment.transcript}</p><p>{t("hapticPattern", { value: segment.hapticAlternative })}</p></article>
    {ctx.readAloud ? <Button onClick={() => ctx.readAloud?.(segment.transcript)}>{t("hearTranscript")}</Button> : null}
    <p>{t("listeningHelp")}</p>
    <Choices label={t("formTag")} options={tags.map(id => ({ id, label: id }))} selected={[tag]} onSelect={setTag} />
    <Button onClick={() => setForm(f => payload.segments.map((_, i) => i === segmentIndex ? tag : f[i] ?? ""))}>{t("addSegment")}</Button>
    <Button disabled={!form[segmentIndex]} onClick={() => setForm(f => f.map((value, i) => i === segmentIndex ? "" : value))}>{t("undo")}</Button>
    <Describe>{t("formState", { value: payload.segments.map((s, i) => `${s.visualAlternative}: ${form[i] || t("none")}`).join(" → ") })}</Describe>
    <Save disabled={form.length !== payload.segments.length || form.some(value => !value)} value={{ form } satisfies Value<"CAD-LISTEN@v1">} />
  </>;
}
