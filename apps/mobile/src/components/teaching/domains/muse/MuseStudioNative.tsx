import * as React from "react";
import { museGuidedParticipation } from "./MuseEvidence";
import { useTeachingTelemetry, type TeachingCursorProps } from "../../TeachingTelemetry";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { MuseStateView, type DisplayModel } from "./MuseStateView";
import { readTeachingStudioState, writeTeachingStudioState } from "@mobile/lib/teachingStudioState";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "create" | "done";
interface Cursor { stage: Stage; beat: number }
const stages: readonly string[] = ["model", "guided", "misconception", "reteach", "fresh", "create", "done"];
function restoreCursor(value: TeachingCursorProps["initialCursor"], model: DisplayModel): Cursor | null {
  if (!value || !stages.includes(value.stage) || !Number.isInteger(value.beat)) return null;
  const last = value.stage === "reteach" ? model.misconception.reteach.length - 1 : value.stage === "model" ? model.beats.length - 1 : 0;
  return { stage: value.stage as Stage, beat: Math.max(0, Math.min(value.beat, last)) };
}
// The picked option's studio state is re-derived from `pick` on restore, so it
// isn't stored: some studios' state alone outgrows the device budget.
interface MuseArtifact { pick: string; reflection: string; guidedEvidence: ReturnType<typeof museGuidedParticipation>[] }
const artifactKey = (segmentId: string) => `muse-artifact/${encodeURIComponent(segmentId)}`;
function savedArtifact(value: unknown, model: DisplayModel): MuseArtifact | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<MuseArtifact>;
  return typeof v.pick === "string" && model.create.options.some(o => o.id === v.pick) && typeof v.reflection === "string" && v.reflection.length <= 1200 ? v as MuseArtifact : null;
}
const CURSORS = new Map<string, Cursor>();
export function MuseStudioNative({ segment, tutorName, interestSlug, large, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: TeachingStudioNativeProps & TeachingCursorProps) {
  const t = useTranslations("learner.lesson.teaching"), s = useTranslations("learner.lesson.teaching.domains.muse");
  const model = segment.model as unknown as DisplayModel;
  const telemetry = useTeachingTelemetry();
  const [cursor, setCursor] = React.useState<Cursor>(() => restoreCursor(initialCursor, model) ?? restoreCursor(cursorKey ? CURSORS.get(cursorKey) : null, model) ?? { stage: "model", beat: 0 });
  const [plain, setPlain] = React.useState(false), [showAll, setShowAll] = React.useState(false);
  const [pick, setPick] = React.useState<number | null>(null), [fails, setFails] = React.useState(0), [claim, setClaim] = React.useState<boolean | null>(null);
  const [artifactPick, setArtifactPick] = React.useState<string | null>(null), [reflection, setReflection] = React.useState(""), [saved, setSaved] = React.useState(false);
  const [stored, setStored] = React.useState<boolean | null>(null);
  const editedArtifact = React.useRef(false);
  React.useEffect(() => {
    // A saved version outlives a restart on this device for this learner; a
    // learner who has already started editing keeps their in-progress work.
    let active = true;
    void readTeachingStudioState(artifactKey(segment.segmentId)).then(value => {
      const artifact = savedArtifact(value, model);
      if (!active || !artifact || editedArtifact.current) return;
      setArtifactPick(artifact.pick); setReflection(artifact.reflection); setSaved(true); setStored(true);
    });
    return () => { active = false; };
  }, [segment.segmentId, model]);
  // Each edit or save supersedes any write still in flight.
  const saveSeq = React.useRef(0);
  const editArtifact = () => { editedArtifact.current = true; saveSeq.current += 1; setSaved(false); setStored(null); };
  const saveArtifact = () => {
    if (!artifactPick) return;
    const artifact: MuseArtifact = { pick: artifactPick, reflection, guidedEvidence: [model.guided, model.misconception.fresh].map(museGuidedParticipation) };
    editedArtifact.current = true; const seq = ++saveSeq.current; setSaved(false); setStored(null);
    // Next unlocks only once this (latest) version is actually on the device.
    void writeTeachingStudioState(artifactKey(segment.segmentId), artifact).then(ok => {
      if (seq !== saveSeq.current) return;
      setStored(ok); setSaved(ok);
    });
  };
  const done = React.useRef(false);
  const serverRealized = "realization" in segment && segment.realization != null;
  const theme = serverRealized || plain ? undefined : model.themes?.find(v => v.variant === interestSlug);
  const realize = (text: string) => Object.entries(theme?.nouns ?? {}).reduce((out, [from, to]) => out.split(from).join(to), text);
  const format = (text: string, _state: DisplayModel["guided"]["state"]) => realize(text);
  const display = <T,>(state: T): T => JSON.parse(realize(JSON.stringify(state))) as T;
  const move = (stage: Stage, beat = 0) => { const next = { stage, beat }; setCursor(next); if (cursorKey) CURSORS.set(cursorKey, next); setPick(null); setClaim(null); setFails(0); };
  const beats = cursor.stage === "reteach" ? model.misconception.reteach : model.beats;
  const inPlayer = cursor.stage === "model" || cursor.stage === "reteach", beat = beats[cursor.beat]!;
  React.useEffect(() => {
    const view = (b: DisplayModel["beats"][number], index: number, stage: "model" | "reteach") => telemetry.beatViewed({ segmentId: segment.segmentId, beat: index + (stage === "reteach" ? model.beats.length : 0), beatId: b.id, stage });
    if (showAll) {
      model.beats.forEach((b, index) => view(b, index, "model"));
      model.misconception.reteach.forEach((b, index) => view(b, index, "reteach"));
    } else if (inPlayer) view(beat, cursor.beat, cursor.stage as "model" | "reteach");
  }, [showAll, inPlayer, beat, cursor.beat, cursor.stage, model, segment.segmentId, telemetry]);
  const reteachShown = showAll || cursor.stage === "reteach", wasReteaching = React.useRef(false);
  React.useEffect(() => {
    if (reteachShown && !wasReteaching.current) telemetry.reteachViewed({ segmentId: segment.segmentId, taskId: model.guided.id });
    wasReteaching.current = reteachShown;
  }, [reteachShown, segment.segmentId, model.guided.id, telemetry]);
  const reportCursor = React.useRef(onCursorChange);
  reportCursor.current = onCursorChange;
  React.useEffect(() => { reportCursor.current?.(cursor); }, [cursor]);
  const body = [styles.body, large && styles.large];
  const button = (label: string, fn: () => void, testID?: string, disabled = false, state?: DisplayModel["guided"]["state"]) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} onPress={fn} testID={testID} disabled={disabled} style={[styles.button, disabled && styles.disabled]}><Text style={body}>{state ? format(label, state) : label}</Text></Pressable>;
  return <View style={styles.wrap} testID={showAll ? "teaching-static" : `teaching-studio-${cursor.stage}${inPlayer ? `-${beat.id}` : cursor.stage === "guided" || cursor.stage === "fresh" ? `-${cursor.stage}` : ""}`}>
    <Text style={body} accessibilityRole="header">{t("tutorShowing", { tutor: tutorName })} · {format(model.construct, model.beats[0]!.state)}</Text>
    {!serverRealized && model.themes && button(s(plain ? "themedVersion" : "plainVersion"), () => setPlain(v => !v), "teaching-use-plain")}
    {showAll ? <>{[...model.beats, ...model.misconception.reteach].map(b => <View key={b.id} style={styles.wrap}><MuseStateView focus={model.focus} state={display(b.state)} large={large} /><Text style={body}>{format(b.caption, b.state)}</Text>{b.why && <Text style={body}>{format(t("why", { text: b.why }), b.state)}</Text>}</View>)}{button(t("backToPlayer"), () => setShowAll(false))}</> : inPlayer ? <>
      <MuseStateView focus={model.focus} state={display(beat.state)} large={large} /><Text style={body} accessibilityLiveRegion="polite" testID="teaching-caption">{format(beat.caption, beat.state)}</Text>{beat.why && <Text style={body}>{format(t("why", { text: beat.why }), beat.state)}</Text>}
      <Text style={body}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text>
      <View style={styles.row}>
        {button(t("back"), () => move(cursor.stage, cursor.beat - 1), undefined, cursor.beat === 0)}
        {button(t("replay"), () => move(cursor.stage), undefined, cursor.beat === 0)}
        {button(t("hearStep"), () => speak(realize(beat.caption)))}
        {button(t("allSteps"), () => setShowAll(true))}
        {cursor.beat < beats.length - 1 ? button(t("next"), () => move(cursor.stage, cursor.beat + 1), "teaching-next") : button(t(cursor.stage === "model" ? "yourTurn" : "tryNewOne"), () => move(cursor.stage === "model" ? "guided" : "fresh"), "teaching-your-turn")}
        {cursor.stage === "model" && button(t("skipToTurn"), () => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); move("guided"); }, "teaching-skip")}
      </View>
    </> : cursor.stage === "guided" || cursor.stage === "fresh" ? (() => {
      const task = cursor.stage === "guided" ? model.guided : model.misconception.fresh;
      const right = pick === task.correct;
      return <><Text style={body}>{format(task.prompt, task.state)}</Text><MuseStateView focus={model.focus} state={display(task.state)} task large={large} />
        {task.choices.map((c, i) => <React.Fragment key={i}>{button(realize(c.label), () => { telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: 1, correct: i === task.correct, hintIndex: Math.min(fails + (i === task.correct ? 0 : 1), task.hints.length) }); setPick(i); if (i !== task.correct) setFails(n => n + 1); }, `teaching-choice-${i}`, right, task.state)}</React.Fragment>)}
        {pick !== null && <Text style={body} accessibilityLiveRegion="polite" testID={right ? "teaching-guided-right" : "teaching-hint"}>{format(right ? task.right : task.choices[pick]!.feedback ?? "", task.state)} {right ? t("practiceNote") : format(task.hints[Math.min(fails - 1, task.hints.length - 1)]!, task.state)}</Text>}
        {button(t("next"), () => move(cursor.stage === "guided" ? "misconception" : "create"), "teaching-guided-next", !right)}
      </>;
    })() : cursor.stage === "misconception" ? <>
      <Text style={body}>{format(model.misconception.prompt, model.misconception.state)}</Text><MuseStateView focus={model.focus} state={display(model.misconception.state)} task large={large} />
      <View style={styles.row}>{button(t("yesItIs"), () => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: model.misconception.claimHolds }); setClaim(true); }, "teaching-claim-yes")}{button(t("noItIsNot"), () => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, correct: !model.misconception.claimHolds }); setClaim(false); }, "teaching-claim-no")}</View>
      {claim !== null && <Text style={body} accessibilityLiveRegion="polite">{format(claim ? model.misconception.feedbackYes : model.misconception.feedbackNo, model.misconception.state)}</Text>}
      {button(t("showWhy"), () => move("reteach"), "teaching-reteach", claim === null)}
    </> : cursor.stage === "create" ? <>
      <Text style={body}>{realize(model.create.prompt)}</Text>
      {model.create.options.map(o => <View key={o.id}><MuseStateView focus={model.focus} state={display(o.state)} task large={large} />{button(realize(o.label), () => { setArtifactPick(o.id); editArtifact(); }, `muse-create-${o.id}`)}</View>)}
      <Text style={body}>{s("reflection")}</Text><TextInput accessibilityLabel={s("reflection")} multiline maxLength={1200} value={reflection} onChangeText={value => { setReflection(value); editArtifact(); }} style={[styles.button, body]} />
      {model.create.reflectionStems.map(stem => <Text style={body} key={stem}>{realize(stem)}</Text>)}
      {button(s("saveArtifact"), saveArtifact, "muse-save", !artifactPick)}
      <Text style={body} accessibilityLiveRegion="polite">{s(stored === false ? "artifactNativeUnsaved" : saved ? "artifactSaved" : "artifactNativeLocal")}</Text>
      {button(t("next"), () => move("done"), "muse-create-next", !saved)}
    </> : <><Text style={body}>{t("doneNote")}</Text>{button(t("readyToPractice"), () => { if (!done.current && !awaitingNext) { done.current = true; onDone(); } }, "teaching-done", awaitingNext)}{button(t("watchAgain"), () => { done.current = false; move("model"); })}</>}
  </View>;
}
const styles = StyleSheet.create({
  wrap: { gap: 12 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 20, lineHeight: 30 },
  button: { minHeight: 48, padding: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", backgroundColor: C.bg },
  disabled: { opacity: 0.5 },
});
