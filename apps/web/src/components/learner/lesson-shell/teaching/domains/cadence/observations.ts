import type { Kind, State, PulseState, RhythmState, StaffState, PitchState, ChordState, FormState, ExpressionState, ListeningState, MotifState, EnsembleState, ContextState, TrackState, RehearsalState, PracticeState, VocalState } from "./view-types";
import { GLYPHS, SHAPES, LEVEL_UNIT } from "./notation";
export type Translate = (key: string, values?: Record<string, string | number>) => string;
export function observationRows(kind: Kind, state: State, task: boolean, focus: string, t: Translate): string[] {
  const rows: string[] = [], add = (key: string, values?: Record<string, string | number>) => rows.push(t(key, values));
  const duration = (count: number) => t("beatLength", { part: count === 0.25 ? "quarter" : count === 0.5 ? "half" : "other", count });
  if (kind === "pulse_grid") {
    const s = state as PulseState;
    add("describeTempo", { tempo: s.tempoBpm });
    if (!task || !["count_beats", "beat_group"].includes(focus)) add("describeGroups", { count: s.beatsPerBar });
    s.sounds.forEach(n => add("describeSound", { name: n.label, between: n.onsetBeat % 1 ? "yes" : "no", pulse: Math.floor(n.onsetBeat) + 1, next: Math.floor(n.onsetBeat) + 2 }));
    if (s.tempoPlan) add("describeTempoPlan", { values: s.tempoPlan.join(", ") });
    if (s.modulation) add("describeModulation", { old: s.modulation.oldUnits, next: s.modulation.newUnits });
    if (s.holdBeats) add("describeHold", { length: duration(s.holdBeats) });
  } else if (kind === "rhythm_grid") {
    const s = state as RhythmState;
    add("describeMeter", { meter: s.meter.top + "/" + s.meter.bottom });
    s.notes.forEach((n, i) => { add(n.rest ? "describeRest" : "describeNoteUnits", { index: i + 1, units: s.derived.noteUnits[i]! }); if (n.tieToNext) add("describeTie", { index: i + 1 }); });
    s.derived.meterTimeline?.forEach((m, i) => add("describeMeterBar", { index: i + 1, meter: m.meter }));
    if (s.beatGroups) add("describeBeatGroups", { values: s.beatGroups.join(" + ") });
    if (s.tuplet) {
      if (task && focus === "tuplet_count") Array.from({ length: s.tuplet.notes }, (_, i) => add("describeTupletElement", { index: i + 1, length: duration(s.tuplet!.spanBeats) }));
      else add("describeTuplet", { notes: s.tuplet.notes, length: duration(s.tuplet.spanBeats) });
    }
    if (s.layers) { add("describeLayer", { index: 1, values: s.layers.first.map(n => n + 1).join(", ") }); add("describeLayer", { index: 2, values: s.layers.second.map(n => n + 1).join(", ") }); }
    s.feels?.forEach(f => add("describeRatio", { name: f.label, ratio: f.ratio.join(":") }));
  } else if (kind === "staff_reader") {
    const s = state as StaffState, multipleBars = (s.expectedBars ?? Math.max(...s.notes.map(n => n.bar))) > 1;
    add(task ? "describeClefShape" : "describeClef", task ? { kind: s.clef } : { name: t(s.clef === "bass" ? "bassClef" : "trebleClef") });
    if (s.keyFifths === 0) add("describeNoKey");
    else add("describeSignature", { count: Math.abs(s.keyFifths), symbol: s.keyFifths < 0 ? GLYPHS.flat : GLYPHS.sharp });
    s.notes.forEach((n, i) => {
      const place = n.step === -2 ? "ledgerBelow" : n.step === 10 ? "ledgerAbove" : n.step < 0 ? "below" : n.step > 8 ? "above" : n.step % 2 ? "space" : "line";
      add("describeStaffNote", { index: i + 1, position: t("staffPosition", { place, number: Math.floor(n.step / 2) + 1 }), sign: t("writtenAccidental", { sign: n.accidental }), bar: multipleBars ? t("barContext", { bar: n.bar }) : "", duration: t("noteLength", { value: "u" + n.units }) });
      if (!task) add("describePitch", { index: i + 1, name: s.derived.names[i]! });
    });
    if (s.transposing) add("describeWrittenInstrument", { instrument: s.transposing.instrument, notes: s.derived.writtenNames?.join(", ") ?? "" });
    s.roadmap?.forEach((b, i) => add("describeRoadmap", { index: i + 1, letter: b.letter, signs: Object.entries(b).filter(([k, v]) => k !== "letter" && v).map(([k, v]) => GLYPHS[(k === "jump" ? v : k) as keyof typeof GLYPHS] ?? "").join(" ") || t("noRoadSign") }));
    s.fullScore?.parts.forEach((p, i) => add("describePart", { index: i + 1, instrument: p.instrument, notes: s.derived.scoreWrittenNames?.[i]?.join(", ") ?? "" }));
    if (s.fullScore) add("describeExtracted", { notes: s.derived.extractedWrittenNames?.join(", ") ?? "" });
    s.graphic?.legend.forEach(l => add("describeLegend", { shape: SHAPES[l.shape]!, sound: l.sound, length: duration(l.beats) }));
    if (s.graphic) add("describeSymbols", { symbols: s.graphic.symbols.map(v => SHAPES[v]).join(", ") });
  } else if (kind === "pitch_contour") {
    const s = state as PitchState;
    add("describeTonic", { name: s.tonic });
    if (task && focus === "highest_note") {
      add("describePitchReference");
      s.derived.notation.forEach((n, i) => {
        const place = n.step < 0 ? n.step % 2 ? "spaceBelow" : "ledgerBelow" : n.step > 8 ? n.step % 2 ? "spaceAbove" : "ledgerAbove" : n.step % 2 ? "space" : "line";
        const number = n.step < 0 ? Math.ceil(-n.step / 2) : n.step > 8 ? Math.ceil((n.step - 8) / 2) : Math.floor(n.step / 2) + 1;
        add("describePitchPosition", { index: i + 1, position: t("pitchStaffPosition", { place, number }), sign: n.sign === "none" ? t("writtenAccidental", { sign: "none" }) : t("writtenPitchSign", { sign: n.sign }) });
      });
    }
    s.notes.forEach((n, i) => { if (!task || focus !== "highest_note") add("describePitch", { index: i + 1, name: s.derived.names[i]! }); add("describeDuration", { index: i + 1, length: duration(n.beats) }); });
    if (!task || focus !== "highest_note") s.reference?.forEach((n, i) => add("describeReference", { index: i + 1, name: s.derived.referenceNames?.[i] ?? "", length: duration(n.beats) }));
    if (!task) { add("describeIntervals", { values: s.derived.intervalNames.join(", ") }); add("describeDegrees", { values: s.derived.scaleDegrees.join(", ") }); }
  } else if (kind === "chord_stack") {
    const s = state as ChordState; add("describeTonic", { name: s.tonic });
    if (task && focus === "chord_tones") s.derived.symbols.forEach((symbol, i) => add("describeChordSymbol", { index: i + 1, symbol }));
    if (!task || focus !== "chord_tones") s.derived.chordTones.forEach((tones, i) => add("describeChord", { index: i + 1, notes: tones.join(", ") }));
    if (!task) add("describeAnalysis", { values: s.derived.roman.join(" → ") });
  } else if (kind === "form_map") {
    const s = state as FormState;
    s.sections.forEach((n, i) => add("describeSection", { letter: s.derived.letters[i]!, bars: n.bars, description: n.description }));
    if (!task) add("describeForm", { values: s.derived.formString });
  } else if (kind === "expression_compare") {
    const s = state as ExpressionState;
    s.versions.forEach((v, i) => {
      add("describeVersion", { version: i ? "B" : "A", dynamic: v.dynamic, articulation: v.articulation, tempo: v.tempoBpm, instruction: v.instruction });
      add("describeSourceClue", { version: i ? "B" : "A", clue: s.derived.sourceFeatures[i]! });
    });
    add("describeArc", { values: s.arc.join(" → ") });
    if (focus === "source_group" || focus === "ensemble_type") add("describeMembers", { names: s.members.map(m => t("instrument_" + m)).join(", ") });
    if (focus === "ornament_choice") s.derived.soundingMidi.forEach((notes, i) => add("describeOrnamentPositions", { version: i ? "B" : "A", values: notes.map(m => s.derived.pitchNames[String(m)]).join(", ") }));
  } else if (kind === "listening_map") {
    const s = state as ListeningState;
    add("describeMapDuration", { seconds: s.durationSec });
    s.derived.ordered.forEach((e, i) => {
      if (task) add("describePointTime", { seconds: e.atSec });
      else add("describeListeningPoint", { seconds: e.atSec, detail: e.detail });
      add("describeTheme", { name: e.theme });
      add("describeListeningSettings", { tempo: e.tempoBpm, dynamic: e.dynamic });
      e.lines.forEach((l, j) => add("describeListeningLine", { name: l.name, notes: s.derived.noteNames[i]![j]!.join(", "), values: l.beats.map(n => duration(n)).join(", ") }));
    });
  } else if (kind === "motif_workshop") {
    const s = state as MotifState;
    add("describeTonic", { name: s.tonic });
    s.derived.source.forEach((n, i) => focus === "result_duration" ? add("describeNoteUnits", { index: i + 1, units: n.units }) : add("describeMotifNote", { which: t("sourceIdea"), index: i + 1, name: n.name, duration: t("noteLength", { value: "u" + n.units }) }));
    if (!task || !focus.startsWith("result_")) s.derived.result.forEach((n, i) => add("describeMotifNote", { which: t("resultIdea"), index: i + 1, name: n.name, duration: t("noteLength", { value: "u" + n.units }) }));
    if (!task || focus !== "which_transform") add("describeFinding", { finding: s.derived.changedFeature });
    add("describePalette", { names: s.derived.paletteNames.join(", ") });
    s.derived.backingChordNames.forEach((notes, i) => add("describeBacking", { bar: i + 1, notes: notes.join(", "), length: duration(s.plan.backing === "drone" ? s.plan.bars * 4 : 4) }));
    s.plan.sections.forEach(p => add("describePlanSection", { name: p.label, bars: p.bars, instrument: p.source }));
  }

  if (kind === "ensemble_parts") {
    const s = state as EnsembleState;
    s.parts.forEach((p,i) => {
      add("partEntrance", { name:p.name, beat:p.entranceBeat+1, positions:p.patternBeats.map(b=>b+1).join(", "), count:s.meter });
      if (s.derived.pitchNames[i]!.length) add("partPitches",{name:p.name,notes:s.derived.pitchNames[i]!.join(", ")});
      if (task && focus === "role") add("partDynamics",{name:p.name,dynamic:p.dynamic});
      if (!task || focus !== "role") add("partJob",{name:p.name,job:t("partRole",{role:p.role}),dynamic:p.dynamic});
    });
  }
  if (kind === "context_listening") {
    const s = state as ContextState;
    s.heardFeatures.forEach((feature,i)=>add("heardFeature",{index:i+1,feature}));
    if (!task || focus === "supporting_feature") add("profileReference",{name:s.derived.claimLabel});
    if (focus === "resemblance_or_influence") s.comparisonFeatures.forEach((feature,i)=>add("comparisonFeature",{index:i+1,feature}));
    add("contextSource",{note:s.contextNote});
    add("contextLimit");
  }
  if (kind === "track_mixer") {
    const s = state as TrackState;
    s.tracks.forEach((p,i)=>{
      add("trackSource",{name:p.name,description:s.derived.sourceDescriptions[i]!});
      add("trackGain",{name:p.name,peak:p.sourcePeakDb,gain:p.gainDb,unit:LEVEL_UNIT,state:t("switchState",{value:p.muted?"off":"on"})});
      add("trackTime",{name:p.name,start:p.startSec,duration:p.durationSec,effects:p.effects.length?p.effects.map(effect=>t("effectLabel",{effect})).join(", "):t("noneEffects")});
      if (!task) add("describeFinding",{finding:s.derived.signalPaths[i]!});
    });
    add("trackMaster",{gain:s.masterDb,unit:LEVEL_UNIT});
  }
  if (kind === "rehearsal_log") {
    const s = state as RehearsalState;
    add("goalObservation",{criterion:s.derived.criterionLabel,target:s.goal.target,direction:t("directionCriterion",{value:s.derived.lowerBetter?"lower":"higher"})});
    s.attempts.forEach(a=>add("attemptObservation",{name:a.label,criterion:s.derived.criterionLabel,value:a.value,bar:a.bar,beat:a.beat}));
    add("privacyPlan",{sharing:s.sharing});
  }
  if (kind === "practice_loop") {
    const s = state as PracticeState;
    s.bars.forEach(b=>add("barAttacks",{bar:b.bar,count:b.notes,feature:b.feature}));
    s.runs.forEach((run,i)=>add("practiceRun",{index:i+1,tempo:run.bpm,bars:run.bars.join(", "),observation:t("runObservation",{value:run.clean?"clean":"repair"})}));
    add("practiceRule",{runs:s.derived.requiredCleanRuns,step:s.derived.incrementBpm,target:s.targetBpm});
  }
  if (kind === "vocal_phrase") {
    const s = state as VocalState;
    add("describeMeter",{meter:s.beatsPerBar+"/4"});
    add("vocalBand",{low:s.derived.comfortNames[0]!,high:s.derived.comfortNames[1]!});
    add("vocalStart",{count:s.leadingBeats});
    s.syllables.forEach((v,i)=>add("vocalSyllable",{index:i+1,text:v.text,note:s.derived.noteNames[i]!,length:duration(v.beats),stress:t("stressWord",{value:v.stressed?"marked":"unmarked"})}));
    s.derived.phrases.forEach((words,i)=>add("vocalGroup",{index:i+1,words}));
  }
  return rows;
}
